# AI Traffic Gravity (`aitrafficgravity.com`)

[![CI](https://github.com/surajse/Ai-traffic-gravity-007/actions/workflows/ci.yml/badge.svg)](https://github.com/surajse/Ai-traffic-gravity-007/actions/workflows/ci.yml)
[![Gravity Score](https://aitrafficgravity.com/api/badge/aitrafficgravity.com)](https://aitrafficgravity.com/audit/aitrafficgravity.com)
[![License: MIT / AGPL-3.0](https://img.shields.io/badge/license-MIT%20%2F%20AGPL--3.0-2563EB)](./LICENSE)

Open-source, white-minimalist **AI Traffic Control Plane** for verified AI crawler telemetry, deterministic `0–100` GEO auditing, edge policy routing (including HTTP 402), and cookie-less AI referral attribution.

> **Status note:** The control plane is live at `https://aitrafficgravity.com` (**57 consecutive green CI runs `#106`–`#162`**) with Supabase Postgres RLS (`0001_init_rls.sql` + `0002_harden_rls.sql`), full self-serve domain CRUD (`POST`/`GET`/`PATCH`/`DELETE /api/domains`, `rotate-key`) with Cloudflare KV key-hash sync/revocation, live Cloudflare D1 telemetry API/UI (`GET /api/telemetry`), shareable `/audit/[domain]` reports, encrypted daily R2 Postgres backups, and verified live Dodo Payments webhooks. Full setup and release steps are documented in [`DEPLOY.md`](./DEPLOY.md).

## What's Included

- **Landing Page, Live Scanner (`/`) & Shareable Reports (`/audit/[domain]`)** — SSRF-guarded deterministic `0–100` Gravity Score scanner with sample audit preview, 10-check breakdown, generated `llms.txt` / `robots.txt` / JSON-LD artifacts, and `noindex` shareable reports with embeddable badge copy controls.
- **5-Screen Control Plane** — Overview (`/dashboard` with live Cloudflare D1 `LiveTelemetryPanel`), Live AI Traffic (`/traffic` with live Cloudflare D1 `LiveTelemetryPanel`), Gravity Auditor (`/audit`), Edge Policies (`/policies` with round-trip `PolicySyncPanel` `GET`/`PATCH` sync & policy-accurate `robots.txt` export), and Settings & Billing (`/settings` with live boolean-only `IntegrationReadinessCard` backed by `GET /api/health`, read-only live billing summary, and `DomainProvisioningPanel` supporting `POST`/`GET`/`PATCH`/`DELETE`, one-time `atg_live_` reveal, `rotate-key`, and KV revocation status), shared memory-only `WorkspaceSessionBar` (`GET /api/orgs`), global `ConsoleShell` live `past_due` grace-period banner & sidebar `Live` plan indicator, plus `Cmd+K` command palette and slide-over inspection drawer.
- **Verified AI Bot Reference (`/bots` & `/bots/[slug]`)** — Searchable directory and 16 static/SSR crawler profile pages with `TechArticle` JSON-LD, verification methods, policy matrices, and copy-paste `robots.txt` snippets.
- **GEO/SEO Dogfooding** — `/llms.txt`, `/llms-full.txt`, `/docs.md`, `/robots.txt`, `/sitemap.xml`, `/.well-known/security.txt`, and XML-escaped cached SVG badges (`/api/badge/[domain]`).
- **MIT Developer Packages (`packages/`)**
  - `packages/edge-sdk` — Fail-open, zero-cookie edge middleware (`waitUntil()`, `<= 1500ms` timeout abort, `<= 100` batch cap) and cookie-less AI referral beacon.
  - `packages/mcp-server` — JSON-RPC 2.0 MCP tool handler (`audit_site_gravity`, `lookup_ai_bot`, `generate_robots_policy`) with SSRF protection and `stdio` bin (`gravity-mcp`).
  - `packages/cli` — Standalone CLI runner (`bots`, `bot <slug>`, `robots <preset>`, `audit <url> [--json]`).
- **Production Infrastructure**
  - `supabase/migrations/0001_init_rls.sql` & `0002_harden_rls.sql` — Multi-tenant Postgres schema with mandatory Row-Level Security (RLS) on all 5 tenant/billing tables and trigger-protected billing columns.
  - `infra/d1/schema.sql` — Cloudflare D1 indexed hourly rollup DDL (`hourly_ai_traffic`) protecting the 100k writes/day free-tier cap.
  - `infra/edge-worker/worker.ts` — Zero-dependency Cloudflare Worker for `POST /v1/ingest` (SHA-256 `X-Gravity-Key` KV lookup, R2 raw NDJSON archival, D1 rollup upsert via `waitUntil()`) and `GET /health`.
  - `.github/workflows/` — CI gate (`ci.yml`) and daily AES-256 GPG-encrypted `pg_dump` to private R2 (`backup-postgres.yml`).

## AI Usage Boundary

- The `0–100` **Gravity Score** is **100% deterministic** from parsed HTTP, HTML, `robots.txt`, `/llms.txt`, and JSON-LD signals.
- Server-side `gemini-helium` (`POST /api/generate-fixes`) is reserved strictly for semantic draft enrichment (`llms.txt` / JSON-LD suggestions), wrapped in a bounded 20s timeout (`504`) and strict Zod + JSON-LD validation (`502`).

## Local Quickstart

```bash
npm install
cp .env.example .env.local
# Add GEMINI_API_KEY and DODO_PAYMENTS_WEBHOOK_KEY to enable live AI enrichment and signed webhooks
npm run dev
```

Open `http://localhost:3000`.

## Verification Commands

```bash
# Typecheck, lint (0 warnings), and run all 129 deterministic/RLS/billing/orgs/domain/KV/D1/health/SDK/MCP/CLI/packaging tests
npm run build:packages && npm run typecheck && npm run lint -- --max-warnings 0 && npm test

# Build standalone MIT ESM bundles (dist/*.js + dist/*.d.ts) and smoke-test on plain Node.js >=20
npm run build:packages
node packages/cli/dist/index.js --help
node packages/mcp-server/dist/stdio.js

# Production Next.js build
npm run build
```

## Architecture Map

```text
app/                  # Next.js 15 App Router pages, API routes, GEO/SEO routes
components/           # Minimalist UI shell, charts, command palette, audit scorecard
lib/                  # Pure deterministic auditor, SSRF guard, bot registry, billing statechart
packages/
  edge-sdk/           # MIT: fail-open Edge SDK & zero-cookie referral beacon
  mcp-server/         # MIT: JSON-RPC 2.0 MCP server handler & stdio bin
  cli/                # MIT: CLI runner (gravity bots|bot|robots|audit)
scripts/
  build-packages.mjs  # Zero-dependency TypeScript API builder for standalone MIT dist/ bundles
infra/
  d1/                 # Cloudflare D1 hourly rollup schema
  edge-worker/        # Cloudflare Worker + Wrangler config template
supabase/migrations/  # Postgres schema + hardened multi-tenant RLS policies
.github/workflows/    # CI gate & daily encrypted Postgres backup workflow
```

## Deployment

See [`DEPLOY.md`](./DEPLOY.md) for the exact step-by-step runbook covering GitHub Actions secrets, Supabase RLS migration, Cloudflare KV/D1/R2 provisioning, Edge Worker deployment, and Dodo Payments `$1` live webhook verification.

## Licensing & Security

- **Client/Dev Packages (`packages/edge-sdk`, `packages/mcp-server`, `packages/cli`):** MIT License (see each package's `LICENSE` file).
- **Control Plane & Edge Ingestion Worker:** AGPL-3.0 Licensed.
- **Trademarks:** See [`TRADEMARK.md`](./TRADEMARK.md).
- **Security Reporting:** See [`SECURITY.md`](./SECURITY.md).
