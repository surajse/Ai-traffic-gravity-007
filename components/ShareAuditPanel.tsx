'use client';

import { useState } from 'react';
import { Check, Copy, Link2, ShieldCheck, Terminal } from 'lucide-react';

interface ShareAuditPanelProps {
  domain: string;
  score: number;
  shareUrl: string;
  badgePath: string;
  badgeMarkdown: string;
  sdkSnippet: string;
}

type CopyTarget = 'link' | 'badge' | 'sdk';

export function ShareAuditPanel({
  domain,
  score,
  shareUrl,
  badgePath,
  badgeMarkdown,
  sdkSnippet,
}: ShareAuditPanelProps) {
  const [copied, setCopied] = useState<CopyTarget | null>(null);

  const handleCopy = async (target: CopyTarget, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(target);
      window.setTimeout(() => {
        setCopied((prev) => (prev === target ? null : prev));
      }, 1800);
    } catch {
      setCopied(null);
    }
  };

  return (
    <section
      aria-label="Share audit and embed badge"
      className="rounded-[12px] border border-[#E5E7EB] bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      <div className="flex flex-col gap-4 border-b border-[#E5E7EB] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-[-0.02em] text-[#0F172A]">
            Share report &amp; embed live badge
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            Deterministic scorecard link, CSP-sandboxed SVG README badge, and fail-open edge setup.
          </p>
        </div>

        <div className="flex items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-[#FAFAFB] px-4 py-2.5">
          <object
            data={badgePath}
            type="image/svg+xml"
            aria-label={`Live Gravity Score badge for ${domain}: ${score}/100`}
            className="h-6 max-w-full"
          >
            <span className="font-mono text-xs font-medium text-[#0F172A] tabular-nums">
              Gravity Score {score}/100
            </span>
          </object>
        </div>
      </div>

      <div className="mt-5 grid min-w-0 gap-4 md:grid-cols-2">
        <div className="min-w-0 rounded-[8px] border border-[#E5E7EB] bg-[#FAFAFB] p-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-[#0F172A]">
              <Link2 className="h-3.5 w-3.5 shrink-0 text-[#475569]" strokeWidth={1.5} />
              Share link
            </span>
            <button
              type="button"
              onClick={() => handleCopy('link', shareUrl)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#D1D5DB] hover:bg-[#F4F5F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              {copied === 'link' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.5} />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#475569]" strokeWidth={1.5} />
                  Copy Link
                </>
              )}
            </button>
          </div>
          <code className="block w-full max-w-full overflow-x-auto whitespace-nowrap rounded-[6px] bg-[#F4F5F7] px-3 py-2 font-mono text-xs text-[#0F172A]">
            {shareUrl}
          </code>
        </div>

        <div className="min-w-0 rounded-[8px] border border-[#E5E7EB] bg-[#FAFAFB] p-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-[#0F172A]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#475569]" strokeWidth={1.5} />
              README badge Markdown
            </span>
            <button
              type="button"
              onClick={() => handleCopy('badge', badgeMarkdown)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#D1D5DB] hover:bg-[#F4F5F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              {copied === 'badge' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.5} />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#475569]" strokeWidth={1.5} />
                  Copy Badge
                </>
              )}
            </button>
          </div>
          <code className="block w-full max-w-full overflow-x-auto whitespace-nowrap rounded-[6px] bg-[#F4F5F7] px-3 py-2 font-mono text-xs text-[#0F172A]">
            {badgeMarkdown}
          </code>
        </div>
      </div>

      <div className="mt-4 min-w-0 rounded-[8px] border border-[#E5E7EB] bg-[#FAFAFB] p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F172A]">
            <Terminal className="h-3.5 w-3.5 shrink-0 text-[#475569]" strokeWidth={1.5} />
            Track verified AI crawlers (<span className="font-mono">@aitrafficgravity/edge</span>)
          </span>
          <button
            type="button"
            onClick={() => handleCopy('sdk', sdkSnippet)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-[6px] bg-[#2563EB] px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-1"
          >
            {copied === 'sdk' ? (
              <>
                <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                Copy Snippet
              </>
            )}
          </button>
        </div>
        <pre className="w-full max-w-full overflow-x-auto rounded-[6px] bg-[#F4F5F7] p-3 font-mono text-xs leading-relaxed text-[#0F172A]">
          <code>{sdkSnippet}</code>
        </pre>
      </div>
    </section>
  );
}
