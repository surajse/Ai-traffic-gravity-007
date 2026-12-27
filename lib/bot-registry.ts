import type {
  ActorType,
  BotDefinition,
  BotEngine,
  HourlyRollup,
  RawTelemetryEvent,
  StatusClass,
} from './types';

export const AI_BOT_REGISTRY: BotDefinition[] = [
  {
    id: 'oai-searchbot',
    name: 'OAI-SearchBot',
    slug: 'oai-searchbot',
    operator: 'OpenAI',
    engine: 'openai',
    purpose: 'search',
    userAgentMatch: 'OAI-SearchBot',
    sampleUserAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot',
    verificationMethod: 'Published IP range JSON (openai.com/searchbot.json)',
    officialDocsUrl: 'https://platform.openai.com/docs/bots',
    description: 'Indexes and surfaces websites directly inside ChatGPT Search citations and link cards.',
    defaultAction: { visibility: 'allow', protect_training: 'allow', monetize_402: 'markdown' },
  },
  {
    id: 'gptbot',
    name: 'GPTBot',
    slug: 'gptbot',
    operator: 'OpenAI',
    engine: 'openai',
    purpose: 'training',
    userAgentMatch: 'GPTBot',
    sampleUserAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot',
    verificationMethod: 'Published IP range JSON (openai.com/gptbot.json)',
    officialDocsUrl: 'https://platform.openai.com/docs/bots',
    description: 'Crawls public web pages to improve future OpenAI foundation models.',
    defaultAction: { visibility: 'allow', protect_training: 'block', monetize_402: 'charge_402' },
  },
  {
    id: 'chatgpt-user',
    name: 'ChatGPT-User',
    slug: 'chatgpt-user',
    operator: 'OpenAI',
    engine: 'openai',
    purpose: 'user_fetch',
    userAgentMatch: 'ChatGPT-User',
    sampleUserAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
    verificationMethod: 'Published IP range JSON (openai.com/chatgpt-user.json)',
    officialDocsUrl: 'https://platform.openai.com/docs/bots',
    description: 'Fetches a live page on behalf of a human ChatGPT user asking a question.',
    defaultAction: { visibility: 'allow', protect_training: 'allow', monetize_402: 'allow' },
  },
  {
    id: 'claudebot',
    name: 'ClaudeBot',
    slug: 'claudebot',
    operator: 'Anthropic',
    engine: 'anthropic',
    purpose: 'training',
    userAgentMatch: 'ClaudeBot',
    sampleUserAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
    verificationMethod: 'Reverse DNS & Anthropic published IP ranges',
    officialDocsUrl: 'https://support.anthropic.com/en/articles/8896518',
    description: 'Anthropic crawler collecting public web data for Claude model training.',
    defaultAction: { visibility: 'allow', protect_training: 'block', monetize_402: 'charge_402' },
  },
  {
    id: 'claude-searchbot',
    name: 'Claude-SearchBot',
    slug: 'claude-searchbot',
    operator: 'Anthropic',
    engine: 'anthropic',
    purpose: 'search',
    userAgentMatch: 'Claude-SearchBot',
    sampleUserAgent: 'Mozilla/5.0 (compatible; Claude-SearchBot/1.0; +https://support.anthropic.com)',
    verificationMethod: 'Anthropic published IP verification',
    officialDocsUrl: 'https://support.anthropic.com/en/articles/8896518',
    description: 'Retrieves pages to ground Claude answers with live web citations.',
    defaultAction: { visibility: 'allow', protect_training: 'allow', monetize_402: 'markdown' },
  },
  {
    id: 'claude-user',
    name: 'Claude-User',
    slug: 'claude-user',
    operator: 'Anthropic',
    engine: 'anthropic',
    purpose: 'user_fetch',
    userAgentMatch: 'Claude-User',
    sampleUserAgent: 'Mozilla/5.0 (compatible; Claude-User/1.0; +https://support.anthropic.com)',
    verificationMethod: 'Anthropic published IP verification',
    officialDocsUrl: 'https://support.anthropic.com/en/articles/8896518',
    description: 'Direct user-triggered retrieval when someone asks Claude to read a URL.',
    defaultAction: { visibility: 'allow', protect_training: 'allow', monetize_402: 'allow' },
  },
  {
    id: 'perplexitybot',
    name: 'PerplexityBot',
    slug: 'perplexitybot',
    operator: 'Perplexity',
    engine: 'perplexity',
    purpose: 'search',
    userAgentMatch: 'PerplexityBot',
    sampleUserAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)',
    verificationMethod: 'Published IP range JSON (perplexity.ai/perplexitybot.json)',
    officialDocsUrl: 'https://docs.perplexity.ai/guides/bots',
    description: 'Indexes web pages for Perplexity live answer citations and referrals.',
    defaultAction: { visibility: 'allow', protect_training: 'allow', monetize_402: 'markdown' },
  },
  {
    id: 'perplexity-user',
    name: 'Perplexity-User',
    slug: 'perplexity-user',
    operator: 'Perplexity',
    engine: 'perplexity',
    purpose: 'user_fetch',
    userAgentMatch: 'Perplexity-User',
    sampleUserAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)',
    verificationMethod: 'Published IP range JSON (perplexity.ai/perplexity-user.json)',
    officialDocsUrl: 'https://docs.perplexity.ai/guides/bots',
    description: 'Fetches pages on demand when a Perplexity user runs a specific query.',
    defaultAction: { visibility: 'allow', protect_training: 'allow', monetize_402: 'allow' },
  },
  {
    id: 'google-extended',
    name: 'Google-Extended',
    slug: 'google-extended',
    operator: 'Google',
    engine: 'google_ai',
    purpose: 'training',
    userAgentMatch: 'Google-Extended',
    sampleUserAgent: 'Mozilla/5.0 (compatible; Google-Extended; +http://www.google.com/bot.html)',
    verificationMethod: 'Robots.txt control token (shares Googlebot infrastructure)',
    officialDocsUrl: 'https://developers.google.com/search/docs/crawling-indexing/overview-google-crawlers',
    description: 'Control token governing Gemini model training and grounding usage without affecting Search.',
    defaultAction: { visibility: 'allow', protect_training: 'block', monetize_402: 'charge_402' },
  },
  {
    id: 'googlebot',
    name: 'Googlebot',
    slug: 'googlebot',
    operator: 'Google',
    engine: 'google_ai',
    purpose: 'search',
    userAgentMatch: 'Googlebot',
    sampleUserAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    verificationMethod: 'Forward-confirmed reverse DNS (*.googlebot.com)',
    officialDocsUrl: 'https://developers.google.com/search/docs/crawling-indexing/overview-google-crawlers',
    description: 'Primary Google Search and AI Overviews indexer.',
    defaultAction: { visibility: 'allow', protect_training: 'allow', monetize_402: 'allow' },
  },
  {
    id: 'applebot-extended',
    name: 'Applebot-Extended',
    slug: 'applebot-extended',
    operator: 'Apple',
    engine: 'apple',
    purpose: 'training',
    userAgentMatch: 'Applebot-Extended',
    sampleUserAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Applebot-Extended/0.1',
    verificationMethod: 'Forward-confirmed reverse DNS (*.applebot.apple.com)',
    officialDocsUrl: 'https://support.apple.com/en-us/119829',
    description: 'Controls whether Apple Intelligence foundation models train on crawled content.',
    defaultAction: { visibility: 'allow', protect_training: 'block', monetize_402: 'charge_402' },
  },
  {
    id: 'meta-externalagent',
    name: 'Meta-ExternalAgent',
    slug: 'meta-externalagent',
    operator: 'Meta',
    engine: 'meta',
    purpose: 'mixed',
    userAgentMatch: 'Meta-ExternalAgent',
    sampleUserAgent: 'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)',
    verificationMethod: 'Meta ASN & reverse DNS verification',
    officialDocsUrl: 'https://developers.facebook.com/docs/sharing/webmasters/web-crawlers/',
    description: 'Crawls the web for Meta AI training and direct product answer grounding.',
    defaultAction: { visibility: 'allow', protect_training: 'block', monetize_402: 'charge_402' },
  },
  {
    id: 'bytespider',
    name: 'Bytespider',
    slug: 'bytespider',
    operator: 'ByteDance',
    engine: 'other',
    purpose: 'training',
    userAgentMatch: 'Bytespider',
    sampleUserAgent: 'Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko; compatible; Bytespider; spider-feedback@bytedance.com)',
    verificationMethod: 'IP range check (high spoof rate on UA alone)',
    officialDocsUrl: 'https://zhanzhang.toutiao.com/',
    description: 'High-volume crawler operated by ByteDance for model training and retrieval.',
    defaultAction: { visibility: 'rate_limit', protect_training: 'block', monetize_402: 'charge_402' },
  },
  {
    id: 'ccbot',
    name: 'CCBot',
    slug: 'ccbot',
    operator: 'Common Crawl',
    engine: 'other',
    purpose: 'training',
    userAgentMatch: 'CCBot',
    sampleUserAgent: 'CCBot/2.0 (https://commoncrawl.org/faq/)',
    verificationMethod: 'AWS US-East published IP ranges',
    officialDocsUrl: 'https://commoncrawl.org/ccbot',
    description: 'Open web crawl dataset widely ingested by open-weight and commercial LLM labs.',
    defaultAction: { visibility: 'allow', protect_training: 'block', monetize_402: 'charge_402' },
  },
  {
    id: 'amazonbot',
    name: 'Amazonbot',
    slug: 'amazonbot',
    operator: 'Amazon',
    engine: 'other',
    purpose: 'mixed',
    userAgentMatch: 'Amazonbot',
    sampleUserAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_10_1) AppleWebKit/600.2.5 (KHTML, like Gecko; compatible; Amazonbot/0.1; +https://developer.amazon.com/support/amazonbot)',
    verificationMethod: 'Forward-confirmed reverse DNS (*.crawl.amazonbot.amazon)',
    officialDocsUrl: 'https://developer.amazon.com/support/amazonbot',
    description: 'Powers Alexa and Amazon AI retrieval answers.',
    defaultAction: { visibility: 'allow', protect_training: 'rate_limit', monetize_402: 'charge_402' },
  },
  {
    id: 'duckassistbot',
    name: 'DuckAssistBot',
    slug: 'duckassistbot',
    operator: 'DuckDuckGo',
    engine: 'other',
    purpose: 'search',
    userAgentMatch: 'DuckAssistBot',
    sampleUserAgent: 'DuckAssistBot/1.0; (+http://duckduckgo.com/duckassistbot.html)',
    verificationMethod: 'Published IP list from DuckDuckGo',
    officialDocsUrl: 'https://duckduckgo.com/duckduckgo-help-pages/results/duckassistbot/',
    description: 'Fetches concise sources for DuckDuckGo AI-assisted instant answers.',
    defaultAction: { visibility: 'allow', protect_training: 'allow', monetize_402: 'markdown' },
  },
];

