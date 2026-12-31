import dns from 'node:dns/promises';
import net from 'node:net';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, Globe, ShieldCheck } from 'lucide-react';
import { AuditScorecard } from '@/components/audit-scorecard';
import { MarketingNav } from '@/components/marketing-nav';
import { ShareAuditPanel } from '@/components/ShareAuditPanel';
import {
  buildBadgeImagePath,
  buildBadgeMarkdown,
  buildEdgeSdkSnippet,
  buildShareAuditUrl,
  parseShareDomain,
} from '@/lib/audit-share';
import { evaluateGravityAudit } from '@/lib/geo-auditor';
import { isBlockedIpAddress, normalizeAuditUrl } from '@/lib/ssrf-guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FETCH_TIMEOUT_MS = 6000;
const MAX_HTML_BYTES = 1_500_000;

interface PageProps {
  params: Promise<{ domain: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { domain: rawDomain } = await params;
  const parsed = parseShareDomain(rawDomain);

  if (!parsed.ok) {
    return {
      title: 'Audit Unavailable — AI Traffic Gravity',
      alternates: { canonical: '/audit' },
      robots: { index: false, follow: false },
    };
  }

  return {
    title: `${parsed.domain} — Gravity Audit | AI Traffic Gravity`,
    description: `Deterministic 0–100 AI crawler readiness and GEO audit report for ${parsed.domain}.`,
    alternates: {
      canonical: `/audit/${parsed.domain}`,
    },
    robots: {
      index: false,
      follow: false,
    },
  };
}

async function assertPublicDnsResolution(hostname: string): Promise<void> {
  const cleanHost = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIP(cleanHost) !== 0) {
    if (isBlockedIpAddress(cleanHost)) {
      throw new Error('Target IP address is blocked.');
    }
    return;
  }

  let records: Array<{ address: string }>;
  try {
    records = await dns.lookup(cleanHost, { all: true, verbatim: true });
  } catch {
    throw new Error(`Could not resolve DNS for ${cleanHost}.`);
  }

  if (records.length === 0) {
    throw new Error(`No DNS records found for ${cleanHost}.`);
  }

  for (const record of records) {
    if (isBlockedIpAddress(record.address)) {
      throw new Error('Resolved destination points to a private or reserved network address.');
    }
  }
}

