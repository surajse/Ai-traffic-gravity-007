'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Download, Search, X, Zap } from 'lucide-react';
import { ConsoleShell } from '@/components/console-shell';
import { LiveTelemetryPanel } from '@/components/LiveTelemetryPanel';
import { WorkspaceSessionBar } from '@/components/WorkspaceSessionBar';
import { useGravity } from '@/lib/store';
import type { ActorType, BotEngine, RawTelemetryEvent } from '@/lib/types';

export default function TrafficPage() {
  const { activeDomain, activeEvents, sendTestBotEvent } = useGravity();
  const [search, setSearch] = useState('');
  const [actorFilter, setActorFilter] = useState<'all' | ActorType>('all');
  const [engineFilter, setEngineFilter] = useState<'all' | BotEngine>('all');
  const [verifiedFilter, setVerifiedFilter] = useState<'all' | 'verified' | 'unverified'>('all');
  const [selectedEvent, setSelectedEvent] = useState<RawTelemetryEvent | null>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);
  const closeDrawerButtonRef = useRef<HTMLButtonElement | null>(null);

  const openEventDrawer = useCallback((event: RawTelemetryEvent, trigger?: HTMLElement | null) => {
    lastTriggerRef.current =
      trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setSelectedEvent(event);
  }, []);

  const closeEventDrawer = useCallback(() => {
    setSelectedEvent(null);
    lastTriggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!selectedEvent) return;
    closeDrawerButtonRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeEventDrawer();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeEventDrawer, selectedEvent]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeEvents.filter((event) => {
      if (actorFilter !== 'all' && event.actorType !== actorFilter) return false;
      if (engineFilter !== 'all' && event.engine !== engineFilter) return false;
      if (verifiedFilter === 'verified' && !event.botVerified) return false;
      if (verifiedFilter === 'unverified' && event.botVerified) return false;
      if (
        q &&
        !event.path.toLowerCase().includes(q) &&
        !event.botName.toLowerCase().includes(q) &&
        !event.userAgent.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [activeEvents, actorFilter, engineFilter, search, verifiedFilter]);

  const exportCsv = () => {
    const header = 'timestamp,actor_type,engine,bot_name,verified,path,status_code,latency_ms';
    const rows = filtered.map(
      (e) =>
        `${e.timestamp},${e.actorType},${e.engine},"${e.botName}",${e.botVerified},"${e.path}",${e.statusCode},${e.latencyMs}`
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDomain.hostname}-ai-traffic.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <ConsoleShell
      title="Live AI Traffic"
      breadcrumb={`Domains / ${activeDomain.hostname} / AI Traffic`}
      actions={
        <>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#FAFAFB]"
          >
            <Download className="h-3.5 w-3.5 text-[#64748B]" strokeWidth={1.5} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => sendTestBotEvent(activeDomain.id)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-[6px] bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1D4ED8]"
          >
            <Zap className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Send Test Bot Event</span>
          </button>
        </>
      }
    >
      {/* Filters Bar */}
      <div className="flex flex-col gap-3 rounded-[12px] border border-[#E5E7EB] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-[360px]">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
            strokeWidth={1.5}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by path, bot name, or user-agent"
            aria-label="Filter traffic events"
            className="w-full rounded-[6px] border border-[#E5E7EB] bg-[#FAFAFB] py-1.5 pl-9 pr-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-0.5 rounded-[6px] bg-[#F4F5F7] p-0.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'crawler', label: 'Crawlers' },
                { id: 'human_referral', label: 'Referrals' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setActorFilter(opt.id)}
                className={`whitespace-nowrap shrink-0 rounded-[5px] px-2.5 py-1 text-xs font-medium ${
                  actorFilter === opt.id
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={engineFilter}
            onChange={(e) => setEngineFilter(e.target.value as 'all' | BotEngine)}
            aria-label="Filter by AI engine"
            className="rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">All engines</option>
            <option value="openai">OpenAI</option>
            <option value="anthropic">Anthropic</option>
            <option value="perplexity">Perplexity</option>
            <option value="google_ai">Google AI</option>
          </select>

          <select
            value={verifiedFilter}
            onChange={(e) =>
              setVerifiedFilter(e.target.value as 'all' | 'verified' | 'unverified')
            }
            aria-label="Filter by verification status"
            className="rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">All verification</option>
            <option value="verified">Verified only</option>
            <option value="unverified">Unverified UA</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="mt-4 overflow-hidden rounded-[12px] border border-[#E5E7EB] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#FAFAFB] font-medium text-[#64748B]">
                <th className="px-5 py-2.5">Actor / Bot</th>
                <th className="px-4 py-2.5">Verification</th>
                <th className="px-4 py-2.5">Path</th>
                <th className="px-4 py-2.5">HTTP</th>
                <th className="px-4 py-2.5 text-right">Latency</th>
                <th className="px-5 py-2.5 text-right">Time (UTC)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-[#64748B]">
                    No events match your current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((event) => {
                  const statusColor =
                    event.statusClass === '2xx'
                      ? 'text-[#059669]'
                      : event.statusClass === '402'
                        ? 'text-[#D97706]'
                        : 'text-[#DC2626]';
                  return (
                    <tr
                      key={event.id}
                      onClick={(e) => {
                        const rowButton = e.currentTarget.querySelector('button');
                        openEventDrawer(
                          event,
                          rowButton instanceof HTMLElement ? rowButton : e.currentTarget
                        );
                      }}
                      className="h-10 cursor-pointer transition-colors hover:bg-[#FAFAFB]"
                    >
                      <td className="px-5 py-2.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEventDrawer(event, e.currentTarget);
                          }}
                          className="text-left font-medium text-[#0F172A] hover:text-[#2563EB]"
                        >
                          {event.botName}
                        </button>
                        <span className="ml-2 text-[#94A3B8]">
                          {event.actorType === 'crawler' ? 'Crawler' : 'Referral'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-[#475569]">
                        {event.botVerified ? (
                          <span className="font-medium text-[#059669]">Verified</span>
                        ) : (
                          <span className="font-medium text-[#D97706]">Unverified</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[#0F172A]">{event.path}</td>
                      <td className={`px-4 py-2.5 font-mono font-semibold tabular-nums ${statusColor}`}>
                        {event.statusCode}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#475569]">
                        {event.latencyMs} ms
                      </td>
                      <td className="px-5 py-2.5 text-right font-mono tabular-nums text-[#94A3B8]">
                        {event.timestamp.slice(11, 19)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-6 min-w-0">
        <WorkspaceSessionBar />
      </div>

      <div className="mt-6 min-w-0">
        <LiveTelemetryPanel />
      </div>

      {/* Right Slide-Over Inspection Drawer */}
      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/20 backdrop-blur-[1px]"
          onClick={closeEventDrawer}
          role="dialog"
          aria-modal="true"
          aria-labelledby="traffic-drawer-title"
        >
          <div
            className="flex h-full w-full max-w-[440px] flex-col border-l border-[#E5E7EB] bg-white shadow-[-8px_0_24px_rgba(15,23,42,0.06)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-6 py-4">
              <div>
                <p className="font-mono text-[11px] text-[#64748B]">{selectedEvent.id}</p>
                <h2 id="traffic-drawer-title" className="text-base font-semibold text-[#0F172A]">
                  {selectedEvent.botName}
                </h2>
              </div>
              <button
                ref={closeDrawerButtonRef}
                type="button"
                onClick={closeEventDrawer}
                aria-label="Close inspection drawer"
                className="rounded-[6px] p-1.5 text-[#64748B] hover:bg-[#F4F5F7] hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6 text-sm">
              <dl className="divide-y divide-[#E5E7EB] border-y border-[#E5E7EB] text-xs">
                <div className="flex justify-between py-2.5">
                  <dt className="text-[#64748B]">Path</dt>
                  <dd className="font-mono font-medium text-[#0F172A]">{selectedEvent.path}</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-[#64748B]">HTTP Status</dt>
                  <dd className="font-mono font-semibold text-[#0F172A]">
                    {selectedEvent.statusCode} ({selectedEvent.statusClass})
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-[#64748B]">Latency</dt>
                  <dd className="font-mono tabular-nums text-[#0F172A]">
                    {selectedEvent.latencyMs} ms
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-[#64748B]">Verification</dt>
                  <dd className="text-right text-[#0F172A]">
                    {selectedEvent.botVerified ? 'Verified' : 'Unverified'} ·{' '}
                    {selectedEvent.verificationMethod}
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-[#64748B]">Engine</dt>
                  <dd className="font-mono text-[#0F172A]">{selectedEvent.engine}</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-[#64748B]">Timestamp</dt>
                  <dd className="font-mono tabular-nums text-[#0F172A]">
                    {selectedEvent.timestamp.replace('T', ' ').slice(0, 19)} UTC
                  </dd>
                </div>
                {selectedEvent.referrer && (
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#64748B]">Referrer</dt>
                    <dd className="font-mono text-[#2563EB]">{selectedEvent.referrer}</dd>
                  </div>
                )}
              </dl>

              <div>
                <p className="text-xs font-medium text-[#64748B]">User-Agent Header</p>
                <pre className="mt-2 whitespace-pre-wrap break-all rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-[11.5px] text-[#334155]">
                  {selectedEvent.userAgent}
                </pre>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#E5E7EB] px-6 py-4">
              <Link
                href="/policies"
                className="rounded-[6px] bg-[#0F172A] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E293B]"
              >
                Edit Edge Policy
              </Link>
            </div>
          </div>
        </div>
      )}
    </ConsoleShell>
  );
}
