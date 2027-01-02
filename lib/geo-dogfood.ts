import { AI_BOT_REGISTRY, buildRobotsSnippet } from './bot-registry';

export function getSiteBaseUrl(): string {
  const raw = process.env.APP_URL;
  if (raw && (raw.startsWith('https://') || raw.startsWith('http://'))) {
    return raw.replace(/\/+$/, '');
  }
  return 'https://aitrafficgravity.com';
}

export function buildSafeJsonLdScript(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function buildSitemapRoutes(): string[] {
  const staticRoutes = [
    '',
    '/bots',
    '/docs',
    '/llms.txt',
    '/llms-full.txt',
    '/docs.md',
    '/dashboard',
    '/traffic',
    '/audit',
    '/policies',
    '/settings',
  ];
  const botRoutes = AI_BOT_REGISTRY.map((bot) => `/bots/${bot.slug}`);
  return [...staticRoutes, ...botRoutes];
}

export function buildLlmsFullTxt(baseUrl = getSiteBaseUrl()): string {
  const botSections = AI_BOT_REGISTRY.map((bot) => {
    const allowSnippet = buildRobotsSnippet(bot, true).replace(/\n/g, ' | ');
    return [
      `### ${bot.name} (${bot.operator})`,
      `- Detail page: ${baseUrl}/bots/${bot.slug}`,
      `- Engine: ${bot.engine} | Purpose: ${bot.purpose}`,
      `- Verification: ${bot.verificationMethod}`,
      `- Sample User-Agent: \`${bot.sampleUserAgent}\``,
      `- Default policy: visibility=${bot.defaultAction.visibility}, protect_training=${bot.defaultAction.protect_training}, monetize_402=${bot.defaultAction.monetize_402}`,
      `- robots.txt (allow): \`${allowSnippet}\``,
      `- Vendor docs: ${bot.officialDocsUrl}`,
      `- Summary: ${bot.description}`,
    ].join('\n');
  }).join('\n\n');

  return [
    '# AI Traffic Gravity — Full LLM & Agent Reference',
    '',
    '> Open-source, white-minimalist AI Traffic Control Plane: verified AI crawler telemetry, deterministic 0–100 GEO auditing, edge policy routing (including HTTP 402), and cookie-less AI referral attribution.',
    '',
    `- Canonical site: ${baseUrl}/`,
    `- Concise index: ${baseUrl}/llms.txt`,
    `- Markdown docs mirror: ${baseUrl}/docs.md`,
    `- Bot directory: ${baseUrl}/bots`,
    '',
    '## Architecture & Licensing',
    '- Client SDK, CLI, GEO Auditor, MCP Server: MIT License',
    '- Control Plane & Edge Ingestion Worker: AGPL-3.0 + Commercial License',
    '- Storage design: hourly D1 rollups protect the 100k writes/day free cap; raw NDJSON batches archive to Cloudflare R2 ($0 egress); multi-tenant metadata uses Supabase Postgres RLS.',
    '- Semantic AI tasks (`llms.txt` drafts, JSON-LD enrichment): `gemini-helium` strictly server-side. The 0–100 Gravity Score is always 100% deterministic.',
    '',
    '## Deterministic 10-Point Gravity Score (0–100)',
    '- `robots.txt` AI crawler access (15 pts): checks reachability and whether key search/citation bots are blocked.',
    '- `llms.txt` discovery index (15 pts): requires a real Markdown heading and substantive overview at `/llms.txt`.',
    '- Server-rendered readable HTML (14 pts): measures visible body word count without executing JS.',
    '- JSON-LD entity schema (12 pts): parses structured `application/ld+json` blocks.',
    '- Semantic headings & structure (10 pts): verifies `<h1>` and descriptive document outline.',
    '- OpenGraph & canonical metadata (10 pts): checks `<link rel="canonical">` and meta tags.',
    '- TTFB & payload budget (8 pts): scores server response speed and HTML weight.',
    '- Internal link crawlability (6 pts): checks meaningful anchor navigation.',
    '- Prompt-injection hygiene (6 pts): flags adversarial instruction-override phrases.',
    '- Security & crawl headers (4 pts): verifies clean HTTPS and cache/content headers.',
    '',
    '## Quickstart: Fail-Open MIT Edge SDK',
    '```ts',
    "import { createGravityEdgeTracker, resolveBotAction } from '@/packages/edge-sdk';",
    '',
    'const tracker = createGravityEdgeTracker({',
    `  ingestUrl: '${baseUrl}/api/ingest',`,
    '  apiKey: process.env.GRAVITY_INGEST_KEY ?? "",',
    '  timeoutMs: 1200,',
    '  batchSize: 100,',
    '});',
    '```',
    '',
    '## Server API Contracts',
    `- \`GET ${baseUrl}/api/health\`: Zero-secret boolean readiness flags (\`supabase\`, \`cloudflareKv\`, \`cloudflareD1\`, \`domainsAdminAuth\`, \`gemini\`, \`dodoWebhook\`) with \`Cache-Control: no-store\`.`,
    `- \`GET ${baseUrl}/api/orgs\`: Self-serve organization discovery (\`Cache-Control: no-store\`, fail-closed \`401\`/\`503\`). Supabase user JWTs receive sanitized \`{ id, name, slug, role, plan, subscriptionStatus, currentPeriodEnd, pastDueEndsAt }\` rows (omitting \`dodo_customer_id\`, \`dodo_subscription_id\`, and \`flagged_for_review\`); \`DOMAINS_ADMIN_TOKEN\` returns safe \`{ mode: 'admin', organizations: [] }\` without dumping tenants. Shared across \`/settings\`, \`/policies\`, \`/traffic\`, and \`/dashboard\` via the React memory-only \`WorkspaceSessionBar\` (\`orgId\`, \`discoveredOrgs\`, \`domainId\`, \`discoveredDomains\`, and \`bearerToken\`, cleared by \`Disconnect\`). Shared \`formatSubscriptionStatus\` and semantic status tones render \`Paused\`/\`Inactive\` in neutral slate across \`WorkspaceSessionBar\` and \`/settings\`. Matching \`discoveredOrgs\` entries (\`activeLiveOrg\`) sync the \`ConsoleShell\` sidebar to \`activeLiveOrg.plan\` with a subtle \`Live\` plan badge, surface a global calm amber \`past_due\` grace-period banner with UTC-formatted \`pastDueEndsAt\` via shared \`formatUtcDate\` (falling back to a clearly labeled \`Local simulator: payment past due\` banner when local-only), and power a read-only live billing summary on \`/settings\` with zero Dodo IDs exposed.`,
    `- \`POST / GET ${baseUrl}/api/domains\`: Multi-tenant domain CRUD (\`Cache-Control: no-store\`, fail-closed \`401\`/\`403\`/\`503\`). Mints one-time \`atg_live_\` keys stored only as SHA-256 hashes and syncs \`keyhash:<sha256>\` to Workers KV. \`WorkspaceSessionBar\` ("Load Domains") and \`DomainProvisioningPanel\` ("Use in session") populate \`discoveredDomains\` and sync \`domainId\` into \`PolicySyncPanel\` and \`LiveTelemetryPanel\`.`,
    `- \`PATCH / DELETE ${baseUrl}/api/domains/{id}\`: Updates edge \`preset\` and validated \`botOverrides\` across all 16 bots, or deletes the domain and revokes its KV \`keyhash:<sha256>\`.`,
    `- \`POST ${baseUrl}/api/domains/{id}/rotate-key\`: Mints a replacement \`atg_live_\` key, syncs the new KV hash before revoking the old hash, and returns the key once.`,
    `- \`GET ${baseUrl}/api/telemetry\`: Parameterized Cloudflare D1 \`hourly_ai_traffic\` query (\`orgId\`, \`domainId\`, \`range\` \`24h\`|\`7d\`|\`30d\`, capped at 500 rows) with \`Cache-Control: no-store\` and fail-closed \`401\`/\`403\`/\`404\`/\`503\` checks.`,
    `- \`POST ${baseUrl}/api/audit\`: SSRF-guarded deterministic 10-point GEO audit (15m cache, blocks loopback/RFC1918/link-local/IPv6 ULA).`,
    `- \`GET ${baseUrl}/audit/{domain}\`: Shareable SSR deterministic Gravity Audit report (\`noindex, nofollow\` by default) with live CSP-sandboxed badge preview.`,
    `- \`POST ${baseUrl}/api/generate-fixes\`: Server-side \`gemini-helium\` enrichment for \`llms.txt\` and JSON-LD drafts.`,
    `- \`POST ${baseUrl}/api/ingest\`: Batched ingestion (max 100 events) compacted into hourly D1 rollups; accepts \`X-Gravity-Key: atg_live_...\`.`,
    `- \`POST ${baseUrl}/api/webhooks/dodo\`: Raw-body Standard Webhooks HMAC verification with \`webhook-id\` idempotency.`,
    `- \`GET ${baseUrl}/api/badge/{domain}\`: Cached XML-escaped SVG Gravity Score badge with CSP \`sandbox\`.`,
    '',
    `## Verified AI Bot Registry (${AI_BOT_REGISTRY.length} Crawlers)`,
    '',
    botSections,
    '',
  ].join('\n');
}

export function buildDocsMarkdown(baseUrl = getSiteBaseUrl()): string {
  return [
    '# AI Traffic Gravity Documentation',
    '',
    'AI Traffic Gravity is an open-source AI Traffic Control Plane for tracking verified AI crawlers, running deterministic GEO audits, routing bots with HTTP 402 policies, and attributing cookie-less AI referrals.',
    '',
    `- Interactive docs: ${baseUrl}/docs`,
    `- Full LLM index: ${baseUrl}/llms-full.txt`,
    `- Bot directory: ${baseUrl}/bots`,
    '',
    '## 1. Fail-Open Edge SDK Integration',
    '',
    'The MIT-licensed SDK (`packages/edge-sdk`) sets zero cookies, strips raw IP headers and query tokens, enforces a `<= 1500ms` timeout abort, batches up to 100 events, and executes strictly asynchronously via `ctx.waitUntil()`.',
    '',
    '```ts',
    "import { createGravityEdgeTracker, resolveBotAction } from './packages/edge-sdk';",
    '',
    'const tracker = createGravityEdgeTracker({',
    "  ingestUrl: 'https://edge.aitrafficgravity.com/v1/ingest',",
    '  apiKey: env.GRAVITY_INGEST_KEY,',
    '  timeoutMs: 1200,',
    '  batchSize: 100,',
    '});',
    '',
    'export default {',
    '  async fetch(request: Request, env: Env, ctx: ExecutionContext) {',
    '    const started = Date.now();',
    '    const action = resolveBotAction(request.headers.get("user-agent") ?? "", domainPolicy);',
    '    const response = action === "charge_402"',
    '      ? new Response("Payment Required", { status: 402 })',
    '      : await fetch(request);',
    '    tracker.trackRequest(request, response.status, Date.now() - started, ctx);',
    '    return response;',
    '  },',
    '};',
    '```',
    '',
    '## 2. Cookie-less AI Referral Beacon',
    '',
    'Use `buildReferralBeaconScript({ endpointUrl, siteId })` to emit a minimal `navigator.sendBeacon` snippet that fires only when `document.referrer` matches a known AI engine (`chatgpt.com`, `chat.openai.com`, `perplexity.ai`, `claude.ai`, `gemini.google.com`, `copilot.microsoft.com`). It never touches `document.cookie`, `localStorage`, or `sessionStorage`.',
    '',
    '## 3. Hourly Rollup Ingestion & Free-Tier Quota Protection',
    '',
    '- Endpoint: `POST /v1/ingest` (Worker) or `POST /api/ingest` (Next.js)',
    '- Auth header: `X-Gravity-Key: atg_live_...` (SHA-256 hash stored in Workers KV & Postgres)',
    '- Batch cap: 1 to 100 events per request; returns `202 Accepted`',
    '- Storage: events compact into `hourly_ai_traffic` keyed by `(domain_id, hour_bucket, actor_type, engine, bot_verified, path, status_class)` via `ON CONFLICT DO UPDATE`',
    '- Archival: raw NDJSON event batches write asynchronously to Cloudflare R2 (`$0` egress)',
    '',
    '## 4. Deterministic Gravity Auditor',
    '',
    'The 0–100 Gravity Score is computed purely from parsed HTTP headers, `robots.txt`, `/llms.txt`, SSR HTML structure, and JSON-LD blocks—never guessed by an LLM. Outbound fetches resolve DNS and block loopback, RFC1918 private networks, link-local metadata endpoints, and IPv6 ULA ranges.',
    '',
    'Server-side `gemini-helium` calls are reserved exclusively for semantic fix drafting (`POST /api/generate-fixes`).',
    '',
    '## 5. Control Plane APIs, Multi-Tenant Security & Billing Verification',
    '',
    '- `GET /api/health`: Returns strictly boolean readiness flags (`supabase`, `cloudflareKv`, `cloudflareD1`, `domainsAdminAuth`, `gemini`, `dodoWebhook`) with `Cache-Control: no-store` and zero secret values or IDs.',
    '- `GET /api/orgs` & `WorkspaceSessionBar`: Self-serve workspace discovery (`Cache-Control: no-store`, fail-closed `401`/`503`). Supabase user JWTs list sanitized memberships (`id`, `name`, `slug`, `role`, `plan`, `subscriptionStatus`, `currentPeriodEnd`, `pastDueEndsAt`) omitting `dodo_customer_id`, `dodo_subscription_id`, and `flagged_for_review`; `DOMAINS_ADMIN_TOKEN` returns `{ mode: "admin", organizations: [] }` so admins supply a target org UUID explicitly. `WorkspaceSessionBar` keeps `orgId`, `discoveredOrgs`, `domainId`, `discoveredDomains`, and `bearerToken` in a memory-only React session (never persisted to browser storage or cookies) across `/settings`, `/policies`, `/traffic`, and `/dashboard` until `Disconnect`. Shared `formatSubscriptionStatus` and semantic status tones keep `Paused`/`Inactive` in neutral slate across `WorkspaceSessionBar` and `/settings`. Clicking `Load Domains` calls `GET /api/domains?orgId=...` to populate `discoveredDomains` and sync `domainId` into `PolicySyncPanel` and `LiveTelemetryPanel`. When `activeLiveOrg` matches `discoveredOrgs`, `ConsoleShell` syncs its sidebar footer to `activeLiveOrg.plan` with a `Live` plan badge, surfaces a global calm amber `past_due` grace banner showing UTC-formatted `pastDueEndsAt` via shared `formatUtcDate` (with a clearly labeled `Local simulator: payment past due` fallback), and renders a read-only live billing summary on `/settings` with zero Dodo IDs exposed.',
    '- `POST` / `GET` `/api/domains`, `PATCH` / `DELETE` `/api/domains/[id]`, and `POST /api/domains/[id]/rotate-key`: Fail-closed (`401`/`403`/`404`/`503`, `Cache-Control: no-store`) domain CRUD under Supabase Postgres RLS. Mints one-time `atg_live_` ingest keys stored only as SHA-256 hashes, syncs `botOverrides` across all 16 AI bots, exposes `"Use in session"` domain switching in `/settings`, and syncs/revokes `keyhash:<sha256>` in Cloudflare Workers KV.',
    '- `GET /api/telemetry`: Parameterized Cloudflare D1 `hourly_ai_traffic` rollup queries (`24h` | `7d` | `30d`, capped at 500 rows) gated by org membership and `Cache-Control: no-store`.',
    `- \`GET ${baseUrl}/audit/[domain]\`: Shareable deterministic audit report (\`noindex, nofollow\` by default) with CSP-sandboxed \`/api/badge/[domain]\` SVG embeds.`,
    '- Supabase Postgres enforces Row-Level Security (RLS) on `organizations`, `org_members`, `domains`, `gravity_audits`, and `billing_webhook_events`.',
    '- Billing attaches strictly to `organizations.id` via Dodo Payments.',
    '- Incoming `/api/webhooks/dodo` requests verify Standard Webhooks HMAC signatures on the raw unparsed request body and deduplicate retries via `billing_webhook_events.webhook_id`.',
    '- Paid entitlements stay active during `subscription.past_due` until `past_due_ends_at`; downgrades happen on `on_hold`, `paused`, or `cancelled`.',
    '',
    '## 6. Crawl Policy Reference',
    '',
    `Browse all ${AI_BOT_REGISTRY.length} verified AI crawler profiles at ${baseUrl}/bots.`,
    '',
  ].join('\n');
}
