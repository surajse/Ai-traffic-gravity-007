import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, ExternalLink, ShieldCheck } from 'lucide-react';
import { MarketingNav } from '@/components/marketing-nav';
import { CopySnippetButton } from '@/components/copy-snippet-button';
import { AI_BOT_REGISTRY, buildRobotsSnippet } from '@/lib/bot-registry';
import { buildSafeJsonLdScript, getSiteBaseUrl } from '@/lib/geo-dogfood';
import type { BotAction, PolicyPresetId } from '@/lib/types';

interface BotDetailPageProps {
  params: Promise<{ slug: string }>;
}

const PRESET_META: Array<{ id: PolicyPresetId; label: string; description: string }> = [
  {
    id: 'visibility',
    label: 'Visibility First',
    description: 'Maximizes citations across AI search and user-fetch tools.',
  },
  {
    id: 'protect_training',
    label: 'Protect Training',
    description: 'Allows search citations while restricting model-training crawlers.',
  },
  {
    id: 'monetize_402',
    label: 'Monetize HTTP 402',
    description: 'Routes training scrapers to HTTP 402 or Markdown mirrors.',
  },
];

function formatActionLabel(action: BotAction): { text: string; tone: string } {
  switch (action) {
    case 'allow':
      return { text: 'Allow', tone: 'text-[#059669] bg-[#ECFDF5] border-[#A7F3D0]' };
    case 'markdown':
      return { text: 'Markdown Mirror', tone: 'text-[#2563EB] bg-[#EFF6FF] border-[#BFDBFE]' };
    case 'rate_limit':
      return { text: 'Rate Limit', tone: 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A]' };
    case 'charge_402':
      return { text: 'HTTP 402', tone: 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A]' };
    case 'block':
      return { text: 'Block (403)', tone: 'text-[#B91C1C] bg-[#FEF2F2] border-[#FECACA]' };
  }
}

export function generateStaticParams() {
  return AI_BOT_REGISTRY.map((bot) => ({ slug: bot.slug }));
}

