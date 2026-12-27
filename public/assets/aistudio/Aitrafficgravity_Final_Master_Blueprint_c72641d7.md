# AI Traffic Gravity (`aitrafficgravity.com`)
## Final Master Engineering, Product & Build Blueprint (Google Antigravity 2.0 + Gemini Helium + Lauren Tan Prompt Engineering)

**Product:** AI Traffic Gravity — Open-Source AI Traffic Control Plane  
**Domain & Origin:** `aitrafficgravity.com` (Hostinger Business Plan + $0 Cloudflare/Supabase Edge Stack)  
**AI Build Engine:** Google Antigravity 2.0 (Desktop, CLI, Mobile Remote Control, JSON Hooks, `/browser`, Parallel Subagents) + `gemini-helium`  
**Billing & Tax Engine:** Dodo Payments (Merchant of Record — 220+ Countries, 190+ Tax Jurisdictions)  
**Licensing Model:** Split Open-Core (MIT for SDK/CLI/MCP + AGPL-3.0 for Core Control Plane + Proprietary Commercial License for `ee/`)  
**Date:** December 2026  

---

## 1. Executive Overview & $1B Product Vision

Web traffic has permanently bifurcated into **Human Browsers** and **AI Agents / LLM Crawlers** (`OAI-SearchBot`, `GPTBot`, `ClaudeBot`, `PerplexityBot`, `Google-Extended`). In 2026, enterprise AI visibility leader **Profound** reached a **$1B valuation** ($155M raised, enterprise-only), **Adobe acquired Semrush for $1.9B**, **Peec AI** crossed **$4M+ ARR in ten months**, and **Cloudflare Pay-Per-Crawl** serves **over 1 billion HTTP 402 responses daily** across 1M+ customers. Yet out of 915 open-source GEO repositories on GitHub, the ecosystem remains fragmented into single-purpose scripts with no unified developer standard.

**AI Traffic Gravity (`aitrafficgravity.com`)** claims that open-core category as the **Open-Source AI Traffic Control Plane**:
1. **Observe (Edge Telemetry):** Real-time logging of every AI crawler hit and every human referral arriving from AI answer engines—with zero cookies, zero PII, and `<5ms` fail-open SDK overhead.
2. **Optimize (Gravity Engine):** Deterministic `0–100` Gravity Score audits generating `llms.txt`, JSON-LD entity schema, and automated GitHub fix PRs.
3. **Control & Monetize (Edge Policy Router):** Per-bot rules at the Cloudflare edge—**Allow**, **Serve Clean Markdown Mirror**, **Rate-Limit**, or **Enforce HTTP 402 Pay-Per-Crawl / TollBit settlement**.
4. **Attribute (Closed-Loop Revenue):** Connect AI bot crawls -> LLM citations -> human AI-referral visits -> real SaaS signups and checkout revenue.

---

## 2. Full Tech Stack Architecture Blueprint ($0 Startup Stack + Antigravity 2.0 + Gemini Helium)

### 2.1 Complete Verified Stack Matrix

