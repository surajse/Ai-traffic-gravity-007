import { AI_BOT_REGISTRY } from './bot-registry';
import type {
  BotAction,
  DomainRecord,
  GravityAuditResult,
  OrgBillingState,
  PolicyPresetId,
  RawTelemetryEvent,
} from './types';
import { evaluateGravityAudit } from './geo-auditor';

export function buildPresetBotMap(preset: PolicyPresetId): Record<string, BotAction> {
  const map: Record<string, BotAction> = {};
  for (const bot of AI_BOT_REGISTRY) {
    map[bot.id] = bot.defaultAction[preset];
  }
  return map;
}

export const SAMPLE_DOMAINS: DomainRecord[] = [
  {
    id: 'dom_acme',
    hostname: 'acme-analytics.dev',
    displayName: 'acme-analytics.dev',
    ingestKeyPrefix: 'atg_live_9f3c...e21a',
    verifiedAt: '2026-12-19T14:22:00Z',
    latestScore: 84,
    monthlyEventsLimit: 50000,
    policy: {
      preset: 'protect_training',
      bots: buildPresetBotMap('protect_training'),
      updatedAt: '2026-12-26T18:05:00Z',
    },
  },
  {
    id: 'dom_docs',
    hostname: 'docs.acme-analytics.dev',
    displayName: 'docs.acme-analytics.dev',
    ingestKeyPrefix: 'atg_live_4b12...88d4',
    verifiedAt: '2026-12-21T09:10:00Z',
    latestScore: 91,
    monthlyEventsLimit: 50000,
    policy: {
      preset: 'visibility',
      bots: buildPresetBotMap('visibility'),
      updatedAt: '2026-12-25T11:30:00Z',
    },
  },
];

export const INITIAL_BILLING_STATE: OrgBillingState = {
  orgId: 'org_acme_studio',
  orgName: 'Acme Studio',
  plan: 'free',
  status: 'inactive',
  currentPeriodEnd: null,
  pastDueEndsAt: null,
  lastWebhookAt: null,
  processedWebhookIds: [],
  dodoCustomerId: null,
  flaggedForReview: false,
};

const BASE_TIMESTAMP_MS = Date.UTC(2026, 11, 27, 14, 0, 0);

