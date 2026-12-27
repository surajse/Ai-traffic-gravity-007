# AI Traffic Gravity (`aitrafficgravity.com`)
## Open-Source AI Traffic Control Plane: Startup Blueprint, Market Research, PRD, TRD, MVP & Product Design

**Prepared for:** Founder (Vibe Coder + Entrepreneur + Computer Scientist)  
**Domain & Hosting Asset:** `aitrafficgravity.com` (Hostinger Business Plan + $0 Cloud Edge Stack)  
**Distribution Model:** GitHub Open-Core SaaS (Dual-Licensed)  
**Date:** December 2026  

---

## 1. Executive Thesis: The $1B Opportunity Behind `aitrafficgravity.com`

Traditional web infrastructure was built for two actors: **human browsers** and **search engine indexers** (Googlebot, Bingbot). In 2026, a third dominant actor has emerged—**AI retrieval crawlers and autonomous shopping/research agents** (OpenAI `OAI-SearchBot`/`GPTBot`, Anthropic `ClaudeBot`, Perplexity `PerplexityBot`, Google Gemini/AI Mode).

The market has already validated this shift at billion-dollar scale:
* **Profound**, the enterprise AI visibility leader, raised a **$96M Series C at a $1B valuation** in February 2026 ($155M total funding) and discontinued self-serve plans in September 2026 to focus exclusively on enterprise contracts.
* **Adobe acquired Semrush for $1.9B** in April 2026 to anchor AI brand visibility inside its experience cloud.
* **Peec AI** scaled past **$4M+ ARR in ten months** ($29M raised) purely on mid-market AI visibility analytics.
* **Cloudflare Pay-Per-Crawl** already has **1M+ enabled customers** and returns **over 1 billion HTTP 402 Payment Required responses daily**, while **TollBit** manages **7,000+ active publishers** monetizing AI bot access.

### The Unclaimed White Space (Why You Can Win)
Despite $300M+ poured into AI visibility tools, the market is severely fragmented across four disconnected silos:
1. **Prompt Trackers** (Otterly.AI, Peec AI) tell you if ChatGPT mentions your brand, *but cannot see real crawler traffic or fix your site*.
2. **Enterprise Suites** (Profound, Scrunch AI, AthenaHQ) charge **$250–$1,000+/month** and operate as closed-source black boxes.
3. **Crawler Monetization Rails** (Cloudflare Pay-Per-Crawl, TollBit) let you block or charge bots, *but don't optimize your pages for citations or attribute revenue*.
4. **Open-Source GitHub Tools** are immature: out of **915 GitHub GEO repos** tracked in late 2026 (858 created in 2026), **530 have zero stars** and only **25 have 100+ stars**. No open-source standard owns the full stack.

### What You Should Build: **AI Traffic Gravity**
**AI Traffic Gravity** is the **Open-Source AI Traffic Control Plane**—think **PostHog + Cloudflare + GEO Optimizer for the AI Agent Era**. It turns any website or SaaS into a gravitational magnet for high-value AI citations and referral traffic while giving site owners surgical control over AI crawlers:

1. **Observe (Edge Telemetry):** Real-time logging of every AI bot crawl (`GPTBot`, `ClaudeBot`, `PerplexityBot`, `Google-Extended`) and every human referral arriving from AI answer engines.
2. **Optimize (Gravity Engine):** Automated `0–100` Gravity Score audits that generate and auto-PR `llms.txt`, JSON-LD entity schema, and clean Markdown mirrors for AI agents.
3. **Control & Monetize (Policy Router):** Per-bot routing rules at the edge—**Allow**, **Serve Agent-Optimized Markdown**, **Rate-Limit**, or **Enforce HTTP 402 Pay-Per-Crawl / TollBit settlement**.
4. **Attribute (Closed-Loop Revenue):** Connect AI bot crawls -> LLM citations -> human AI-referral clicks -> actual SaaS signups and checkout revenue.

---

## 2. Market & Competitor Analysis (2026 Landscape)

### Competitive Comparison Matrix

