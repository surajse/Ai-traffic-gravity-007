'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Check, Loader2, Search } from 'lucide-react';
import { MarketingNav } from './marketing-nav';
import { AuditScorecard } from './audit-scorecard';
import { useGravity } from '@/lib/store';
import { SAMPLE_INITIAL_AUDIT, SAMPLE_TIME_SERIES_7D } from '@/lib/sample-data';
import type { GravityAuditResult } from '@/lib/types';

const PRICING_TIERS = [
  {
    id: 'free',
    name: 'Hobby / OSS',
    audience: 'For side projects and self-hosters',
    monthly: 0,
    annual: 0,
    highlighted: false,
    cta: 'Start Free',
    limits: [
      '1 verified domain',
      '50,000 events / month',
      '7-day rollup retention',
      'Deterministic Gravity Auditor',
      'llms.txt & JSON-LD drafts',
    ],
  },
  {
    id: 'starter',
    name: 'Starter',
    audience: 'For indie SaaS founders',
    monthly: 29,
    annual: 23,
    highlighted: false,
    cta: 'Choose Starter',
    limits: [
      '3 verified domains',
      '500,000 events / month',
      '90-day rollup retention',
      'Unlimited team seats',
      'Verified bot IP & rDNS checks',
    ],
  },
  {
    id: 'growth',
    name: 'Growth',
    audience: 'For scaling product teams',
    monthly: 99,
    annual: 79,
    highlighted: true,
    cta: 'Choose Growth',
    limits: [
      '10 verified domains',
      '2.5M events / month',
      '1-year rollup retention',
      'HTTP 402 & Markdown routing rules',
      'Slack & email anomaly alerts',
    ],
  },
  {
    id: 'agency',
    name: 'Agency',
    audience: 'For multi-client growth studios',
    monthly: 299,
    annual: 239,
    highlighted: false,
    cta: 'Choose Agency',
    limits: [
      '50 client domains',
      '10M events / month',
      'White-label prospect audit exports',
      'Full REST & MCP API access',
      'Priority onboarding support',
    ],
  },
];

