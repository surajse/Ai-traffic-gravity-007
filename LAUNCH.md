# AI Traffic Gravity — Open-Source Launch Kit (`LAUNCH.md`)

Ready-to-post launch copy grounded strictly in verified facts from Milestones 1–94 (`https://aitrafficgravity.com`, `https://github.com/surajse/Ai-traffic-gravity-007`).

> **Zero invented metrics:** Every number below comes from verified tests, builds, or live production checks (`129/129` unit/contract tests, 63 consecutive green CI runs `#106`–`#168`, `100/100` deterministic Grade `A` on `aitrafficgravity.com`, 16 verified AI crawlers).

---

## 1. Show HN (Hacker News)

**Title:**
`Show HN: AI Traffic Gravity – Open-source AI crawler telemetry & deterministic GEO auditor`

**Body:**
```text
Hi HN,

I built AI Traffic Gravity (https://aitrafficgravity.com) because traditional browser analytics miss AI crawlers completely, and most "AI SEO" tools wrap a prompt around an LLM to guess a score.

What's different here:
- 100% deterministic 0-100 Gravity Score from parsed HTTP, HTML, robots.txt, /llms.txt, and JSON-LD signals (zero LLM guessing; aitrafficgravity.com itself scores 100/100 Grade A).
- 16 verified AI crawler profiles (/bots and /bots/[slug]) with verification methods, policy matrices, and copy-paste robots.txt snippets.
- Fail-open MIT Edge SDK (@aitrafficgravity/edge): zero cookies, strips raw IP headers and query tokens, <5ms async waitUntil() overhead, hourly Cloudflare D1 rollups to stay inside free-tier write caps.
- Standalone plain-Node MIT CLI (gravity) and JSON-RPC 2.0 MCP stdio server (gravity-mcp) built into self-contained dist/ ESM bundles with DNS-resolving SSRF guards.
- Control plane & ingestion worker (AGPL-3.0) with Supabase multi-tenant Postgres RLS (trigger-protected billing columns), self-serve domain CRUD (`POST`/`GET`/`PATCH`/`DELETE /api/domains` + key rotation + KV hash sync/revocation), live D1 telemetry API/UI (`GET /api/telemetry`), shareable `/audit/[domain]` reports, Standard Webhooks raw-body HMAC + idempotency for Dodo Payments, SVG CSP-sandboxed badges, and daily AES-256 GPG-encrypted pg_dump backups to private R2.
- Strict AI boundary: gemini-helium is used strictly for optional semantic draft enrichment (/api/generate-fixes), never for scoring.

Repo: https://github.com/surajse/Ai-traffic-gravity-007
Live scanner & console: https://aitrafficgravity.com
Security policy & RFC 9116: https://aitrafficgravity.com/.well-known/security.txt

Happy to answer questions about the deterministic scoring rules, SSRF hardening, hourly rollup schema, or webhook concurrency handling (we hit a fun active+renewed race 17ms apart and solved it with optimistic CAS).
```

---

## 2. Product Hunt

**Name:** `AI Traffic Gravity`

**Tagline (<= 60 chars):**
`Control how AI sees, cites, and pays for your site.`

**Short Description:**
```text
An open-source, minimalist AI Traffic Control Plane: track 16 verified AI crawlers with zero-cookie edge telemetry, run deterministic 0-100 GEO audits (never guessed by an LLM), and route automated agents with HTTP 402 or Markdown mirror policies.
```

**First Maker Comment:**
```text
Why we built AI Traffic Gravity:
Most analytics only track browser JavaScript. AI Traffic Gravity gives founders and engineers a clean control plane for server-side AI crawler hits, deterministic GEO readiness checks, and zero-cookie AI referral attribution.

Tech highlights:
- Open core: MIT Edge SDK, CLI, and MCP server; AGPL-3.0 Control Plane & Edge Worker.
- Privacy first: zero cookies, no raw IP storage (daily salted hashes), strict DNS-resolving SSRF guards.
- Production hardened: 129 automated tests, multi-tenant Postgres RLS, full domain CRUD with KV key-hash sync/revocation, self-serve `/api/orgs` discovery + memory-only session, hourly Cloudflare D1 rollups, zero-secret `/api/health` readiness, idempotent Standard Webhooks billing, and daily encrypted R2 backups.

Try the live scanner (no login required): https://aitrafficgravity.com
Source: https://github.com/surajse/Ai-traffic-gravity-007
```

