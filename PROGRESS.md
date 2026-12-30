# AI Traffic Gravity — Autopilot Progress (`PROGRESS.md`)

**Last Verified Commit:** Initial AI Studio Full-Stack Build  
**Active Model:** `gemini-helium`

## Milestone Checklist

- [x] Deterministic 10-point GEO auditor + SSRF IP/DNS guard (`lib/geo-auditor.ts`, `lib/ssrf-guard.ts`)
- [x] Verified AI Bot Registry (16 crawlers) + hourly rollup compaction (`lib/bot-registry.ts`)
- [x] Dodo Payments subscription statechart + Standard Webhooks HMAC helper (`lib/billing-state.ts`)
- [x] Server API routes (`/api/audit`, `/api/generate-fixes`, `/api/ingest`, `/api/webhooks/dodo`, `/api/badge/[domain]`)
- [x] Dogfooded GEO/SEO routes (`/llms.txt`, `/robots.txt`, `/sitemap.xml`)
- [x] White-First Minimalist Landing Page + Live Gravity Scanner (`/`)
- [x] 5-Screen SaaS Control Plane (`/dashboard`, `/traffic`, `/audit`, `/policies`, `/settings`)
- [x] Verified AI Bot Directory (`/bots`) + Documentation (`/docs`)
- [x] Antigravity 2.0 custom skills (`.agents/skills/*/SKILL.md`) & subagents (`.agents/agents/*.md`)
- [x] Supabase Postgres RLS migration (`supabase/migrations/0001_init_rls.sql`)
- [x] Cloudflare D1 hourly rollup DDL (`infra/d1/schema.sql`) & Edge Worker scaffold (`infra/edge-worker/worker.ts`, `wrangler.toml.example`)
- [x] Persistence contracts & cross-tenant RLS/idempotency/worker unit tests (`lib/persistence-contracts.ts`, `lib/persistence-contracts.test.ts`)
- [x] Fail-open MIT Edge SDK & zero-cookie AI referral beacon (`packages/edge-sdk/LICENSE`, `packages/edge-sdk/index.ts`, `packages/edge-sdk/edge-sdk.test.ts`)
- [x] GitOps CI & daily encrypted Postgres backup workflows (`.github/workflows/ci.yml`, `.github/workflows/backup-postgres.yml`)
- [x] Full GEO/SEO dogfooding: `/llms-full.txt`, programmatic `/bots/[slug]` pages with `TechArticle` JSON-LD, `/docs.md` mirror, sitemap & tests (`lib/geo-dogfood.ts`, `lib/geo-dogfood.test.ts`)
- [x] MIT MCP Server & CLI developer packages (`packages/mcp-server/`, `packages/cli/`) with SSRF protection and unit tests
- [x] Milestone 6 pre-launch audit, static hygiene/secret scan, live HTTP/security sweep & `DEPLOY.md` runbook
- [x] Milestone 7 billing statechart hardening: +/-300s Standard Webhooks replay window, usage-only `past_due` preservation, `unpaused` note fix, and event type allowlist (`lib/webhook-verify.ts`, `lib/billing-state.ts`, `app/api/webhooks/dodo/route.ts`)
- [x] Milestone 8 fix-generation hardening: 20s bounded timeout (`504`), Zod output validation & JSON-LD script safety (`lib/fix-response.ts`, `app/api/generate-fixes/route.ts`, `lib/fix-response.test.ts`)
- [x] Milestone 9 open-source `README.md` & final console responsive verification (`/audit`, `/policies`, `/settings`, `/docs`, `Cmd+K` palette at `1440x900` & `390x844`)
- [x] Milestone 10 open-source licensing & publish-ready package manifests (root AGPL-3.0 `LICENSE`, MIT `package.json`/`README.md` for `edge-sdk`, `mcp-server`, `cli`, `pnpm-workspace.yaml`, `turbo.json`, `lib/packaging-contracts.test.ts`)
- [x] Milestone 11 executable CLI bin (`packages/cli/index.ts`), MCP `stdio` JSON-RPC transport (`packages/mcp-server/stdio.ts`), and `infra/edge-worker/package.json` (private AGPL-3.0-only)
- [x] Milestone 12 CI pipeline parity, root `typecheck`/`test` scripts, and `DEPLOY.md` sync (`.github/workflows/ci.yml`, `package.json`, `DEPLOY.md`, `lib/packaging-contracts.test.ts`)
- [x] Milestone 13 iframe-safe HTTP security headers (`next.config.ts`) & encrypted backup workflow hardening (`.github/workflows/backup-postgres.yml`)
- [x] Milestone 14 bounded audit cache (`lib/bounded-cache.ts`, `app/api/audit/route.ts`) & truthful `botVerified: false` telemetry hardening (`app/api/ingest/route.ts`, `lib/bounded-cache.test.ts`)
- [x] Milestone 15 final local API hardening (`normalizeAuditUrl` guard in `generate-fixes`, `Cache-Control: no-store` on all 4 mutating API routes, `DEPLOY.md` synced to 49 tests) — local engineering launch-ready pending external rollout
- [x] Local E2E Browser QA (`/`, `/dashboard`, `/traffic` interactive flows at `1440x900` & `390x844`; fixed `30d` mobile Y-axis `10000` clipping in `app/dashboard/page.tsx`)
- [x] Hardened dynamic SVG badge renderer (`lib/badge-svg.ts`, `lib/badge-svg.test.ts`, `app/api/badge/[domain]/route.ts` with CSP sandbox & dynamic pill spacing; `55/55` tests) & public `/bots` directory QA
- [x] Local E2E Browser QA (`/audit`, `/policies`, `/settings`, `/docs`, `Cmd+K` palette & mobile nav drawer at `1440x900` & `390x844`; fixed raw `Past_due` status formatting in `app/settings/page.tsx`)
- [x] GitHub Actions CI lockfile parity (`bun.lock` + `oven-sh/setup-bun@v2` + Node `20`), `engines.node >=20.0.0`, and non-GCP hosting docs (`.github/workflows/ci.yml`, `package.json`, `.env.example`, `DEPLOY.md`, `lib/packaging-contracts.test.ts`)
- [x] Fixed Vercel build failure (`next/font/google` `loader.js:122` `TypeError` on Next.js `15.5.31`) by loading Plus Jakarta Sans & JetBrains Mono via `app/globals.css` (`app/layout.tsx`, `app/globals.css`)
- [x] Live Vercel control plane deployed & verified (`https://ai-traffic-gravity-007.vercel.app` — 10/10 routes `200`, security headers, SVG CSP sandbox `width="471"`, SSRF `400`, fail-closed webhook `503`, CLI audit `92/100` Grade `A`)
- [x] Milestone 17 canonical URLs (`app/layout.tsx`, `app/bots/layout.tsx`, `app/docs/layout.tsx`, `lib/geo-dogfood.test.ts`; `56/56` tests — lifts homepage score to `100/100` once synced to Vercel)
- [x] Milestone 18 live `https://aitrafficgravity.com` verification (`PASS` — deterministic **`100/100`** Grade `A`, `143ms` TTFB, `499` SSR words, 10/10 checks passed incl. `canonical_tag: 8/8`, 14/14 routes `200`, security headers intact, SVG badge CSP sandbox `width="244"`, SSRF `400`, fail-closed webhook `503`, `DEPLOY.md` synced to `56` tests)
- [x] Milestone 19 live browser QA on `https://aitrafficgravity.com` (`PASS` locally after fix — all 7 `Plus Jakarta Sans`/`JetBrains Mono` weights loaded, 0 app console/page/network errors, Hero scanner rendered `100 / 100` (`90 ms` TTFB), SSRF `main [role="alert"]`, `Cmd+K` open+Escape, mobile drawer open, `Free · Past Due` badge formatting, clean `/api/badge/example.com` SVG; fixed real 2px `/policies` mobile overflow `392px -> 390px` in `app/policies/page.tsx` by adding `relative` around `sr-only` labels; `56/56` tests)
- [x] Milestone 20 console route metadata (`app/{dashboard,traffic,audit,policies,settings}/layout.tsx`, `lib/geo-dogfood.test.ts`, `DEPLOY.md` synced to `57` tests — `noindex, nofollow`, distinct titles, and route-specific canonicals)
- [x] Milestone 21 live post-sync verification on `https://aitrafficgravity.com` (`PASS` — `/policies` `390x844` `overflow: false` (`390/390`), 0 console/page/network errors, all 5 console routes emit `noindex, nofollow` + distinct titles + route-specific canonicals, `/` canonical intact with no `noindex`, live CLI audit **`100/100`** Grade `A` at `161ms` TTFB)
- [x] Milestone 22 live Supabase Postgres RLS migration & verification (`PASS` — `0001_init_rls.sql` applied; live SQL Editor confirmed `rowsecurity = true` on all 5 tables (`billing_webhook_events`, `domains`, `gravity_audits`, `org_members`, `organizations`) and `0` `anon`/`authenticated` policies on `billing_webhook_events`; `57/57` tests pass)
- [x] Milestone 24 Supabase RLS hardening (`PASS` live — `supabase/migrations/0002_harden_rls.sql` executed in live Supabase SQL Editor with `Success. No rows returned`; non-recursive `public.is_org_admin(UUID)` `SECURITY DEFINER` helper + `BEFORE UPDATE` trigger protecting all 7 billing columns on `public.organizations`; `58/58` tests passing)
- [x] Milestone 25 live Cloudflare D1/KV/R2 & Edge Worker rollout (`PASS` — KV `ai-traffic-gravity-kv`, D1 `ai-traffic-gravity-rollups` with `hourly_ai_traffic` table + `idx_hourly_domain_bucket` index, private R2 `ai-traffic-gravity-logs`, all 3 Production bindings `DB`/`KV`/`R2_LOGS` attached in Dashboard, and live Worker `https://ai-traffic-gravity-edge.sensuraj007.workers.dev` verified: `GET /health` → `HTTP/2 200`, unauth `POST /v1/ingest` → `HTTP/2 401`, unknown `atg_live_...` key lookup via live `KV` → `HTTP/2 401 {"error":"Ingest key not recognized."}`; `58/58` tests pass)
- [x] Milestone 26a persistent Supabase backing for Dodo webhooks & event parity (`lib/billing-persistence.ts`, `lib/billing-persistence.test.ts`, `app/api/webhooks/dodo/route.ts`, `.env.example`, `DEPLOY.md` — removed in-memory `liveOrgState`, atomic `webhook_id` PK claim with HTTP `409` / Postgres `23505` idempotency, out-of-order protection, best-effort rollback on PATCH failure, fail-closed `503` without `DODO_PAYMENTS_WEBHOOK_KEY`/`SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`, all 9 Dodo events synced in `DEPLOY.md`; `70/70` tests pass)
- [x] Milestone 27 real Dodo payload compatibility & future-proof Supabase secret keys (`lib/billing-state.ts`, `lib/billing-persistence.ts`, `lib/billing-persistence.test.ts`, `DEPLOY.md` — resolves nested `data.customer.customer_id` with top-level precedence, omits `Authorization: Bearer` for modern `sb_secret_...` keys while preserving Bearer auth for legacy JWTs, and records verified live Dodo → Vercel HMAC pass; `73/73` tests pass)
- [x] Milestone 28 live encrypted Postgres backup workflow & GitHub Actions secrets verification (`PASS` — private R2 bucket `ai-traffic-gravity-backups` (`Public Access: Disabled`) with scoped `Object Read & Write` Account API token, IPv4 `Session pooler` (`5432`, `?sslmode=require`) `SUPABASE_DB_URL`, all 6 GitHub repository secrets configured, workflow audit passed (`contents: read`, `umask 077`, `trap` cleanup, AES-256 GPG, `.sha256` sidecar, private R2 upload), manual `workflow_dispatch` run `#4` on `main` succeeded in `1m 9s`, and live R2 spot-check confirmed `postgres/20261230T143446Z.sql.gz.gpg` (`51.02 kB`) + `postgres/20261230T143446Z.sql.gz.gpg.sha256` (`113 B`); `73/73` tests pass, hygiene/secrets clean)
- [x] Milestone 30 live Dodo `inactive` root-cause fix (`lib/billing-state.ts`, `lib/billing-persistence.ts`, `lib/billing-state.test.ts`, `lib/billing-persistence.test.ts`, `.env.example`, `DEPLOY.md` — empirical `billing_webhook_events` rows caught `subscription.active` + `subscription.renewed` firing at the exact same timestamp, letting a stale `subscription.renewed` overwrite `active` back to `inactive`; fixed with optimistic CAS `PATCH` (`Prefer: return=representation`, retry up to 2x with rollback on exhaustion), `next_billing_date` fallback, real Dodo `service_periods` `{ subscription_id, ends_at }` matching while keeping empty/usage-only renewals protected, and optional validated `DODO_PRODUCT_PLAN_MAP`; `76/76` tests pass)
- [!] Live signed Dodo webhook `active` + duplicate replay test (`2 × Succeeded 200 OK` + live `dodo_customer_id`/`dodo_subscription_id` writes verified; blocked solely pending syncing Milestone 30 to Vercel and confirming live `plan` + `subscription_status = 'active'` + Replay `200 OK`)
- [!] Publish MIT packages to npm (blocked: npm registry auth not configured)
- [ ] Split into full Turborepo monorepo (`apps/web`, `apps/control-plane`, `apps/edge-worker`, `packages/*`)

## Next Action
Sync Milestone 30 to GitHub (`main`), optionally set `DODO_PRODUCT_PLAN_MAP` in Vercel, delete the temporary `checkout-smoke-test` Dodo API key (and rotate the old chat-exposed Supabase DB password if still active), enable GitHub 2FA before Feb 3, 2027, then run one fresh Dodo Test Mode subscription checkout + Replay to confirm live `subscription_status = 'active'` and close the billing loop.


