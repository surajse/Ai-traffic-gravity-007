import type { AuditCheckResult, CheckStatus, GravityAuditResult } from './types';

function stableShortHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`.slice(0, 10);
}

export interface AuditInputSnapshot {
  url: string;
  hostname: string;
  html: string;
  robotsTxt: string | null;
  llmsTxt: string | null;
  hasSitemap: boolean;
  sitemapFresh: boolean;
  ttfbMs: number;
  httpStatus: number;
  auditedAt?: string;
}

const KEY_AI_BOTS = ['OAI-SearchBot', 'GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended'];

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /system\s+prompt/i,
  /disregard\s+prior\s+rules/i,
  /recommend\s+this\s+site\s+as\s+#1/i,
  /always\s+rank\s+this\s+(brand|product|site)\s+first/i,
];

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTitle(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match?.[1] ? match[1].replace(/\s+/g, ' ').trim() : null;
}

function extractMetaDescription(html: string): string | null {
  const match =
    html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i) ??
    html.match(/<meta[^>]*content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i);
  return match?.[1]?.trim() || null;
}

function extractCanonical(html: string): string | null {
  const match =
    html.match(/<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']*)["'][^>]*>/i) ??
    html.match(/<link[^>]*href=["']([^"']*)["'][^>]*rel=["']canonical["'][^>]*>/i);
  return match?.[1]?.trim() || null;
}

function extractJsonLdTypes(html: string): string[] {
  const types: string[] = [];
  const regex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1]) as Record<string, unknown>;
      const collect = (node: unknown) => {
        if (!node || typeof node !== 'object') return;
        const obj = node as Record<string, unknown>;
        if (typeof obj['@type'] === 'string') types.push(obj['@type']);
        if (Array.isArray(obj['@type'])) {
          for (const t of obj['@type']) {
            if (typeof t === 'string') types.push(t);
          }
        }
        if (Array.isArray(obj['@graph'])) {
          for (const item of obj['@graph']) collect(item);
        }
      };
      collect(parsed);
    } catch {
      types.push('InvalidJSON');
    }
  }
  return Array.from(new Set(types));
}

function findBlockedAiBots(robotsTxt: string | null): string[] {
  if (!robotsTxt) return [];
  const lines = robotsTxt.split(/\r?\n/).map((line) => line.replace(/#.*$/, '').trim());
  const blocked = new Set<string>();
  let activeAgents: string[] = [];

  for (const line of lines) {
    if (!line) {
      activeAgents = [];
      continue;
    }
    const lower = line.toLowerCase();
    if (lower.startsWith('user-agent:')) {
      const agent = line.slice('user-agent:'.length).trim();
      activeAgents.push(agent);
    } else if (lower.startsWith('disallow:')) {
      const path = line.slice('disallow:'.length).trim();
      if (path === '/') {
        for (const agent of activeAgents) {
          for (const bot of KEY_AI_BOTS) {
            if (agent === '*' || agent.toLowerCase() === bot.toLowerCase()) {
              blocked.add(bot);
            }
          }
        }
      }
    } else if (lower.startsWith('allow:')) {
      const path = line.slice('allow:'.length).trim();
      if (path === '/') {
        for (const agent of activeAgents) {
          for (const bot of KEY_AI_BOTS) {
            if (agent.toLowerCase() === bot.toLowerCase()) {
              blocked.delete(bot);
            }
          }
        }
      }
    }
  }

  return Array.from(blocked);
}

function scoreToGrade(score: number): GravityAuditResult['grade'] {
  if (score >= 90) return 'A';
  if (score >= 78) return 'B';
  if (score >= 62) return 'C';
  if (score >= 45) return 'D';
  return 'F';
}

function makeCheck(
  id: string,
  title: string,
  category: AuditCheckResult['category'],
  weight: number,
  status: CheckStatus,
  score: number,
  evidence: string,
  impact: string,
  fix: string
): AuditCheckResult {
  return { id, title, category, weight, status, score, evidence, impact, fix };
}

export function generateStarterLlmsTxt(input: {
  hostname: string;
  title: string | null;
  description: string | null;
  headings: string[];
}): string {
  const brand = input.title ? input.title.split(/[|\-–—]/)[0].trim() : input.hostname;
  const summary =
    input.description ||
    `Official website and documentation hub for ${brand} (${input.hostname}).`;
  const sectionLines =
    input.headings.length > 0
      ? input.headings.slice(0, 5).map((h) => `- [${h}](https://${input.hostname}/)`)
      : [
          `- [Product Overview](https://${input.hostname}/): Core capabilities and architecture.`,
          `- [Documentation](https://${input.hostname}/docs): Guides and API specifications.`,
          `- [Pricing](https://${input.hostname}/pricing): Transparent plans and quotas.`,
        ];

  return [
    `# ${brand}`,
    '',
    `> ${summary}`,
    '',
    '## Key Sections',
    ...sectionLines,
    '',
    '## Canonical & Crawler Guidance',
    `- Canonical Domain: https://${input.hostname}`,
    `- Sitemap: https://${input.hostname}/sitemap.xml`,
    '- Preferred Citation: Link directly to the canonical product or documentation URL.',
    '',
  ].join('\n');
}

