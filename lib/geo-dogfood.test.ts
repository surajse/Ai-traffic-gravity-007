import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { AI_BOT_REGISTRY } from './bot-registry';
import {
  buildDocsMarkdown,
  buildLlmsFullTxt,
  buildSafeJsonLdScript,
  buildSitemapRoutes,
} from './geo-dogfood';

test('buildLlmsFullTxt includes all 16 verified AI crawlers and gemini-helium rule', () => {
  const output = buildLlmsFullTxt('https://aitrafficgravity.com');
  assert.equal(output.startsWith('# AI Traffic Gravity'), true);
  assert.equal(output.includes('gemini-helium'), true);
  assert.equal(output.includes('100% deterministic'), true);

  for (const bot of AI_BOT_REGISTRY) {
    assert.equal(
      output.includes(bot.name),
      true,
      `Expected /llms-full.txt to include bot name "${bot.name}"`
    );
    assert.equal(
      output.includes(`/bots/${bot.slug}`),
      true,
      `Expected /llms-full.txt to link to "/bots/${bot.slug}"`
    );
  }
});

test('buildDocsMarkdown returns clean Markdown without unescaped placeholders', () => {
  const md = buildDocsMarkdown('https://aitrafficgravity.com');
  assert.match(md, /^# AI Traffic Gravity Documentation/m);
  assert.equal(md.includes('createGravityEdgeTracker'), true);
  assert.equal(md.includes('buildReferralBeaconScript'), true);
  assert.equal(md.includes('gemini-helium'), true);
  assert.equal(md.includes('TODO'), false);
  assert.equal(md.includes('REPLACE_WITH_'), false);
  assert.equal(md.includes('MY_GEMINI_API_KEY'), false);
});

test('buildSitemapRoutes covers /llms.txt, /llms-full.txt, /docs.md, and all 16 /bots/[slug] paths', () => {
  const routes = buildSitemapRoutes();
  assert.equal(routes.includes('/llms.txt'), true);
  assert.equal(routes.includes('/llms-full.txt'), true);
  assert.equal(routes.includes('/docs.md'), true);

  for (const bot of AI_BOT_REGISTRY) {
    assert.equal(
      routes.includes(`/bots/${bot.slug}`),
      true,
      `Expected sitemap to include "/bots/${bot.slug}"`
    );
  }
});

test('buildSafeJsonLdScript escapes closing script tags against HTML injection', () => {
  const jsonLd = buildSafeJsonLdScript({
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: 'Test </script><script>alert(1)</script>',
  });

  assert.equal(jsonLd.includes('</script>'), false);
  assert.equal(jsonLd.includes('\\u003c/script>'), true);
  const parsed = JSON.parse(jsonLd) as { '@type': string };
  assert.equal(parsed['@type'], 'TechArticle');
});

test('public SEO routes declare exact canonical URL metadata', () => {
  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

  const rootLayout = read('app/layout.tsx');
  assert.match(rootLayout, /alternates:\s*\{\s*canonical:\s*'\/'/);

  const botsLayout = read('app/bots/layout.tsx');
  assert.match(botsLayout, /alternates:\s*\{\s*canonical:\s*'\/bots'/);

  const docsLayout = read('app/docs/layout.tsx');
  assert.match(docsLayout, /alternates:\s*\{\s*canonical:\s*'\/docs'/);

  const botDetail = read('app/bots/[slug]/page.tsx');
  assert.match(botDetail, /generateMetadata[\s\S]*alternates:\s*\{\s*canonical:\s*canonicalUrl\s*\}/);
});

test('private console routes declare noindex, nofollow, distinct titles, and exact canonicals', () => {
  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

  const consoleRoutes: Array<{ file: string; canonical: string; title: string }> = [
    { file: 'app/dashboard/layout.tsx', canonical: '/dashboard', title: 'Overview — AI Traffic Gravity' },
    { file: 'app/traffic/layout.tsx', canonical: '/traffic', title: 'AI Traffic — AI Traffic Gravity' },
    { file: 'app/audit/layout.tsx', canonical: '/audit', title: 'Gravity Audit — AI Traffic Gravity' },
    { file: 'app/policies/layout.tsx', canonical: '/policies', title: 'Edge Policies — AI Traffic Gravity' },
    { file: 'app/settings/layout.tsx', canonical: '/settings', title: 'Settings & Billing — AI Traffic Gravity' },
  ];

  for (const route of consoleRoutes) {
    const src = read(route.file);
    assert.equal(src.includes(`title: '${route.title}'`), true, `Expected exact title in ${route.file}`);
    assert.equal(src.includes(`canonical: '${route.canonical}'`), true, `Expected exact canonical in ${route.file}`);
    assert.match(src, /robots:\s*\{\s*index:\s*false,\s*follow:\s*false,?\s*\}/, `Expected noindex/nofollow in ${route.file}`);
  }
});

test('SECURITY.md and public/.well-known/security.txt satisfy RFC 9116 and list verified controls', () => {
  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

  const securityTxt = read('public/.well-known/security.txt');
  assert.match(securityTxt, /^Contact:\s*mailto:security@aitrafficgravity\.com$/m);
  assert.match(securityTxt, /^Canonical:\s*https:\/\/aitrafficgravity\.com\/\.well-known\/security\.txt$/m);
  assert.match(securityTxt, /^Preferred-Languages:\s*en$/m);
  assert.match(
    securityTxt,
    /^Policy:\s*https:\/\/github\.com\/surajse\/Ai-traffic-gravity-007\/blob\/main\/SECURITY\.md$/m
  );
  const expiresMatch = securityTxt.match(/^Expires:\s*(.+)$/m);
  assert.notEqual(expiresMatch, null, 'security.txt must declare Expires');
  const expiresMs = Date.parse(expiresMatch?.[1] ?? '');
  assert.equal(Number.isFinite(expiresMs), true, 'security.txt Expires must be a valid ISO-8601 date');
  assert.equal(expiresMs > Date.now(), true, 'security.txt Expires must be in the future');

  const securityMd = read('SECURITY.md');
  assert.equal(securityMd.includes('security@aitrafficgravity.com'), true);
  assert.match(securityMd, /SSRF Guard/i);
  assert.match(securityMd, /Standard Webhooks/i);
  assert.match(securityMd, /Postgres RLS/i);
  assert.match(securityMd, /Zero-Cookie/i);
  assert.match(securityMd, /SHA-256/i);
  assert.match(securityMd, /SVG CSP Sandbox/i);
});

test('docs page, /docs.md, and /llms-full.txt document v1.1 API endpoints and /audit/[domain] cleanly', () => {
  const llmsFull = buildLlmsFullTxt('https://aitrafficgravity.com');
  const docsMd = buildDocsMarkdown('https://aitrafficgravity.com');
  const docsPage = fs.readFileSync(path.join(process.cwd(), 'app/docs/page.tsx'), 'utf8');

  for (const [label, content] of [
    ['/llms-full.txt', llmsFull],
    ['/docs.md', docsMd],
    ['app/docs/page.tsx', docsPage],
  ] as const) {
    for (const token of [
      '/api/health',
      '/api/orgs',
      'WorkspaceSessionBar',
      'ConsoleShell',
      'activeLiveOrg',
      'formatSubscriptionStatus',
      'formatUtcDate',
      'discoveredOrgs',
      'live billing summary',
      'pastDueEndsAt',
      'Local simulator',
      'Load Domains',
      'domainId',
      'discoveredDomains',
      'Use in session',
      '/api/domains',
      '/rotate-key',
      '/api/telemetry',
      '/audit/',
      'gemini-helium',
      'Cache-Control: no-store',
    ]) {
      assert.equal(content.includes(token), true, `Expected ${label} to document "${token}"`);
    }
    assert.match(content, /Live[`']?\s+plan/i, `Expected ${label} to document ConsoleShell Live plan indicator`);
    assert.match(content, /Paused.*Inactive/i, `Expected ${label} to document neutral slate Paused/Inactive tone`);
    assert.match(content, /zero Dodo IDs/i, `Expected ${label} to document zero Dodo IDs exposed`);
    assert.match(content, /memory-only/i, `Expected ${label} to document memory-only console session`);
    assert.equal(content.includes('TODO'), false, `Unexpected TODO placeholder in ${label}`);
    assert.equal(content.includes('REPLACE_WITH_'), false, `Unexpected REPLACE_WITH_ placeholder in ${label}`);
  }
});

