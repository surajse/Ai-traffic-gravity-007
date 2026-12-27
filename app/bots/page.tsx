'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Copy, ExternalLink, Search } from 'lucide-react';
import { MarketingNav } from '@/components/marketing-nav';
import { AI_BOT_REGISTRY, buildRobotsSnippet } from '@/lib/bot-registry';
import type { BotPurpose } from '@/lib/types';

export default function BotsDirectoryPage() {
  const [search, setSearch] = useState('');
  const [purpose, setPurpose] = useState<'all' | BotPurpose>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return AI_BOT_REGISTRY.filter((bot) => {
      if (purpose !== 'all' && bot.purpose !== purpose) return false;
      if (
        q &&
        !bot.name.toLowerCase().includes(q) &&
        !bot.operator.toLowerCase().includes(q) &&
        !bot.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [purpose, search]);

  const copySnippet = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFB] text-[#0F172A]">
      <MarketingNav />

      <main className="mx-auto max-w-[1200px] px-6 py-14">
        <div className="max-w-[680px]">
          <p className="text-xs font-medium text-[#2563EB]">Verified crawler reference</p>
          <h1 className="mt-2 text-[32px] font-semibold tracking-[-0.03em] text-[#0F172A]">
            AI Bot Directory
          </h1>
          <p className="mt-2 text-[15px] leading-[1.6] text-[#475569]">
            Canonical reference of {AI_BOT_REGISTRY.length} major AI crawler User-Agents, vendor
            verification methods, and copy-paste robots.txt directives.
          </p>
        </div>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-[380px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
              strokeWidth={1.5}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search bots (e.g. ClaudeBot, OpenAI, Perplexity)"
              aria-label="Search AI bots"
              className="w-full rounded-[6px] border border-[#E5E7EB] bg-white py-2 pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="inline-flex w-fit flex-wrap items-center gap-0.5 rounded-[8px] bg-[#F4F5F7] p-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'search', label: 'Search' },
                { id: 'training', label: 'Training' },
                { id: 'user_fetch', label: 'User Fetch' },
                { id: 'mixed', label: 'Mixed' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPurpose(opt.id)}
                className={`whitespace-nowrap shrink-0 rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors ${
                  purpose === opt.id
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.length === 0 ? (
            <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-12 text-center text-sm text-[#64748B] md:col-span-2">
              No bots matched &ldquo;{search}&rdquo;.
            </div>
          ) : (
            filtered.map((bot) => {
              const snippet = buildRobotsSnippet(bot, bot.purpose !== 'training');
              return (
                <article
                  key={bot.id}
                  className="flex flex-col justify-between rounded-[12px] border border-[#E5E7EB] bg-white p-5"
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-3">
                      <h2 className="font-mono text-sm font-semibold text-[#0F172A]">
                        <Link
                          href={`/bots/${bot.slug}`}
                          className="transition-colors hover:text-[#2563EB]"
                        >
                          {bot.name}
                        </Link>
                      </h2>
                      <span className="whitespace-nowrap text-xs text-[#64748B]">
                        {bot.operator} · {bot.purpose.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="mt-2 text-[13px] leading-relaxed text-[#475569]">
                      {bot.description}
                    </p>
                    <p className="mt-3 text-[11.5px] text-[#64748B]">
                      Verification: <span className="text-[#334155]">{bot.verificationMethod}</span>
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
                    <button
                      type="button"
                      onClick={() => copySnippet(bot.id, snippet)}
                      className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#FAFAFB]"
                    >
                      {copiedId === bot.id ? (
                        <Check className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.5} />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-[#64748B]" strokeWidth={1.5} />
                      )}
                      <span>{copiedId === bot.id ? 'Snippet Copied' : 'Copy robots.txt'}</span>
                    </button>

                    <div className="flex items-center gap-3">
                      <Link
                        href={`/bots/${bot.slug}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#0F172A] hover:text-[#2563EB]"
                      >
                        <span>Details</span>
                        <ArrowRight className="h-3 w-3" strokeWidth={1.5} />
                      </Link>
                      <a
                        href={bot.officialDocsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                      >
                        <span>Vendor docs</span>
                        <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
                      </a>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </main>
    </div>
  );
}
