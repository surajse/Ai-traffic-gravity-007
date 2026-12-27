'use client';

import { useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { ConsoleShell } from '@/components/console-shell';
import { AuditScorecard } from '@/components/audit-scorecard';
import { useGravity } from '@/lib/store';
import type { GravityAuditResult } from '@/lib/types';

export default function AuditPage() {
  const { activeDomain, audits, latestAudit, recordAudit, addOrSelectDomainFromAudit } =
    useGravity();
  const [urlInput, setUrlInput] = useState(`https://${activeDomain.hostname}`);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(latestAudit?.id ?? null);

  const displayedAudit =
    audits.find((a) => a.id === selectedId) ?? latestAudit ?? audits[0] ?? null;

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = urlInput.trim();
    if (!target) {
      setError('Enter a valid URL to run the deterministic Gravity Audit.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target, forceRefresh: true }),
      });
      const data = (await res.json()) as GravityAuditResult & { error?: string };
      if (!res.ok) {
        setError(data.error || 'Audit failed.');
        return;
      }
      recordAudit(data);
      setSelectedId(data.id);
    } catch {
      setError('Network error while running /api/audit.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ConsoleShell
      title="Gravity Audit"
      breadcrumb={`Domains / ${activeDomain.hostname} / Gravity Audit`}
    >
      <form
        onSubmit={handleScan}
        className="flex flex-col gap-2 rounded-[12px] border border-[#E5E7EB] bg-white p-3 sm:flex-row sm:items-center"
      >
        <label htmlFor="console-audit-url" className="sr-only">
          URL to audit
        </label>
        <div className="flex flex-1 items-center gap-2.5 px-2.5 py-1">
          <Search className="h-4 w-4 shrink-0 text-[#94A3B8]" strokeWidth={1.5} />
          <input
            id="console-audit-url"
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://example.com"
            className="w-full bg-transparent font-mono text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-[6px] bg-[#2563EB] px-4 text-xs font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-60"
        >
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />}
          <span>{loading ? 'Auditing...' : 'Run Deterministic Audit'}</span>
        </button>
      </form>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]"
        >
          {error}
        </div>
      )}

      {audits.length > 1 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#64748B]">Recent audits:</span>
          {audits.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className={`rounded-[6px] border px-2.5 py-1 font-mono text-xs transition-colors ${
                displayedAudit?.id === item.id
                  ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-[#E5E7EB] bg-white text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {item.hostname} · {item.score}
            </button>
          ))}
        </div>
      )}

      <div className="mt-6">
        {displayedAudit ? (
          <AuditScorecard
            audit={displayedAudit}
            onTrackInConsole={(audit) => addOrSelectDomainFromAudit(audit)}
            onApplyEnriched={(next) => {
              recordAudit(next);
              setSelectedId(next.id);
            }}
          />
        ) : (
          <div className="rounded-[12px] border border-[#E5E7EB] bg-white px-6 py-12 text-center text-sm text-[#64748B]">
            Run your first audit above to inspect deterministic scores and generated artifacts.
          </div>
        )}
      </div>
    </ConsoleShell>
  );
}
