import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { MCP_TOOLS, handleMcpRequest } from './index';
import { runMcpStdio } from './stdio';

test('MCP initialize and tools/list return protocol info and all 3 tools', async () => {
  const initRes = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
  });
  assert.equal(initRes.error, undefined);
  assert.equal(
    (initRes.result?.serverInfo as { name: string } | undefined)?.name,
    'ai-traffic-gravity-mcp'
  );

  const listRes = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/list',
  });
  assert.equal(listRes.error, undefined);
  const tools = listRes.result?.tools as Array<{ name: string }>;
  assert.equal(tools.length, MCP_TOOLS.length);
  assert.deepEqual(
    tools.map((t) => t.name).sort(),
    ['audit_site_gravity', 'generate_robots_policy', 'lookup_ai_bot']
  );
});

test('MCP unknown method returns JSON-RPC -32601 and invalid params return -32602', async () => {
  const unknownMethod = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 'm1',
    method: 'resources/list',
  });
  assert.equal(unknownMethod.error?.code, -32601);

  const missingTool = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 'm2',
    method: 'tools/call',
    params: { name: 'nonexistent_tool', arguments: {} },
  });
  assert.equal(missingTool.error?.code, -32602);
});

test('audit_site_gravity blocks SSRF loopback and metadata URLs', async () => {
  for (const blockedUrl of [
    'http://127.0.0.1/',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.1/',
    'http://[::1]/',
    'file:///etc/passwd',
  ]) {
    const res = await handleMcpRequest({
      jsonrpc: '2.0',
      id: blockedUrl,
      method: 'tools/call',
      params: { name: 'audit_site_gravity', arguments: { url: blockedUrl } },
    });
    assert.equal(res.error?.code, -32602, `Expected SSRF block for ${blockedUrl}`);
  }
});

test('audit_site_gravity scores supplied HTML deterministically without fetching', async () => {
  const res = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 10,
    method: 'tools/call',
    params: {
      name: 'audit_site_gravity',
      arguments: {
        url: 'https://example.com',
        html: '<!doctype html><html lang="en"><head><title>Example App</title><meta name="description" content="Clean server-rendered documentation and analytics platform for developers." /><link rel="canonical" href="https://example.com/" /></head><body><h1>Example App</h1><p>Server-rendered documentation that explains every feature clearly for developers and automated search engines.</p></body></html>',
        robotsTxt: 'User-agent: *\nAllow: /',
        llmsTxt: '# Example App\n\n> Documentation index for Example App with clear guides and API specs.',
        hasSitemap: true,
        sitemapFresh: true,
        ttfbMs: 120,
      },
    },
  });

  assert.equal(res.error, undefined);
  const structured = res.result?.structuredContent as { score: number; hostname: string };
  assert.equal(structured.hostname, 'example.com');
  assert.ok(structured.score >= 50 && structured.score <= 100);
});

test('lookup_ai_bot handles matching and unknown queries cleanly', async () => {
  const found = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 20,
    method: 'tools/call',
    params: { name: 'lookup_ai_bot', arguments: { query: 'ClaudeBot' } },
  });
  assert.equal(found.error, undefined);
  const foundData = found.result?.structuredContent as { count: number; matches: Array<{ slug: string }> };
  assert.equal(foundData.count, 1);
  assert.equal(foundData.matches[0].slug, 'claudebot');

  const missing = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 21,
    method: 'tools/call',
    params: { name: 'lookup_ai_bot', arguments: { query: 'DefinitelyNotARealBot999' } },
  });
  assert.equal(missing.error, undefined);
  const missingData = missing.result?.structuredContent as { count: number };
  assert.equal(missingData.count, 0);
});

test('generate_robots_policy generates valid preset robots.txt output', async () => {
  const res = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 30,
    method: 'tools/call',
    params: { name: 'generate_robots_policy', arguments: { preset: 'protect_training' } },
  });
  assert.equal(res.error, undefined);
  const data = res.result?.structuredContent as { preset: string; robotsTxt: string };
  assert.equal(data.preset, 'protect_training');
  assert.equal(data.robotsTxt.includes('User-agent: GPTBot\nDisallow: /'), true);
  assert.equal(data.robotsTxt.includes('User-agent: OAI-SearchBot\nAllow: /'), true);
});

test('runMcpStdio handles initialize, tools/list, blank lines, -32700 parse error, and SSRF block', async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  let collected = '';
  output.setEncoding('utf8');
  output.on('data', (chunk: string) => {
    collected += chunk;
  });

  const runner = runMcpStdio(input, output);
  input.write('\n   \n');
  input.write('{"jsonrpc":"2.0","id":1,"method":"initialize"}\n');
  input.write('{bad json\n');
  input.write('{"jsonrpc":"2.0","id":2,"method":"tools/list"}\n');
  input.write(
    '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"audit_site_gravity","arguments":{"url":"http://127.0.0.1"}}}\n'
  );
  input.end();

  await runner;

  const lines = collected
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as { id: number | null; result?: Record<string, unknown>; error?: { code: number } });

  assert.equal(lines.length, 4);
  assert.equal(lines[0].id, 1);
  assert.equal(
    (lines[0].result?.serverInfo as { name: string } | undefined)?.name,
    'ai-traffic-gravity-mcp'
  );
  assert.equal(lines[1].id, null);
  assert.equal(lines[1].error?.code, -32700);
  assert.equal(lines[2].id, 2);
  assert.equal((lines[2].result?.tools as Array<{ name: string }>).length, MCP_TOOLS.length);
  assert.equal(lines[3].id, 3);
  assert.equal(lines[3].error?.code, -32602);
});