const AI_REFERRER_HOSTS: Array<{ match: string; engine: BotEngine; label: string }> = [
  { match: 'chatgpt.com', engine: 'openai', label: 'ChatGPT Referral' },
  { match: 'chat.openai.com', engine: 'openai', label: 'ChatGPT Referral' },
  { match: 'perplexity.ai', engine: 'perplexity', label: 'Perplexity Referral' },
  { match: 'claude.ai', engine: 'anthropic', label: 'Claude Referral' },
  { match: 'gemini.google.com', engine: 'google_ai', label: 'Gemini Referral' },
  { match: 'copilot.microsoft.com', engine: 'other', label: 'Copilot Referral' },
];

export function classifyUserAgent(userAgent: string): {
  bot: BotDefinition | null;
  engine: BotEngine;
  botName: string;
} {
  const lower = userAgent.toLowerCase();
  const matched = AI_BOT_REGISTRY.find((entry) => lower.includes(entry.userAgentMatch.toLowerCase()));
  if (matched) {
    return { bot: matched, engine: matched.engine, botName: matched.name };
  }
  return { bot: null, engine: 'other', botName: 'Browser / Unknown' };
}

export function classifyAiReferrer(referrer: string | null | undefined): {
  isAiReferral: boolean;
  engine: BotEngine;
  label: string;
} {
  if (!referrer) {
    return { isAiReferral: false, engine: 'other', label: 'Direct' };
  }
  try {
    const hostname = new URL(referrer).hostname.toLowerCase();
    const matched = AI_REFERRER_HOSTS.find(
      (entry) => hostname === entry.match || hostname.endsWith(`.${entry.match}`)
    );
    if (matched) {
      return { isAiReferral: true, engine: matched.engine, label: matched.label };
    }
  } catch {
    return { isAiReferral: false, engine: 'other', label: 'Invalid' };
  }
  return { isAiReferral: false, engine: 'other', label: 'Web Referral' };
}