export async function generateMetadata({ params }: BotDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const bot = AI_BOT_REGISTRY.find((entry) => entry.slug === slug);
  if (!bot) {
    return { title: 'Bot Not Found — AI Traffic Gravity' };
  }

  const baseUrl = getSiteBaseUrl();
  const canonicalUrl = `${baseUrl}/bots/${bot.slug}`;
  const title = `${bot.name} (${bot.operator}) — AI Crawler Reference | AI Traffic Gravity`;
  const description = `${bot.description} Includes verified User-Agent string, ${bot.operator} IP/rDNS verification guidance, robots.txt snippets, and default HTTP 402 edge policies.`;

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      type: 'article',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function BotDetailPage({ params }: BotDetailPageProps) {
  const { slug } = await params;
  const bot = AI_BOT_REGISTRY.find((entry) => entry.slug === slug);
  if (!bot) {
    notFound();
  }

  const baseUrl = getSiteBaseUrl();
  const canonicalUrl = `${baseUrl}/bots/${bot.slug}`;
  const allowSnippet = buildRobotsSnippet(bot, true);
  const blockSnippet = buildRobotsSnippet(bot, false);

  const relatedBots = AI_BOT_REGISTRY.filter(
    (entry) =>
      entry.slug !== bot.slug &&
      (entry.engine === bot.engine || entry.purpose === bot.purpose)
  ).slice(0, 4);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: `${bot.name} AI Crawler Reference & robots.txt Policy`,
    description: bot.description,
    url: canonicalUrl,
    mainEntityOfPage: canonicalUrl,
    author: {
      '@type': 'Organization',
      name: 'AI Traffic Gravity',
      url: baseUrl,
    },
    publisher: {
      '@type': 'Organization',
      name: 'AI Traffic Gravity',
      url: baseUrl,
    },
    about: {
      '@type': 'SoftwareApplication',
      name: bot.name,
      applicationCategory: 'WebCrawler',
      operatingSystem: 'Web',
      provider: {
        '@type': 'Organization',
        name: bot.operator,
        url: bot.officialDocsUrl,
      },
    },
    dateModified: '2026-12-27',
  };

  return (
    <div className="min-h-screen bg-[#FAFAFB] text-[#0F172A]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: buildSafeJsonLdScript(jsonLd) }}
      />

      <MarketingNav />

      <main className="mx-auto max-w-[960px] px-6 py-12 sm:py-16">
        <Link
          href="/bots"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] transition-colors hover:text-[#0F172A]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Back to AI Bot Directory</span>
        </Link>

        <header className="mt-6 rounded-[12px] border border-[#E5E7EB] bg-white p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[#475569]">
            <span className="text-[#2563EB]">{bot.operator}</span>
            <span className="text-[#CBD5E1]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono">{bot.engine}</span>
            <span className="text-[#CBD5E1]" aria-hidden="true">
              ·
            </span>
            <span className="capitalize">{bot.purpose.replace('_', ' ')} crawler</span>
          </div>

          <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h1 className="font-mono text-[28px] font-semibold tracking-[-0.03em] text-[#0F172A] sm:text-[34px]">
                {bot.name}
              </h1>
              <p className="mt-2 max-w-[640px] text-[15px] leading-[1.6] text-[#475569]">
                {bot.description}
              </p>
            </div>
            <a
              href={bot.officialDocsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#D1D5DB] hover:bg-[#FAFAFB]"
            >
              <span>Official Vendor Docs</span>
              <ExternalLink className="h-3.5 w-3.5 text-[#64748B]" strokeWidth={1.5} />
            </a>
          </div>

          <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-[#E5E7EB] pt-5 sm:grid-cols-3">
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B]">
                User-Agent Token
              </dt>
              <dd className="mt-1 font-mono text-sm font-medium text-[#0F172A]">
                {bot.userAgentMatch}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B]">
                Verification Method
              </dt>
              <dd className="mt-1 flex items-center gap-1.5 text-sm text-[#0F172A]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#059669]" strokeWidth={1.5} />
                <span>{bot.verificationMethod}</span>
              </dd>
            </div>
          </dl>
        </header>

        <section className="mt-6 rounded-[12px] border border-[#E5E7EB] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold tracking-[-0.02em] text-[#0F172A]">
                Sample User-Agent Header
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Never trust User-Agent alone—pair with published IP ranges or reverse DNS.
              </p>
            </div>
            <CopySnippetButton text={bot.sampleUserAgent} label="Copy User-Agent" />
          </div>
          <pre className="mt-3 overflow-x-auto rounded-[8px] border border-[#E5E7EB] bg-[#F4F5F7] p-3.5 font-mono text-xs leading-relaxed text-[#0F172A]">
            {bot.sampleUserAgent}
          </pre>
        </section>

        <section className="mt-6 rounded-[12px] border border-[#E5E7EB] bg-white p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold tracking-[-0.02em] text-[#0F172A]">
                Default Edge Policy Matrix
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Applied by <span className="font-mono">resolveBotAction()</span> in the MIT Edge SDK.
              </p>
            </div>
            <Link
              href="/policies"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
            >
              <span>Customize in Edge Policies</span>
              <ArrowRight className="h-3 w-3" strokeWidth={1.5} />
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {PRESET_META.map((preset) => {
              const badge = formatActionLabel(bot.defaultAction[preset.id]);
              return (
                <div
                  key={preset.id}
                  className="rounded-[8px] border border-[#E5E7EB] bg-[#FAFAFB] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0F172A]">{preset.label}</span>
                    <span
                      className={`whitespace-nowrap rounded-[6px] border px-2 py-0.5 font-mono text-[11px] font-medium ${badge.tone}`}
                    >
                      {badge.text}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#475569]">
                    {preset.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#0F172A]">Allow in robots.txt</h2>
              <CopySnippetButton text={allowSnippet} label="Copy" />
            </div>
            <pre className="mt-3 overflow-x-auto rounded-[8px] border border-[#E5E7EB] bg-[#F4F5F7] p-3 font-mono text-xs leading-relaxed text-[#0F172A]">
              {allowSnippet}
            </pre>
          </div>

          <div className="rounded-[12px] border border-[#E5E7EB] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#0F172A]">Block in robots.txt</h2>
              <CopySnippetButton text={blockSnippet} label="Copy" />
            </div>
            <pre className="mt-3 overflow-x-auto rounded-[8px] border border-[#E5E7EB] bg-[#F4F5F7] p-3 font-mono text-xs leading-relaxed text-[#0F172A]">
              {blockSnippet}
            </pre>
          </div>
        </section>

        {relatedBots.length > 0 && (
          <section className="mt-8 border-t border-[#E5E7EB] pt-8">
            <h2 className="text-base font-semibold tracking-[-0.02em] text-[#0F172A]">
              Related AI Crawlers
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {relatedBots.map((related) => (
                <Link
                  key={related.id}
                  href={`/bots/${related.slug}`}
                  className="group rounded-[12px] border border-[#E5E7EB] bg-white p-4 transition-colors hover:border-[#D1D5DB]"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-[#0F172A] group-hover:text-[#2563EB]">
                      {related.name}
                    </span>
                    <span className="whitespace-nowrap text-xs text-[#64748B]">
                      {related.operator} · {related.purpose.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#475569]">
                    {related.description}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-6 text-xs text-[#64748B]">
          <span>AI Traffic Gravity · Verified Crawler Reference</span>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/llms-full.txt" className="hover:text-[#0F172A]">
              /llms-full.txt
            </Link>
            <Link href="/docs.md" className="hover:text-[#0F172A]">
              /docs.md
            </Link>
            <Link href="/bots" className="hover:text-[#0F172A]">
              All {AI_BOT_REGISTRY.length} bots
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}