| Layer | Technology / Service | Verified 2026 Specs & Free Limits | Why Chosen |
| :--- | :--- | :--- | :--- |
| **AI Build & Orchestration** | **Google Antigravity 2.0** (Desktop, CLI, IDE Extensions, Mobile) | **$0/mo Free Tier** (parallel background agents, subagents, `/browser`, JSON Hooks, Remote Control, scheduled tasks) | Agent-first command center for parallel feature branches, automated verification hooks, and browser testing. |
| **Core LLM & Citation AI** | **Gemini Helium (`gemini-helium`)** via Gemini API | **1,048,576 unified token context**; **Free Tier ($0)**; Paid: `$1.50/1M` input, `$7.50/1M` output, `$0.075/1M` implicit cache; **5,000 free Google Search grounding requests/mo** + Batch API | Massive 1M context holds entire repos/sitemaps; native Google Search grounding powers low-cost citation intelligence. |
| **Marketing Site & Docs** | **Astro** + Tailwind CSS + React Islands on **Hostinger Business** + **Cloudflare CDN** | Hostinger Business: 2 vCPU, 3 GB RAM, 50 GB SSD, Unlimited bandwidth; Cloudflare CDN absorbs viral spikes at edge | Static/SSR HTML hits `99–100` Lighthouse, `0` CLS, and keeps Hostinger NPROC (`120`) well within safe bounds. |
| **SaaS Control Plane UI** | **Next.js (App Router)** + Tailwind + `shadcn/ui` + TanStack Query + Recharts | Hosted on Cloudflare Pages / Vercel Free (`app.aitrafficgravity.com`) | Crisp white-minimalist dashboard with `<100ms` optimistic UI transitions and `Cmd+K` navigation. |
| **Edge Telemetry & Policy** | **Cloudflare Workers** + **Workers KV** (`edge.aitrafficgravity.com`) | Free: **100k reqs/day**, 10ms CPU/req; KV: 100k reads/day, 1 GB ($5/mo unlocks 10M reqs/mo) | 300+ global edge PoPs, zero cold starts, `<5ms` non-blocking ingestion & policy enforcement. |
| **Analytics Rollups DB** | **Cloudflare D1** + **Drizzle ORM** | Free: **5M rows read/day**, **100k rows written/day**, 5 GB total (500 MB/DB, up to 10 DBs) | Hourly pre-aggregated rollups keep writes 50x–100x below cap; Drizzle has zero cold-start bloat. |
| **Raw Logs & Badges** | **Cloudflare R2** | Free: **10 GB-mo storage**, 1M Class A ops, 10M Class B ops, **Free Egress** | Stores raw batched NDJSON crawl logs, Agent Markdown mirrors, and cached SVG Gravity badges at $0 egress. |
| **Relational DB & Auth** | **Supabase** (Postgres + Auth + RLS) | Free: 2 active projects, **500 MB DB**, **50,000 MAUs**, GitHub/Google OAuth, 5 GB egress | Multi-tenant orgs, domains, billing state, audits, and Postgres Row-Level Security (RLS). |
| **Billing, Tax & Licenses** | **Dodo Payments** (Merchant of Record) | **$0 fixed fee**; 4%+40¢ US, +1.5% intl, +0.5% subs, 4%+15¢ India INR/UPI; Standard Webhooks, License Keys, Usage Billing | Handles 220+ countries and 190+ tax jurisdictions automatically with zero international tax admin. |
| **CI/CD & Scheduled Jobs** | **GitHub Actions** (Public Repo) | **Unlimited free standard runners on public repos** | Runs `tsc`, `eslint --max-warnings 0`, `vitest`, Playwright, Supabase keep-alive, and scheduled audits. |

### 2.2 End-to-End System Architecture (Mermaid)

```mermaid
flowchart TB
    subgraph DevLoop["Build & Verification Plane (Google Antigravity 2.0)"]
        AG["Antigravity 2.0 Desktop + CLI + Mobile Remote"]
        SUB["Parallel Subagents (Feature Branches)"]
        HOOK["JSON Hooks (tsc + eslint + vitest Gate)"]
        BROWSE["/browser Empirical UI Verifier"]
        AG --> SUB --> HOOK --> BROWSE
    end

    subgraph Customer["Customer Website / SaaS"]
        SDK["@aitrafficgravity/edge (MIT, <5ms Fail-Open)"]
        BEACON["Cookie-less AI Referral Beacon (<1.5KB)"]
    end

    subgraph WebLayer["Marketing & Docs (Hostinger Business + Cloudflare CDN)"]
        ASTRO["aitrafficgravity.com (Astro Static + /llms.txt + /bots)"]
    end

    subgraph EdgeLayer["Edge Plane (Cloudflare Free: edge.aitrafficgravity.com)"]
        WORKER["Ingestion, Scanner & HTTP 402 Router Worker"]
        KV["Workers KV (Policies, Bot Registry, Audit Cache)"]
        D1["Cloudflare D1 (Indexed Hourly Rollups)"]
        R2["Cloudflare R2 (Raw NDJSON Logs, Markdown, SVG Badges)"]
    end

    subgraph CloudLayer["SaaS Control Plane (app.aitrafficgravity.com)"]
        UI["White-Minimalist Dashboard (Next.js + shadcn/ui)"]
        AUTH["Supabase Auth (GitHub / Google OAuth)"]
        PG["Supabase Postgres (Orgs, Domains, RLS, Audits)"]
        HELIUM["Gemini Helium API (GEO Fixes + Search Grounding)"]
        DODO["Dodo Payments MoR (Checkout, Standard Webhooks, License Keys)"]
    end

    subgraph GitHubCI["GitHub Public Repo & Automation"]
        CI["GitHub Actions (CI Tests + Keep-Alive + Monthly Index)"]
    end

    SDK -->|"Async waitUntil"| WORKER
    BEACON -->|"AI Referrer Hit"| WORKER
    ASTRO -->|"Public Scan"| WORKER
    WORKER <--> KV
    WORKER -->|"Batched Rollups"| D1
    WORKER -->|"Raw Logs & Mirrors"| R2
    WORKER <--> HELIUM
    UI <--> AUTH
    UI <--> PG
    UI <-->|"Read Rollups"| D1
    DODO -->|"Verified Standard Webhooks"| PG
    CI -->|"Deploy & Verify"| EdgeLayer
    CI -->|"Deploy"| WebLayer
```

---

## 3. Website & App Design Specification (White, Cool, Premium & Minimalistic)

