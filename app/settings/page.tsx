'use client';

import { useState } from 'react';
import { AlertTriangle, Check, Copy, RefreshCw, Send } from 'lucide-react';
import { ConsoleShell } from '@/components/console-shell';
import { DomainProvisioningPanel } from '@/components/DomainProvisioningPanel';
import {
  IntegrationReadinessCard,
  type HealthChecks,
} from '@/components/IntegrationReadinessCard';
import { WorkspaceSessionBar } from '@/components/WorkspaceSessionBar';
import { applyDodoWebhookTransition, type DodoWebhookEvent } from '@/lib/billing-state';
import { useGravity } from '@/lib/store';

type SdkTab = 'nextjs' | 'cloudflare' | 'astro' | 'express' | 'html';

function formatSubscriptionStatus(status: string): string {
  return status
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function getStatusBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case 'active':
    case 'trialing':
      return 'border-[#A7F3D0] bg-[#ECFDF5] text-[#059669]';
    case 'past_due':
      return 'border-[#FDE68A] bg-[#FFFBEB] text-[#D97706]';
    case 'on_hold':
    case 'paused':
    case 'cancelled':
      return 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]';
    default:
      return 'border-[#E5E7EB] bg-[#F4F5F7] text-[#475569]';
  }
}

function formatUtcDate(iso: string | null): string | null {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return iso;
  return new Date(parsed).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

export default function SettingsPage() {
  const { activeDomain, rotateApiKey, billing, setBillingState, liveSession } = useGravity();
  const [sdkTab, setSdkTab] = useState<SdkTab>('nextjs');
  const [copied, setCopied] = useState<string | null>(null);
  const [testingIngest, setTestingIngest] = useState(false);
  const [ingestResult, setIngestResult] = useState<string | null>(null);
  const [webhookLog, setWebhookLog] = useState<string[]>([]);
  const [liveChecks, setLiveChecks] = useState<HealthChecks | null>(null);

  const activeLiveOrg =
    liveSession.discoveredOrgs.find(
      (org) => org.id.toLowerCase() === liveSession.orgId.trim().toLowerCase()
    ) ?? null;

  const snippet = (() => {
    const key = activeDomain.ingestKeyPrefix;
    switch (sdkTab) {
      case 'nextjs':
        return `// middleware.ts
import { withGravity } from '@aitrafficgravity/edge/next';

export default withGravity({
  apiKey: process.env.ATG_INGEST_KEY!, // ${key}
  domainId: '${activeDomain.id}',
  failOpen: true,
});`;
      case 'cloudflare':
        return `// worker.ts
import { reportAiTraffic } from '@aitrafficgravity/edge/cloudflare';

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const response = await fetch(request);
    ctx.waitUntil(reportAiTraffic(request, response, {
      apiKey: env.ATG_INGEST_KEY, // ${key}
      domainId: '${activeDomain.id}',
    }));
    return response;
  },
};`;
      case 'astro':
        return `// src/middleware.ts
import { createAstroMiddleware } from '@aitrafficgravity/edge/astro';

export const onRequest = createAstroMiddleware({
  apiKey: import.meta.env.ATG_INGEST_KEY, // ${key}
  domainId: '${activeDomain.id}',
});`;
      case 'express':
        return `import express from 'express';
import { gravityExpress } from '@aitrafficgravity/edge/express';

const app = express();
app.use(gravityExpress({
  apiKey: process.env.ATG_INGEST_KEY!, // ${key}
  domainId: '${activeDomain.id}',
}));`;
      case 'html':
        return `<!-- Cookie-less AI referral beacon (<1.5KB) -->
<script
  defer
  src="https://edge.aitrafficgravity.com/beacon.js"
  data-domain="${activeDomain.id}"
></script>`;
    }
  })();

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      setCopied(null);
    }
  };

  const runIngestTest = async () => {
    setTestingIngest(true);
    setIngestResult(null);
    try {
      const res = await fetch('/api/ingest', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Gravity-Key': 'atg_live_sandbox_verification',
        },
        body: JSON.stringify({
          events: [
            {
              domainId: activeDomain.id,
              path: '/pricing',
              statusCode: 200,
              latencyMs: 118,
              userAgent: 'Mozilla/5.0 (compatible; OAI-SearchBot/1.0)',
            },
            {
              domainId: activeDomain.id,
              path: '/pricing',
              statusCode: 200,
              latencyMs: 142,
              userAgent: 'Mozilla/5.0 (compatible; OAI-SearchBot/1.0)',
            },
          ],
        }),
      });
      const data = (await res.json()) as { accepted?: number; d1RowsWritten?: number; error?: string };
      if (!res.ok) {
        setIngestResult(data.error || 'Ingest check failed.');
        return;
      }
      setIngestResult(
        `202 Accepted · ${data.accepted} events compacted into ${data.d1RowsWritten} hourly D1 rollup row.`
      );
    } catch {
      setIngestResult('Network error calling /api/ingest.');
    } finally {
      setTestingIngest(false);
    }
  };

  const simulateBillingEvent = (type: DodoWebhookEvent['type'], productId?: string) => {
    const webhookId = `wh_sim_${Date.now()}`;
    const event: DodoWebhookEvent = {
      webhookId,
      type,
      timestamp: new Date().toISOString(),
      data: {
        product_id: productId ?? 'prod_growth',
        customer_id: billing.dodoCustomerId ?? 'cus_dodo_preview',
        past_due_ends_at:
          type === 'subscription.past_due'
            ? new Date(Date.now() + 7 * 86400_000).toISOString()
            : undefined,
        current_period_end:
          type === 'subscription.active' || type === 'subscription.renewed'
            ? new Date(Date.now() + 30 * 86400_000).toISOString()
            : undefined,
        service_periods: type === 'subscription.renewed' ? [{ kind: 'subscription' }] : undefined,
      },
    };
    const outcome = applyDodoWebhookTransition(billing, event);
    setBillingState(outcome.nextState);
    setWebhookLog((prev) => [`${type} -> ${outcome.note}`, ...prev].slice(0, 6));
  };

  return (
    <ConsoleShell
      title="Settings & Billing"
      breadcrumb={`Domains / ${activeDomain.hostname} / Settings`}
    >
      <IntegrationReadinessCard onStatusLoaded={setLiveChecks} />

      <div className="mt-6 min-w-0">
        <WorkspaceSessionBar />
      </div>

      <div className="mt-6 min-w-0">
        <DomainProvisioningPanel />
      </div>

      {/* SDK Install Card */}
      <section className="mt-6 rounded-[12px] border border-[#E5E7EB] bg-white p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">1-line edge SDK installation</h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Fail-open async ingestion with zero cookies and &lt;5ms overhead.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-2.5 py-1.5 font-mono text-xs text-[#0F172A]">
              {activeDomain.ingestKeyPrefix}
            </span>
            <button
              type="button"
              onClick={() => rotateApiKey(activeDomain.id)}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#FAFAFB]"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#64748B]" strokeWidth={1.5} />
              <span>Rotate key</span>
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-[8px] bg-[#F4F5F7] p-1">
            {(
              [
                { id: 'nextjs', label: 'Next.js' },
                { id: 'cloudflare', label: 'Cloudflare' },
                { id: 'astro', label: 'Astro' },
                { id: 'express', label: 'Express' },
                { id: 'html', label: 'HTML Beacon' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSdkTab(tab.id)}
                className={`whitespace-nowrap shrink-0 rounded-[6px] px-3 py-1 text-xs font-medium ${
                  sdkTab === tab.id
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => copyText('sdk', snippet)}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#FAFAFB]"
            >
              {copied === 'sdk' ? (
                <Check className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.5} />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#64748B]" strokeWidth={1.5} />
              )}
              <span>{copied === 'sdk' ? 'Copied' : 'Copy snippet'}</span>
            </button>
            <button
              type="button"
              onClick={runIngestTest}
              disabled={testingIngest}
              className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>{testingIngest ? 'Testing...' : 'Test /api/ingest'}</span>
            </button>
          </div>
        </div>

        <pre className="mt-4 overflow-x-auto rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 font-mono text-[12px] leading-relaxed text-[#1E293B]">
          <code>{snippet}</code>
        </pre>

        {ingestResult && (
          <p className="mt-3 rounded-[6px] border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2 font-mono text-xs text-[#065F46]">
            {ingestResult}
          </p>
        )}
      </section>

      {/* Dodo Payments Billing State Machine */}
      <section className="mt-6 rounded-[12px] border border-[#E5E7EB] bg-white p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Organization billing (Dodo Payments MoR)
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Entitlements attach to <span className="font-mono">{billing.orgId}</span> and sync via
              verified Standard Webhooks.{' '}
              {liveChecks === null ? (
                <span>
                  Webhook readiness is reported by{' '}
                  <span className="font-mono">/api/health</span> above.
                </span>
              ) : liveChecks.dodoWebhook && liveChecks.supabase ? (
                <span>Live Standard Webhooks verification is active.</span>
              ) : (
                <span>
                  Live webhook calls stay blocked until{' '}
                  <span className="font-mono">DODO_PAYMENTS_WEBHOOK_KEY</span> and Supabase env vars
                  are configured.
                </span>
              )}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="font-mono text-sm font-semibold capitalize text-[#0F172A]">
              {billing.plan} · {billing.status.replaceAll('_', ' ')}
            </p>
            <p className="text-[11px] text-[#64748B]">
              {billing.processedWebhookIds.length} local simulator transitions logged
            </p>
          </div>
        </div>

        {activeLiveOrg && (
          <div
            aria-label="Live organization billing summary"
            className="mt-4 min-w-0 rounded-[8px] border border-[#E5E7EB] bg-[#FAFAFB] p-4"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B]">
                  Live organization · Read-only
                </p>
                <p className="mt-0.5 truncate text-sm font-semibold text-[#0F172A]">
                  {activeLiveOrg.name}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[#475569]">
                  Role: {activeLiveOrg.role} · Plan:{' '}
                  <span className="capitalize text-[#0F172A]">{activeLiveOrg.plan}</span>
                  {activeLiveOrg.currentPeriodEnd
                    ? ` · Period end: ${formatUtcDate(activeLiveOrg.currentPeriodEnd)}`
                    : ''}
                </p>
              </div>
              <span
                className={`inline-flex w-fit shrink-0 items-center rounded-[6px] border px-2.5 py-1 font-mono text-[11px] font-medium ${getStatusBadgeClass(
                  activeLiveOrg.subscriptionStatus
                )}`}
              >
                {formatSubscriptionStatus(activeLiveOrg.subscriptionStatus)}
              </span>
            </div>

            {activeLiveOrg.subscriptionStatus.toLowerCase() === 'past_due' && (
              <div
                role="status"
                className="mt-3 flex items-start gap-2 rounded-[6px] border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]"
              >
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706]"
                  strokeWidth={1.5}
                />
                <span className="min-w-0 break-words">
                  Grace period active: paid access stays enabled during{' '}
                  <span className="font-mono">past_due</span>
                  {activeLiveOrg.pastDueEndsAt
                    ? ` until ${formatUtcDate(activeLiveOrg.pastDueEndsAt)}`
                    : ''}{' '}
                  while payment retries complete.
                </span>
              </div>
            )}
          </div>
        )}

        <div className="mt-5 border-t border-[#E5E7EB] pt-5">
          <p className="text-xs font-medium text-[#475569]">
            Preview lifecycle statechart transitions (local simulation, no real charge):
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => simulateBillingEvent('subscription.active', 'prod_starter')}
              className="rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#FAFAFB]"
            >
              Activate Starter ($29)
            </button>
            <button
              type="button"
              onClick={() => simulateBillingEvent('subscription.plan_changed', 'prod_growth')}
              className="rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#FAFAFB]"
            >
              Upgrade to Growth ($99)
            </button>
            <button
              type="button"
              onClick={() => simulateBillingEvent('subscription.past_due')}
              className="rounded-[6px] border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1.5 text-xs font-medium text-[#92400E] hover:bg-[#FEF3C7]"
            >
              Simulate past_due (grace)
            </button>
            <button
              type="button"
              onClick={() => simulateBillingEvent('subscription.renewed')}
              className="rounded-[6px] border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-xs font-medium text-[#065F46] hover:bg-[#D1FAE5]"
            >
              Recover via renewed
            </button>
            <button
              type="button"
              onClick={() => simulateBillingEvent('subscription.cancelled')}
              className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-xs font-medium text-[#991B1B] hover:bg-[#FEE2E2]"
            >
              Cancel -&gt; downgrade Free
            </button>
          </div>

          {webhookLog.length > 0 && (
            <ul className="mt-4 space-y-1.5 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-[11.5px] text-[#334155]">
              {webhookLog.map((entry, idx) => (
                <li key={`${entry}-${idx}`}>{entry}</li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </ConsoleShell>
  );
}