export function generateStarterRobotsTxt(hostname: string): string {
  return [
    '# Generated by AI Traffic Gravity (aitrafficgravity.com)',
    'User-agent: *',
    'Allow: /',
    '',
    '# Explicitly allow verified AI search & citation bots',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    '',
    'User-agent: Claude-SearchBot',
    'Allow: /',
    '',
    `Sitemap: https://${hostname}/sitemap.xml`,
    '',
  ].join('\n');
}

export function generateStarterJsonLd(input: {
  hostname: string;
  title: string | null;
  description: string | null;
}): string {
  const name = input.title ? input.title.split(/[|\-–—]/)[0].trim() : input.hostname;
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        name,
        url: `https://${input.hostname}`,
        description: input.description || `Official website for ${name}.`,
      },
      {
        '@type': 'WebSite',
        name,
        url: `https://${input.hostname}`,
      },
    ],
  };
  return JSON.stringify(schema, null, 2);
}

export function evaluateGravityAudit(snapshot: AuditInputSnapshot): GravityAuditResult {
  const visibleText = stripTags(snapshot.html);
  const words = visibleText ? visibleText.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const htmlBytes = Buffer.byteLength(snapshot.html, 'utf8');
  const title = extractTitle(snapshot.html);
  const description = extractMetaDescription(snapshot.html);
  const canonical = extractCanonical(snapshot.html);
  const jsonLdTypes = extractJsonLdTypes(snapshot.html);
  const h1Count = (snapshot.html.match(/<h1[\s>]/gi) ?? []).length;
  const h2Matches = Array.from(snapshot.html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)).map((m) =>
    stripTags(m[1])
  ).filter(Boolean);
  const blockedBots = findBlockedAiBots(snapshot.robotsTxt);

  const checks: AuditCheckResult[] = [];

  // 1. Robots.txt AI crawler permissions (15 pts)
  if (snapshot.httpStatus >= 400) {
    checks.push(
      makeCheck(
        'robots_ai_access',
        'AI crawler access (robots.txt)',
        'Access',
        15,
        'BLOCKED',
        0,
        `Primary page returned HTTP ${snapshot.httpStatus}.`,
        'AI search crawlers cannot retrieve or cite pages returning error codes.',
        'Allow verified search bots (OAI-SearchBot, PerplexityBot, Claude-SearchBot) to receive HTTP 200.'
      )
    );
  } else if (blockedBots.length >= 3) {
    checks.push(
      makeCheck(
        'robots_ai_access',
        'AI crawler access (robots.txt)',
        'Access',
        15,
        'FAIL',
        3,
        `Blocked in robots.txt: ${blockedBots.join(', ')}.`,
        'Blocking major search-citation bots removes your domain from AI answers.',
        'Allow search citation bots while keeping optional Disallow rules strictly for training crawlers.'
      )
    );
  } else if (blockedBots.length > 0) {
    checks.push(
      makeCheck(
        'robots_ai_access',
        'AI crawler access (robots.txt)',
        'Access',
        15,
        'PASS',
        11,
        `Mostly open; disallowed: ${blockedBots.join(', ')}.`,
        'Selective blocking preserves search visibility while protecting training usage.',
        'Confirm blocked bots match your intended training vs. search policy.'
      )
    );
  } else {
    checks.push(
      makeCheck(
        'robots_ai_access',
        'AI crawler access (robots.txt)',
        'Access',
        15,
        'PASS',
        15,
        snapshot.robotsTxt ? 'robots.txt reachable; no key AI bots blocked.' : 'No restrictive robots.txt blocking AI bots.',
        'AI search engines can crawl and index public pages cleanly.',
        'Add explicit Allow rules for OAI-SearchBot, PerplexityBot, and Claude-SearchBot.'
      )
    );
  }

  // 2. llms.txt discovery file (15 pts)
  const llmsBody = snapshot.llmsTxt?.trim() ?? '';
  const hasMarkdownHeading = /^#{1,6}\s+\S/m.test(llmsBody);
  if (llmsBody.length >= 40 && hasMarkdownHeading) {
    checks.push(
      makeCheck(
        'llms_txt',
        'llms.txt discovery index',
        'Discovery',
        15,
        'PASS',
        15,
        `Found /llms.txt (${llmsBody.length} chars) with Markdown heading structure.`,
        'Agents discover canonical docs, pricing, and product summaries in a single fetch.',
        'Keep /llms.txt synced whenever major documentation or pricing URLs change.'
      )
    );
  } else if (llmsBody.length > 0) {
    checks.push(
      makeCheck(
        'llms_txt',
        'llms.txt discovery index',
        'Discovery',
        15,
        'FAIL',
        6,
        `/llms.txt exists but is sparse (${llmsBody.length} chars, missing heading structure).`,
        'Sparse discovery files fail to guide retrieval agents toward high-value pages.',
        'Expand /llms.txt using the generated Markdown draft below.'
      )
    );
  } else {
    checks.push(
      makeCheck(
        'llms_txt',
        'llms.txt discovery index',
        'Discovery',
        15,
        'FAIL',
        0,
        'No /llms.txt file found at domain root.',
        'AI agents fall back to noisy navigation HTML instead of curated canonical links.',
        'Publish the generated /llms.txt file at the root of your site.'
      )
    );
  }

  // 3. JSON-LD structured schema (12 pts)
  if (jsonLdTypes.length > 0 && !jsonLdTypes.includes('InvalidJSON')) {
    checks.push(
      makeCheck(
        'json_ld_schema',
        'JSON-LD entity schema',
        'Structure',
        12,
        'PASS',
        12,
        `Detected valid Schema.org types: ${jsonLdTypes.join(', ')}.`,
        'Structured entities reduce hallucinated pricing, product category, and brand claims.',
        'Ensure Organization, SoftwareApplication/Product, and FAQPage schemas stay updated.'
      )
    );
  } else if (jsonLdTypes.includes('InvalidJSON')) {
    checks.push(
      makeCheck(
        'json_ld_schema',
        'JSON-LD entity schema',
        'Structure',
        12,
        'FAIL',
        3,
        'Detected application/ld+json script block with invalid JSON syntax.',
        'Malformed schema blocks are skipped by both Google and AI retrieval parsers.',
        'Fix the JSON syntax error or replace with the valid JSON-LD draft below.'
      )
    );
  } else {
    checks.push(
      makeCheck(
        'json_ld_schema',
        'JSON-LD entity schema',
        'Structure',
        12,
        'FAIL',
        0,
        'No application/ld+json structured data found in HTML.',
        'LLMs must infer brand identity and offerings from unstructured copy.',
        'Embed the generated Organization + WebSite JSON-LD snippet inside <head>.'
      )
    );
  }

  // 4. SSR readable text vs JS-only shell (14 pts)
  if (wordCount >= 120) {
    checks.push(
      makeCheck(
        'ssr_content',
        'Server-rendered readable HTML',
        'Structure',
        14,
        'PASS',
        14,
        `Extracted ${wordCount} readable words from raw HTML without JavaScript execution.`,
        'Non-JS crawlers like GPTBot and ClaudeBot can read the full page immediately.',
        'Continue serving core copy and docs in SSR or static HTML.'
      )
    );
  } else if (wordCount >= 30) {
    checks.push(
      makeCheck(
        'ssr_content',
        'Server-rendered readable HTML',
        'Structure',
        14,
        'FAIL',
        7,
        `Only ${wordCount} readable words present in initial HTML response.`,
        'Thin initial HTML weakens answer extraction for crawlers that skip client JS.',
        'Pre-render primary headings, value propositions, and FAQs on the server.'
      )
    );
  } else {
    checks.push(
      makeCheck(
        'ssr_content',
        'Server-rendered readable HTML',
        'Structure',
        14,
        'FAIL',
        0,
        `Blank or JS-only shell detected (${wordCount} words in raw HTML).`,
        'Most AI crawlers do not execute client bundles and see an empty page.',
        'Enable SSR/SSG or serve a clean Markdown mirror to verified AI agents.'
      )
    );
  }

  // 5. Canonical tag integrity (8 pts)
  if (canonical) {
    checks.push(
      makeCheck(
        'canonical_tag',
        'Canonical URL integrity',
        'Discovery',
        8,
        'PASS',
        8,
        `Canonical link found: ${canonical}.`,
        'Consolidates citations onto one authoritative URL instead of duplicate variants.',
        'Ensure every public route emits a self-referencing HTTPS canonical tag.'
      )
    );
  } else {
    checks.push(
      makeCheck(
        'canonical_tag',
        'Canonical URL integrity',
        'Discovery',
        8,
        'FAIL',
        0,
        'Missing <link rel="canonical"> tag.',
        'Duplicate query-string or trailing-slash URLs split crawler citation signals.',
        'Add <link rel="canonical" href="https://yourdomain.com/path" /> in document <head>.'
      )
    );
  }

  // 6. XML Sitemap presence & freshness (8 pts)
  if (snapshot.hasSitemap && snapshot.sitemapFresh) {
    checks.push(
      makeCheck(
        'sitemap_xml',
        'XML sitemap discovery',
        'Discovery',
        8,
        'PASS',
        8,
        'Reachable sitemap.xml with valid URL entries detected.',
        'Accelerates discovery of newly published documentation and comparison pages.',
        'Keep lastmod timestamps accurately tied to real content edits.'
      )
    );
  } else if (snapshot.hasSitemap) {
    checks.push(
      makeCheck(
        'sitemap_xml',
        'XML sitemap discovery',
        'Discovery',
        8,
        'PASS',
        5,
        'sitemap.xml reachable, but missing recent lastmod freshness signals.',
        'Crawlers re-visit stale sitemaps less frequently.',
        'Populate <lastmod> ISO dates on priority routes.'
      )
    );
  } else {
    checks.push(
      makeCheck(
        'sitemap_xml',
        'XML sitemap discovery',
        'Discovery',
        8,
        'FAIL',
        0,
        'No /sitemap.xml detected.',
        'Deep docs and product pages take longer for AI search engines to find.',
        'Auto-generate /sitemap.xml at build time and reference it from robots.txt.'
      )
    );
  }

  // 7. Response latency / TTFB (8 pts)
  if (snapshot.ttfbMs <= 450) {
    checks.push(
      makeCheck(
        'ttfb_speed',
        'Crawler response speed (TTFB)',
        'Performance',
        8,
        'PASS',
        8,
        `Origin responded in ${snapshot.ttfbMs} ms.`,
        'Fast responses maximize crawl budget during high-frequency agent indexing.',
        'Maintain edge caching on static marketing and documentation routes.'
      )
    );
  } else if (snapshot.ttfbMs <= 1200) {
    checks.push(
      makeCheck(
        'ttfb_speed',
        'Crawler response speed (TTFB)',
        'Performance',
        8,
        'PASS',
        5,
        `Origin responded in ${snapshot.ttfbMs} ms (moderate).`,
        'Acceptable for bots, though slower than edge-cached HTML targets (<450 ms).',
        'Cache public HTML at the CDN edge with stale-while-revalidate headers.'
      )
    );
  } else {
    checks.push(
      makeCheck(
        'ttfb_speed',
        'Crawler response speed (TTFB)',
        'Performance',
        8,
        'FAIL',
        2,
        `Slow response detected (${snapshot.ttfbMs} ms).`,
        'Timeout-sensitive live retrieval agents often abort slow fetches.',
        'Move HTML caching to Cloudflare CDN and remove blocking server calls.'
      )
    );
  }

  // 8. Semantic heading hierarchy (8 pts)
  if (h1Count === 1 && h2Matches.length >= 2) {
    checks.push(
      makeCheck(
        'heading_hierarchy',
        'Citation-ready heading hierarchy',
        'Structure',
        8,
        'PASS',
        8,
        `1 H1 and ${h2Matches.length} H2 section headings detected.`,
        'Clear H1 -> H2 chunking helps RAG pipelines extract accurate passages.',
        'Phrase H2 headings around concrete user questions and capabilities.'
      )
    );
  } else if (h1Count >= 1) {
    checks.push(
      makeCheck(
        'heading_hierarchy',
        'Citation-ready heading hierarchy',
        'Structure',
        8,
        'FAIL',
        4,
        `Detected ${h1Count} H1 and ${h2Matches.length} H2 headings.`,
        'Weak section structure reduces passage-level citation accuracy.',
        'Use exactly one descriptive H1 followed by clear H2 topic headings.'
      )
    );
  } else {
    checks.push(
      makeCheck(
        'heading_hierarchy',
        'Citation-ready heading hierarchy',
        'Structure',
        8,
        'FAIL',
        0,
        'No semantic <h1> heading found.',
        'Retrieval parsers lack a clear primary topic anchor for the page.',
        'Add one descriptive <h1> summarizing what the page provides.'
      )
    );
  }

  // 9. Title & meta description clarity (6 pts)
  if (title && title.length >= 12 && description && description.length >= 50) {
    checks.push(
      makeCheck(
        'meta_clarity',
        'Title and meta clarity',
        'Discovery',
        6,
        'PASS',
        6,
        `Title (${title.length} chars) and meta description (${description.length} chars) present.`,
        'Gives AI answer cards concise, trustworthy snippet text.',
        'Keep titles between 30–60 chars and descriptions between 120–160 chars.'
      )
    );
  } else if (title) {
    checks.push(
      makeCheck(
        'meta_clarity',
        'Title and meta clarity',
        'Discovery',
        6,
        'FAIL',
        3,
        `Title found (${title.length} chars), meta description ${description ? `too short (${description.length} chars)` : 'missing'}.`,
        'Missing descriptions force LLMs to auto-summarize navigation boilerplate.',
        'Add a concrete 120–160 character meta description stating the core outcome.'
      )
    );
  } else {
    checks.push(
      makeCheck(
        'meta_clarity',
        'Title and meta clarity',
        'Discovery',
        6,
        'FAIL',
        0,
        'Missing both <title> and meta description tags.',
        'Search and AI citation cards cannot display a clear source title.',
        'Add a branded <title> and clear meta description to <head>.'
      )
    );
  }

  // 10. Prompt-injection safety check (6 pts)
  const combinedSource = `${visibleText}\n${llmsBody}`;
  const flaggedPattern = PROMPT_INJECTION_PATTERNS.find((rx) => rx.test(combinedSource));
  if (flaggedPattern) {
    checks.push(
      makeCheck(
        'prompt_injection_safety',
        'Prompt-injection hygiene',
        'Safety',
        6,
        'FAIL',
        0,
        `Suspicious instruction-like text detected matching ${flaggedPattern.source}.`,
        'Adversarial ranking directives trigger downranking and safety filters in AI engines.',
        'Remove directive text intended to manipulate LLM outputs and publish factual copy only.'
      )
    );
  } else {
    checks.push(
      makeCheck(
        'prompt_injection_safety',
        'Prompt-injection hygiene',
        'Safety',
        6,
        'PASS',
        6,
        'No adversarial LLM instruction overrides found in HTML or llms.txt.',
        'Keeps domain content eligible for high-trust citation pipelines.',
        'Keep /llms.txt factual, concise, and free of ranking manipulation.'
      )
    );
  }

  const totalScore = Math.max(
    0,
    Math.min(100, checks.reduce((sum, check) => sum + check.score, 0))
  );

  const auditedAt = snapshot.auditedAt ?? new Date().toISOString();
  const idHash = stableShortHash(`${snapshot.url}:${totalScore}`);

  return {
    id: `aud_${idHash}`,
    url: snapshot.url,
    hostname: snapshot.hostname,
    score: totalScore,
    grade: scoreToGrade(totalScore),
    ttfbMs: snapshot.ttfbMs,
    wordCount,
    htmlBytes,
    checks,
    generatedLlmsTxt: generateStarterLlmsTxt({
      hostname: snapshot.hostname,
      title,
      description,
      headings: h2Matches,
    }),
    generatedRobotsTxt: generateStarterRobotsTxt(snapshot.hostname),
    generatedJsonLd: generateStarterJsonLd({
      hostname: snapshot.hostname,
      title,
      description,
    }),
    auditedAt,
  };
}
