'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Check, Copy, Download, Sparkles, ArrowRight } from 'lucide-react';
import type { GravityAuditResult } from '@/lib/types';

interface AuditScorecardProps {
  audit: GravityAuditResult;
  onTrackInConsole?: (audit: GravityAuditResult) => void;
  onApplyEnriched?: (next: GravityAuditResult) => void;
  compact?: boolean;
  showShareLink?: boolean;
}

type ArtifactTab = 'llms' | 'robots' | 'jsonld';

export function AuditScorecard({
  audit,
  onTrackInConsole,
  onApplyEnriched,
  compact = false,
  showShareLink = true,
}: AuditScorecardProps) {
  const [artifactTab, setArtifactTab] = useState<ArtifactTab>('llms');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [enriching, setEnriching] = useState(false);
  const [enrichError, setEnrichError] = useState<string | null>(null);
  const [enrichSummary, setEnrichSummary] = useState<string | null>(null);

  const scoreColor =
    audit.score >= 80 ? '#059669' : audit.score >= 55 ? '#D97706' : '#DC2626';

  const passCount = audit.checks.filter((c) => c.status === 'PASS').length;
  const failCount = audit.checks.filter((c) => c.status === 'FAIL').length;
  const blockedCount = audit.checks.filter((c) => c.status === 'BLOCKED').length;

  const activeArtifactContent =
    artifactTab === 'llms'
      ? audit.generatedLlmsTxt
      : artifactTab === 'robots'
        ? audit.generatedRobotsTxt
        : audit.generatedJsonLd;

  const activeFilename =
    artifactTab === 'llms'
      ? 'llms.txt'
      : artifactTab === 'robots'
        ? 'robots.txt'
        : 'schema.jsonld';

  const badgeMarkdown = `![AI Gravity Score: ${audit.score}/100](https://aitrafficgravity.com/api/badge/${encodeURIComponent(
    audit.hostname
  )}?score=${audit.score})`;

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const downloadFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleEnrich = async () => {
    setEnriching(true);
    setEnrichError(null);
    try {
      const failedChecks = audit.checks
        .filter((c) => c.status !== 'PASS')
        .map((c) => ({ title: c.title, evidence: c.evidence, fix: c.fix }));

      const res = await fetch('/api/generate-fixes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: audit.url,
          hostname: audit.hostname,
          score: audit.score,
          failedChecks,
          existingLlmsTxt: audit.generatedLlmsTxt,
          existingJsonLd: audit.generatedJsonLd,
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        llmsTxt?: string;
        robotsTxt?: string;
        jsonLd?: string;
        summary?: string;
      };

      if (!res.ok || !data.llmsTxt || !data.robotsTxt || !data.jsonLd) {
        setEnrichError(
          data.error || 'Could not enrich artifacts with Gemini right now.'
        );
        return;
      }

      setEnrichSummary(data.summary ?? null);
      if (onApplyEnriched) {
        onApplyEnriched({
          ...audit,
          generatedLlmsTxt: data.llmsTxt,
          generatedRobotsTxt: data.robotsTxt,
          generatedJsonLd: data.jsonLd,
          aiEnriched: true,
        });
      }
    } catch {
      setEnrichError('Network error while calling /api/generate-fixes.');
    } finally {
      setEnriching(false);
    }
  };

  const circumference = 2 * Math.PI * 36;
  const strokeDashoffset = circumference - (audit.score / 100) * circumference;

  return (
    <div className="overflow-hidden rounded-[12px] border border-[#E5E7EB] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      {/* Header Summary */}
      <div className="flex flex-col gap-6 border-b border-[#E5E7EB] p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-5">
          <div className="relative h-20 w-20 shrink-0">
            <svg viewBox="0 0 88 88" className="h-20 w-20 -rotate-90">
              <circle cx="44" cy="44" r="36" fill="none" stroke="#E5E7EB" strokeWidth="6" />
              <circle
                cx="44"
                cy="44"
                r="36"
                fill="none"
                stroke={scoreColor}
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-xl font-semibold tabular-nums text-[#0F172A]">
                {audit.score}
              </span>
              <span className="text-[10px] font-medium text-[#64748B]">/ 100</span>
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
              <span className="font-mono text-[#0F172A]">{audit.hostname}</span>
              <span aria-hidden="true">·</span>
              <span>Grade {audit.grade}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{audit.ttfbMs} ms TTFB</span>
              {audit.cached && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Cached</span>
                </>
              )}
            </div>
            <h2 className="mt-1 text-lg font-semibold tracking-[-0.02em] text-[#0F172A]">
              Deterministic Gravity Score
            </h2>
            <p className="mt-1 text-xs text-[#475569]">
              <span className="font-medium text-[#059669]">{passCount} Pass</span>
              <span className="mx-2 text-[#CBD5E1]">·</span>
              <span className="font-medium text-[#DC2626]">{failCount} Fail</span>
              {blockedCount > 0 && (
                <>
                  <span className="mx-2 text-[#CBD5E1]">·</span>
                  <span className="font-medium text-[#D97706]">{blockedCount} Blocked</span>
                </>
              )}
              <span className="mx-2 text-[#CBD5E1]">·</span>
              <span className="font-mono tabular-nums">{audit.wordCount} SSR words</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => copyText('badge', badgeMarkdown)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#D1D5DB] hover:bg-[#FAFAFB]"
          >
            {copiedKey === 'badge' ? (
              <Check className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.5} />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#64748B]" strokeWidth={1.5} />
            )}
            <span>{copiedKey === 'badge' ? 'Badge Copied' : 'Copy Badge MD'}</span>
          </button>

          {showShareLink && (
            <Link
              href={`/audit/${encodeURIComponent(audit.hostname)}`}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-medium text-[#2563EB] transition-colors hover:border-[#D1D5DB] hover:bg-[#EFF6FF]"
            >
              <span>Open shareable report</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </Link>
          )}

          {onTrackInConsole && (
            <button
              type="button"
              onClick={() => onTrackInConsole(audit)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-[6px] bg-[#0F172A] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E293B]"
            >
              <span>Track in Console</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      {/* 10 Checks Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#E5E7EB] bg-[#FAFAFB] text-[11px] font-medium text-[#64748B]">
              <th className="px-6 py-2.5">Check</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5">Evidence &amp; Fix Guidance</th>
              <th className="px-6 py-2.5 text-right">Points</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {audit.checks.map((check) => {
              const statusColor =
                check.status === 'PASS'
                  ? 'text-[#059669]'
                  : check.status === 'BLOCKED'
                    ? 'text-[#D97706]'
                    : 'text-[#DC2626]';
              return (
                <tr key={check.id} className="transition-colors hover:bg-[#FAFAFB]">
                  <td className="px-6 py-3 align-top">
                    <p className="text-[13px] font-medium text-[#0F172A]">{check.title}</p>
                    <p className="mt-0.5 text-[11px] text-[#94A3B8]">{check.category}</p>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <span className={`font-mono text-xs font-semibold ${statusColor}`}>
                      {check.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <p className="text-[12.5px] text-[#334155]">{check.evidence}</p>
                    {!compact && check.status !== 'PASS' && (
                      <p className="mt-1 text-[12px] text-[#64748B]">Fix: {check.fix}</p>
                    )}
                  </td>
                  <td className="px-6 py-3 text-right align-top font-mono text-xs tabular-nums text-[#475569]">
                    {check.score} / {check.weight}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Generated Artifacts */}
      <div className="border-t border-[#E5E7EB] p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="tablist"
            aria-label="Generated GEO artifacts"
            className="inline-flex w-fit items-center gap-1 rounded-[8px] bg-[#F4F5F7] p-1"
          >
            {(
              [
                { id: 'llms', label: 'llms.txt' },
                { id: 'robots', label: 'robots.txt' },
                { id: 'jsonld', label: 'JSON-LD Schema' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={artifactTab === tab.id}
                onClick={() => setArtifactTab(tab.id)}
                className={`whitespace-nowrap shrink-0 rounded-[6px] px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                  artifactTab === tab.id
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleEnrich}
              disabled={enriching}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-[6px] border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-medium text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>{enriching ? 'Drafting with Gemini...' : 'Enrich with Gemini'}</span>
            </button>
            <button
              type="button"
              onClick={() => copyText(artifactTab, activeArtifactContent)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#FAFAFB]"
            >
              {copiedKey === artifactTab ? (
                <Check className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.5} />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#64748B]" strokeWidth={1.5} />
              )}
              <span>{copiedKey === artifactTab ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={() => downloadFile(activeFilename, activeArtifactContent)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#FAFAFB]"
            >
              <Download className="h-3.5 w-3.5 text-[#64748B]" strokeWidth={1.5} />
              <span>Download</span>
            </button>
          </div>
        </div>

        {enrichError && (
          <div className="mt-3 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
            {enrichError}
          </div>
        )}

        {enrichSummary && (
          <div className="mt-3 rounded-[6px] border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2 text-xs text-[#065F46]">
            {enrichSummary}
          </div>
        )}

        <pre className="mt-4 max-h-[300px] overflow-auto rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 font-mono text-[12px] leading-relaxed text-[#1E293B]">
          <code>{activeArtifactContent}</code>
        </pre>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>Badge preview:</span>
            <span className="inline-flex items-center overflow-hidden rounded-[6px] border border-[#E5E7EB] bg-white text-[11px]">
              <span className="px-2.5 py-1 font-medium text-[#0F172A]">
                AI Gravity · {audit.hostname}
              </span>
              <span
                className="px-2.5 py-1 font-mono font-semibold tabular-nums"
                style={{
                  color: scoreColor,
                  backgroundColor:
                    audit.score >= 80 ? '#ECFDF5' : audit.score >= 55 ? '#FFFBEB' : '#FEF2F2',
                }}
              >
                {audit.score}/100
              </span>
            </span>
          </span>
          <span className="font-mono text-[11px] text-[#94A3B8]">
            Audited {audit.auditedAt.slice(0, 19).replace('T', ' ')} UTC
          </span>
        </div>
      </div>
    </div>
  );
}
