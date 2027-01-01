'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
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
import { ArrowRight, RotateCcw, Trash2, Zap } from 'lucide-react';
import { ConsoleShell } from '@/components/console-shell';
import { LiveTelemetryPanel } from '@/components/LiveTelemetryPanel';
import { WorkspaceSessionBar } from '@/components/WorkspaceSessionBar';
import { useGravity } from '@/lib/store';
import {
  SAMPLE_TIME_SERIES_24H,
  SAMPLE_TIME_SERIES_30D,
  SAMPLE_TIME_SERIES_7D,
} from '@/lib/sample-data';

type RangeKey = '24h' | '7d' | '30d';
type ViewMode = 'founder' | 'engineer';

export default function DashboardPage() {
  const {
    activeDomain,
    activeEvents,
    latestAudit,
    sampleDataActive,
    sendTestBotEvent,
    clearTelemetryEvents,
    restoreSampleData,
  } = useGravity();

  const [range, setRange] = useState<RangeKey>('7d');
  const [viewMode, setViewMode] = useState<ViewMode>('founder');
  const [lastSentMessage, setLastSentMessage] = useState<string | null>(null);

  const handleSendTest = () => {
    const evt = sendTestBotEvent(activeDomain.id);
    setLastSentMessage(`${evt.botName} hit ${evt.path} (${evt.statusCode})`);
    setTimeout(() => setLastSentMessage(null), 3000);
  };

  const chartData = useMemo(() => {
    const base =
      range === '24h'
        ? SAMPLE_TIME_SERIES_24H
        : range === '30d'
          ? SAMPLE_TIME_SERIES_30D
          : SAMPLE_TIME_SERIES_7D;
    if (activeEvents.length === 0) return [];
    const extraCrawlers = activeEvents.filter((e) => e.actorType === 'crawler').length * 6;
    const extraRefs = activeEvents.filter((e) => e.actorType === 'human_referral').length * 2;
    return base.map((point, idx) =>
      idx === base.length - 1
        ? { ...point, openai: point.openai + extraCrawlers, referrals: point.referrals + extraRefs }
        : point
    );
  }, [activeEvents, range]);

  const crawlerHits = useMemo(() => {
    const sumBase = chartData.reduce(
      (acc, d) => acc + d.openai + d.anthropic + d.perplexity + d.google_ai,
      0
    );
    return sumBase;
  }, [chartData]);

  const humanReferrals = useMemo(
    () => chartData.reduce((acc, d) => acc + d.referrals, 0),
    [chartData]
  );

  const errorRate = useMemo(() => {
    if (activeEvents.length === 0) return '0.0%';
    const errors = activeEvents.filter(
      (e) => e.statusClass === '4xx' || e.statusClass === '5xx'
    ).length;
    return `${((errors / activeEvents.length) * 100).toFixed(1)}%`;
  }, [activeEvents]);

  const topFixes = useMemo(() => {
    if (!latestAudit) return [];
    const failing = latestAudit.checks.filter((c) => c.status !== 'PASS');
    if (failing.length > 0) {
      return failing.slice(0, 3).map((c) => ({
        id: c.id,
        title: c.title,
        detail: viewMode === 'founder' ? c.impact : c.evidence,
        cta: 'Open Auditor',
        href: '/audit',
        points: `+${c.weight - c.score} pts`,
      }));
    }
    return [
      {
        id: 'policy_review',
        title: 'Review training vs. search crawler policy',
        detail:
          viewMode === 'founder'
            ? 'Route scrapers to HTTP 402 while keeping search citation bots open.'
            : 'Configure per-bot actions inside Worker KV policy matrix.',
        cta: 'Configure Policies',
        href: '/policies',
        points: 'Optional',
      },
    ];
  }, [latestAudit, viewMode]);

  return (
    <ConsoleShell
      title="Overview"
      breadcrumb={`Domains / ${activeDomain.hostname} / Overview`}
      actions={
        <>
          <div
            role="group"
            aria-label="Audience view"
            className="inline-flex items-center gap-0.5 rounded-[6px] bg-[#F4F5F7] p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode('founder')}
              className={`whitespace-nowrap shrink-0 rounded-[5px] px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'founder'
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Founder View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('engineer')}
              className={`whitespace-nowrap shrink-0 rounded-[5px] px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'engineer'
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Engineer View
            </button>
          </div>
          <button
            type="button"
            onClick={handleSendTest}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-[6px] bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8]"
          >
            <Zap className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Send Test Bot Event</span>
          </button>
        </>
      }
    >
      {lastSentMessage && (
        <div
          role="status"
          className="mb-4 rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2 text-xs font-medium text-[#065F46]"
        >
          Recorded test event: {lastSentMessage}
        </div>
      )}

      {sampleDataActive && activeEvents.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
          <span>Showing deterministic sample telemetry preview for local exploration.</span>
          <button
            type="button"
            onClick={clearTelemetryEvents}
            className="inline-flex items-center gap-1 font-medium text-[#475569] hover:text-[#0F172A]"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Test empty state</span>
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-5">
          <p className="text-xs font-medium text-[#64748B]">Gravity Score</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {activeDomain.latestScore ?? '—'}
            <span className="ml-1 text-sm font-normal text-[#94A3B8]">/ 100</span>
          </p>
          <p className="mt-1.5 text-xs text-[#059669]">Deterministic audit</p>
        </div>
        <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-5">
          <p className="text-xs font-medium text-[#64748B]">AI Crawler Hits ({range})</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {crawlerHits.toLocaleString()}
          </p>
          <p className="mt-1.5 text-xs text-[#64748B]">
            {viewMode === 'founder' ? 'Across 4 major AI engines' : 'Aggregated hourly D1 rollups'}
          </p>
        </div>
        <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-5">
          <p className="text-xs font-medium text-[#64748B]">Human AI Referrals ({range})</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {humanReferrals.toLocaleString()}
          </p>
          <p className="mt-1.5 text-xs text-[#2563EB]">
            {viewMode === 'founder' ? 'Direct visits from AI answers' : 'Cookie-less HTTP referrer match'}
          </p>
        </div>
        <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-5">
          <p className="text-xs font-medium text-[#64748B]">Bot Error Rate</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {errorRate}
          </p>
          <p className="mt-1.5 text-xs text-[#64748B]">4xx / 5xx responses seen by bots</p>
        </div>
      </div>

      {activeEvents.length === 0 ? (
        <div className="mt-6 rounded-[12px] border border-[#E5E7EB] bg-white px-6 py-16 text-center">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Waiting for your first AI crawler or referral event
          </h2>
          <p className="mx-auto mt-2 max-w-[440px] text-sm text-[#475569]">
            Send a synthetic bot hit right now to verify your dashboard pipeline, or restore the
            interactive sample telemetry dataset.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleSendTest}
              className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8]"
            >
              <Zap className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Send Test Bot Event</span>
            </button>
            <button
              type="button"
              onClick={restoreSampleData}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#FAFAFB]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Load Sample Telemetry</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Hero Chart */}
          <div className="mt-6 rounded-[12px] border border-[#E5E7EB] bg-white p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  AI bot crawls vs. human AI referrals
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Stacked crawler hits (left axis) compared with human referral visits (right axis).
                </p>
              </div>
              <div
                role="group"
                aria-label="Date range"
                className="inline-flex w-fit items-center gap-0.5 rounded-[6px] bg-[#F4F5F7] p-0.5"
              >
                {(['24h', '7d', '30d'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRange(r)}
                    className={`rounded-[5px] px-2.5 py-1 font-mono text-xs font-medium transition-colors ${
                      range === r
                        ? 'bg-white text-[#0F172A] shadow-sm'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 10, right: 4, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="left" width={54} tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="right" width={36} orientation="right" tick={{ fontSize: 11, fill: '#2563EB' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E5E7EB',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar yAxisId="left" dataKey="openai" name="OpenAI" stackId="bots" fill="#0F172A" />
                  <Bar yAxisId="left" dataKey="anthropic" name="Anthropic" stackId="bots" fill="#475569" />
                  <Bar yAxisId="left" dataKey="perplexity" name="Perplexity" stackId="bots" fill="#94A3B8" />
                  <Bar yAxisId="left" dataKey="google_ai" name="Google AI" stackId="bots" fill="#CBD5E1" radius={[4, 4, 0, 0]} />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="referrals"
                    name="Human Referrals"
                    stroke="#2563EB"
                    strokeWidth={2}
                    dot={{ r: 3, fill: '#2563EB' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Action Queue */}
          <div className="mt-6 rounded-[12px] border border-[#E5E7EB] bg-white">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-6 py-4">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Top fixes ranked by impact
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  {viewMode === 'founder'
                    ? 'Plain-language recommendations derived from your latest Gravity Audit.'
                    : 'Actionable HTTP, robots.txt, and schema evidence from latest snapshot.'}
                </p>
              </div>
              <Link
                href="/traffic"
                className="whitespace-nowrap shrink-0 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
              >
                Inspect live logs
              </Link>
            </div>
            <div className="divide-y divide-[#E5E7EB]">
              {topFixes.map((fix) => (
                <div
                  key={fix.id}
                  className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F172A]">
                      {fix.title}
                      <span className="ml-2 font-mono text-xs font-normal text-[#D97706]">
                        {fix.points}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-[#475569]">{fix.detail}</p>
                  </div>
                  <Link
                    href={fix.href}
                    className="inline-flex w-fit items-center gap-1 whitespace-nowrap shrink-0 rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#FAFAFB]"
                  >
                    <span>{fix.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="mt-6 min-w-0">
        <WorkspaceSessionBar />
      </div>

      <div className="mt-6 min-w-0">
        <LiveTelemetryPanel />
      </div>
    </ConsoleShell>
  );
}