async function safeFetchText(
  url: string,
  maxBytes = MAX_HTML_BYTES
): Promise<{ text: string; status: number; elapsedMs: number } | null> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; AITrafficGravityAuditor/1.0; +https://aitrafficgravity.com)',
        Accept: 'text/html,text/plain,application/xml;q=0.9,*/*;q=0.8',
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (location) {
        const nextUrl = normalizeAuditUrl(new URL(location, url).href);
        await assertPublicDnsResolution(nextUrl.hostname);
        const follow = await fetch(nextUrl.href, {
          method: 'GET',
          redirect: 'error',
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; AITrafficGravityAuditor/1.0; +https://aitrafficgravity.com)',
            Accept: 'text/html,text/plain,application/xml;q=0.9,*/*;q=0.8',
          },
        });
        const buf = await follow.arrayBuffer();
        const sliced = buf.byteLength > maxBytes ? buf.slice(0, maxBytes) : buf;
        return {
          text: new TextDecoder('utf-8').decode(sliced),
          status: follow.status,
          elapsedMs: Date.now() - started,
        };
      }
    }

    const buf = await res.arrayBuffer();
    const sliced = buf.byteLength > maxBytes ? buf.slice(0, maxBytes) : buf;
    return {
      text: new TextDecoder('utf-8').decode(sliced),
      status: res.status,
      elapsedMs: Date.now() - started,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function ErrorState({ title, message, domain }: { title: string; message: string; domain?: string }) {
  return (
    <div className="min-h-screen bg-[#FAFAFB] text-[#0F172A]">
      <MarketingNav />
      <main className="mx-auto max-w-[800px] px-6 py-16">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475569] transition-colors hover:text-[#0F172A]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          Back to scanner
        </Link>

        <div
          role="alert"
          className="mt-6 rounded-[12px] border border-[#E5E7EB] bg-white p-8 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" strokeWidth={1.5} />
            <div>
              <h1 className="text-xl font-semibold tracking-[-0.025em] text-[#0F172A]">{title}</h1>
              {domain ? (
                <p className="mt-1 font-mono text-xs text-[#94A3B8]">{domain}</p>
              ) : null}
              <p className="mt-3 text-sm leading-relaxed text-[#475569]">{message}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/"
                  className="inline-flex items-center rounded-[6px] bg-[#2563EB] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8]"
                >
                  Scan a public domain
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center rounded-[6px] border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#D1D5DB] hover:bg-[#F4F5F7]"
                >
                  Open live console
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default async function ShareableAuditPage({ params }: PageProps) {
  const { domain: rawDomain } = await params;
  const parsed = parseShareDomain(rawDomain);

  if (!parsed.ok) {
    return (
      <ErrorState
        title="Audit target blocked or invalid"
        message={parsed.error}
      />
    );
  }

  let targetUrl: URL;
  try {
    targetUrl = normalizeAuditUrl(parsed.url);
    await assertPublicDnsResolution(targetUrl.hostname);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to validate destination DNS safely.';
    return (
      <ErrorState
        title="Destination blocked by SSRF guard"
        domain={parsed.domain}
        message={message}
      />
    );
  }

  const origin = targetUrl.origin;
  const [htmlRes, robotsRes, llmsRes, sitemapRes] = await Promise.all([
    safeFetchText(targetUrl.href, MAX_HTML_BYTES),
    safeFetchText(`${origin}/robots.txt`, 200_000),
    safeFetchText(`${origin}/llms.txt`, 200_000),
    safeFetchText(`${origin}/sitemap.xml`, 200_000),
  ]);

  if (!htmlRes) {
    return (
      <ErrorState
        title="Could not reach target domain"
        domain={parsed.domain}
        message={`Unable to fetch ${parsed.domain} right now (timeout or remote host blocked). Try scanning another public site from the homepage.`}
      />
    );
  }

  const sitemapValid = Boolean(
    sitemapRes && sitemapRes.status >= 200 && sitemapRes.status < 300 && sitemapRes.text.includes('<loc')
  );
  const sitemapFresh = Boolean(sitemapValid && sitemapRes?.text.includes('<lastmod'));

  const result = evaluateGravityAudit({
    url: targetUrl.href,
    hostname: targetUrl.hostname,
    html: htmlRes.text,
    robotsTxt: robotsRes && robotsRes.status >= 200 && robotsRes.status < 300 ? robotsRes.text : null,
    llmsTxt: llmsRes && llmsRes.status >= 200 && llmsRes.status < 300 ? llmsRes.text : null,
    hasSitemap: sitemapValid,
    sitemapFresh,
    ttfbMs: htmlRes.elapsedMs,
    httpStatus: htmlRes.status,
  });

  const gradeColor =
    result.score >= 80
      ? 'text-[#059669] bg-[#ECFDF5] border-[#A7F3D0]'
      : result.score >= 55
        ? 'text-[#D97706] bg-[#FFFBEB] border-[#FDE68A]'
        : 'text-[#DC2626] bg-[#FEF2F2] border-[#FECACA]';

  return (
    <div className="min-h-screen bg-[#FAFAFB] text-[#0F172A]">
      <MarketingNav />

      <main className="mx-auto max-w-[1040px] space-y-6 px-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475569] transition-colors hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            Back to scanner
          </Link>

          <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#94A3B8]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.5} />
            Deterministic · SSRF-guarded · noindex by default
          </span>
        </div>

        <section className="rounded-[12px] border border-[#E5E7EB] bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 font-mono text-xs text-[#475569]">
                <Globe className="h-3.5 w-3.5 text-[#94A3B8]" strokeWidth={1.5} />
                {result.hostname}
              </div>
              <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-[#0F172A] sm:text-3xl">
                AI Gravity Audit Report
              </h1>
              <p className="mt-1 font-mono text-xs text-[#94A3B8] tabular-nums">
                TTFB {result.ttfbMs} ms · {result.wordCount} SSR words · HTTP {htmlRes.status}
              </p>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="font-mono text-4xl font-semibold tracking-[-0.03em] text-[#0F172A] tabular-nums">
                  {result.score}
                  <span className="text-lg font-normal text-[#94A3B8]">/100</span>
                </div>
                <p className="text-xs text-[#475569]">Gravity Score</p>
              </div>
              <div
                className={`flex h-14 w-14 items-center justify-center rounded-[12px] border font-mono text-2xl font-semibold ${gradeColor}`}
              >
                {result.grade}
              </div>
            </div>
          </div>
        </section>

        <ShareAuditPanel
          domain={result.hostname}
          score={result.score}
          shareUrl={buildShareAuditUrl(result.hostname)}
          badgePath={buildBadgeImagePath(result.hostname, result.score)}
          badgeMarkdown={buildBadgeMarkdown(result.hostname, result.score)}
          sdkSnippet={buildEdgeSdkSnippet(result.hostname)}
        />

        <AuditScorecard audit={result} showShareLink={false} />
      </main>
    </div>
  );
}
