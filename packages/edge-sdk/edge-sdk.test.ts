import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_SDK_BATCH_SIZE,
  buildReferralBeaconScript,
  createGravityEdgeTracker,
  resolveBotAction,
} from './index';

test('resolveBotAction matches deterministically across all presets and overrides', () => {
  const gptBotUa = 'Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)';
  const oaiSearchUa = 'Mozilla/5.0 (compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)';
  const browserUa = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Safari/537.36';

  assert.equal(resolveBotAction(gptBotUa, { preset: 'visibility', bots: {} }), 'allow');
  assert.equal(resolveBotAction(gptBotUa, { preset: 'protect_training', bots: {} }), 'block');
  assert.equal(resolveBotAction(gptBotUa, { preset: 'monetize_402', bots: {} }), 'charge_402');
  assert.equal(resolveBotAction(oaiSearchUa, { preset: 'monetize_402', bots: {} }), 'markdown');

  // Explicit per-bot override takes precedence over preset default
  assert.equal(
    resolveBotAction(gptBotUa, { preset: 'protect_training', bots: { gptbot: 'markdown' } }),
    'markdown'
  );

  // Regular browsers are always allowed
  assert.equal(resolveBotAction(browserUa, { preset: 'monetize_402', bots: {} }), 'allow');
});

test('trackRequest strips Cookie, raw IP headers, and query tokens and runs via waitUntil()', async () => {
  const sentBodies: string[] = [];
  const sentHeaders: Array<HeadersInit | undefined> = [];
  const backgroundTasks: Promise<unknown>[] = [];

  const tracker = createGravityEdgeTracker({
    ingestUrl: 'https://edge.aitrafficgravity.com/v1/ingest',
    apiKey: 'atg_live_edge_sdk_test_key_01',
    batchSize: 1,
    fetchImpl: async (_url, init) => {
      sentBodies.push(String(init?.body ?? ''));
      sentHeaders.push(init?.headers);
      return new Response(JSON.stringify({ status: 'queued' }), { status: 202 });
    },
  });

  const req = new Request('https://customer.example/pricing?secret_token=abc123&email=test@example.com', {
    headers: {
      'user-agent': 'Mozilla/5.0 (compatible; OAI-SearchBot/1.0)',
      cookie: 'session=top_secret_cookie',
      'x-forwarded-for': '203.0.113.42',
      'cf-connecting-ip': '203.0.113.42',
      referer: 'https://chatgpt.com/c/private-thread-id?foo=bar',
    },
  });

  const result = tracker.trackRequest(req, 200, 84.6, {
    waitUntil(promise) {
      backgroundTasks.push(promise);
    },
  });

  assert.equal(result.tracked, true);
  assert.equal(result.flushed, true);
  assert.equal(result.actorType, 'crawler');
  assert.equal(result.engine, 'openai');
  assert.equal(result.statusClass, '2xx');
  assert.equal(backgroundTasks.length, 1);

  await Promise.all(backgroundTasks);
  assert.equal(sentBodies.length, 1);

  const payload = sentBodies[0];
  assert.equal(payload.includes('top_secret_cookie'), false);
  assert.equal(payload.includes('203.0.113.42'), false);
  assert.equal(payload.includes('secret_token'), false);
  assert.equal(payload.includes('email='), false);
  assert.equal(payload.includes('private-thread-id'), false);

  const parsed = JSON.parse(payload) as Array<{ path: string; referrer: string | null; latencyMs: number }>;
  assert.equal(parsed[0].path, '/pricing');
  assert.equal(parsed[0].referrer, 'https://chatgpt.com');
  assert.equal(parsed[0].latencyMs, 85);

  const headers = new Headers(sentHeaders[0]);
  assert.equal(headers.get('cookie'), null);
  assert.equal(headers.get('x-forwarded-for'), null);
  assert.equal(headers.get('x-gravity-key'), 'atg_live_edge_sdk_test_key_01');
});