| Competitor | Category | 2026 Funding / Scale | Published Pricing (2026) | Core Strength | Critical Gap You Exploit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Profound** | Enterprise GEO | $155M raised; $1B valuation | Enterprise sales-only (self-serve ended Sep 2026) | Real-user prompt volumes, agent analytics, F500 clients | Closed-source, opaque pricing, completely inaccessible to indie/SMB devs |
| **Peec AI** | Mid-Market Visibility | $29M raised; $4M+ ARR | From $95/mo | Clean multi-brand tracking, SOC 2 Type II, agency-friendly | Monitoring-only; no edge crawler routing, no automated code fixes |
| **Otterly.AI** | SMB Visibility | Bootstrapped / Marketer-led | $29/mo (Lite), $189/mo (Std), $489/mo (Pro) | Lowest entry price, basic GEO URL audits, MCP/API | No content/code execution engine; Claude & Gemini are paid add-ons |
| **Scrunch AI** | Optimization & AXP | $15M Series A (Sitecore) | From $250/mo (Core) | Serves AI-ready "Agent Pages" (AXP) to crawlers | Expensive closed proxy; zero open-source transparency |
| **AthenaHQ** | Action-First AEO | VC-backed | Free (300 credits); $295/mo Starter | Prioritized optimization queue & content agent | Credit caps bite quickly; no edge bot monetization or open-source SDK |
| **Semrush (Adobe)** | Legacy SEO + AI | Acquired by Adobe ($1.9B) | From $99–$250/mo + add-ons | Unified legacy SEO + AI visibility in one contract | AI module feels bolted-on; high total bill; not developer-native |
| **TollBit** | AI Bot Marketplace | 7,000+ active publishers | Revenue share / marketplace | Curated high-paying AI buyers, per-URL pricing | Publishers only; no GEO optimization or AI referral attribution |
| **Cloudflare Pay-Per-Crawl** | Edge Bot Billing | 1M+ enabled sites; 1B+ 402s/day | CDN-bundled / MoR settlement | Massive edge distribution, HTTP 402 + Ed25519 Web Bot Auth | Coarse per-site billing; no citation analytics or GEO content optimization |
| **OSS GitHub Tools** (`GEOFlow`, `GEOInflow`, `eGEOagents`) | Fragmented OSS | 800–4,056 GitHub stars | Free (MIT / AGPL-3.0) | Free CLI/skills or single-purpose crawl logs | Fragmented point scripts; none unifies Edge Telemetry + GEO + 402 + Cloud SaaS |
| **AI Traffic Gravity (You)** | **Full-Stack Open-Core Control Plane** | **Open-Source PLG Wedge** | **Free OSS / $0–$299/mo Cloud + Enterprise** | **1-line Edge SDK + Auto-GEO PRs + 402 Router + Attribution** | **Bridges developer self-hosting with zero-friction Cloud SaaS** |

### Why Your Moat Compounds Over Time
* **Developer-First Bottom-Up Distribution (PLG):** Developers hate enterprise sales calls. An open-source CLI (`npx aitrafficgravity audit <url>`) and 1-line middleware (`@aitrafficgravity/edge`) spread organically via GitHub, Hacker News, and X.
* **Data Network Effect:** Aggregating anonymized crawl-to-citation telemetry across thousands of domains builds the largest open benchmark of *what actually causes ChatGPT, Claude, Perplexity, and Gemini to cite a URL*—a dataset closed competitors cannot easily replicate.
* **Protocol Neutrality:** Instead of competing head-on with Cloudflare Pay-Per-Crawl or TollBit, AI Traffic Gravity sits **above** them as the unified control plane and analytics layer.

---

## 3. Open-Source GitHub Strategy & Licensing Architecture

To maximize GitHub stars while protecting your billion-dollar SaaS business from AWS/Cloudflare/competitor cloning, use a **Split Dual-License Open-Core Model** (proven by PostHog, Cal.com, Sentry, and `GEOFlow`):

| Repository Path | License | Why This License? |
| :--- | :--- | :--- |
| `packages/edge-sdk`, `packages/cli`, `packages/geo-auditor`, `packages/mcp-server` | **MIT License** | Zero legal friction for developers and enterprises to install inside production Next.js, Astro, Cloudflare, or Express apps. Drives viral adoption. |
| `apps/control-plane` (Core Dashboard, Ingestion Worker, Attribution Engine) | **AGPL-3.0 + Commercial License** | Anyone can inspect, contribute, and self-host for free. However, a competitor **cannot** fork your dashboard, host it as a competing SaaS, and keep their changes closed without violating AGPL-3.0 or buying a Commercial License. |
| `apps/enterprise` (`ee/` directory: SSO/SAML, RBAC, SOC 2 Audit Logs, Multi-Org White-Label) | **Proprietary Commercial License** | Clear, clean boundary for paid Enterprise self-hosted and Cloud contracts. |

### Viral GitHub Growth Mechanics
1. **Live Gravity Score Badge:** Every audited open-source repo or SaaS gets an embeddable dynamic SVG badge (`![AI Gravity Score: 94/100](https://aitrafficgravity.com/badge/yourdomain.com)`) linking back to `aitrafficgravity.com`.
2. **Claude Code / Cursor Skill & MCP Server:** Ship an official MCP server and `npx skills add aitrafficgravity/skills` so Vibe Coders can query their live AI traffic directly from Cursor or Claude Code.
3. **Public Benchmark Index:** Publish a monthly auto-generated *"State of AI Crawlers"* report directly on `aitrafficgravity.com/index` using anonymized opt-in telemetry.

---

## 4. Monetization & MRR Blueprint (Path to $100k+ MRR & $1B Scale)

### Five Layered Revenue Streams