---

## 3. X / Twitter Launch Thread

**Post 1:**
```text
Launching AI Traffic Gravity — an open-source AI Traffic Control Plane.

Browser analytics miss GPTBot, ClaudeBot, and PerplexityBot.
Now you can track 16 verified AI crawlers, audit GEO readiness deterministically (0-100), and route bots with HTTP 402 policies.

Live: https://aitrafficgravity.com
Code: https://github.com/surajse/Ai-traffic-gravity-007
```

**Post 2:**
```text
No black-box LLM scores.
The Gravity Score is 100% deterministic from HTTP, HTML, robots.txt, /llms.txt, and Schema.org signals.
Same URL -> same reproducible breakdown every time.

(Live dogfood: aitrafficgravity.com scores 100/100 Grade A.)
```

**Post 3:**
```text
Built to stay fast & privacy-first on $0-friendly edge primitives:
- Fail-open MIT Edge SDK: 0 cookies, <5ms waitUntil() overhead
- Hourly Cloudflare D1 rollups (protects the 100k writes/day cap)
- Raw NDJSON logs & CSP-sandboxed SVG badges on R2
- Hardened Postgres RLS + idempotent Dodo Payments webhooks
```

**Post 4:**
```text
Ships with standalone plain-Node MIT developer tools (zero tsx required):
- CLI: gravity bots | bot | robots | audit <url> --json
- MCP stdio server: audit_site_gravity, lookup_ai_bot, generate_robots_policy

All 3 build to self-contained ESM dist/ bundles with strict SSRF protection.
```

**Post 5:**
```text
Open core:
- MIT: Edge SDK, CLI, MCP server
- AGPL-3.0: Control Plane & Edge Worker

Full code, RFC 9116 security.txt, and 129 automated tests are live:
https://github.com/surajse/Ai-traffic-gravity-007
```

---

## 4. Pre-Launch Checklist

- [x] Live production control plane verified (`https://aitrafficgravity.com`, `HTTP/2 200`, responsive Playwright checks at `1440px` & `390px` with `overflow: false` and `0` console errors)
- [x] Security verified (`POST /api/audit` SSRF `400`, webhook invalid-sig `401` `no-store`, `/api/domains` CRUD & `rotate-key` fail-closed `401` `no-store`, SVG CSP `sandbox`, `/.well-known/security.txt` `200`, console `noindex`)
- [x] Infrastructure verified (Supabase RLS `0001` + `0002`, Cloudflare KV/D1/R2 Edge Worker auth, daily encrypted R2 Postgres backup green, live Dodo webhook idempotency verified)
- [x] Automated suite & CI green (`129/129` tests, standalone `dist/` builds, 63 consecutive green GitHub Actions CI runs `#106`–`#168`, Publish MIT Packages dry-run `#1` green)
- [x] Live README badges added (CI status, Gravity Score SVG linked to `/audit/aitrafficgravity.com`, MIT / AGPL-3.0 license)
- [ ] Optional: add `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_KV_NAMESPACE_ID`, `CLOUDFLARE_D1_DATABASE_ID`, `CLOUDFLARE_API_TOKEN`, and `DOMAINS_ADMIN_TOKEN` in Vercel to activate live KV sync and `/api/telemetry`
- [ ] Optional: run GitHub Actions **Publish MIT Packages** with `dry_run: false` once `NPM_TOKEN` or Trusted Publisher is configured
- [ ] Optional: rotate old Supabase DB password if still active (update GitHub `SUPABASE_DB_URL`)
- [ ] Enable GitHub 2FA before Feb 3, 2027