### 3.1 Semantic White-First Design System
* **Surfaces:** Canvas `#FAFAFB` | Elevated Cards `#FFFFFF` | Code & Pill Surfaces `#F4F5F7` | Hairline Borders `1px solid #E5E7EB` (Hover `#D1D5DB`).
* **Typography:** `Geist Sans` / `Inter` (UI & Headings, tight `-0.03em` tracking on Hero H1) + `JetBrains Mono` / `Geist Mono` (`tabular-nums` for all scores, URLs, bot names, and latencies).
* **Color Discipline:** 90% crisp monochrome (`#FFFFFF`, `#FAFAFB`, `#0F172A`, `#475569`, `#94A3B8`), 1 signature accent **Electric Cobalt (`#2563EB`)**, plus strict semantic status pills: Emerald (`#059669` on `#ECFDF5`) for `PASS`/`2xx`, Amber (`#D97706` on `#FFFBEB`) for `402`/warnings, Crimson (`#DC2626` on `#FEF2F2`) for `4xx`/`5xx`/`FAIL`.
* **Spacing & Elevation:** Strict `8px` spacing grid (`8, 16, 24, 32, 48, 64px`), `6px` inputs/buttons, `12px` cards, ultra-soft elevation `0 1px 2px rgba(15,23,42,0.04)`. Zero heavy drop shadows, zero stock photos, zero noisy WebGL blobs.

### 3.2 Landing Page Architecture (`aitrafficgravity.com`)
1. **Glass White Navbar (`64px`):** Minimal gravity-ring logo | `Features`, `Open Source`, `Pricing`, `Docs`, `Bots` | `GitHub ★` live badge, `Log in`, solid `#0F172A` `Start Free` button.
2. **Editorial Hero + Interactive Scanner:** Subtle fade-out dot grid over `#FFFFFF`, concise headline (*"Control How AI Sees, Cites, and Pays for Your Site"*), and a pure-white pill URL input (`https://yourdomain.com` + Cobalt `Scan AI Gravity` button) returning a real 0–100 Gravity Score in `<8s` with a 1-click Shareable Scorecard PNG.
3. **4-Card Bento Showcase:** Interactive previews of (1) Live AI Bot Radar, (2) Auto-GEO `llms.txt` & JSON-LD Diff, (3) Edge HTTP 402 Policy Matrix, (4) AI Referral-to-Revenue Funnel.
4. **Open-Source vs. Cloud Table + Transparent 4-Tier Pricing:** Free Forever (`$0`), Starter (`$29/mo`), Growth (`$99/mo`, highlighted Cobalt top border), Agency (`$299/mo`), Enterprise (`Custom`).
5. **High-Authority SEO/GEO Subfolders:** `/docs` (with `.md` mirror per page), `/bots/[slug]` (40+ AI crawler profiles), `/tools/*` (free `llms.txt` & `robots.txt` tools), `/index` (Monthly State of AI Crawlers), `/compare/*`.

### 3.3 SaaS Control Plane Screens (`app.aitrafficgravity.com`)
* **Layout:** Slim `240px` left sidebar (`#FAFAFB`, `1px` right border `#E5E7EB`) with `Cmd+K` Domain Switcher, 5 core nav tabs, and live monthly usage bar.
* **Screen 1 — Overview (`/dashboard`):** 4 KPI cards (*Gravity Score*, *AI Crawler Hits 7d*, *Human AI Referrals 7d*, *Bot Error Rate*) + Dual-axis area/bar chart (stacked bot crawls vs. Cobalt human referral line) + *"Top 3 Fixes Ranked by Impact"* action queue + `Founder View` / `Engineer View` toggle.
* **Screen 2 — Live AI Traffic (`/traffic`):** High-density filterable table (`Engine`, `Verified Status`, `Path`, `HTTP Code`, `Latency`, `Hits`) with right-hand slide-over inspection drawer.
* **Screen 3 — Gravity Auditor & Auto-Fixer (`/audit`):** 10-check deterministic `PASS`/`FAIL`/`BLOCKED` list with live side-by-side preview and 1-click Copy/Download/GitHub PR buttons for `llms.txt`, `robots.txt`, and JSON-LD.
* **Screen 4 — Edge Policies & HTTP 402 (`/policies`):** 3 safe 1-click presets (*Maximum AI Visibility*, *Allow Search / Block Training*, *Monetize Scrapers via HTTP 402*) + per-bot custom dropdown overrides.
* **Screen 5 — SDK Install, API Keys & Billing (`/settings`):** Framework tabs (`Next.js`, `Cloudflare`, `Astro`, `Express`, `HTML`) with pre-filled `atg_live_...` key, live pulsing `"Listening for first event..."` indicator, and Dodo Payments billing/invoice portal.

---

## 4. Frontend Engineering Blueprint