export function toStatusClass(statusCode: number): StatusClass {
  if (statusCode === 402) return '402';
  if (statusCode >= 500) return '5xx';
  if (statusCode >= 400) return '4xx';
  if (statusCode >= 300) return '3xx';
  return '2xx';
}

export function toHourBucketUtc(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    const now = new Date();
    now.setUTCMinutes(0, 0, 0);
    return now.toISOString().replace('.000Z', 'Z');
  }
  date.setUTCMinutes(0, 0, 0);
  return date.toISOString().replace('.000Z', 'Z');
}

export function aggregateIntoHourlyRollups(events: RawTelemetryEvent[]): HourlyRollup[] {
  const map = new Map<string, HourlyRollup>();

  for (const event of events) {
    const hourBucket = toHourBucketUtc(event.timestamp);
    const verifiedFlag: 0 | 1 = event.botVerified ? 1 : 0;
    const key = [
      event.domainId,
      hourBucket,
      event.actorType,
      event.engine,
      verifiedFlag,
      event.path,
      event.statusClass,
    ].join('|');

    const existing = map.get(key);
    if (existing) {
      existing.hit_count += 1;
      existing.total_latency_ms += event.latencyMs;
    } else {
      map.set(key, {
        domain_id: event.domainId,
        hour_bucket: hourBucket,
        actor_type: event.actorType as ActorType,
        engine: event.engine,
        bot_verified: verifiedFlag,
        path: event.path,
        status_class: event.statusClass,
        hit_count: 1,
        total_latency_ms: event.latencyMs,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    b.hour_bucket.localeCompare(a.hour_bucket)
  );
}

export function buildRobotsSnippet(bot: BotDefinition, allow: boolean): string {
  return `User-agent: ${bot.userAgentMatch}\n${allow ? 'Allow: /' : 'Disallow: /'}`;
}
