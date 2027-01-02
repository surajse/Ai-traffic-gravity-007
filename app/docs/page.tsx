'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { MarketingNav } from '@/components/marketing-nav';

const DOC_SECTIONS = [
  {
    id: 'quickstart',
    title: 'Quickstart & Edge Architecture',
    markdown: `# AI Traffic Gravity — Quickstart

AI Traffic Gravity separates traffic telemetry from customer rendering latency so websites never slow down or break.

## Architecture Split
- Marketing & Docs (aitrafficgravity.com): Static/SSR behind Cloudflare CDN.
- Edge Worker (edge.aitrafficgravity.com): Cloudflare Workers + KV + D1 hourly rollups + R2 raw NDJSON logs.
- Control Plane (app.aitrafficgravity.com): Next.js App Router + Supabase Postgres with Row-Level Security (RLS).
- Billing (Dodo Payments MoR): Verified Standard Webhooks on raw request bytes with webhook-id idempotency.

## Hourly D1 Rollup Schema
\`\`\`sql
CREATE TABLE hourly_ai_traffic (
  domain_id TEXT NOT NULL,
  hour_bucket TEXT NOT NULL,
  actor_type TEXT NOT NULL,
  engine TEXT NOT NULL,
  bot_verified INTEGER NOT NULL DEFAULT 0,
  path TEXT NOT NULL,
  status_class TEXT NOT NULL,
  hit_count INTEGER NOT NULL DEFAULT 0,
  total_latency_ms INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (domain_id, hour_bucket, actor_type, engine, bot_verified, path, status_class)
);
\`\`\``,
  },
  {
    id: 'api',
    title: 'REST API Reference',
    markdown: `# REST API Reference

## POST /api/audit
Runs the deterministic 10-point Gravity Score check with strict DNS SSRF protection and 15-minute result caching.

Request:
\`\`\`json
{ "url": "https://example.com" }
\`\`\`

## POST /api/ingest
Accepts up to 100 crawler or AI-referral events per batch. Requires X-Gravity-Key header prefixed with atg_live_.
Compacts events into hourly D1-compatible rollup keys and returns 202 Accepted.

## GET /api/health
Returns zero-secret boolean readiness flags (supabase, cloudflareKv, cloudflareD1, domainsAdminAuth, gemini, dodoWebhook) with Cache-Control: no-store. Never exposes env values, URLs, or account IDs.

## GET /api/orgs & WorkspaceSessionBar
Self-serve organization discovery backed by Supabase Auth + org_members + organizations (Cache-Control: no-store; fail-closed 401 unauthenticated, 503 unconfigured). A Supabase user JWT receives { mode: "user", userId, organizations } with sanitized { id, name, slug, role, plan, subscriptionStatus, currentPeriodEnd, pastDueEndsAt } fields (omitting dodo_customer_id, dodo_subscription_id, and flagged_for_review); a DOMAINS_ADMIN_TOKEN caller receives { mode: "admin", organizations: [] } without dumping tenant lists so operators enter a target org UUID manually. WorkspaceSessionBar keeps orgId, discoveredOrgs, domainId, discoveredDomains, and bearerToken in a memory-only React session (never persisted to localStorage, sessionStorage, or cookies) across /settings, /policies, /traffic, and /dashboard until Disconnect—so the discovered org picker persists across route navigation. Shared formatSubscriptionStatus and semantic status tones keep Paused/Inactive statuses in neutral slate across WorkspaceSessionBar and /settings. Clicking "Load Domains" calls GET /api/domains?orgId=... to populate discoveredDomains and auto-select domainId, syncing seamlessly into PolicySyncPanel and LiveTelemetryPanel. When active orgId matches an entry (activeLiveOrg) in discoveredOrgs, ConsoleShell syncs its sidebar footer to activeLiveOrg.plan with a subtle Live plan badge, surfaces a global calm amber past_due grace-period banner showing activeLiveOrg.name and UTC-formatted pastDueEndsAt via shared formatUtcDate (falling back to a clearly labeled "Local simulator: payment past due" banner when local-only), and /settings renders a read-only live billing summary strip with zero Dodo IDs exposed, keeping the interactive local statechart simulator clearly labeled as local-only.

## POST / GET /api/domains
Self-serve tenant domain registration and listing backed by Supabase Postgres RLS (Cache-Control: no-store; fail-closed 401 unauthenticated, 403 non-member/non-admin write, 503 unconfigured). POST mints a one-time atg_live_ ingest key (only its 64-char SHA-256 hash is persisted) and syncs keyhash:<sha256> -> <domainId> to Cloudflare Workers KV. In /settings, DomainProvisioningPanel syncs loaded/newly registered domains into WorkspaceSessionBar and offers a per-row "Use in session" action to switch active domainId.

## PATCH / DELETE /api/domains/[id] & POST /api/domains/[id]/rotate-key
- PATCH /api/domains/[id]: Updates default edge preset (visibility, protect_training, monetize_402) and optional botOverrides restricted to the 16 verified bot IDs (allow, markdown, rate_limit, charge_402, block).
- DELETE /api/domains/[id]: Enforces (id, org_id) ownership and revokes keyhash:<sha256> from Cloudflare Workers KV.
- POST /api/domains/[id]/rotate-key: Mints a replacement atg_live_ key, syncs the new KV hash before revoking the old hash, and returns the new secret once.

## GET /api/telemetry
Queries parameterized Cloudflare D1 hourly_ai_traffic rollups for a verified tenant domain (orgId, domainId, range 24h | 7d | 30d, capped at 500 rows) with Cache-Control: no-store and fail-closed 401 / 403 / 404 / 503 guards.

## GET /audit/[domain]
Shareable SSR deterministic Gravity Audit report (noindex, nofollow by default, strict domain/SSRF validation) featuring a live CSP-sandboxed /api/badge/[domain] SVG preview and 1-click embed snippets.

## POST /api/generate-fixes
Calls gemini-helium server-side via the Interactions API (store: false) to draft structured llms.txt, robots.txt, and JSON-LD artifacts.

## POST /api/webhooks/dodo
Verifies Standard Webhooks HMAC-SHA256 signatures on raw request body bytes using DODO_PAYMENTS_WEBHOOK_KEY.
Preserves paid access during subscription.past_due grace periods and ignores duplicate webhook-id deliveries.`,
  },
  {
    id: 'security',
    title: 'Security, Privacy & SSRF Guardrails',
    markdown: `# Security & Zero-PII Guarantees

- Zero cookies and zero raw visitor IP addresses stored in crawler telemetry.
- Strict SSRF guard in /api/audit blocks 127.0.0.0/8, 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 169.254.0.0/16, ::1, and fc00::/7 after DNS resolution.
- API keys use the atg_live_ prefix and are persisted only as SHA-256 hashes server-side, synced to Edge KV as keyhash:<sha256> and revoked on rotation or domain deletion.
- Mutating and authenticated control plane routes (/api/health, /api/orgs, /api/domains, /api/telemetry, /api/webhooks/dodo) enforce Cache-Control: no-store and fail-closed auth.
- WorkspaceSessionBar keeps bearer tokens, active orgId, discoveredOrgs, domainId, and discoveredDomains strictly in transient React memory across /settings, /policies, /traffic, and /dashboard—zero writes to browser storage or cookies, cleared immediately via Disconnect (which also resets ConsoleShell's sidebar Live plan label, global grace banner, and the /settings read-only live billing summary back to local defaults).
- Shared formatSubscriptionStatus and formatUtcDate helpers power both WorkspaceSessionBar, ConsoleShell (live past_due banner with pastDueEndsAt and Local simulator fallback), and the /settings live billing summary with zero Dodo IDs exposed.
- Client SDK runs strictly asynchronously (waitUntil / after()) with fail-open guarantees.`,
  },
];