### 4.1 Monorepo Frontend Structure
* **`apps/web` (Astro 5 + React Islands):** Zero client JS shipped on static marketing/docs/bot pages; React hydrates *only* the Hero Gravity Scanner and Pricing toggle. Auto-generates `/sitemap.xml`, `/llms.txt`, `/llms-full.txt`, and `/docs/*.md` at build time.
* **`apps/control-plane` (Next.js App Router + TypeScript Strict):**
  * **State & Data:** TanStack Query v5 (`staleTime: 60_000`) synced with Cloudflare KV 60s cached rollups + optimistic UI updates on policy toggles.
  * **Components:** `shadcn/ui` primitives customized strictly to the White-First tokens, `cmdk` for `Cmd+K` command palette, `sonner` for calm bottom-right toasts, `recharts` themed with `1.5px` strokes and dashed `#F3F4F6` horizontal gridlines only.
  * **Zero-Friction Empty States:** Before the first bot hits, display an interactive *"View Sample Telemetry"* toggle + a 1-click *"Send Test Bot Event"* button so users experience the dashboard immediately.
  * **Shareable Scorecard Engine:** Server/Edge OG image generator (`@vercel/og` or Satori on Cloudflare Workers) producing crisp `1200x630` white-card PNGs for `/audit/[domain]` social previews and SVG badges cached on R2.

---

## 5. Backend Engineering Blueprint

### 5.1 Supabase Postgres Schema with Mandatory Row-Level Security (RLS)

```sql
-- Core Organizations (Billing attaches to org, NEVER individual user)
CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free','starter','growth','agency','enterprise')),
  dodo_customer_id TEXT UNIQUE,
  dodo_subscription_id TEXT UNIQUE,
  subscription_status TEXT NOT NULL DEFAULT 'inactive',
  past_due_ends_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE org_members (
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','admin','member')),
  PRIMARY KEY (org_id, user_id)
);

CREATE TABLE domains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  hostname TEXT NOT NULL,
  ingest_key_hash TEXT UNIQUE NOT NULL, -- SHA-256 of atg_live_...
  verified_at TIMESTAMPTZ,
  latest_gravity_score INT CHECK (latest_gravity_score BETWEEN 0 AND 100),
  policy_json JSONB NOT NULL DEFAULT '{"preset":"observe","bots":{}}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(org_id, hostname)
);

CREATE TABLE gravity_audits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_id UUID REFERENCES domains(id) ON DELETE SET NULL,
  url TEXT NOT NULL,
  score INT NOT NULL CHECK (score BETWEEN 0 AND 100),
  checks_json JSONB NOT NULL,
  generated_llms_txt TEXT,
  generated_jsonld TEXT,
  is_public BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE billing_webhook_events (
  webhook_id TEXT PRIMARY KEY, -- Dodo Standard Webhooks idempotency key
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enforce strict Multi-Tenant Isolation via RLS
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE gravity_audits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "org_member_read_domains" ON domains
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM org_members
      WHERE org_members.org_id = domains.org_id
        AND org_members.user_id = auth.uid()
    )
  );
```

### 5.2 Cloudflare D1 Schema (Indexed Hourly Rollups — Protects 100k Writes/Day Cap)

```sql
CREATE TABLE hourly_ai_traffic (
  domain_id TEXT NOT NULL,
  hour_bucket TEXT NOT NULL,   -- UTC ISO-8601 truncated to hour: '2026-12-27T20:00:00Z'
  actor_type TEXT NOT NULL,    -- 'crawler' | 'human_referral'
  engine TEXT NOT NULL,        -- 'openai' | 'anthropic' | 'perplexity' | 'google_ai' | 'other'
  bot_verified INTEGER NOT NULL DEFAULT 0, -- 1 = verified IP/rDNS/Ed25519, 0 = UA-only
  path TEXT NOT NULL,
  status_class TEXT NOT NULL,  -- '2xx' | '3xx' | '4xx' | '5xx' | '402'
  hit_count INTEGER NOT NULL DEFAULT 0,
  total_latency_ms INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (domain_id, hour_bucket, actor_type, engine, bot_verified, path, status_class)
);

CREATE INDEX idx_hourly_domain_bucket ON hourly_ai_traffic(domain_id, hour_bucket DESC);
```

