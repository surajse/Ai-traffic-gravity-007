import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { buildControlPlaneHealth } from './health-check';

const MOCK_ACCOUNT_ID = '0123456789abcdef0123456789abcdef';
const MOCK_KV_NAMESPACE_ID = 'fedcba9876543210fedcba9876543210';
const MOCK_D1_DB_ID = '11111111-2222-4333-8444-555555555555';
const MOCK_SUPABASE_URL = 'https://mock-proj.supabase.co';
const MOCK_SUPABASE_KEY = 'sb_secret_mock_val';
const MOCK_CF_TOKEN = 'cf-mock-tok';
const MOCK_ADMIN_TOKEN = 'adm-mock-tok';
const MOCK_GEMINI_KEY = 'gem-mock-key';
const MOCK_DODO_KEY = 'whsec_mock_key';

test('buildControlPlaneHealth returns all false booleans when env is empty', () => {
  const health = buildControlPlaneHealth({});
  assert.deepEqual(health, {
    status: 'ok',
    version: '1.1',
    checks: {
      supabase: false,
      cloudflareKv: false,
      cloudflareD1: false,
      domainsAdminAuth: false,
      gemini: false,
      dodoWebhook: false,
    },
  });
});

test('buildControlPlaneHealth returns false for partial or malformed Cloudflare IDs and whitespace secrets', () => {
  const health = buildControlPlaneHealth({
    CLOUDFLARE_ACCOUNT_ID: 'not-32-hex',
    CLOUDFLARE_KV_NAMESPACE_ID: MOCK_KV_NAMESPACE_ID,
    CLOUDFLARE_D1_DATABASE_ID: 'not-a-uuid',
    CLOUDFLARE_API_TOKEN: MOCK_CF_TOKEN,
    DOMAINS_ADMIN_TOKEN: '   ',
    GEMINI_API_KEY: '',
    DODO_PAYMENTS_WEBHOOK_KEY: '\t\n',
  });

  assert.deepEqual(health.checks, {
    supabase: false,
    cloudflareKv: false,
    cloudflareD1: false,
    domainsAdminAuth: false,
    gemini: false,
    dodoWebhook: false,
  });
});

test('buildControlPlaneHealth returns all true booleans when configured and never leaks secrets or IDs', () => {
  const env = {
    SUPABASE_URL: MOCK_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: MOCK_SUPABASE_KEY,
    CLOUDFLARE_ACCOUNT_ID: MOCK_ACCOUNT_ID,
    CLOUDFLARE_KV_NAMESPACE_ID: MOCK_KV_NAMESPACE_ID,
    CLOUDFLARE_D1_DATABASE_ID: MOCK_D1_DB_ID,
    CLOUDFLARE_API_TOKEN: MOCK_CF_TOKEN,
    DOMAINS_ADMIN_TOKEN: MOCK_ADMIN_TOKEN,
    GEMINI_API_KEY: MOCK_GEMINI_KEY,
    DODO_PAYMENTS_WEBHOOK_KEY: MOCK_DODO_KEY,
  };

  const health = buildControlPlaneHealth(env);
  assert.deepEqual(health, {
    status: 'ok',
    version: '1.1',
    checks: {
      supabase: true,
      cloudflareKv: true,
      cloudflareD1: true,
      domainsAdminAuth: true,
      gemini: true,
      dodoWebhook: true,
    },
  });

  const serialized = JSON.stringify(health);
  for (const sensitive of Object.values(env)) {
    assert.equal(serialized.includes(sensitive), false);
  }
  for (const value of Object.values(health.checks)) {
    assert.equal(typeof value, 'boolean');
  }
});

test('GET /api/health route enforces runtime nodejs and Cache-Control: no-store', () => {
  const routeSource = fs.readFileSync(
    path.join(process.cwd(), 'app/api/health/route.ts'),
    'utf8'
  );
  assert.match(routeSource, /export const runtime = 'nodejs'/);
  assert.match(routeSource, /export async function GET/);
  assert.match(routeSource, /buildControlPlaneHealth/);
  assert.match(routeSource, /'Cache-Control': 'no-store'/);
  assert.equal(/process\.env/.test(routeSource), false);
});

test('IntegrationReadinessCard consumes /api/health, renders all 6 labels, has zero inputs/storage, and mounts on /settings', () => {
  const cardSource = fs.readFileSync(
    path.join(process.cwd(), 'components/IntegrationReadinessCard.tsx'),
    'utf8'
  );
  assert.match(cardSource, /fetch\('\/api\/health'/);
  assert.match(cardSource, /cache:\s*'no-store'/);
  for (const label of [
    'Supabase RLS',
    'Cloudflare KV Sync',
    'Cloudflare D1 Telemetry',
    'Domains Admin Auth',
    'Gemini (gemini-helium)',
    'Dodo Webhook',
  ]) {
    assert.equal(cardSource.includes(label), true, `Missing check label: ${label}`);
  }
  assert.match(cardSource, /export interface HealthChecks/);
  assert.match(cardSource, /onStatusLoaded\?:\s*\(checks:\s*HealthChecks\)\s*=>\s*void/);
  assert.equal(/<input\b/i.test(cardSource), false);
  assert.equal(/localStorage/.test(cardSource), false);
  assert.equal(/sessionStorage/.test(cardSource), false);
  assert.equal(/document\.cookie/.test(cardSource), false);

  const settingsSource = fs.readFileSync(
    path.join(process.cwd(), 'app/settings/page.tsx'),
    'utf8'
  );
  assert.match(settingsSource, /IntegrationReadinessCard\s+onStatusLoaded=\{setLiveChecks\}/);
  assert.match(settingsSource, /liveChecks\.dodoWebhook\s*&&\s*liveChecks\.supabase/);
  assert.equal(
    settingsSource.includes('Live Standard Webhooks verification is active.'),
    true
  );
  assert.equal(
    settingsSource.includes('Webhook readiness is reported by'),
    true
  );
  assert.equal(
    settingsSource.includes('and Supabase env vars'),
    true
  );
  assert.equal(
    /until\s+\{' '\}\s*<span className="font-mono">DODO_PAYMENTS_WEBHOOK_KEY<\/span>\s+is configured/.test(
      settingsSource
    ),
    false
  );
});