const SAMPLE_EVENTS_TEMPLATE: Array<Omit<RawTelemetryEvent, 'id' | 'timestamp'>> = [
  {
    domainId: 'dom_acme',
    actorType: 'crawler',
    engine: 'openai',
    botName: 'OAI-SearchBot',
    botVerified: true,
    verificationMethod: 'Published IP JSON',
    path: '/pricing',
    statusCode: 200,
    statusClass: '2xx',
    latencyMs: 142,
    userAgent: 'Mozilla/5.0 (compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)',
    referrer: null,
  },
  {
    domainId: 'dom_acme',
    actorType: 'crawler',
    engine: 'perplexity',
    botName: 'PerplexityBot',
    botVerified: true,
    verificationMethod: 'Published IP JSON',
    path: '/pricing',
    statusCode: 403,
    statusClass: '4xx',
    latencyMs: 38,
    userAgent: 'Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)',
    referrer: null,
  },
  {
    domainId: 'dom_acme',
    actorType: 'crawler',
    engine: 'anthropic',
    botName: 'ClaudeBot',
    botVerified: true,
    verificationMethod: 'Reverse DNS',
    path: '/docs/quickstart',
    statusCode: 200,
    statusClass: '2xx',
    latencyMs: 184,
    userAgent: 'Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
    referrer: null,
  },
  {
    domainId: 'dom_acme',
    actorType: 'crawler',
    engine: 'openai',
    botName: 'GPTBot',
    botVerified: true,
    verificationMethod: 'Published IP JSON',
    path: '/blog/telemetry-benchmarks',
    statusCode: 402,
    statusClass: '402',
    latencyMs: 24,
    userAgent: 'Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)',
    referrer: null,
  },
  {
    domainId: 'dom_acme',
    actorType: 'human_referral',
    engine: 'openai',
    botName: 'ChatGPT Referral',
    botVerified: true,
    verificationMethod: 'HTTP Referrer',
    path: '/docs/edge-sdk',
    statusCode: 200,
    statusClass: '2xx',
    latencyMs: 96,
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/605.1.15',
    referrer: 'https://chatgpt.com/',
  },
  {
    domainId: 'dom_acme',
    actorType: 'human_referral',
    engine: 'perplexity',
    botName: 'Perplexity Referral',
    botVerified: true,
    verificationMethod: 'HTTP Referrer',
    path: '/',
    statusCode: 200,
    statusClass: '2xx',
    latencyMs: 112,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)',
    referrer: 'https://www.perplexity.ai/',
  },
  {
    domainId: 'dom_acme',
    actorType: 'crawler',
    engine: 'google_ai',
    botName: 'Google-Extended',
    botVerified: true,
    verificationMethod: 'Googlebot rDNS',
    path: '/llms.txt',
    statusCode: 200,
    statusClass: '2xx',
    latencyMs: 61,
    userAgent: 'Mozilla/5.0 (compatible; Google-Extended; +http://www.google.com/bot.html)',
    referrer: null,
  },
  {
    domainId: 'dom_acme',
    actorType: 'crawler',
    engine: 'openai',
    botName: 'GPTBot',
    botVerified: false,
    verificationMethod: 'Unverified UA Claim',
    path: '/api/v1/export',
    statusCode: 403,
    statusClass: '4xx',
    latencyMs: 19,
    userAgent: 'GPTBot/1.2 (spoofed-claim)',
    referrer: null,
  },
  {
    domainId: 'dom_acme',
    actorType: 'crawler',
    engine: 'anthropic',
    botName: 'Claude-SearchBot',
    botVerified: true,
    verificationMethod: 'Anthropic IP Range',
    path: '/compare/legacy-analytics',
    statusCode: 200,
    statusClass: '2xx',
    latencyMs: 158,
    userAgent: 'Mozilla/5.0 (compatible; Claude-SearchBot/1.0)',
    referrer: null,
  },
  {
    domainId: 'dom_acme',
    actorType: 'human_referral',
    engine: 'anthropic',
    botName: 'Claude Referral',
    botVerified: true,
    verificationMethod: 'HTTP Referrer',
    path: '/pricing',
    statusCode: 200,
    statusClass: '2xx',
    latencyMs: 88,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0',
    referrer: 'https://claude.ai/',
  },
  {
    domainId: 'dom_acme',
    actorType: 'crawler',
    engine: 'perplexity',
    botName: 'PerplexityBot',
    botVerified: true,
    verificationMethod: 'Published IP JSON',
    path: '/docs/nextjs-middleware',
    statusCode: 200,
    statusClass: '2xx',
    latencyMs: 129,
    userAgent: 'Mozilla/5.0 (compatible; PerplexityBot/1.0)',
    referrer: null,
  },
  {
    domainId: 'dom_acme',
    actorType: 'human_referral',
    engine: 'google_ai',
    botName: 'Gemini Referral',
    botVerified: true,
    verificationMethod: 'HTTP Referrer',
    path: '/blog/llms-txt-guide',
    statusCode: 200,
    statusClass: '2xx',
    latencyMs: 103,
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/131.0',
    referrer: 'https://gemini.google.com/',
  },
  {
    domainId: 'dom_docs',
    actorType: 'crawler',
    engine: 'openai',
    botName: 'OAI-SearchBot',
    botVerified: true,
    verificationMethod: 'Published IP JSON',
    path: '/sdk/install',
    statusCode: 200,
    statusClass: '2xx',
    latencyMs: 92,
    userAgent: 'Mozilla/5.0 (compatible; OAI-SearchBot/1.0)',
    referrer: null,
  },
  {
    domainId: 'dom_docs',
    actorType: 'crawler',
    engine: 'anthropic',
    botName: 'Claude-SearchBot',
    botVerified: true,
    verificationMethod: 'Anthropic IP Range',
    path: '/policies/http-402',
    statusCode: 200,
    statusClass: '2xx',
    latencyMs: 118,
    userAgent: 'Mozilla/5.0 (compatible; Claude-SearchBot/1.0)',
    referrer: null,
  },
];

export const SAMPLE_TELEMETRY_EVENTS: RawTelemetryEvent[] = SAMPLE_EVENTS_TEMPLATE.map(
  (item, idx) => ({
    ...item,
    id: `evt_sample_${String(idx + 1).padStart(3, '0')}`,
    timestamp: new Date(BASE_TIMESTAMP_MS - idx * 42 * 60 * 1000).toISOString(),
  })
);

