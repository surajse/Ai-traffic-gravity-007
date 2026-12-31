# Security Policy

## Reporting a Vulnerability

Please report suspected vulnerabilities privately to **`security@aitrafficgravity.com`**. Do **not** open public GitHub issues or pull requests for unpatched security bugs.

Include:
- Affected component, endpoint, or package (`aitrafficgravity.com`, `@aitrafficgravity/*`, Cloudflare Edge Worker, Supabase migrations, or GitHub Actions workflows).
- Clear reproduction steps or a minimal proof-of-concept (never include real user data, tokens, or payment details).
- Estimated impact and any suggested remediation.

We aim to acknowledge reports within 48 hours and share a remediation status update within 5 business days.

## Scope

- Production Control Plane & API routes (`https://aitrafficgravity.com`, `app/api/*`)
- Cloudflare Edge Worker (`infra/edge-worker/worker.ts`) and D1 rollup schema (`infra/d1/schema.sql`)
- Supabase multi-tenant Postgres RLS migrations (`supabase/migrations/*`)
- MIT-licensed packages (`@aitrafficgravity/edge`, `@aitrafficgravity/mcp-server`, `@aitrafficgravity/cli`)

### Out of Scope

- Denial-of-service / volumetric flooding against production endpoints or third-party hosts
- Social engineering, phishing, or attacks requiring physical access to a user's device
- Automated scanner noise without a demonstrated security impact

## Supported Versions

Security fixes are applied to the latest `main` branch and the current `0.x` releases of `@aitrafficgravity/edge`, `@aitrafficgravity/mcp-server`, and `@aitrafficgravity/cli`.

## Verified Security Controls

- **SSRF Guard:** `lib/ssrf-guard.ts` resolves DNS and blocks loopback, link-local, metadata, and private IP ranges (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`, `fc00::/7`) across `/api/audit`, `/api/generate-fixes`, CLI, and MCP server tools.
- **Webhook Verification & Idempotency:** `POST /api/webhooks/dodo` verifies raw-body Standard Webhooks HMAC signatures with a `±300s` replay window (`lib/webhook-verify.ts`), fails closed with `503` when secrets are missing, returns `Cache-Control: no-store`, and enforces atomic `webhook_id` idempotency plus CAS concurrency checks in Postgres.
- **Multi-Tenant Postgres RLS:** Row-Level Security is enabled on all 5 tables (`organizations`, `org_members`, `domains`, `gravity_audits`, `billing_webhook_events`), with a non-recursive `public.is_org_admin(UUID)` helper and a `BEFORE UPDATE` trigger protecting all 7 billing columns (`supabase/migrations/0002_harden_rls.sql`).
- **Zero-Cookie / Hashed-IP Telemetry:** `@aitrafficgravity/edge` and the referral beacon set zero cookies, strip `Cookie`/raw IP headers and query tokens, run fail-open inside `waitUntil()`, and store only daily-salted IP hashes.
- **Hashed API Keys:** Ingest keys use the `atg_live_` prefix, are shown once at creation, and are stored/looked up strictly by SHA-256 hex digest (`keyhash:<sha256>`).
- **SVG CSP Sandbox:** Dynamic badges (`GET /api/badge/[domain]`) serve `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox`.
- **Safe Defaults & Headers:** All mutating API routes enforce `Cache-Control: no-store`, `poweredByHeader: false`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and strict `Permissions-Policy`. Private console routes emit `noindex, nofollow`.
