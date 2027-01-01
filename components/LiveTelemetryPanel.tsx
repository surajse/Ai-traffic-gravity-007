'use client';

import { useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useGravity } from '@/lib/store';

type TelemetryRange = '24h' | '7d' | '30d';

interface EngineBucketSummary {
  engine: string;
  hits: number;
}

interface HourBucketSummary {
  hourBucket: string;
  crawlerHits: number;
  referralHits: number;
  totalHits: number;
}

interface PathBucketSummary {
  path: string;
  hits: number;
  avgLatencyMs: number;
}

interface TelemetrySummary {
  totalHits: number;
  verifiedCrawlerHits: number;
  unverifiedCrawlerHits: number;
  referralHits: number;
  status402Hits: number;
  avgLatencyMs: number;
  byEngine: EngineBucketSummary[];
  byHour: HourBucketSummary[];
  topPaths: PathBucketSummary[];
}

interface LiveTelemetryPayload {
  domainId: string;
  orgId: string;
  range: TelemetryRange;
  since: string;
  summary: TelemetrySummary;
  rows: Array<Record<string, unknown>>;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const RANGE_OPTIONS: ReadonlyArray<{ value: TelemetryRange; label: string }> = [
  { value: '24h', label: 'Last 24 hours' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
];

function formatHourLabel(hourBucket: string, range: TelemetryRange): string {
  const iso = hourBucket.trim();
  if (iso.length >= 16) {
    if (range === '24h') {
      return `${iso.slice(11, 16)}Z`;
    }
    return `${iso.slice(5, 10)} ${iso.slice(11, 13)}h`;
  }
  return iso;
}

export function LiveTelemetryPanel() {
  const { liveSession, setLiveSession } = useGravity();
  const orgId = liveSession.orgId;
  const domainId = liveSession.domainId;
  const bearerToken = liveSession.bearerToken;
  const setOrgId = (next: string) => setLiveSession({ orgId: next });
  const setDomainId = (next: string) => setLiveSession({ domainId: next });
  const setBearerToken = (next: string) => setLiveSession({ bearerToken: next });
  const [range, setRange] = useState<TelemetryRange>('24h');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<LiveTelemetryPayload | null>(null);

  const handleLoadTelemetry = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setStatusMessage(null);

    const cleanOrgId = orgId.trim();
    const cleanDomainId = domainId.trim();
    const cleanToken = bearerToken.trim();

    if (!UUID_REGEX.test(cleanOrgId)) {
      setError('Enter a valid organization UUID before querying /api/telemetry.');
      return;
    }
    if (!UUID_REGEX.test(cleanDomainId)) {
      setError('Enter a valid domain UUID before querying /api/telemetry.');
      return;
    }
    if (!cleanToken) {
      setError('Enter a Bearer token (kept in memory only) to authenticate this request.');
      return;
    }

    setLoading(true);
    try {
      const params = new URLSearchParams({
        orgId: cleanOrgId,
        domainId: cleanDomainId,
        range,
      });

      const response = await fetch(`/api/telemetry?${params.toString()}`, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${cleanToken}`,
        },
      });

      const data = (await response.json().catch(() => ({}))) as Partial<LiveTelemetryPayload> & {
        error?: string;
      };

      if (!response.ok) {
        setTelemetry(null);
        setError(data.error ?? `Telemetry request failed with HTTP ${response.status}.`);
        return;
      }

      if (!data.summary || !Array.isArray(data.rows) || !data.range || !data.since) {
        setTelemetry(null);
        setError('Live telemetry response was missing required summary fields.');
        return;
      }

      setTelemetry({
        domainId: data.domainId ?? cleanDomainId,
        orgId: data.orgId ?? cleanOrgId,
        range: data.range,
        since: data.since,
        summary: data.summary,
        rows: data.rows,
      });
      setStatusMessage(
        data.rows.length === 0
          ? `Connected to live Cloudflare D1 (${data.range}). No hourly rollups recorded since ${data.since}.`
          : `Loaded ${data.rows.length} hourly ${data.rows.length === 1 ? 'rollup' : 'rollups'} from live Cloudflare D1 (${data.range}).`
      );
    } catch {
      setTelemetry(null);
      setError('Network error while loading live telemetry from /api/telemetry.');
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = () => {
    setBearerToken('');
    setTelemetry(null);
    setError(null);
    setStatusMessage(null);
  };

  const maxEngineHits =
    telemetry && telemetry.summary.byEngine.length > 0
      ? Math.max(1, ...telemetry.summary.byEngine.map((item) => item.hits))
      : 1;

  const chartSeries =
    telemetry?.summary.byHour.map((point) => ({
      ...point,
      label: formatHourLabel(point.hourBucket, telemetry.range),
    })) ?? [];

  return (
    <section
      aria-label="Live Cloudflare D1 telemetry"
      className="min-w-0 rounded-[12px] border border-[#E5E7EB] bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      <div className="flex flex-col gap-3 border-b border-[#E5E7EB] pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 shrink-0 text-[#2563EB]" strokeWidth={1.5} />
            <h2 className="text-sm font-semibold tracking-[-0.015em] text-[#0F172A]">
              Live Cloudflare D1 telemetry
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#475569]">
            Query real hourly AI crawler and referral rollups from{' '}
            <span className="font-mono">/api/telemetry</span>. Disconnect anytime to return to
            sample data preview.
          </p>
        </div>

        <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-[#F4F5F7] px-2.5 py-1 text-[11px] font-medium text-[#475569]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.5} />
          Token stays in memory
        </span>
      </div>

      <form onSubmit={handleLoadTelemetry} className="mt-5 grid min-w-0 gap-4 md:grid-cols-2">
        <label className="min-w-0 space-y-1.5">
          <span className="block text-xs font-medium text-[#0F172A]">Organization UUID</span>
          <input
            type="text"
            name="telemetryOrgId"
            value={orgId}
            onChange={(e) => setOrgId(e.target.value)}
            placeholder="11111111-1111-4111-8111-111111111111"
            autoComplete="off"
            spellCheck={false}
            className="w-full min-w-0 rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </label>

        <label className="min-w-0 space-y-1.5">
          <span className="block text-xs font-medium text-[#0F172A]">Domain UUID</span>
          <input
            type="text"
            name="telemetryDomainId"
            value={domainId}
            onChange={(e) => setDomainId(e.target.value)}
            placeholder="22222222-2222-4222-8222-222222222222"
            autoComplete="off"
            spellCheck={false}
            className="w-full min-w-0 rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </label>

        <label className="min-w-0 space-y-1.5">
          <span className="block text-xs font-medium text-[#0F172A]">
            Bearer token (admin secret or user JWT)
          </span>
          <input
            type="password"
            name="telemetryBearerToken"
            value={bearerToken}
            onChange={(e) => setBearerToken(e.target.value)}
            placeholder="Kept in transient memory only"
            autoComplete="off"
            spellCheck={false}
            className="w-full min-w-0 rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </label>

        <label className="min-w-0 space-y-1.5">
          <span className="block text-xs font-medium text-[#0F172A]">Time range</span>
          <select
            name="telemetryRange"
            value={range}
            onChange={(e) => setRange(e.target.value as TelemetryRange)}
            className="w-full min-w-0 rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 text-xs text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          >
            {RANGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-wrap items-center gap-2 md:col-span-2">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-1 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              strokeWidth={1.5}
            />
            <span>{loading ? 'Loading...' : 'Load Live Telemetry'}</span>
          </button>

          <button
            type="button"
            onClick={handleDisconnect}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#D1D5DB] hover:bg-[#FAFAFB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <X className="h-3.5 w-3.5 text-[#475569]" strokeWidth={1.5} />
            <span>Clear</span>
          </button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" strokeWidth={1.5} />
          <span className="min-w-0 break-words">{error}</span>
        </div>
      )}

      {statusMessage && !error && (
        <p className="mt-4 rounded-[8px] border border-[#E5E7EB] bg-[#FAFAFB] px-3.5 py-2 text-xs text-[#475569]">
          {statusMessage}
        </p>
      )}

      {telemetry && (
        <div className="mt-5 min-w-0 space-y-5 border-t border-[#E5E7EB] pt-5">
          {/* Deterministic KPI Row */}
          <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="min-w-0 rounded-[8px] border border-[#E5E7EB] bg-[#FAFAFB] p-3.5">
              <p className="text-[11px] font-medium text-[#64748B]">Total Hits</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#0F172A]">
                {telemetry.summary.totalHits.toLocaleString()}
              </p>
            </div>
            <div className="min-w-0 rounded-[8px] border border-[#E5E7EB] bg-[#FAFAFB] p-3.5">
              <p className="text-[11px] font-medium text-[#64748B]">Verified Crawlers</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#059669]">
                {telemetry.summary.verifiedCrawlerHits.toLocaleString()}
              </p>
            </div>
            <div className="min-w-0 rounded-[8px] border border-[#E5E7EB] bg-[#FAFAFB] p-3.5">
              <p className="text-[11px] font-medium text-[#64748B]">AI Referrals</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#2563EB]">
                {telemetry.summary.referralHits.toLocaleString()}
              </p>
            </div>
            <div className="min-w-0 rounded-[8px] border border-[#E5E7EB] bg-[#FAFAFB] p-3.5">
              <p className="text-[11px] font-medium text-[#64748B]">Avg Latency</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#0F172A]">
                {telemetry.summary.avgLatencyMs.toLocaleString()}
                <span className="ml-0.5 text-xs font-normal text-[#94A3B8]">ms</span>
              </p>
            </div>
            <div className="col-span-2 min-w-0 rounded-[8px] border border-[#E5E7EB] bg-[#FAFAFB] p-3.5 sm:col-span-1">
              <p className="text-[11px] font-medium text-[#64748B]">HTTP 402</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#D97706]">
                {telemetry.summary.status402Hits.toLocaleString()}
              </p>
            </div>
          </div>

          {telemetry.rows.length === 0 ? (
            <div className="rounded-[8px] border border-[#E5E7EB] bg-[#FAFAFB] px-4 py-8 text-center">
              <p className="text-xs font-medium text-[#0F172A]">
                No live hourly rollups found in this window
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Send an authenticated event to the edge worker or expand the time range to 7d or
                30d.
              </p>
            </div>
          ) : (
            <>
              {/* Hourly Rollup Chart */}
              <div className="min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[#0F172A]">
                      Hourly crawler vs. referral rollups
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      Since <span className="font-mono">{telemetry.since}</span> (UTC)
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-[#64748B]">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-[2px] bg-[#94A3B8]" />
                      Crawlers
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-0.5 w-3 bg-[#2563EB]" />
                      Referrals
                    </span>
                  </div>
                </div>

                <div className="mt-4 h-[220px] w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={chartSeries}
                      margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        width={40}
                        allowDecimals={false}
                        tick={{ fontSize: 10, fill: '#94A3B8' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #E5E7EB',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar
                        dataKey="crawlerHits"
                        name="Crawler Hits"
                        fill="#94A3B8"
                        maxBarSize={48}
                        radius={[3, 3, 0, 0]}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="referralHits"
                        name="Referral Hits"
                        stroke="#2563EB"
                        strokeWidth={2}
                        dot={{ r: 3, fill: '#2563EB', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                        activeDot={{ r: 4, fill: '#2563EB', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="grid min-w-0 gap-4 lg:grid-cols-12">
                {/* Engine Breakdown */}
                <div className="min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white p-4 lg:col-span-5">
                  <h3 className="text-xs font-semibold text-[#0F172A]">Hits by AI engine</h3>
                  <ul className="mt-3 space-y-2.5">
                    {telemetry.summary.byEngine.map((item) => {
                      const pct = Math.max(4, Math.round((item.hits / maxEngineHits) * 100));
                      return (
                        <li key={item.engine} className="min-w-0 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-mono text-[#0F172A]">{item.engine}</span>
                            <span className="shrink-0 font-mono tabular-nums text-[#475569]">
                              {item.hits.toLocaleString()}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F4F5F7]">
                            <div
                              className="h-full rounded-full bg-[#2563EB]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Top Paths Table */}
                <div className="min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white p-4 lg:col-span-7">
                  <h3 className="text-xs font-semibold text-[#0F172A]">Top crawled paths</h3>
                  <div className="mt-3 w-full max-w-full overflow-x-auto rounded-[6px] border border-[#E5E7EB]">
                    <table className="w-full min-w-0 border-collapse text-left text-xs">
                      <thead className="bg-[#FAFAFB] text-[#475569]">
                        <tr className="border-b border-[#E5E7EB]">
                          <th className="px-2.5 py-2 font-medium sm:px-3">Path</th>
                          <th className="whitespace-nowrap px-2.5 py-2 text-right font-medium sm:px-3">
                            Hits
                          </th>
                          <th className="whitespace-nowrap px-2.5 py-2 text-right font-medium sm:px-3">
                            Latency
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB] bg-white text-[#0F172A]">
                        {telemetry.summary.topPaths.map((row) => (
                          <tr key={row.path}>
                            <td className="max-w-[145px] truncate px-2.5 py-2 font-mono text-[#0F172A] sm:max-w-[240px] sm:px-3">
                              {row.path}
                            </td>
                            <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono tabular-nums text-[#475569] sm:px-3">
                              {row.hits.toLocaleString()}
                            </td>
                            <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono tabular-nums text-[#475569] sm:px-3">
                              {row.avgLatencyMs.toLocaleString()} ms
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