export default function DocsPage() {
  const [activeId, setActiveId] = useState(DOC_SECTIONS[0].id);
  const [copied, setCopied] = useState(false);

  const active = DOC_SECTIONS.find((s) => s.id === activeId) ?? DOC_SECTIONS[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(active.markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFB] text-[#0F172A]">
      <MarketingNav />

      <main className="mx-auto grid max-w-[1200px] grid-cols-1 gap-8 px-6 py-14 lg:grid-cols-4">
        <aside className="min-w-0 space-y-1 lg:col-span-1">
          <p className="px-3 pb-2 text-xs font-medium text-[#64748B]">Documentation</p>
          {DOC_SECTIONS.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => setActiveId(section.id)}
              className={`block w-full rounded-[6px] px-3 py-2 text-left text-sm font-medium transition-colors ${
                activeId === section.id
                  ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'text-[#475569] hover:bg-[#F4F5F7] hover:text-[#0F172A]'
              }`}
            >
              {section.title}
            </button>
          ))}
        </aside>

        <article className="min-w-0 rounded-[12px] border border-[#E5E7EB] bg-white p-6 sm:p-8 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
            <h1 className="text-xl font-semibold tracking-[-0.02em] text-[#0F172A]">
              {active.title}
            </h1>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#FAFAFB]"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.5} />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#64748B]" strokeWidth={1.5} />
              )}
              <span>{copied ? 'Copied Markdown' : 'Copy Markdown for AI'}</span>
            </button>
          </div>

          <pre className="mt-6 whitespace-pre-wrap break-words rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-5 font-mono text-[12.5px] leading-relaxed text-[#1E293B]">
            <code>{active.markdown}</code>
          </pre>
        </article>
      </main>
    </div>
  );
}