test('trackRequest skips regular non-AI browser traffic and enforces batch cap <= 100', async () => {
  const batchSizes: number[] = [];
  const backgroundTasks: Promise<unknown>[] = [];

  const tracker = createGravityEdgeTracker({
    ingestUrl: 'https://edge.aitrafficgravity.com/v1/ingest',
    apiKey: 'atg_live_edge_sdk_batch_test_02',
    batchSize: 500, // Deliberately exceeds max; SDK must clamp to 100
    fetchImpl: async (_url, init) => {
      const items = JSON.parse(String(init?.body ?? '[]')) as unknown[];
      batchSizes.push(items.length);
      return new Response('', { status: 202 });
    },
  });

  const nonAiRes = tracker.trackRequest(
    new Request('https://customer.example/about', {
      headers: {
        'user-agent': 'Mozilla/5.0 Chrome/130.0',
        referer: 'https://news.ycombinator.com/',
      },
    }),
    200,
    40
  );
  assert.equal(nonAiRes.tracked, false);

  for (let i = 0; i < 105; i += 1) {
    tracker.trackRequest(
      new Request(`https://customer.example/docs/page-${i}`, {
        headers: { 'user-agent': 'ClaudeBot/1.0' },
      }),
      200,
      50,
      {
        waitUntil(promise) {
          backgroundTasks.push(promise);
        },
      }
    );
  }

  await tracker.flush({
    waitUntil(promise) {
      backgroundTasks.push(promise);
    },
  });
  await Promise.all(backgroundTasks);

  for (const size of batchSizes) {
    assert.ok(size <= MAX_SDK_BATCH_SIZE, `Expected batch <= ${MAX_SDK_BATCH_SIZE}, got ${size}`);
  }
  assert.equal(batchSizes[0], 100);
  assert.equal(batchSizes[1], 5);
});

test('createGravityEdgeTracker fails open on network rejection and abort timeout', async () => {
  const capturedErrors: unknown[] = [];

  const rejectingTracker = createGravityEdgeTracker({
    ingestUrl: 'https://edge.aitrafficgravity.com/v1/ingest',
    apiKey: 'atg_live_edge_sdk_failopen_03',
    batchSize: 1,
    onError: (err) => capturedErrors.push(err),
    fetchImpl: async () => {
      throw new Error('Upstream unreachable');
    },
  });

  const tasks: Promise<unknown>[] = [];
  const res = rejectingTracker.trackRequest(
    new Request('https://customer.example/', {
      headers: { 'user-agent': 'PerplexityBot/1.0' },
    }),
    200,
    60,
    {
      waitUntil(promise) {
        tasks.push(promise);
      },
    }
  );
  assert.equal(res.tracked, true);
  await Promise.all(tasks);
  assert.equal(capturedErrors.length, 1);

  const timeoutErrors: unknown[] = [];
  const timingOutTracker = createGravityEdgeTracker({
    ingestUrl: 'https://edge.aitrafficgravity.com/v1/ingest',
    apiKey: 'atg_live_edge_sdk_timeout_04',
    batchSize: 1,
    timeoutMs: 60,
    onError: (err) => timeoutErrors.push(err),
    fetchImpl: async (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new Error('Aborted due to timeout'));
        });
      }),
  });

  const timeoutTasks: Promise<unknown>[] = [];
  timingOutTracker.trackRequest(
    new Request('https://customer.example/', {
      headers: { 'user-agent': 'GPTBot/1.2' },
    }),
    402,
    18,
    {
      waitUntil(promise) {
        timeoutTasks.push(promise);
      },
    }
  );
  await Promise.all(timeoutTasks);
  assert.equal(timeoutErrors.length, 1);
});

test('buildReferralBeaconScript is cookie-less, storage-free, eval-free, and escapes script breakouts', () => {
  const snippet = buildReferralBeaconScript({
    endpointUrl: 'https://edge.aitrafficgravity.com/v1/beacon',
    siteId: 'site_123</script><script>alert(1)</script>',
  });

  assert.equal(snippet.includes('navigator.sendBeacon'), true);
  assert.equal(snippet.includes('chatgpt.com'), true);
  assert.equal(snippet.includes('document.cookie'), false);
  assert.equal(snippet.includes('localStorage'), false);
  assert.equal(snippet.includes('sessionStorage'), false);
  assert.equal(snippet.includes('eval('), false);
  assert.equal(snippet.includes('</script>'), false);
  assert.equal(snippet.includes('\\u003c/script\\u003e'), true);

  assert.throws(
    () =>
      buildReferralBeaconScript({
        endpointUrl: 'javascript:alert(1)',
        siteId: 'site_123',
      }),
    /http:\/\/ or https:\/\//
  );
});
