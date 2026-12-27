import assert from 'node:assert/strict';
import test from 'node:test';
import { runCli } from './index';

test('CLI --help prints usage and returns 0', async () => {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(['--help'], {
    stdout: (l) => out.push(l),
    stderr: (l) => err.push(l),
  });
  assert.equal(code, 0);
  assert.equal(err.length, 0);
  assert.equal(out.join('\n').includes('gravity audit <url> [--json]'), true);
});

test('CLI bots --purpose search filters search crawlers cleanly', async () => {
  const out: string[] = [];
  const code = await runCli(['bots', '--purpose', 'search'], {
    stdout: (l) => out.push(l),
  });
  assert.equal(code, 0);
  const text = out.join('\n');
  assert.equal(text.includes('oai-searchbot'), true);
  assert.equal(text.includes('perplexitybot'), true);
  assert.equal(text.includes('claudebot'), false);
});

test('CLI bot claudebot prints verification and robots.txt snippets', async () => {
  const out: string[] = [];
  const code = await runCli(['bot', 'claudebot'], {
    stdout: (l) => out.push(l),
  });
  assert.equal(code, 0);
  const text = out.join('\n');
  assert.equal(text.includes('ClaudeBot (Anthropic)'), true);
  assert.equal(text.includes('User-agent: ClaudeBot\nDisallow: /'), true);
});

test('CLI robots protect_training generates policy document', async () => {
  const out: string[] = [];
  const code = await runCli(['robots', 'protect_training'], {
    stdout: (l) => out.push(l),
  });
  assert.equal(code, 0);
  const text = out.join('\n');
  assert.equal(text.includes('preset: protect_training'), true);
  assert.equal(text.includes('User-agent: ClaudeBot\nDisallow: /'), true);
});

test('CLI audit blocks SSRF loopback URL with non-zero exit code', async () => {
  const err: string[] = [];
  const code = await runCli(['audit', 'http://127.0.0.1'], {
    stderr: (l) => err.push(l),
  });
  assert.equal(code, 1);
  assert.equal(err.length > 0, true);
  assert.equal(err[0].toLowerCase().includes('blocked'), true);
});

test('CLI audit https://example.com --json returns deterministic audit JSON with mocked fetch', async () => {
  const out: string[] = [];
  const err: string[] = [];

  const code = await runCli(['audit', 'https://example.com', '--json'], {
    stdout: (l) => out.push(l),
    stderr: (l) => err.push(l),
    dnsLookup: async () => [{ address: '93.184.216.34' }],
    fetchImpl: async (url) => {
      const target = String(url);
      if (target.endsWith('/robots.txt')) {
        return new Response('User-agent: *\nAllow: /', { status: 200 });
      }
      if (target.endsWith('/llms.txt')) {
        return new Response('# Example\n\n> Concise LLM discovery index for Example platform.', {
          status: 200,
        });
      }
      if (target.endsWith('/sitemap.xml')) {
        return new Response('<urlset><url><lastmod>2026-12-01</lastmod></url></urlset>', {
          status: 200,
        });
      }
      return new Response(
        '<!doctype html><html lang="en"><head><title>Example</title><meta name="description" content="Example website description." /><link rel="canonical" href="https://example.com/" /></head><body><h1>Example</h1><p>Server-rendered content for automated AI crawlers and developers.</p></body></html>',
        { status: 200 }
      );
    },
  });

  assert.equal(code, 0);
  assert.equal(err.length, 0);
  const parsed = JSON.parse(out.join('\n')) as { hostname: string; score: number; checks: unknown[] };
  assert.equal(parsed.hostname, 'example.com');
  assert.equal(parsed.checks.length, 10);
  assert.ok(parsed.score >= 50 && parsed.score <= 100);
});
