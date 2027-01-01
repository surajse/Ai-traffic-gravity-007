'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, AlertCircle, CheckCircle2, MinusCircle, RefreshCw } from 'lucide-react';

export interface HealthChecks {
  supabase: boolean;
  cloudflareKv: boolean;
  cloudflareD1: boolean;
  domainsAdminAuth: boolean;
  gemini: boolean;
  dodoWebhook: boolean;
}

interface HealthResponse {
  status?: string;
  version?: string;
  checks?: Partial<HealthChecks>;
}

const CHECK_ITEMS: ReadonlyArray<{
  key: keyof HealthChecks;
  label: string;
  description: string;
}> = [
  {
    key: 'supabase',
    label: 'Supabase RLS',
    description: 'Tenant auth, domains, and billing storage.',
  },
  {
    key: 'cloudflareKv',
    label: 'Cloudflare KV Sync',
    description: 'Edge keyhash:<sha256> lookup sync.',
  },
  {
    key: 'cloudflareD1',
    label: 'Cloudflare D1 Telemetry',
    description: 'Live hourly rollup queries on /api/telemetry.',
  },
  {
    key: 'domainsAdminAuth',
    label: 'Domains Admin Auth',
    description: 'Optional server-side admin bearer token.',
  },
  {
    key: 'gemini',
    label: 'Gemini (gemini-helium)',
    description: 'Semantic llms.txt & JSON-LD drafts only.',
  },
  {
    key: 'dodoWebhook',
    label: 'Dodo Webhook',
    description: 'Standard Webhooks raw-body HMAC key.',
  },
];

function isCompleteChecks(raw: Partial<HealthChecks> | undefined): raw is HealthChecks {
  if (!raw) return false;
  return CHECK_ITEMS.every((item) => typeof raw[item.key] === 'boolean');
}

interface FetchHealthOutcome {
  checks: HealthChecks | null;
  version: string | null;
  error: string | null;
}

async function fetchControlPlaneHealth(): Promise<FetchHealthOutcome> {
  try {
    const response = await fetch('/api/health', {
      method: 'GET',
      cache: 'no-store',
    });
    if (!response.ok) {
      return {
        checks: null,
        version: null,
        error: `Readiness check returned HTTP ${response.status}.`,
      };
    }
    const data = (await response.json().catch(() => ({}))) as HealthResponse;
    if (!isCompleteChecks(data.checks)) {
      return {
        checks: null,
        version: null,
        error: 'Readiness response was missing expected boolean check flags.',
      };
    }
    return {
      checks: data.checks,
      version: typeof data.version === 'string' ? data.version : null,
      error: null,
    };
  } catch {
    return {
      checks: null,
      version: null,
      error: 'Network error while contacting /api/health.',
    };
  }
}

export interface IntegrationReadinessCardProps {
  onStatusLoaded?: (checks: HealthChecks) => void;
}

export function IntegrationReadinessCard({ onStatusLoaded }: IntegrationReadinessCardProps) {
  const [checks, setChecks] = useState<HealthChecks | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState<string | null>(null);
  const onStatusLoadedRef = useRef(onStatusLoaded);

  useEffect(() => {
    onStatusLoadedRef.current = onStatusLoaded;
  }, [onStatusLoaded]);

  const applyOutcome = useCallback((outcome: FetchHealthOutcome) => {
    setChecks(outcome.checks);
    setVersion(outcome.version);
    setError(outcome.error);
    setLoading(false);
    if (outcome.checks) {
      onStatusLoadedRef.current?.(outcome.checks);
    }
  }, []);

  const handleRefresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    const outcome = await fetchControlPlaneHealth();
    applyOutcome(outcome);
  }, [applyOutcome]);

  useEffect(() => {
    let active = true;
    void fetchControlPlaneHealth().then((outcome) => {
      if (!active) return;
      applyOutcome(outcome);
    });
    return () => {
      active = false;
    };
  }, [applyOutcome]);

  const readyCount = checks
    ? CHECK_ITEMS.filter((item) => checks[item.key]).length
    : 0;

  return (
    <section
      aria-label="Integration readiness"
      className="min-w-0 rounded-[12px] border border-[#E5E7EB] bg-white p-5 sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-[#E5E7EB] pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 shrink-0 text-[#2563EB]" strokeWidth={1.5} />
            <h2 className="text-sm font-semibold text-[#0F172A]">Integration readiness</h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#475569]">
            Live boolean-only status from{' '}
            <span className="font-mono text-[#0F172A]">GET /api/health</span>. Zero secret values
            or resource IDs are ever exposed.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {checks && (
            <span className="rounded-[6px] border border-[#E5E7EB] bg-[#F4F5F7] px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums text-[#0F172A]">
              {readyCount}/{CHECK_ITEMS.length} ready{version ? ` · v${version}` : ''}
            </span>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleRefresh()}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#D1D5DB] hover:bg-[#FAFAFB] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#64748B] ${loading ? 'animate-spin' : ''}`}
              strokeWidth={1.5}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#B91C1C]"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
          <span className="min-w-0 break-words">{error}</span>
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CHECK_ITEMS.map((item) => {
          const isReady = checks ? checks[item.key] : null;
          return (
            <div
              key={item.key}
              className="min-w-0 rounded-[8px] border border-[#E5E7EB] bg-[#FAFAFB] p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 truncate text-xs font-semibold text-[#0F172A]">
                  {item.label}
                </p>
                {loading && isReady === null ? (
                  <span className="h-5 w-16 shrink-0 animate-pulse rounded-[6px] bg-[#E5E7EB]" />
                ) : isReady ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-[6px] border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#059669]">
                    <CheckCircle2 className="h-3 w-3" strokeWidth={1.5} />
                    <span>Ready</span>
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-[6px] border border-[#E5E7EB] bg-[#F4F5F7] px-2 py-0.5 text-[11px] font-medium text-[#475569]">
                    <MinusCircle className="h-3 w-3" strokeWidth={1.5} />
                    <span>Not set</span>
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#64748B]">
                {item.description}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
