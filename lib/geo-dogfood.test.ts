import assert from 'node:assert/strict';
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
