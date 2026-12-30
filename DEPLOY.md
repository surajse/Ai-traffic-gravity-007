# AI Traffic Gravity — Production Deployment Runbook (`DEPLOY.md`)

This runbook lists the exact commands to take **AI Traffic Gravity (`aitrafficgravity.com`)** from this verified local build to live production infrastructure on GitHub, Supabase, Cloudflare, and Dodo Payments.

> **Never commit secrets or real resource IDs.** Store all credentials in GitHub Actions Secrets, Cloudflare Wrangler secrets, or your hosting environment's secret manager.

---

## 1. Sync to GitHub & Host the Control Plane (Vercel or Hostinger)

Your repository is synced to GitHub via AI Studio (or push locally with `git push -u origin main`). No Google Cloud project is required.

- **Vercel (zero-config, recommended):** Import the GitHub repo, keep framework preset **Next.js** (Node.js `>=20`), and set server-side env vars (`APP_URL`, `DODO_PAYMENTS_WEBHOOK_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, optional `GEMINI_API_KEY`).
- **Hostinger Business (Node.js Web App):** Connect the GitHub repo on Node.js `>=20`, build with `npm run build` (uses `output: 'standalone'`), and start with `npm run start`.

### Required GitHub Actions Secrets (`.github/workflows/backup-postgres.yml`)
Add these in **GitHub Repo -> Settings -> Secrets and variables -> Actions**:
- `SUPABASE_DB_URL` — Postgres connection string with read access for `pg_dump`
- `BACKUP_ENCRYPTION_PASSPHRASE` — strong random passphrase for AES-256 GPG encryption
- `R2_ACCOUNT_ID` — Cloudflare account ID
- `R2_BACKUP_BUCKET` — private Cloudflare R2 bucket name
- `R2_ACCESS_KEY_ID` — R2 S3-compatible access key ID
- `R2_SECRET_ACCESS_KEY` — R2 S3-compatible secret access key

`.github/workflows/ci.yml` runs automatically on every push and PR to `main` on Node.js `20` using `bun install --frozen-lockfile` (matching `bun.lock`) and enforces `npm run typecheck`, ESLint `--max-warnings 0`, static hygiene check, all 76 unit/RLS/billing/SDK/MCP/CLI/packaging/cache/badge tests via `npm test`, CLI & MCP `stdio` subprocess smoke checks, and `npm run build`.

---

## 2. Provision Supabase Postgres & Apply RLS Migration

1. Create a new Supabase project and link the CLI:
```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
```
2. Apply the multi-tenant schema and idempotent RLS hardening migrations in order:
```bash
npx supabase db push
# Or run supabase/migrations/0001_init_rls.sql followed by
# supabase/migrations/0002_harden_rls.sql directly in the Supabase SQL Editor.
```
3. Verify RLS is enabled on all 5 tables (`organizations`, `org_members`, `domains`, `gravity_audits`, `billing_webhook_events`):
```sql
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('organizations', 'org_members', 'domains', 'gravity_audits', 'billing_webhook_events');
```
Expected: `rowsecurity = true` for all 5 rows, and zero `anon`/`authenticated` policies on `billing_webhook_events`.

---

## 3. Provision Cloudflare KV, D1, R2 & Deploy Edge Worker

```bash
npx wrangler login

# 1. Create Workers KV namespace (stores keyhash:<sha256> -> domain_id and caches)
npx wrangler kv namespace create KV

# 2. Create Cloudflare D1 database for hourly rollups
npx wrangler d1 create ai-traffic-gravity-rollups

# 3. Apply D1 hourly rollup DDL & composite index
npx wrangler d1 execute ai-traffic-gravity-rollups --remote --file=infra/d1/schema.sql

# 4. Create R2 bucket ($0 egress) for raw NDJSON batches, Markdown mirrors & SVG badges
npx wrangler r2 bucket create ai-traffic-gravity-logs
```

Copy `infra/edge-worker/wrangler.toml.example` to `infra/edge-worker/wrangler.toml`, replace the placeholder `KV` and `DB` IDs, and deploy:

```bash
cp infra/edge-worker/wrangler.toml.example infra/edge-worker/wrangler.toml
# Edit infra/edge-worker/wrangler.toml with the real KV & D1 IDs printed above
npx wrangler deploy --config infra/edge-worker/wrangler.toml
```

Smoke-test the deployed Worker:
```bash
curl -i https://edge.aitrafficgravity.com/health
# Expected: HTTP 200 {"status":"ok","service":"ai-traffic-gravity-edge"}
```

Seed an ingest API key hash into KV (never store the raw `atg_live_...` key in KV or Postgres):
```bash
RAW_KEY="atg_live_$(openssl rand -hex 16)"
KEY_HASH="$(printf '%s' "$RAW_KEY" | sha256sum | awk '{print $1}')"
echo "Save this key once (display-only): $RAW_KEY"
npx wrangler kv key put --binding=KV --remote "keyhash:${KEY_HASH}" "<domain-uuid>"
```

---

## 4. Configure `GEMINI_API_KEY` (`gemini-helium`) & Dodo Payments Webhooks

Set these server-side environment variables in your host (never prefix with `NEXT_PUBLIC_`):
- `GEMINI_API_KEY` — enables `POST /api/generate-fixes` using `gemini-helium`
- `DODO_PAYMENTS_WEBHOOK_KEY` — enables raw-body Standard Webhooks HMAC verification on `POST /api/webhooks/dodo`
- `SUPABASE_URL` — server-side Supabase HTTPS project URL for persistent `billing_webhook_events` and `organizations` updates
- `SUPABASE_SERVICE_ROLE_KEY` — server-only Supabase secret key used strictly on the server (supports both legacy `service_role` JWTs via `apikey` + `Authorization: Bearer` and modern `sb_secret_...` keys via `apikey` only)
- `DODO_PRODUCT_PLAN_MAP` — optional JSON map from real Dodo `pdt_...` product IDs to `starter` / `growth` / `agency` / `enterprise`
- `APP_URL` — canonical production URL (e.g. `https://aitrafficgravity.com`)

Verify webhook fail-closed behavior before setting the keys, then verify idempotency after setting them:
1. Before configuring `DODO_PAYMENTS_WEBHOOK_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`, `POST /api/webhooks/dodo` returns `503` with `Cache-Control: no-store`.
2. In the Dodo Payments dashboard, point webhooks to `https://<your-domain>/api/webhooks/dodo` for all **9** supported events:
   - `subscription.active`
   - `subscription.renewed`
   - `subscription.plan_changed`
   - `subscription.past_due`
   - `subscription.on_hold`
   - `subscription.paused`
   - `subscription.unpaused`
   - `subscription.cancelled`
   - `dispute.opened`
3. Execute a **$1 live test charge** (including `metadata.org_id`) and replay the same `webhook-id` delivery from Dodo's dashboard to confirm:
   - First delivery returns `200 OK`, inserts into `billing_webhook_events`, and updates `organizations.plan`.
   - Replayed delivery with the same `webhook-id` is ignored idempotently (`200 OK`, `duplicate: true`, no duplicate row or double period extension).

---

## 5. Post-Launch Smoke Checklist
- Confirm `https://aitrafficgravity.com/llms.txt`, `/llms-full.txt`, `/docs.md`, `/robots.txt`, and `/sitemap.xml` return `200`.
- Run the CLI audit against your live domain:
  ```bash
  npx --yes tsx packages/cli/index.ts audit https://aitrafficgravity.com --json
  ```
- Confirm `POST /api/audit` still returns `400` for `http://127.0.0.1` and `http://169.254.169.254`.