### 5.3 Core REST & Edge API Contracts
* **`POST /v1/ingest` (Cloudflare Worker):** Auth via `X-Gravity-Key` (validated against SHA-256 hash in KV). Accepts array of up to 100 events. Classifies bot, writes raw NDJSON batch to R2, upserts hourly rollup in D1 via `ON CONFLICT DO UPDATE`. Returns `202 Accepted` in `<10ms`.
* **`POST /v1/audit` (Cloudflare Worker):** Validates Cloudflare Turnstile token (public) or Supabase JWT (authenticated). Blocks SSRF private/loopback IPs (`127.0.0.0/8`, `10.0.0.0/8`, `169.254.0.0/16`, `::1`). Checks 15-min KV cache, runs deterministic 10-point auditor, optionally calls `gemini-helium` for enriched `llms.txt`/JSON-LD suggestions, returns scorecard JSON.
* **`GET /v1/domains/:id/telemetry?range=7d`:** Authenticated via Supabase JWT; checks 60s KV cache -> queries indexed D1 rollups -> returns time-series + top paths + error breakdown.
* **`POST /v1/webhooks/dodo`:** Verifies **Standard Webhooks** signature using `DODO_PAYMENTS_WEBHOOK_KEY` on raw body -> inserts `webhook-id` into `billing_webhook_events` (idempotency) -> updates `organizations.plan` and syncs entitlement limits to Cloudflare KV -> returns `200 OK` in `<200ms`.

### 5.4 Gemini Helium (`gemini-helium`) Integration Pattern
Use `gemini-helium` strictly where semantic intelligence adds value—never for guessing deterministic scores:
1. **Auto-GEO Artifact Synthesis:** Feed the raw scraped HTML + site metadata into `gemini-helium` (taking advantage of its **1M-token unified context** and **free tier / `$1.50` per 1M input** pricing) with strict JSON schema output to generate clean, zero-hallucination `llms.txt` and JSON-LD drafts.
2. **Grounded Citation Checking (Phase 2):** Use `gemini-helium` with **Google Search Grounding** (**5,000 free search requests/month**) and the **Batch API** to verify whether a customer's brand and URLs are cited for target buyer prompts at near-zero marginal cost.

---

## 6. Product Requirements Document (PRD)

### 6.1 Target Users & Core Jobs-to-be-Done
* **Indie / SaaS Founder:** *"Show me if ChatGPT/Perplexity/Claude can actually crawl my site, give me the exact `llms.txt`/schema fix in 2 minutes, and prove AI is sending me signups."*
* **Growth / Technical SEO Engineer:** *"Give me raw bot logs, MCP/API access, and automated CI checks without paying $399+/mo for a closed enterprise suite."*
* **Digital Publisher / Agency:** *"Give me white-label prospect audits to close retainers and let me charge training scrapers via HTTP 402 without blocking search citations."*

### 6.2 Functional Requirements & Acceptance Criteria

| Priority | Capability | Exact Requirement | Objective Verification Criteria |
| :--- | :--- | :--- | :--- |
| **P0** | **Instant Gravity Scanner** | 10-point deterministic audit (`robots.txt` AI rules, `llms.txt`, JSON-LD, SSR text ratio, canonicals, sitemap, TTFB, heading structure, meta clarity, prompt-injection safety). | Reproducible `0–100` score in `<8s`; 100% deterministic across repeated runs; blocks all SSRF private IPs. |
| **P0** | **Edge Telemetry SDK + Beacon** | MIT `@aitrafficgravity/edge` middleware (Next.js, Cloudflare, Astro, Express) + `<1.5KB` cookie-less AI referral beacon. | `<5ms` p95 overhead (`waitUntil` fail-open); captures verified bot engine, path, HTTP status, latency, and AI referrer. |
| **P0** | **White-Minimalist Dashboard** | 5-screen SaaS Control Plane with GitHub/Google OAuth, `Cmd+K` domain switcher, and live telemetry charts. | Cross-tenant RLS verified (User A sees 0 rows of User B); Lighthouse Accessibility & Performance `>=95`. |
| **P0** | **Dodo Payments MoR Billing** | Hosted Checkout + Standard Webhooks + Entitlement Sync (`Free`, `Starter $29`, `Growth $99`, `Agency $299`). | Idempotent `webhook-id` handling; access stays active during `past_due`, revokes cleanly on `on_hold`/`cancelled`. |
| **P0** | **CLI & MCP Server** | `npx aitrafficgravity audit <url>` (offline/zero-login) + `@aitrafficgravity/mcp` for Antigravity / Cursor / Claude Code. | Runs cleanly with Node 20+; returns structured JSON & Markdown reports. |
| **P1** | **GitHub Auto-GEO PR Bot** | GitHub App opening atomic PRs adding/updating `llms.txt`, `robots.txt`, and JSON-LD + `geo-check-action` CI gate. | Ignores bot's own commits (zero infinite loops); max 1 open PR per repo. |
| **P1** | **Multi-Engine Citation Tracker** | Scheduled prompt runner powered by `gemini-helium` Search Grounding + Batch API + BYOK support. | Tracks mention rate, exact cited URLs, and competitor share of voice without exceeding per-org credit caps. |
| **P2** | **Agent Markdown Proxy & HTTP 402** | Edge policy router serving clean Markdown mirrors to allowed bots and returning `HTTP 402 Payment Required` (Cloudflare PPC / TollBit) to monetized scrapers. | Enforces `Vary: Accept, User-Agent`, canonical headers, and Ed25519 bot signature checks. |