1. **Managed Cloud SaaS (Core Predictable MRR):**
   * **Hobby / OSS (Free Forever):** 1 domain, 50,000 AI bot/referral events/month, 7-day retention, instant Gravity Audit, `llms.txt` generator.
   * **Starter ($29/mo):** 3 domains, 500,000 events/month, 90-day retention, 25 daily multi-engine citation prompts (ChatGPT, Perplexity, Gemini, Claude), automated GitHub GEO fix PRs.
   * **Growth ($99/mo):** 10 domains, 2.5M events/month, 1-year retention, 150 daily prompts, Agent-Ready Markdown edge proxy, revenue attribution webhooks, Slack/Discord alerts.
   * **Agency ($299/mo):** 50 client domains, unlimited seats, white-label PDF/HTML prospect audit reports, Looker Studio / API / MCP access.
   * **Enterprise ($1,500+/mo custom):** Unlimited domains, custom data retention, SAML SSO, dedicated ClickHouse/Postgres cluster, SLA, and custom AI crawler negotiation rules.
2. **Usage-Based Overages:** Transparent metered billing for extra tracked prompts and high-volume edge log ingestion (similar to PostHog's usage model).
3. **AI Crawler Monetization Take-Rate (The $1B Fintech Layer):** Act as the unified routing and analytics layer across **HTTP 402 Pay-Per-Crawl**, **TollBit**, and direct AI-lab licensing deals, charging a transparent platform fee (e.g., 5–10% of routed crawler revenue) on top of settled bot payments.
4. **Self-Hosted Commercial Licenses:** Annual contracts ($10k–$50k/yr) for privacy-strict enterprises (fintech, healthcare, media) running AI Traffic Gravity inside their own VPC.
5. **Ecosystem & Affiliate Revenue:** Partner referral commissions from Hostinger, Cloudflare, and certified GEO agencies listed in your directory.

### MRR Growth Milestones (Bootstrapped -> Venture Scale)

| Milestone | Target Customer Mix | Est. MRR | Est. ARR | Primary Growth Driver |
| :--- | :--- | :--- | :--- | :--- |
| **Month 3 (MVP Launch)** | 20 Starter ($29) + 5 Growth ($99) | $1,075 | $12,900 | Show HN, Product Hunt, free URL scanner virality |
| **Month 6 (PMF)** | 120 Starter + 40 Growth + 8 Agency ($299) | $9,832 | $117,984 | GitHub stars (2k+), MCP server, GEO auto-PRs |
| **Month 12 (Scale)** | 350 Starter + 140 Growth + 35 Agency + 3 Ent ($1.5k) | $38,975 | $467,700 | Agency white-label audits + monthly AI Crawler Index |
| **Month 24 (Series A)** | 900 Starter + 400 Growth + 110 Agency + 15 Ent + 402 Fees | $125,000+ | $1.5M+ | Agent-Ready Edge Proxy + HTTP 402 Revenue Router |

### Payment Infrastructure (Global + India-Friendly)
If you are operating from India or selling globally from Day 1, use a **Merchant of Record (MoR)** such as **Paddle**, **Lemon Squeezy**, or **Dodo Payments** so global VAT/GST/sales tax, invoicing, and USD/EUR recurring subscriptions are handled automatically without international tax compliance headaches. Support **Stripe** as an optional enterprise invoicing rail as you scale.

---

## 5. Full Free Tech Stack Architecture (Hostinger Business + $0 Cloud)

### Respecting Real Hostinger Business Plan Limits (Verified Dec 2026)
Your existing **Hostinger Business / Unlimited Web Hosting** plan provides:
* **Resources:** 2 CPU cores, 3 GB RAM, 50 GB disk space, 600,000 inodes, unlimited bandwidth, 150 MySQL databases (3 GB each), and Node.js support (120 NPROC, 60 entry processes, 120-second request timeout).
* **Critical Constraints:** Hostinger shared/business Node.js hosting **does not support** inbound WebSockets, always-running background queue workers, Docker, Redis, or Python services.

### The Zero-Cost Hybrid Architecture
To achieve **sub-30ms global latency and $0 extra monthly cloud bills**, split responsibilities cleanly so each free tier does what it is best at:

| Layer | Service | Verified Free-Tier / Plan Limits (2026) | Role in AI Traffic Gravity |
| :--- | :--- | :--- | :--- |
| **Marketing Site, Docs & Public Scanner** | **Hostinger Business** (Already Paid) | 2 vCPU, 3 GB RAM, 50 GB SSD, Unlimited bandwidth, Node.js | Hosts `aitrafficgravity.com` (Astro/Next.js frontend, SEO/GEO blog, interactive public scanner, documentation). |
| **Edge Telemetry & Bot Policy Router** | **Cloudflare Workers** (Free) | 100,000 requests/day, 10ms CPU/invocation, Workers KV (100k reads/day, 1 GB), Queues (10k ops/day) | Runs `edge.aitrafficgravity.com`: ingests bot hits, verifies bot signatures, serves cached Markdown mirrors, and enforces HTTP 402 rules. |
| **Time-Series & Rollup Analytics DB** | **Cloudflare D1** (Free) | 5M rows read/day, 100k rows written/day, 5 GB total (500 MB/DB, up to 10 DBs) | Stores **pre-aggregated hourly rollups** (not raw per-hit rows!) with strict composite indexes so writes stay well below 100k/day. |
| **Raw Crawl Logs & Markdown Mirrors** | **Cloudflare R2** (Free) | 10 GB-month storage, 1M Class A ops/mo, 10M Class B ops/mo, **Free Egress** | Stores raw batched NDJSON crawl logs and pre-rendered Agent Markdown pages with zero egress fees. |
| **SaaS Auth, Users, Orgs & Billing State** | **Supabase** (Free) | 500 MB Postgres, 50,000 MAUs Auth, 1 GB storage, 5 GB egress, 2 active projects | Handles GitHub/Google OAuth, workspaces, API keys, subscription status, and Gravity audit reports. *(Ping via GitHub Actions every 3 days to prevent 7-day inactivity pause.)* |
| **CI/CD, Scheduled Audits & Citation Jobs** | **GitHub Actions** (Free) | **Unlimited free standard runners on public repositories** | Runs ESLint/TypeScript/Playwright tests on every PR, plus scheduled cron jobs for multi-engine citation checks and weekly digest triggers. |
| **Transactional Email** | **Resend** (Free) / Hostinger Mail | Free developer tier (or Hostinger server mail 10/min, 100/day) | Sends weekly Gravity Score reports, bot spike alerts, and billing receipts. |
| **Payments & Tax** | **Paddle / Lemon Squeezy / Dodo Payments** | $0 monthly fixed fee (pay only per successful transaction) | Global Merchant of Record for recurring MRR subscriptions and webhook-driven entitlements. |

### Exact Upgrade Triggers (Pay Only After MRR Arrives)
* **First $5/month spend:** Upgrade to **Cloudflare Workers Paid ($5/mo)** the day you exceed 100k edge requests/day or 100k D1 writes/day. That single $5/mo unlocks **10M Worker requests/mo, 25B D1 reads/mo, and 50M D1 writes/mo**.
* **Second $25/month spend:** Upgrade to **Supabase Pro ($25/mo)** when you cross 500 MB relational data or need automated daily point-in-time backups (around $500+ MRR).

---

## 6. Website Design Blueprint (`aitrafficgravity.com`)

### Visual Direction: "Orbital Telemetry"
* **Aesthetic:** Precision dark-mode developer telemetry inspired by Linear, Cloudflare Radar, and PostHog—clean obsidian surfaces (`#090B10`), elevated slate cards (`#111520`), electric cyan telemetry accents (`#22D3EE`), emerald pass states (`#10B981`), amber warnings (`#F59E0B`), and crisp monospace metrics (`JetBrains Mono`) paired with geometric sans-serif headings (`Inter` / `Geist`).
* **Zero Clutter:** Lead immediately with proof and an interactive product experience—never generic stock illustrations.

### Sitemap & High-Converting Landing Page Architecture
1. **Hero Section (Above the Fold):**
   * **Headline:** *"Control How AI Sees, Cites, and Pays for Your Site."*
   * **Subheadline:** *"The open-source AI traffic control plane. Track GPTBot, ClaudeBot & Perplexity crawls, auto-fix GEO gaps, and monetize AI agents with HTTP 402—in 1 line of code."*
   * **Interactive PLG Hook (Centerpiece):** A live input bar: `[ https://yoursite.com ] [ Scan AI Gravity — Free ]`. Returns a real **0–100 Gravity Score** in under 8 seconds (checking `robots.txt` AI bot access, `llms.txt` presence, JSON-LD entity density, Markdown readability, and TTFB) with zero signup required.
   * **Secondary CTA:** `Star on GitHub` (live star count badge) + `Deploy Free in 2 Mins`.
2. **Live Telemetry Strip:** Real-time anonymized ticker showing global AI bot activity tracked across the AI Traffic Gravity network.
3. **4-Pillar Interactive Showcase (Tabbed UI):**
   * *Tab 1: Live AI Bot Radar* (See which bots hit which URLs and where they get 403/404s).
   * *Tab 2: Auto-GEO Fixer* (Side-by-side diff of generated `llms.txt` & JSON-LD schema PR).
   * *Tab 3: Edge Policy & HTTP 402 Router* (Visual rule builder: Allow `OAI-SearchBot`, Serve Markdown to `PerplexityBot`, Charge `GPTBot` via HTTP 402).
   * *Tab 4: AI Referral Attribution* (Funnel: Bot Crawl -> Citation -> Human Click -> Paid Signup).
4. **Open-Source vs. Cloud Comparison:** Transparent side-by-side table showing what's MIT/AGPL self-hostable vs. what's managed in Cloud.
5. **Pricing Section:** Clear 4-tier cards (Free, Starter $29, Growth $99, Agency $299) + Enterprise CTA.
6. **Public Pages for Organic SEO & GEO:** `/docs`, `/audit/[domain]` (shareable public scorecards), `/index` (Monthly State of AI Crawlers), `/bots` (Verified directory of 40+ AI crawler User-Agents & IP ranges), `/pricing`, `/open-source`.

---

## 7. Product Requirements Document (PRD)

### Target Personas
1. **Indie Hacker / SaaS Founder:** Wants ChatGPT, Claude, and Perplexity to recommend their SaaS instead of funded incumbents; needs a 2-minute setup and $0–$29/mo pricing.
2. **Technical SEO / Growth Engineer:** Tired of paying $250+/mo for black-box dashboards; wants raw crawler logs, API/MCP access, and automated PR fixes.
3. **Content Publisher / Media Owner:** Losing Google organic clicks to AI summaries; needs granular control to allow search-citation bots while charging training scrapers via HTTP 402.
4. **Digital Agency Owner:** Needs free prospect audits to close retainers and a white-label multi-client dashboard.

### Functional Requirements (Prioritized)

| Priority | Module | Requirement Description | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **P0 (MVP)** | **Instant Gravity Auditor** | Public + authenticated URL scanner evaluating 10 objective GEO/crawler readiness checks. | Returns deterministic `0–100` score, per-check PASS/FAIL evidence, and downloadable `llms.txt` + JSON-LD fixes in `<10s`. |
| **P0 (MVP)** | **Edge Telemetry SDK** | Lightweight middleware for Next.js, Cloudflare Workers, Express, and Astro + 1-line `<script>` for human AI-referral tracking. | Captures bot User-Agent, path, HTTP status, latency, and AI referrer (`chatgpt.com`, `perplexity.ai`, `claude.ai`, `gemini.google.com`) with `<5ms` overhead. |
| **P0 (MVP)** | **Control Plane Dashboard** | Multi-tenant web app with GitHub/Google OAuth, domain verification, and real-time bot/referral charts. | Displays 24h/7d/30d crawl volume by AI engine, broken URLs (4xx/5xx seen by bots), and top AI-referred landing pages. |
| **P0 (MVP)** | **Billing & Entitlements** | Subscription checkout via Merchant of Record with webhook-synced plan limits. | Idempotent webhook state machine handles `active`, `past_due`, `canceled`, and `refunded` with zero duplicate provisioning. |
| **P1 (Post-MVP)** | **GitHub Auto-GEO PR Bot** | GitHub App that opens atomic PRs adding `llms.txt`, structured schema, and semantic summaries. | Opens verified, lint-passing PRs with before/after Gravity Score diff. |
| **P1 (Post-MVP)** | **Multi-Engine Citation Tracker** | Scheduled prompt runner checking brand mentions & URL citations across ChatGPT, Perplexity, Gemini, and Claude. | Tracks citation share of voice, sentiment, and competitor overlap weekly/daily via BYOK or cloud credits. |
| **P2 (Scale)** | **Agent-Ready Proxy & HTTP 402 Router** | Edge policy engine serving clean Markdown to allowed AI agents and returning `HTTP 402 Payment Required` with payment headers to monetized bots. | Supports Allow / Markdown-Mirror / Rate-Limit / HTTP 402 rules per bot family with Ed25519 bot signature verification. |

### Non-Functional Requirements
* **Performance:** Edge ingestion must add `<5ms` p95 latency (non-blocking `ctx.waitUntil()`).
* **Privacy:** Zero PII stored in crawler telemetry; IP addresses hashed with rotating daily salts for GDPR compliance.
* **Reliability:** SDK fails open—if `edge.aitrafficgravity.com` is unreachable, customer websites experience zero downtime.

---

## 8. Technical Requirements Document (TRD)

### System Architecture Diagram

```mermaid
flowchart TB
    subgraph ClientSide["Customer Website / SaaS"]
        SDK["@aitrafficgravity/edge Middleware"]
        JS["AI Referral Beacon (<1.5KB JS)"]
    end

    subgraph Hostinger["Hostinger Business (aitrafficgravity.com)"]
        WEB["Marketing Site + Docs (Astro/Next.js)"]
        SCAN["Public Gravity Scanner API"]
    end

    subgraph Cloudflare["Cloudflare Edge Free Tier (edge.aitrafficgravity.com)"]
        INGEST["Ingestion & Policy Worker"]
        KV["Workers KV (Bot Signatures & Policies)"]
        QUEUE["Batch Buffer / Rollup Aggregator"]
        D1["Cloudflare D1 (Hourly Telemetry Rollups)"]
        R2["Cloudflare R2 (Raw NDJSON Logs & Markdown Mirrors)"]
    end

    subgraph ControlPlane["SaaS Control Plane (app.aitrafficgravity.com)"]
        AUTH["Supabase Auth (GitHub / Google OAuth)"]
        PG["Supabase Postgres (Orgs, Domains, Audits, Billing)"]
        MOR["Merchant of Record (Paddle / Lemon Squeezy / Dodo)"]
    end

    subgraph Automation["GitHub Actions (Free Public Repo)"]
        CI["CI Guardrails (ESLint, TSC, Vitest, Playwright)"]
        CRON["Scheduled Citation Checks & Keep-Alive"]
    end

    SDK -->|"Async Event (waitUntil)"| INGEST
    JS -->|"AI Referrer Click"| INGEST
    INGEST <--> KV
    INGEST --> QUEUE
    QUEUE -->|"Batched Hourly Upserts"| D1
    QUEUE -->|"Raw Batches"| R2
    WEB --> SCAN
    SCAN --> PG
    AUTH --> PG
    MOR -->|"Idempotent Webhooks"| PG
    ControlPlane <-->|"Read Rollups"| D1
    CRON -->|"Write Citation Snapshots"| PG
```

### Core Database Schema

#### 1. Supabase Postgres (Relational State & Billing)
```sql
CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free','starter','growth','agency','enterprise')),
  mor_customer_id TEXT UNIQUE,
  subscription_status TEXT NOT NULL DEFAULT 'inactive',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE domains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  hostname TEXT NOT NULL,
  ingest_key_hash TEXT UNIQUE NOT NULL,
  verified_at TIMESTAMPTZ,
  latest_gravity_score INT CHECK (latest_gravity_score BETWEEN 0 AND 100),
  policy_json JSONB NOT NULL DEFAULT '{"default":"allow","bots":{}}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(org_id, hostname)
);

CREATE TABLE gravity_audits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_id UUID REFERENCES domains(id) ON DELETE SET NULL,
  url TEXT NOT NULL,
  score INT NOT NULL,
  checks_json JSONB NOT NULL, -- [{id, status: 'PASS'|'FAIL'|'BLOCKED', evidence, fix}]
  generated_llms_txt TEXT,
  generated_jsonld TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE billing_webhook_events (
  event_id TEXT PRIMARY KEY, -- Idempotency key from Paddle/LemonSqueezy/Dodo
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

#### 2. Cloudflare D1 (High-Speed Pre-Aggregated Telemetry Rollups)
```sql
CREATE TABLE hourly_ai_traffic (
  domain_id TEXT NOT NULL,
  hour_bucket TEXT NOT NULL, -- '2026-12-27T19:00:00Z'
  actor_type TEXT NOT NULL,  -- 'crawler' | 'human_referral'
  engine TEXT NOT NULL,      -- 'openai' | 'anthropic' | 'perplexity' | 'google_ai' | 'other'
  path TEXT NOT NULL,
  status_class TEXT NOT NULL, -- '2xx' | '3xx' | '4xx' | '5xx' | '402'
  hit_count INTEGER NOT NULL DEFAULT 0,
  avg_latency_ms INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (domain_id, hour_bucket, actor_type, engine, path, status_class)
);

CREATE INDEX idx_traffic_domain_hour ON hourly_ai_traffic(domain_id, hour_bucket);
```
*Engineering Note:* Batching events into hourly rollups with `ON CONFLICT DO UPDATE SET hit_count = hit_count + excluded.hit_count` keeps Cloudflare D1 writes 50x–100x lower than raw per-hit logging, protecting your 100k writes/day free-tier ceiling.

### Key API Endpoints
* `POST /v1/ingest` (Edge Worker): Accepts batched bot/referral events authenticated via `X-Gravity-Key`. Returns `202 Accepted` in `<10ms`.
* `POST /v1/audit` (Scanner API): Runs deterministic 10-point GEO audit against a target URL; caches result in KV/Postgres for 15 minutes to prevent abuse.
* `GET /v1/domains/:id/telemetry?range=7d`: Queries indexed D1 hourly rollups and returns time-series JSON for the dashboard and MCP server.
* `POST /v1/webhooks/billing`: Verifies HMAC signature, inserts `event_id` into `billing_webhook_events` inside a transaction (preventing duplicate processing), and updates `organizations.plan`.

### Lauren Tan Engineering & AI-Agent Guardrails (Built Into the Repo)
1. **Zero-Bloat `AGENTS.md`:** Keep root `AGENTS.md` under 25 lines. Move every recurring AI mistake into strict `tsconfig.json` (`strict: true`), ESLint rules (`--max-warnings 0`), and Vitest/Playwright checks.
2. **Isolated Feature Modules:** Every feature (`auditor`, `ingestion`, `billing`, `mcp`) lives in its own isolated package with explicit exported interfaces and zero circular imports.
3. **Mandatory Empirical Verification:** Every PR must pass automated unit tests, integration tests against local D1/Postgres fixtures, and a deliberate broken-fixture check before merging.

---

## 9. 4-Week MVP Execution Plan (Vibe Coder + CS Roadmap)

### Week 1: Monorepo, Guardrails & Instant Gravity Auditor
* Initialize `aitrafficgravity` GitHub monorepo (pnpm workspaces + Turborepo + TypeScript strict + ESLint + Vitest + GitHub Actions CI).
* Build `packages/geo-auditor` implementing 10 objective checks (`robots.txt` AI crawler permissions, `llms.txt` validity, JSON-LD organization/product schema, semantic HTML-to-noise ratio, canonical integrity, SSR vs. JS-only rendering check, sitemap freshness, TTFB, citation-ready headings, and meta clarity).
* Deploy the public **Instant Gravity Scanner** on `aitrafficgravity.com` (Hostinger Business) with shareable `/audit/[domain]` scorecard URLs.
* **Week 1 Verification Gate:** Audit 20 real SaaS domains; confirm `<8s` response time and 100% reproducible scores.

### Week 2: Edge Ingestion Engine & Open-Source SDK
* Build `packages/edge-sdk` (Next.js middleware + Cloudflare Worker adapter + 1.5KB JS AI-referral beacon).
* Deploy `edge.aitrafficgravity.com` on Cloudflare Workers + D1 + R2 with bot classification (40+ verified AI User-Agents) and hourly rollup aggregation.
* Publish `@aitrafficgravity/edge` and `aitrafficgravity` CLI to npm under MIT license.
* **Week 2 Verification Gate:** Simulate 10,000 bot + referral hits against staging; verify `<5ms` middleware overhead and accurate D1 rollup totals.

### Week 3: SaaS Control Plane, Auth & Billing
* Build `apps/control-plane` (`app.aitrafficgravity.com`) backed by Supabase Auth (GitHub/Google OAuth) and Postgres.
* Ship the 4 core MVP screens: **Overview Dashboard**, **Live AI Crawler Stream**, **Gravity Auditor & `llms.txt` Generator**, and **Domain Setup (1-Line Copy-Paste)**.
* Integrate Merchant of Record (Paddle / Lemon Squeezy / Dodo Payments) using a statechart-verified idempotent webhook handler.
* **Week 3 Verification Gate:** Run full end-to-end Playwright test: Sign up -> Add domain -> Trigger test bot hit -> See hit in dashboard -> Upgrade via sandbox checkout -> Verify plan unlocks.

### Week 4: Hardening, Docs, Open-Source Polish & Launch
* Write crisp README with GIF demo, architecture diagram, one-command Docker Compose self-host setup, and `CONTRIBUTING.md`.
* Publish the official **MCP Server** (`@aitrafficgravity/mcp`) so developers can ask Cursor/Claude *"Which pages did PerplexityBot crawl on my site this week?"*.
* Launch simultaneously on **Show HN**, **Product Hunt**, **X/Twitter** (sharing a live audit thread of top 20 startups' Gravity Scores), and **Reddit (`r/SaaS`, `r/selfhosted`, `r/webdev`)**.

---

## 10. Post-MVP Roadmap: From $10k MRR to $1B Category Leader

### Phase 2 (Months 2–4): Automated Execution & Citation Intelligence
* **GitHub Auto-GEO PR Bot:** Automatically opens clean pull requests in customer repos to add `llms.txt`, fix broken bot routes, and inject structured JSON-LD schema.
* **Multi-Engine Citation Tracker:** Scheduled tracking of brand mentions and exact URL citations across ChatGPT, Perplexity, Claude, and Gemini (BYOK for self-hosted, managed credits for Cloud).
* **Agency Mode:** Unlimited client workspaces, branded prospect audit PDFs, and automated weekly client digest emails.

### Phase 3 (Months 5–12): Agent-Ready Edge Proxy & Monetization Router
* **Dynamic Markdown Mirrors (AXP):** Automatically serve ultra-clean, token-efficient Markdown versions of complex JS pages to verified AI agents while humans see the normal UI—boosting citation accuracy and cutting crawler bandwidth.
* **Unified HTTP 402 & Pay-Per-Crawl Router:** One-click policy engine letting publishers allow search-citation bots for free while enforcing **HTTP 402 Payment Required** (integrated with Cloudflare Pay-Per-Crawl and TollBit) on training scrapers, with unified revenue reporting.
* **Closed-Loop Revenue Attribution:** Connect Stripe/MoR checkout events back to the exact AI engine and cited URL that referred the customer.

### Phase 4 (Years 2–3): The $1B AI Traffic Exchange & Protocol Standard
* **Programmatic Content Licensing Marketplace:** Let AI labs and autonomous agent platforms negotiate real-time per-query content access across all domains running the AI Traffic Gravity edge standard.
* **Enterprise AI Governance & Compliance:** Full audit trails, cryptographic bot identity verification (Ed25519 Web Bot Auth), SOC 2 Type II, and private VPC deployments for Fortune 500 media, ecommerce, and SaaS companies.

---

## 11. Final Product Design Specification (Ready to Build)

### Product Identity
* **Name:** **AI Traffic Gravity**
* **Domain:** `aitrafficgravity.com` (`app.aitrafficgravity.com`, `edge.aitrafficgravity.com`, `docs.aitrafficgravity.com`)
* **Tagline:** *"Measure, optimize, and monetize every AI agent touching your site."*
* **Logo Concept:** A minimal geometric gravity-well ring with an orbiting telemetry node in electric cyan (`#22D3EE`) on obsidian (`#090B10`).

### Screen-by-Screen UI Design Spec

1. **Screen 1 — Overview Dashboard (`/dashboard`)**
   * **Top KPI Row (4 Cards):** *Gravity Score (e.g., 84/100)* | *AI Crawler Hits (7d)* | *Human AI Referrals (7d)* | *Bot Error Rate (4xx/5xx)*.
   * **Main Chart:** Dual-axis time-series comparing **AI Bot Crawls** (bars stacked by OpenAI, Anthropic, Perplexity, Google AI) vs. **Human AI-Referred Visits** (cyan line).
   * **Action Queue Panel:** Top 3 highest-impact fixes sorted by traffic impact (e.g., *"PerplexityBot hit `/pricing` 412 times and got 403 — Fix `robots.txt`"*).
2. **Screen 2 — Live AI Crawler & Referral Stream (`/traffic`)**
   * Filterable table by Engine (`GPTBot`, `OAI-SearchBot`, `ClaudeBot`, `PerplexityBot`, `Google-Extended`), Path, Status Code, and Actor Type.
   * Clicking any URL opens a right-hand drawer showing crawl frequency, last HTTP status, and whether the page is JS-blocked.
3. **Screen 3 — Gravity Auditor & Auto-Fixer (`/audit`)**
   * Visual 10-check breakdown with `PASS` / `FAIL` badges, raw evidence snippets, and instant **Copy / Download / Open GitHub PR** buttons for `llms.txt`, `robots.txt`, and JSON-LD schema.
4. **Screen 4 — Edge Policy & HTTP 402 Router (`/policies`)**
   * Per-bot rule matrix: dropdown per AI bot (`Allow`, `Serve Markdown Mirror`, `Rate Limit`, `Charge via HTTP 402`, `Block`) with live preview of generated edge config.
5. **Screen 5 — SDK Setup & API Keys (`/settings/install`)**
   * Framework tabs (`Next.js`, `Cloudflare Workers`, `Astro`, `Express`, `WordPress/HTML`) with 1-click copyable snippet and a live **"Waiting for first AI event..."** green-dot connection tester.

### Open-Source Monorepo Directory Structure

```text
aitrafficgravity/
├── AGENTS.md                        # Minimal (<25 lines) deterministic agent rules
├── LICENSE                          # AGPL-3.0 (root) + MIT in packages/*
├── COMMERCIAL-LICENSE.md            # Enterprise self-hosted commercial terms
├── docker-compose.yml               # 1-command self-host stack
├── apps/
│   ├── web/                         # aitrafficgravity.com (Hostinger Business: Astro/Next.js)
│   ├── control-plane/               # app.aitrafficgravity.com (SaaS Dashboard)
│   └── edge-worker/                 # edge.aitrafficgravity.com (Cloudflare Worker + D1 + R2)
├── packages/
│   ├── geo-auditor/                 # MIT: Deterministic 10-point Gravity Score engine
│   ├── edge-sdk/                    # MIT: @aitrafficgravity/edge middleware + JS beacon
│   ├── cli/                         # MIT: npx aitrafficgravity audit <url>
│   ├── mcp-server/                  # MIT: @aitrafficgravity/mcp for Cursor/Claude Code
│   └── shared/                      # Shared Zod schemas, bot signature registry, types
└── .github/
    └── workflows/
        ├── ci.yml                   # Typecheck, ESLint (--max-warnings 0), Vitest, Playwright
        └── keepalive.yml            # Scheduled Supabase ping & public benchmark refresh
```

### Starter `AGENTS.md` (Lauren Tan `/no-prose` Style)
Place this exact minimal file at the root of your repo to keep AI coding agents sharp and deterministic:

```markdown
# AI Traffic Gravity — Agent Rules

- Verify every change empirically: run `pnpm typecheck && pnpm lint && pnpm test`.
- Never report PASS if a test fixture, env var, or sandbox key is missing—report BLOCKED.
- Fix root causes instead of minimal band-aid patches; never silence TypeScript or ESLint errors.
- Keep features isolated inside `packages/*` or `apps/*` with zero cross-package circular imports.
- All billing webhooks and telemetry rollups must be strictly idempotent and covered by regression tests.
```

### Day-1 Kickoff Prompt (Paste Into Cursor / Claude Code)
```text
Hold off on writing code. Read AGENTS.md and this blueprint.
1. Restate in your own words the architecture split between Hostinger Business (apps/web), Cloudflare Workers/D1/R2 (apps/edge-worker), and Supabase (apps/control-plane).
2. Identify the 3 highest-risk failure modes in our Week 1 deliverable (packages/geo-auditor + public scanner) and propose concrete automated tests for each.
3. Ask me one clarifying question at a time until we are aligned, then scaffold the pnpm monorepo with strict TypeScript, ESLint (--max-warnings 0), and Vitest passing on commit #1.
```
