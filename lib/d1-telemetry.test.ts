import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  computeRangeStartIso,
  loadCloudflareD1Config,
  queryDomainTelemetry,
  summarizeHourlyRollups,
  type CloudflareD1Config,
  type HourlyRollupRow,
} from './d1-telemetry';
import type { SupabaseDomainConfig } from './domain-provisioning';

const SAMPLE_ORG_ID = '11111111-1111-4111-8111-111111111111';
const SAMPLE_DOMAIN_ID = '22222222-2222-4222-8222-222222222222';
const SAMPLE_ACCOUNT_ID = 'a'.repeat(32);
const SAMPLE_D1_DB_ID = 'd1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d1';

const SAMPLE_SUPABASE_CONFIG: SupabaseDomainConfig = {
  supabaseUrl: 'https://example-project.supabase.co',
  serviceRoleKey: 'sb_secret_mock',
};

const SAMPLE_D1_CONFIG: CloudflareD1Config = {
  accountId: SAMPLE_ACCOUNT_ID,
  databaseId: SAMPLE_D1_DB_ID,
  apiToken: 'cf-mock-tok',
};

const SAMPLE_ROWS: HourlyRollupRow[] = [
  {
    domain_id: SAMPLE_DOMAIN_ID,
    hour_bucket: '2027-01-01T00:00:00Z',
    actor_type: 'crawler',
    engine: 'openai',
    bot_verified: 1,
    path: '/docs',
    status_class: '2xx',
    hit_count: 10,
    total_latency_ms: 1000,
  },
  {
    domain_id: SAMPLE_DOMAIN_ID,
    hour_bucket: '2027-01-01T00:00:00Z',
    actor_type: 'crawler',
    engine: 'anthropic',
    bot_verified: 0,
    path: '/pricing',
    status_class: '402',
    hit_count: 4,
    total_latency_ms: 200,
  },
  {
    domain_id: SAMPLE_DOMAIN_ID,
    hour_bucket: '2027-01-01T01:00:00Z',
    actor_type: 'human_referral',
    engine: 'perplexity',
    bot_verified: 0,
    path: '/docs',
    status_class: '2xx',
    hit_count: 6,
    total_latency_ms: 1800,
  },
];

test('loadCloudflareD1Config fails closed on missing or invalid IDs and normalizes casing', () => {
  assert.equal(loadCloudflareD1Config({}), null);
  assert.equal(
    loadCloudflareD1Config({
      CLOUDFLARE_ACCOUNT_ID: 'bad-id',
      CLOUDFLARE_D1_DATABASE_ID: SAMPLE_D1_DB_ID,
      CLOUDFLARE_API_TOKEN: 'cf-mock-tok',
    }),
    null
  );
  assert.equal(
    loadCloudflareD1Config({
      CLOUDFLARE_ACCOUNT_ID: SAMPLE_ACCOUNT_ID,
      CLOUDFLARE_D1_DATABASE_ID: 'not-a-uuid',
      CLOUDFLARE_API_TOKEN: 'cf-mock-tok',
    }),
    null
  );

  const loaded = loadCloudflareD1Config({
    CLOUDFLARE_ACCOUNT_ID: SAMPLE_ACCOUNT_ID.toUpperCase(),
    CLOUDFLARE_D1_DATABASE_ID: SAMPLE_D1_DB_ID.toUpperCase(),
    CLOUDFLARE_API_TOKEN: ' cf-mock-tok ',
  });
  assert.deepEqual(loaded, SAMPLE_D1_CONFIG);
});

test('summarizeHourlyRollups computes deterministic counts, weighted avgLatencyMs, and handles empty input', () => {
  const empty = summarizeHourlyRollups([]);
  assert.deepEqual(empty, {
    totalHits: 0,
    verifiedCrawlerHits: 0,
    unverifiedCrawlerHits: 0,
    referralHits: 0,
    status402Hits: 0,
    avgLatencyMs: 0,
    byEngine: [],
    byHour: [],
    topPaths: [],
  });

  const summary = summarizeHourlyRollups(SAMPLE_ROWS);
  assert.equal(summary.totalHits, 20);
  assert.equal(summary.verifiedCrawlerHits, 10);
  assert.equal(summary.unverifiedCrawlerHits, 4);
  assert.equal(summary.referralHits, 6);
  assert.equal(summary.status402Hits, 4);
  // Weighted average: (1000 + 200 + 1800) / 20 = 150
  assert.equal(summary.avgLatencyMs, 150);
  assert.deepEqual(summary.byEngine, [
    { engine: 'openai', hits: 10 },
    { engine: 'perplexity', hits: 6 },
    { engine: 'anthropic', hits: 4 },
  ]);
  assert.deepEqual(summary.byHour, [
    { hourBucket: '2027-01-01T00:00:00Z', crawlerHits: 14, referralHits: 0, totalHits: 14 },
    { hourBucket: '2027-01-01T01:00:00Z', crawlerHits: 0, referralHits: 6, totalHits: 6 },
  ]);
  assert.deepEqual(summary.topPaths, [
    { path: '/docs', hits: 16, avgLatencyMs: 175 },
    { path: '/pricing', hits: 4, avgLatencyMs: 50 },
  ]);
});