### 6.3 North Star Metrics
* **Acquisition:** Weekly Public Scans completed + GitHub Stars + npm weekly downloads of `@aitrafficgravity/edge`.
* **Activation:** % of signed-up orgs receiving their **first live AI bot or test event within 10 minutes**.
* **Revenue & Retention:** Net New MRR, Free-to-Paid conversion (`>=4%`), Net Revenue Retention (`NRR > 110%`), and Monthly Logo Churn (`<4%`).

---

## 7. Technical Requirements Document (TRD)

### 7.1 D1 Free-Tier Quota Engineering & Scale Math
* **Write Budget Protection (`100k writes/day` Free Cap):** Raw hits never write 1-row-per-hit to D1. The Edge Worker batches events per `(domain_id, hour_bucket, engine, path, status)` and performs a single SQL `UPSERT`. Even 1,000,000 raw bot hits/day across 200 domains compress into `<15,000` D1 row writes/day—staying safely inside the `$0` tier until MRR easily pays for the `$5/mo` Workers Paid upgrade (**50M D1 writes/mo + 25B reads/mo**).
* **Read Budget Protection (`5M reads/day` Free Cap):** Every dashboard read query MUST hit `idx_hourly_domain_bucket` (enforced via `EXPLAIN QUERY PLAN` check in Vitest) and cache responses in Workers KV for 60 seconds.
* **Retention & Compaction:** A daily Cloudflare Cron Trigger compacts hourly rollups older than 30 days into daily rollups and archives raw NDJSON batches in Cloudflare R2 (`10 GB` free, `$0` egress).

### 7.2 Security, Privacy & Reliability Controls
* **Zero PII / Cookie-less:** Never drop cookies or store raw visitor IP addresses. Hash `IP + User-Agent + daily_salt` in memory solely for short-window deduplication.
* **Hashed Secrets:** Store only SHA-256 hashes of `atg_live_...` ingest keys; verify Dodo webhooks strictly via `standardwebhooks` on raw request bytes.
* **Automated Backups ($0):** Daily GitHub Actions cron runs encrypted `pg_dump` of Supabase Postgres and uploads to a private Cloudflare R2 bucket.
* **GitOps CI/CD (`.github/workflows/ci.yml`):** Every PR runs `pnpm typecheck`, `pnpm lint --max-warnings 0`, `pnpm test` (Vitest unit + RLS isolation + Dodo webhook idempotency tests), and Playwright smoke tests. Merges to `main` atomically deploy `apps/edge-worker` to Cloudflare and `apps/web` to Hostinger Business.

---

## 8. Google Antigravity 2.0 + Gemini Helium + Lauren Tan Build System

Google **Antigravity 2.0** (Desktop App, CLI, IDE Extensions, Mobile Remote Control) combined with **`gemini-helium`** is a 10x match for **Lauren Tan's** empirical, verification-first engineering methodology.

### 8.1 Minimal Root `AGENTS.md` (Lauren Tan `/no-prose` Standard)
Keep permanent prose minimal (`<25` lines) so `gemini-helium` stays razor-sharp; encode every recurring rule into ESLint, TypeScript, and Antigravity JSON Hooks:

```markdown
# AI Traffic Gravity — Agent Rules

- Be empirical: run `pnpm typecheck && pnpm lint && pnpm test` and inspect real output before claiming success.
- Return `PASS`, `FAIL`, or `BLOCKED` with evidence. Missing env vars, test keys, or fixtures are `BLOCKED`, never `PASS`.
- Never write minimal band-aid patches or silence errors (`@ts-ignore`, `eslint-disable`); fix root causes cleanly.
- Keep features strictly isolated in `packages/*` and `apps/*` with zero circular dependencies.
- All Dodo Payments webhooks, D1 rollups, and Supabase RLS policies must have automated regression tests.
```

### 8.2 Antigravity 2.0 JSON Hook (Automating Lauren Tan's Verification Gate)
Configure an Antigravity 2.0 JSON hook so no agent turn can finalize edits without deterministic checks passing:

```json
{
  "hooks": {
    "post_edit": [
      {
        "name": "deterministic-type-lint-test",
        "command": "pnpm typecheck && pnpm lint --max-warnings 0 && pnpm test --run",
        "on_failure": "block_and_report_stderr"
      }
    ]
  }
}
```

### 8.3 Parallel Agent Workflow in Antigravity 2.0 + Mobile Remote Control
1. **Week 1 (Single Agent Trust Curve):** Run 1 synchronous Antigravity 2.0 agent with `gemini-helium` to establish the monorepo, CI, and test harness. Verify the first UI visually using Antigravity's explicit **`/browser`** command against `localhost`.
2. **Week 2+ (Parallel Background Subagents):** Spawn 3–4 isolated Antigravity subagents simultaneously on separate Git branches:
   * *Subagent A:* `apps/web` (White-minimalist Astro landing page + `/bots/*` directory).
   * *Subagent B:* `apps/edge-worker` (Cloudflare Worker ingestion + D1 hourly rollups + SSRF-safe auditor).
   * *Subagent C:* `apps/control-plane` (Next.js white-minimalist dashboard + Supabase RLS).
   * *Subagent D:* `packages/cli` + `packages/mcp-server` (MIT CLI & MCP wrapper).
3. **Review & Merge Anywhere:** Use **Antigravity Mobile Remote Control** to inspect diffs, approve tool calls, and trigger `/browser` verification runs on feature branches before merging CI-green PRs to `main`.

### 8.4 The 7 Copy-Paste Lauren Tan Prompts for Antigravity 2.0 + `gemini-helium`

1. **Prompt 1 — Day-1 Architecture Alignment (Goal Restatement):**
   > *"Hold off on writing code. Read `AGENTS.md` and this blueprint. Restate in your own words the split across Hostinger Business (`apps/web`), Cloudflare Workers/D1/R2 (`apps/edge-worker`), Supabase (`apps/control-plane`), Dodo Payments, and `gemini-helium`. Ask me one clarifying question at a time until we are aligned, then scaffold the `pnpm` monorepo with strict TypeScript, ESLint (`--max-warnings 0`), and Vitest passing on commit #1."*
2. **Prompt 2 — Deterministic Gravity Auditor (`packages/geo-auditor`):**
   > *"Build `packages/geo-auditor` implementing all 10 objective GEO checks. Include a strict SSRF private-IP blocklist and deterministic `0–100` scoring. Write unit tests covering both passing fixtures and deliberately broken fixtures (blank SPA, blocked `robots.txt`, private IP `169.254.169.254`). Prove empirically with `pnpm test`."*
3. **Prompt 3 — White-Minimalist UI + `/browser` Empirical Verification:**
   > *"`/browser` Build the white-minimalist `aitrafficgravity.com` landing page and interactive Hero Gravity Scanner using our exact design tokens (`#FAFAFB` canvas, `#FFFFFF` cards, `#E5E7EB` 1px borders, `#2563EB` Cobalt accent, `Geist Sans` + `JetBrains Mono`). Open `localhost` in the browser at desktop (`1440px`) and mobile (`390px`), run a real scan, verify zero console errors and zero layout overflow, and report `PASS`, `FAIL`, or `BLOCKED` with screenshots."*
4. **Prompt 4 — Dodo Payments Statechart & Counterexample Hunt:**
   > *"Do not edit code yet. Map every Dodo Payments subscription webhook transition (`subscription.active`, `renewed`, `past_due`, `on_hold`, `paused`, `unpaused`, `plan_changed`, `cancelled`, `dispute.opened`) in a statechart. Hunt for duplicate-delivery, out-of-order, and usage-threshold counterexamples. Once we confirm, implement `/v1/webhooks/dodo` using `standardwebhooks` signature verification on raw body + `webhook-id` idempotency, and prove every edge case with automated tests."*
5. **Prompt 5 — Supabase Multi-Tenant RLS Isolation Proof:**
   > *"Implement Supabase migrations with Row-Level Security on `organizations`, `domains`, and `gravity_audits`. Write an automated cross-tenant security test where User A attempts to read, update, and delete User B's domain and audit records—prove empirically that every unauthorized query returns 0 rows or 403."*
6. **Prompt 6 — Empirical Debugging (Zero Guessing):**
   > *"Be empirical. Reproduce this error on the baseline, inspect real Wrangler/Next.js logs and source files, prove the root cause with command output, fix the root cause (no band-aid patch), and convert the bug into a permanent regression test."*
7. **Prompt 7 — Delusional 100x Optimization (Pre-Launch Polish):**
   > *"Make our `edge-worker` ingestion and `geo-auditor` execution 10x–100x more efficient in CPU time and D1 row writes without breaking any test. Record baseline p95 latency and D1 row-read/write counts first, change one thing at a time, revert anything that doesn't improve the benchmark, and present identical before/after numbers."*

---

## 9. 4-Week MVP Sprint Plan (Execute with Antigravity 2.0)

* **Week 1 — Foundation & Public Gravity Scanner:** Scaffold monorepo + CI + Antigravity JSON Hooks -> build `packages/geo-auditor` (10 deterministic checks + SSRF guard) -> deploy white-minimalist `aitrafficgravity.com` (Astro) on Hostinger Business behind Cloudflare CDN + public scanner on Cloudflare Workers -> verify with `/browser`.
* **Week 2 — Edge Telemetry & MIT Open-Source SDK:** Build `apps/edge-worker` (D1 hourly rollups + R2 raw logs + 40+ bot registry) -> publish `@aitrafficgravity/edge`, `aitrafficgravity` CLI, and `@aitrafficgravity/mcp` to npm under MIT -> load-test 10,000 simulated bot events and verify `<5ms` fail-open overhead.
* **Week 3 — SaaS Control Plane, Auth & Dodo Payments:** Build the 5-screen white-minimalist `app.aitrafficgravity.com` dashboard -> wire Supabase GitHub/Google OAuth + RLS -> integrate Dodo Payments Hosted Checkout + Standard Webhooks -> run a real **$1 live card transaction** to empirically verify end-to-end checkout, webhook signature, plan unlock, PDF invoice, and refund.
* **Week 4 — Open-Source Polish, SEO/GEO & Synchronized Launch:** Publish `README.md` with GIF demo, `docker-compose.yml`, `LICENSE` (AGPL-3.0 + MIT packages), `TRADEMARK.md`, `SECURITY.md`, `/llms.txt`, and 40 `/bots/*` pages -> launch simultaneously on **Show HN**, **Product Hunt**, **X/Twitter** (live audit thread of top 50 startups), and **`r/selfhosted`**.

---

## 10. Post-MVP Roadmap: From $10k MRR to $1B Category Leader

| Phase & Timeline | Major Technical & Product Milestones | Monetization & Growth Unlocked |
| :--- | :--- | :--- |
| **Phase 2: Automation & Citations (Months 2–4)** | GitHub Auto-GEO PR Bot + `geo-check-action` CI check; Multi-Engine Citation Tracker powered by `gemini-helium` Search Grounding (5,000 free searches/mo) + Batch API; Weekly AI Traffic Digest emails; White-label Agency PDF prospect audits. | Drives conversion from Free -> Starter (`$29/mo`), Growth (`$99/mo`), and Agency (`$299/mo`); targets **$10k–$35k MRR**. |
| **Phase 3: Edge Proxy & Monetization (Months 5–12)** | Dynamic Agent-Ready Markdown Mirrors (AXP) served via `Accept: text/markdown` / verified bots; Unified **HTTP 402 Pay-Per-Crawl** + **TollBit** policy router with Ed25519 Web Bot Auth; Closed-loop Revenue Attribution (AI referral -> Dodo/Stripe sale). | Unlocks media/publisher market, usage-based billing, and 5–10% platform take-rate on routed crawler revenue; targets **$40k–$125k+ MRR**. |
| **Phase 4: $1B AI Traffic Exchange (Years 2–3)** | Programmatic real-time content licensing marketplace between publishers and AI labs; Enterprise VPC deployments via Dodo License Keys (`ee/` SAML SSO, RBAC, SOC 2 Type II, ClickHouse dedicated cluster); Open `gravity-telemetry-spec` industry standard. | Multi-year Enterprise contracts (`$15k–$100k+/yr`) + fintech exchange volume -> **NRR > 115%** and billion-dollar category leadership. |

### Final Monorepo Directory Tree (Ready for Commit #1)

```text
aitrafficgravity/
├── AGENTS.md                        # <25-line Lauren Tan /no-prose rules
├── .antigravity/
│   └── hooks.json                   # Auto-runs typecheck + lint + test on every edit
├── LICENSE                          # AGPL-3.0 (root) + MIT in packages/*
├── COMMERCIAL-LICENSE.md            # Enterprise self-hosted commercial terms
├── TRADEMARK.md                     # Protects "AI Traffic Gravity" brand & domain
├── SECURITY.md                      # Responsible disclosure policy
├── docker-compose.yml               # 1-command local dev & self-hosting
├── apps/
│   ├── web/                         # aitrafficgravity.com (Hostinger Business: Astro)
│   ├── control-plane/               # app.aitrafficgravity.com (Next.js White Minimalist UI)
│   ├── edge-worker/                 # edge.aitrafficgravity.com (Cloudflare Worker + D1 + R2)
│   └── enterprise/                  # ee/ (Commercial License: SAML SSO, Audit Logs, RBAC)
├── packages/
│   ├── geo-auditor/                 # MIT: Deterministic 10-point auditor + SSRF guard
│   ├── edge-sdk/                    # MIT: @aitrafficgravity/edge (<5ms fail-open)
│   ├── cli/                         # MIT: npx aitrafficgravity audit <url>
│   ├── mcp-server/                  # MIT: @aitrafficgravity/mcp for Antigravity/Cursor
│   └── shared/                      # Shared Zod schemas, 40+ AI bot registry, types
└── .github/
    └── workflows/
        ├── ci.yml                   # Typecheck, ESLint, Vitest, RLS & Dodo webhook tests
        └── keepalive.yml            # Supabase ping, daily R2 pg_dump, monthly Crawler Index
```