export const SAMPLE_TIME_SERIES_7D = [
  { day: 'Dec 21', openai: 420, anthropic: 290, perplexity: 210, google_ai: 185, referrals: 48 },
  { day: 'Dec 22', openai: 465, anthropic: 310, perplexity: 245, google_ai: 192, referrals: 54 },
  { day: 'Dec 23', openai: 510, anthropic: 342, perplexity: 280, google_ai: 220, referrals: 63 },
  { day: 'Dec 24', openai: 488, anthropic: 298, perplexity: 264, google_ai: 205, referrals: 58 },
  { day: 'Dec 25', openai: 545, anthropic: 360, perplexity: 318, google_ai: 238, referrals: 71 },
  { day: 'Dec 26', openai: 612, anthropic: 394, perplexity: 348, google_ai: 261, referrals: 84 },
  { day: 'Dec 27', openai: 668, anthropic: 428, perplexity: 392, google_ai: 294, referrals: 96 },
];

export const SAMPLE_TIME_SERIES_24H = [
  { day: '02:00', openai: 34, anthropic: 22, perplexity: 16, google_ai: 14, referrals: 5 },
  { day: '06:00', openai: 41, anthropic: 28, perplexity: 19, google_ai: 17, referrals: 6 },
  { day: '10:00', openai: 68, anthropic: 44, perplexity: 31, google_ai: 24, referrals: 11 },
  { day: '14:00', openai: 82, anthropic: 51, perplexity: 40, google_ai: 29, referrals: 14 },
  { day: '18:00', openai: 74, anthropic: 47, perplexity: 36, google_ai: 26, referrals: 12 },
  { day: '22:00', openai: 59, anthropic: 38, perplexity: 28, google_ai: 21, referrals: 9 },
];

export const SAMPLE_TIME_SERIES_30D = [
  { day: 'Wk 1', openai: 2640, anthropic: 1810, perplexity: 1320, google_ai: 1140, referrals: 268 },
  { day: 'Wk 2', openai: 3020, anthropic: 2040, perplexity: 1510, google_ai: 1290, referrals: 312 },
  { day: 'Wk 3', openai: 3390, anthropic: 2290, perplexity: 1780, google_ai: 1410, referrals: 384 },
  { day: 'Wk 4', openai: 3708, anthropic: 2422, perplexity: 2055, google_ai: 1595, referrals: 474 },
];

export const SAMPLE_INITIAL_AUDIT: GravityAuditResult = evaluateGravityAudit({
  url: 'https://acme-analytics.dev',
  hostname: 'acme-analytics.dev',
  httpStatus: 200,
  ttfbMs: 188,
  hasSitemap: true,
  sitemapFresh: true,
  llmsTxt: null,
  robotsTxt: `User-agent: *\nAllow: /\nUser-agent: PerplexityBot\nDisallow: /pricing`,
  auditedAt: '2026-12-27T13:15:00Z',
  html: `<!doctype html>
  <html lang="en">
    <head>
      <title>Acme Analytics — Product Telemetry for Engineering Teams</title>
      <meta name="description" content="Real-time product analytics and funnel attribution built for fast engineering teams shipping web and edge applications." />
      <link rel="canonical" href="https://acme-analytics.dev/" />
      <script type="application/ld+json">
        {"@context":"https://schema.org","@type":"SoftwareApplication","name":"Acme Analytics","applicationCategory":"DeveloperApplication"}
      </script>
    </head>
    <body>
      <h1>Product telemetry built for fast engineering teams.</h1>
      <h2>Real-time event ingestion</h2>
      <p>Capture browser and server events with zero cookie overhead and sub-5ms asynchronous edge workers deployed globally. Export raw NDJSON archives directly into object storage for long-term auditing and warehouse queries.</p>
      <h2>Attribution and cohort funnels</h2>
      <p>Connect search and referral sessions straight to customer activations and recurring revenue events without waiting for batch ETL windows or sampling away rare conversion paths that matter most to growing SaaS teams.</p>
      <h2>Transparent pricing and predictable quotas</h2>
      <p>Start free with fifty thousand monthly events and scale smoothly across Starter, Growth, and Agency plans with clear per-domain retention windows, unlimited team seats, and complete JSON/CSV data portability at any time.</p>
    </body>
  </html>`,
});
