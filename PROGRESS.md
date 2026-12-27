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
- [!] Apply migrations to live Cloudflare D1/R2/KV + Supabase Postgres (blocked: live credentials not provisioned)
- [!] Configure live `DODO_PAYMENTS_WEBHOOK_KEY` and execute $1 live test charge (blocked: secret not set)
- [ ] Split into full Turborepo monorepo (`apps/web`, `apps/control-plane`, `apps/edge-worker`, `packages/*`)

## Next Action
Provision live Supabase + Cloudflare D1/R2/KV credentials, apply `supabase/migrations/0001_init_rls.sql` and `infra/d1/schema.sql`, set `DODO_PAYMENTS_WEBHOOK_KEY`, and deploy `infra/edge-worker/worker.ts`.