export function LandingClient() {
  const router = useRouter();
  const { addOrSelectDomainFromAudit, recordAudit } = useGravity();
  const [urlInput, setUrlInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeAudit, setActiveAudit] = useState<GravityAuditResult | null>(null);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');

  const runScan = async (targetUrl: string) => {
    const trimmed = targetUrl.trim();
    if (!trimmed) {
      setError('Enter a website URL such as https://example.com.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = (await res.json()) as GravityAuditResult & { error?: string };

      if (!res.ok) {
        setError(data.error || 'Audit failed. Verify the URL and try again.');
        return;
      }

      setActiveAudit(data);
      recordAudit(data);
    } catch {
      setError('Unable to reach the audit API. Try again or load the sample audit.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runScan(urlInput);
  };

  const loadSampleAudit = () => {
    setError(null);
    setUrlInput(SAMPLE_INITIAL_AUDIT.url);
    setActiveAudit(SAMPLE_INITIAL_AUDIT);
  };

  const handleTrack = (audit: GravityAuditResult) => {
    addOrSelectDomainFromAudit(audit);
    router.push('/dashboard');
  };

  return (
    <div className="min-h-screen bg-[#FAFAFB] text-[#0F172A]">
      <MarketingNav />

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[#E5E7EB] bg-white">
        <div
          aria-hidden="true"
          className="hero-dot-grid pointer-events-none absolute inset-0 opacity-50 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_78%)]"
        />
        <div className="relative mx-auto max-w-[960px] px-6 py-20 text-center sm:py-28">
          <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-xs font-medium text-[#475569]">
            <span className="whitespace-nowrap">Open-Source AI Traffic Control Plane</span>
            <span className="hidden text-[#CBD5E1] sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="whitespace-nowrap">MIT SDK &amp; AGPL-3.0 Core</span>
          </p>

          <h1
            className="mx-auto mt-4 max-w-[780px] font-semibold tracking-[-0.03em] text-[#0F172A]"
            style={{
              fontSize: 'clamp(2.25rem, 4.6vw, 3.6rem)',
              lineHeight: 1.08,
              textWrap: 'balance',
            }}
          >
            Control how AI sees, cites, and pays for your site.
          </h1>

          <p className="mx-auto mt-5 max-w-[660px] text-[15px] leading-[1.65] text-[#475569] [text-wrap:balance] sm:text-base">
            Track verified GPTBot, ClaudeBot, and PerplexityBot crawls, run deterministic GEO
            audits, and route automated agents with HTTP 402 policies in one line of code.
          </p>

          <form
            onSubmit={handleSubmit}
            className="mx-auto mt-9 flex max-w-[600px] flex-col gap-2 rounded-[12px] border border-[#E5E7EB] bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_12px_rgba(15,23,42,0.03)] sm:flex-row sm:items-center"
          >
            <label htmlFor="hero-scan-url" className="sr-only">
              Website URL to scan
            </label>
            <div className="flex flex-1 items-center gap-2.5 px-3 py-1.5">
              <Search className="h-4 w-4 shrink-0 text-[#94A3B8]" strokeWidth={1.5} />
              <input
                id="hero-scan-url"
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://yoursite.com"
                className="w-full bg-transparent font-mono text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-[6px] bg-[#2563EB] px-5 text-sm font-medium text-white transition-colors hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />}
              <span>{loading ? 'Scanning...' : 'Scan Site'}</span>
            </button>
          </form>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-[#64748B]">
            <button
              type="button"
              onClick={loadSampleAudit}
              className="font-medium text-[#2563EB] transition-colors hover:text-[#1D4ED8] hover:underline"
            >
              Preview sample audit (acme-analytics.dev)
            </button>
            <span className="hidden text-[#CBD5E1] sm:inline" aria-hidden="true">
              ·
            </span>
            <Link href="/dashboard" className="transition-colors hover:text-[#0F172A]">
              Explore live console
            </Link>
            <span className="hidden text-[#CBD5E1] sm:inline" aria-hidden="true">
              ·
            </span>
            <span>Cookie-less &amp; SSRF-guarded</span>
          </div>

          {error && (
            <div
              role="alert"
              className="mx-auto mt-6 max-w-[600px] rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-left text-xs text-[#991B1B]"
            >
              <p>{error}</p>
              <button
                type="button"
                onClick={loadSampleAudit}
                className="mt-2 font-semibold underline hover:text-[#7F1D1D]"
              >
                Load sample audit instead
              </button>
            </div>
          )}

          {loading && !activeAudit && (
            <div className="mx-auto mt-10 max-w-[880px] rounded-[12px] border border-[#E5E7EB] bg-white p-6 text-left">
              <div className="flex items-center gap-4">
                <div className="h-20 w-20 animate-pulse rounded-full bg-[#F4F5F7]" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-4 w-48 animate-pulse rounded bg-[#F4F5F7]" />
                  <div className="h-6 w-72 animate-pulse rounded bg-[#F4F5F7]" />
                  <div className="h-3.5 w-60 animate-pulse rounded bg-[#F4F5F7]" />
                </div>
              </div>
              <div className="mt-6 space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-9 w-full animate-pulse rounded bg-[#F4F5F7]" />
                ))}
              </div>
            </div>
          )}

          {activeAudit && !loading && (
            <div className="mx-auto mt-10 max-w-[920px] text-left">
              <AuditScorecard
                audit={activeAudit}
                onTrackInConsole={handleTrack}
                onApplyEnriched={(next) => {
                  setActiveAudit(next);
                  recordAudit(next);
                }}
              />
            </div>
          )}
        </div>
      </section>

      {/* Bento Capabilities Showcase */}
      <section id="capabilities" className="mx-auto max-w-[1200px] px-6 py-20">
        <div className="max-w-[600px]">
          <p className="text-xs font-medium text-[#2563EB]">Four unified control layers</p>
          <h2 className="mt-2 text-[28px] font-semibold tracking-[-0.025em] text-[#0F172A] sm:text-[32px]">
            Built for both visibility and edge control.
          </h2>
          <p className="mt-3 text-[15px] leading-[1.6] text-[#475569]">
            Traditional analytics only see browser JavaScript. AI Traffic Gravity observes every
            verified crawler hit, scores readiness deterministically, and executes routing rules at
            the edge.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Card 1: Wide Chart Card */}
          <div className="flex flex-col justify-between rounded-[12px] border border-[#E5E7EB] bg-white p-6 lg:col-span-2">
            <div>
              <h3 className="text-base font-semibold tracking-[-0.01em] text-[#0F172A]">
                01. Live AI Bot Radar
              </h3>
              <p className="mt-1.5 max-w-[52ch] text-sm text-[#475569]">
                Track hourly rollups by engine across OpenAI, Anthropic, Perplexity, and Google AI.
                Separates verified IP/rDNS bots from spoofed User-Agents.
              </p>
            </div>
            <div className="mt-6 h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={SAMPLE_TIME_SERIES_7D} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E5E7EB',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="openai" name="OpenAI" stackId="a" fill="#2563EB" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="anthropic" name="Anthropic" stackId="a" fill="#60A5FA" />
                  <Bar dataKey="perplexity" name="Perplexity" stackId="a" fill="#93C5FD" />
                  <Bar dataKey="google_ai" name="Google AI" stackId="a" fill="#CBD5E1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Card 2: Deterministic Audit */}
          <div className="flex flex-col justify-between rounded-[12px] border border-[#E5E7EB] bg-white p-6">
            <div>
              <h3 className="text-base font-semibold tracking-[-0.01em] text-[#0F172A]">
                02. Deterministic Gravity Auditor
              </h3>
              <p className="mt-1.5 text-sm text-[#475569]">
                Ten reproducible HTTP, HTML, and Schema.org checks — never guessed by an LLM.
              </p>
            </div>
            <pre className="mt-6 overflow-x-auto rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 font-mono text-[11.5px] leading-relaxed text-[#334155]">
              <code>{`robots.txt AI access   PASS  15/15
llms.txt index         FAIL   0/15
JSON-LD entity schema  PASS  12/12
SSR readable HTML      PASS  14/14
Prompt-injection check PASS   6/6`}</code>
            </pre>
          </div>

          {/* Card 3: HTTP 402 Router */}
          <div className="flex flex-col justify-between rounded-[12px] border border-[#E5E7EB] bg-white p-6">
            <div>
              <h3 className="text-base font-semibold tracking-[-0.01em] text-[#0F172A]">
                03. Edge Policy &amp; HTTP 402
              </h3>
              <p className="mt-1.5 text-sm text-[#475569]">
                Allow citation-sending search bots for free while routing training scrapers to HTTP
                402 or clean Markdown mirrors.
              </p>
            </div>
            <div className="mt-6 divide-y divide-[#E5E7EB] border-y border-[#E5E7EB] text-xs">
              {[
                { bot: 'OAI-SearchBot', action: 'Allow', color: 'text-[#059669]' },
                { bot: 'PerplexityBot', action: 'Markdown Mirror', color: 'text-[#2563EB]' },
                { bot: 'GPTBot', action: 'HTTP 402', color: 'text-[#D97706]' },
                { bot: 'Bytespider', action: 'Block', color: 'text-[#DC2626]' },
              ].map((row) => (
                <div key={row.bot} className="flex items-center justify-between py-2.5">
                  <span className="font-mono text-[#0F172A]">{row.bot}</span>
                  <span className={`font-medium ${row.color}`}>{row.action}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Card 4: AI Referral Attribution */}
          <div className="flex flex-col justify-between rounded-[12px] border border-[#E5E7EB] bg-white p-6 lg:col-span-2">
            <div>
              <h3 className="text-base font-semibold tracking-[-0.01em] text-[#0F172A]">
                04. Open-Core Architecture &amp; Zero-PII Attribution
              </h3>
              <p className="mt-1.5 max-w-[60ch] text-sm text-[#475569]">
                Connect server-side crawler hits with cookie-less human referrals from chatgpt.com,
                perplexity.ai, claude.ai, and gemini.google.com — powered by fail-open edge
                middleware and hourly D1 rollups.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 border-t border-[#E5E7EB] pt-5 sm:grid-cols-3">
              <div>
                <p className="font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
                  &lt; 5 ms
                </p>
                <p className="mt-1 text-xs text-[#64748B]">Async waitUntil SDK overhead</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
                  50x–100x
                </p>
                <p className="mt-1 text-xs text-[#64748B]">Fewer DB writes via hourly rollups</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
                  0 cookies
                </p>
                <p className="mt-1 text-xs text-[#64748B]">No raw IPs or cross-site tracking</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Open Source vs Cloud Comparison */}
      <section className="border-y border-[#E5E7EB] bg-white">
        <div className="mx-auto max-w-[1200px] px-6 py-20">
          <div className="max-w-[600px]">
            <p className="text-xs font-medium text-[#2563EB]">Dual-licensed open core</p>
            <h2 className="mt-2 text-[28px] font-semibold tracking-[-0.025em] text-[#0F172A] sm:text-[32px]">
              Self-host freely or run on managed edge cloud.
            </h2>
          </div>

          <div className="mt-8 overflow-x-auto rounded-[12px] border border-[#E5E7EB]">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#FAFAFB] text-xs font-medium text-[#475569]">
                  <th className="px-6 py-3">Layer</th>
                  <th className="px-6 py-3">License</th>
                  <th className="px-6 py-3">Self-Hosted</th>
                  <th className="px-6 py-3">Managed Cloud</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] text-[13px]">
                <tr>
                  <td className="px-6 py-3.5 font-medium text-[#0F172A]">
                    Edge SDK, CLI, GEO Auditor &amp; MCP Server
                  </td>
                  <td className="px-6 py-3.5 font-mono text-xs text-[#059669]">MIT</td>
                  <td className="px-6 py-3.5 text-[#475569]">Included</td>
                  <td className="px-6 py-3.5 text-[#475569]">Included</td>
                </tr>
                <tr>
                  <td className="px-6 py-3.5 font-medium text-[#0F172A]">
                    Control Plane &amp; Ingestion Worker
                  </td>
                  <td className="px-6 py-3.5 font-mono text-xs text-[#2563EB]">AGPL-3.0</td>
                  <td className="px-6 py-3.5 text-[#475569]">Docker Compose / Wrangler</td>
                  <td className="px-6 py-3.5 text-[#475569]">Zero-ops global edge</td>
                </tr>
                <tr>
                  <td className="px-6 py-3.5 font-medium text-[#0F172A]">
                    Multi-org RBAC, SAML SSO &amp; Audit Logs
                  </td>
                  <td className="px-6 py-3.5 font-mono text-xs text-[#475569]">Commercial (ee/)</td>
                  <td className="px-6 py-3.5 text-[#475569]">License Key</td>
                  <td className="px-6 py-3.5 text-[#475569]">Enterprise tier</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-[1200px] px-6 py-20">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-[540px]">
            <p className="text-xs font-medium text-[#2563EB]">Transparent pricing</p>
            <h2 className="mt-2 text-[28px] font-semibold tracking-[-0.025em] text-[#0F172A] sm:text-[32px]">
              Unlimited seats on every tier.
            </h2>
            <p className="mt-2 text-sm text-[#475569]">
              Prices exclude local VAT/GST calculated automatically at checkout via Dodo Payments.
            </p>
          </div>

          <div
            role="group"
            aria-label="Billing interval"
            className="inline-flex w-fit items-center gap-1 rounded-[8px] bg-[#F4F5F7] p-1"
          >
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`whitespace-nowrap shrink-0 rounded-[6px] px-3.5 py-1.5 text-xs font-medium transition-colors ${
                billingCycle === 'monthly'
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('annual')}
              className={`whitespace-nowrap shrink-0 rounded-[6px] px-3.5 py-1.5 text-xs font-medium transition-colors ${
                billingCycle === 'annual'
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Annual (Save 20%)
            </button>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {PRICING_TIERS.map((tier) => {
            const price = billingCycle === 'monthly' ? tier.monthly : tier.annual;
            return (
              <div
                key={tier.id}
                className={`flex flex-col rounded-[12px] border bg-white p-6 ${
                  tier.highlighted ? 'border-[#2563EB]' : 'border-[#E5E7EB]'
                }`}
              >
                <h3 className="text-base font-semibold text-[#0F172A]">{tier.name}</h3>
                <p className="mt-1 text-xs text-[#64748B]">{tier.audience}</p>

                <div className="mt-5 flex items-baseline gap-1">
                  <span className="font-mono text-3xl font-semibold tabular-nums text-[#0F172A]">
                    ${price}
                  </span>
                  <span className="text-xs text-[#64748B]">/ month</span>
                </div>

                <ul className="mt-6 flex-1 space-y-2.5 text-[13px] text-[#334155]">
                  {tier.limits.map((limit) => (
                    <li key={limit} className="flex items-start gap-2">
                      <Check
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]"
                        strokeWidth={2}
                      />
                      <span>{limit}</span>
                    </li>
                  ))}
                </ul>

                <Link
                  href="/settings"
                  className={`mt-7 inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] px-4 text-xs font-medium transition-colors ${
                    tier.highlighted
                      ? 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                      : 'border border-[#E5E7EB] bg-white text-[#0F172A] hover:bg-[#FAFAFB]'
                  }`}
                >
                  <span>{tier.cta}</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </Link>
              </div>
            );
          })}
        </div>

        <p className="mt-6 text-center text-xs text-[#64748B]">
          Need private VPC deployment, SAML SSO, or custom SLA? Enterprise plans start at $1,500/mo.
        </p>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E5E7EB] bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-[#0F172A]">AI Traffic Gravity</p>
            <p className="mt-1 text-xs text-[#64748B]">
              Cookie-less telemetry · Cancel anytime · MIT SDK + AGPL-3.0 Control Plane
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#475569]">
            <Link href="/dashboard" className="hover:text-[#0F172A]">
              Console
            </Link>
            <Link href="/bots" className="hover:text-[#0F172A]">
              Bot Directory
            </Link>
            <Link href="/docs" className="hover:text-[#0F172A]">
              Docs
            </Link>
            <a href="/llms.txt" className="font-mono hover:text-[#0F172A]">
              /llms.txt
            </a>
            <a href="/robots.txt" className="font-mono hover:text-[#0F172A]">
              /robots.txt
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