test('queryDomainTelemetry fails closed on missing config, blocks cross-tenant 404 before calling D1, and sends parameterized SQL', async () => {
  const unconfigured = await queryDomainTelemetry(
    { domainId: SAMPLE_DOMAIN_ID, orgId: SAMPLE_ORG_ID, range: '24h' },
    null,
    SAMPLE_D1_CONFIG
  );
  assert.equal(unconfigured.statusCode, 503);

  const missingD1 = await queryDomainTelemetry(
    { domainId: SAMPLE_DOMAIN_ID, orgId: SAMPLE_ORG_ID, range: '24h' },
    SAMPLE_SUPABASE_CONFIG,
    null
  );
  assert.equal(missingD1.statusCode, 503);

  // Cross-tenant domain ownership mismatch -> 404, D1 MUST NOT be called.
  let d1CalledForForeign = false;
  const foreignResult = await queryDomainTelemetry(
    { domainId: SAMPLE_DOMAIN_ID, orgId: SAMPLE_ORG_ID, range: '7d' },
    SAMPLE_SUPABASE_CONFIG,
    SAMPLE_D1_CONFIG,
    async (input) => {
      if (String(input).includes('api.cloudflare.com')) {
        d1CalledForForeign = true;
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }
  );
  assert.equal(foreignResult.statusCode, 404);
  assert.equal(d1CalledForForeign, false);

  // Authorized request executes parameterized SQL aligned to idx_hourly_domain_bucket.
  const now = new Date('2027-01-01T08:45:12Z');
  const expectedSince = computeRangeStartIso('24h', now);
  assert.equal(expectedSince, '2026-12-31T08:00:00Z');

  let capturedD1Url = '';
  let capturedD1Auth = '';
  let capturedSql = '';
  let capturedParams: unknown[] = [];

  const okResult = await queryDomainTelemetry(
    { domainId: SAMPLE_DOMAIN_ID, orgId: SAMPLE_ORG_ID, range: '24h', now },
    SAMPLE_SUPABASE_CONFIG,
    SAMPLE_D1_CONFIG,
    async (input, init) => {
      const url = String(input);
      if (url.includes('/rest/v1/domains')) {
        return new Response(JSON.stringify([{ id: SAMPLE_DOMAIN_ID }]), { status: 200 });
      }
      capturedD1Url = url;
      capturedD1Auth = new Headers(init?.headers).get('authorization') ?? '';
      const payload = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as {
        sql: string;
        params: unknown[];
      };
      capturedSql = payload.sql;
      capturedParams = payload.params;
      return new Response(
        JSON.stringify({ success: true, result: [{ success: true, results: SAMPLE_ROWS }] }),
        { status: 200 }
      );
    }
  );

  assert.equal(okResult.statusCode, 200);
  if (okResult.statusCode !== 200) return;

  assert.equal(
    capturedD1Url,
    `https://api.cloudflare.com/client/v4/accounts/${SAMPLE_ACCOUNT_ID}/d1/database/${SAMPLE_D1_DB_ID}/query`
  );
  assert.equal(capturedD1Auth, `Bearer ${SAMPLE_D1_CONFIG.apiToken}`);
  assert.equal(capturedSql.includes('WHERE domain_id = ? AND hour_bucket >= ?'), true);
  assert.equal(capturedSql.includes('ORDER BY hour_bucket DESC LIMIT ?'), true);
  assert.equal(capturedSql.includes(SAMPLE_DOMAIN_ID), false);
  assert.equal(capturedSql.includes(expectedSince), false);
  assert.deepEqual(capturedParams, [SAMPLE_DOMAIN_ID, expectedSince, 500]);
  assert.equal(okResult.body.summary.totalHits, 20);
  assert.equal(okResult.body.rows.length, 3);
});

test('queryDomainTelemetry returns 502 on D1 HTTP error, malformed JSON, or invalid row schema', async () => {
  const makeFetch = (d1Response: Response): typeof fetch => async (input) => {
    if (String(input).includes('/rest/v1/domains')) {
      return new Response(JSON.stringify([{ id: SAMPLE_DOMAIN_ID }]), { status: 200 });
    }
    return d1Response;
  };

  const httpFail = await queryDomainTelemetry(
    { domainId: SAMPLE_DOMAIN_ID, orgId: SAMPLE_ORG_ID, range: '24h' },
    SAMPLE_SUPABASE_CONFIG,
    SAMPLE_D1_CONFIG,
    makeFetch(new Response('err', { status: 500 }))
  );
  assert.equal(httpFail.statusCode, 502);

  const badJson = await queryDomainTelemetry(
    { domainId: SAMPLE_DOMAIN_ID, orgId: SAMPLE_ORG_ID, range: '24h' },
    SAMPLE_SUPABASE_CONFIG,
    SAMPLE_D1_CONFIG,
    makeFetch(new Response('not-json', { status: 200 }))
  );
  assert.equal(badJson.statusCode, 502);

  const badSchema = await queryDomainTelemetry(
    { domainId: SAMPLE_DOMAIN_ID, orgId: SAMPLE_ORG_ID, range: '24h' },
    SAMPLE_SUPABASE_CONFIG,
    SAMPLE_D1_CONFIG,
    makeFetch(
      new Response(JSON.stringify({ success: true, result: [{ results: [{ bad: true }] }] }), {
        status: 200,
      })
    )
  );
  assert.equal(badSchema.statusCode, 502);
});

test('app/api/telemetry/route.ts enforces runtime nodejs, auth gate, ownership check, and no-store', () => {
  const source = fs.readFileSync(path.join(process.cwd(), 'app/api/telemetry/route.ts'), 'utf8');
  assert.match(source, /export const runtime = 'nodejs'/);
  assert.match(source, /loadSupabaseDomainConfig/);
  assert.match(source, /loadCloudflareD1Config/);
  assert.match(source, /extractBearerToken/);
  assert.match(source, /authorizeDomainRequest/);
  assert.match(source, /queryDomainTelemetry/);
  assert.match(source, /'Cache-Control': 'no-store'/);
  assert.match(source, /503/);
});

test('components/LiveTelemetryPanel.tsx queries /api/telemetry with memory-only token and is mounted in /dashboard and /traffic', () => {
  const panelSource = fs.readFileSync(
    path.join(process.cwd(), 'components/LiveTelemetryPanel.tsx'),
    'utf8'
  );
  assert.match(panelSource, /\/api\/telemetry\?/);
  assert.match(panelSource, /type="password"/);
  assert.match(panelSource, /cache:\s*'no-store'/);
  assert.match(panelSource, /role="alert"/);
  assert.match(panelSource, /setBearerToken\(''\)/);
  assert.match(panelSource, /setTelemetry\(null\)/);
  assert.equal(panelSource.includes('localStorage'), false);
  assert.equal(panelSource.includes('sessionStorage'), false);
  assert.equal(panelSource.includes('document.cookie'), false);

  const dashboardSource = fs.readFileSync(
    path.join(process.cwd(), 'app/dashboard/page.tsx'),
    'utf8'
  );
  assert.match(dashboardSource, /LiveTelemetryPanel/);

  const trafficSource = fs.readFileSync(
    path.join(process.cwd(), 'app/traffic/page.tsx'),
    'utf8'
  );
  assert.match(trafficSource, /LiveTelemetryPanel/);
});

test('Milestone 95 app/traffic/page.tsx hardens inspection drawer ARIA labelling, close-button focus, and focus restoration', () => {
  const trafficSource = fs.readFileSync(
    path.join(process.cwd(), 'app/traffic/page.tsx'),
    'utf8'
  );
  assert.match(trafficSource, /lastTriggerRef/);
  assert.match(trafficSource, /closeDrawerButtonRef/);
  assert.match(trafficSource, /openEventDrawer/);
  assert.match(trafficSource, /closeEventDrawer/);
  assert.match(trafficSource, /closeDrawerButtonRef\.current\?\.focus\(\)/);
  assert.match(trafficSource, /lastTriggerRef\.current\?\.focus\(\)/);
  assert.match(trafficSource, /aria-labelledby="traffic-drawer-title"/);
  assert.match(trafficSource, /id="traffic-drawer-title"/);
  assert.match(trafficSource, /e\.key === 'Escape'[\s\S]*?closeEventDrawer\(\)/);
  assert.match(trafficSource, /onClick=\{closeEventDrawer\}/);
  assert.equal(/localStorage|sessionStorage|document\.cookie/.test(trafficSource), false);
});

