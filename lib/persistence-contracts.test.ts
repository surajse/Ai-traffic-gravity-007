import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import worker from '../infra/edge-worker/worker';
import {
  BillingWebhookEventRowSchema,
  HourlyRollupRowSchema,
  IngestBatchSchema,
  MAX_INGEST_BATCH_SIZE,
  OrganizationRowSchema,
  buildHourlyRollupKey,
  evaluateTenantAccess,
  hashIngestKey,
  recordWebhookEventIdempotent,
  verifySqlMigrationContracts,
} from './persistence-contracts';

const ORG_A = '11111111-1111-4111-8111-111111111111';
const ORG_B = '22222222-2222-4222-8222-222222222222';
const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

test('hashIngestKey enforces atg_live_ prefix and returns 64-char SHA-256 hex', async () => {
  await assert.rejects(() => hashIngestKey('sk_test_123456789012345'), /atg_live_/);
  await assert.rejects(() => hashIngestKey('atg_live_short'), /too short/);

  const rawKey = 'atg_live_0123456789abcdef0123';
  const digestA = await hashIngestKey(rawKey);
  const digestB = await hashIngestKey(rawKey);

  assert.equal(digestA, digestB);
  assert.match(digestA, /^[0-9a-f]{64}$/);
  assert.notEqual(digestA, rawKey);
});

test('evaluateTenantAccess enforces cross-tenant RLS isolation and public audit rules', () => {
  const memberships = [
    { orgId: ORG_A, userId: USER_A, role: 'owner' as const },
    { orgId: ORG_B, userId: USER_B, role: 'member' as const },
  ];

  // Cross-tenant domain read & write denied
  assert.equal(
    evaluateTenantAccess({
      table: 'domains',
      operation: 'SELECT',
      actorRole: 'authenticated',
      actorUserId: USER_A,
      targetOrgId: ORG_B,
      memberships,
    }),
    false
  );
  assert.equal(
    evaluateTenantAccess({
      table: 'domains',
      operation: 'UPDATE',
      actorRole: 'authenticated',
      actorUserId: USER_B,
      targetOrgId: ORG_A,
      memberships,
    }),
    false
  );

  // Own-org owner can delete domains; member can read but not delete
  assert.equal(
    evaluateTenantAccess({
      table: 'domains',
      operation: 'DELETE',
      actorRole: 'authenticated',
      actorUserId: USER_A,
      targetOrgId: ORG_A,
      memberships,
    }),
    true
  );
  assert.equal(
    evaluateTenantAccess({
      table: 'domains',
      operation: 'SELECT',
      actorRole: 'authenticated',
      actorUserId: USER_B,
      targetOrgId: ORG_B,
      memberships,
    }),
    true
  );
  assert.equal(
    evaluateTenantAccess({
      table: 'domains',
      operation: 'DELETE',
      actorRole: 'authenticated',
      actorUserId: USER_B,
      targetOrgId: ORG_B,
      memberships,
    }),
    false
  );

  // Public audit read allowed only when isPublicAudit === true
  assert.equal(
    evaluateTenantAccess({
      table: 'gravity_audits',
      operation: 'SELECT',
      actorRole: 'anon',
      actorUserId: null,
      targetOrgId: null,
      isPublicAudit: false,
      memberships,
    }),
    false
  );
  assert.equal(
    evaluateTenantAccess({
      table: 'gravity_audits',
      operation: 'SELECT',
      actorRole: 'anon',
      actorUserId: null,
      targetOrgId: null,
      isPublicAudit: true,
      memberships,
    }),
    true
  );
  assert.equal(
    evaluateTenantAccess({
      table: 'gravity_audits',
      operation: 'UPDATE',
      actorRole: 'anon',
      actorUserId: null,
      targetOrgId: null,
      isPublicAudit: true,
      memberships,
    }),
    false
  );

  // billing_webhook_events is service_role only
  assert.equal(
    evaluateTenantAccess({
      table: 'billing_webhook_events',
      operation: 'SELECT',
      actorRole: 'authenticated',
      actorUserId: USER_A,
      targetOrgId: ORG_A,
      memberships,
    }),
    false
  );
  assert.equal(
    evaluateTenantAccess({
      table: 'billing_webhook_events',
      operation: 'INSERT',
      actorRole: 'service_role',
      actorUserId: null,
      targetOrgId: ORG_A,
      memberships,
    }),
    true
  );
});

test('webhook_id idempotency and Zod row schemas validate org-scoped billing & rollups', () => {
  const first = recordWebhookEventIdempotent(new Set(), 'wh_dodo_001');
  assert.equal(first.inserted, true);
  assert.equal(first.duplicate, false);

  const retry = recordWebhookEventIdempotent(first.seenIds, 'wh_dodo_001');
  assert.equal(retry.inserted, false);
  assert.equal(retry.duplicate, true);
  assert.equal(retry.seenIds.size, 1);

  const org = OrganizationRowSchema.parse({
    id: ORG_A,
    name: 'Acme Analytics',
    slug: 'acme-analytics',
    plan: 'growth',
    dodo_customer_id: 'cus_123',
    dodo_subscription_id: 'sub_456',
    subscription_status: 'active',
    current_period_end: '2027-01-27T00:00:00Z',
    past_due_ends_at: null,
    flagged_for_review: false,
    created_at: '2026-12-27T00:00:00Z',
  });
  assert.equal(org.plan, 'growth');

  const webhookRow = BillingWebhookEventRowSchema.parse({
    webhook_id: 'wh_dodo_001',
    event_type: 'subscription.renewed',
    org_id: ORG_A,
    payload: { id: 'sub_456' },
    processed_at: '2026-12-27T00:00:00Z',
  });
  assert.equal(webhookRow.webhook_id, 'wh_dodo_001');

  const rollup = HourlyRollupRowSchema.parse({
    domain_id: 'dom_acme',
    hour_bucket: '2026-12-27T14:00:00Z',
    actor_type: 'crawler',
    engine: 'openai',
    bot_verified: 1,
    path: '/pricing',
    status_class: '2xx',
    hit_count: 12,
    total_latency_ms: 1440,
  });
  assert.equal(
    buildHourlyRollupKey(rollup),
    'dom_acme|2026-12-27T14:00:00Z|crawler|openai|1|/pricing|2xx'
  );
});

test('IngestBatchSchema enforces max batch size <= 100 events', () => {
  const sampleEvent = {
    path: '/pricing',
    statusCode: 200,
    latencyMs: 110,
    userAgent: 'OAI-SearchBot/1.0',
  };

  assert.equal(IngestBatchSchema.safeParse([]).success, false);
  assert.equal(
    IngestBatchSchema.safeParse(Array.from({ length: MAX_INGEST_BATCH_SIZE }, () => sampleEvent))
      .success,
    true
  );
  assert.equal(
    IngestBatchSchema.safeParse(
      Array.from({ length: MAX_INGEST_BATCH_SIZE + 1 }, () => sampleEvent)
    ).success,
    false
  );
});

test('Supabase RLS and Cloudflare D1 SQL files satisfy all blueprint contracts', () => {
  const rlsSql = fs.readFileSync(
    path.join(process.cwd(), 'supabase/migrations/0001_init_rls.sql'),
    'utf8'
  );
  const d1Sql = fs.readFileSync(path.join(process.cwd(), 'infra/d1/schema.sql'), 'utf8');

  const report = verifySqlMigrationContracts(rlsSql, d1Sql);
  assert.equal(report.valid, true, report.failures.join(' | '));
});

test('Cloudflare edge worker handles /health, auth checks, batch cap, R2 archival, and D1 rollup upserts', async () => {
  const rawKey = 'atg_live_test_worker_key_9999';
  const expectedHash = await hashIngestKey(rawKey);
  const r2Writes: Array<{ key: string; value: string }> = [];
  const d1Bound: Array<Array<string | number>> = [];
  const waitUntilTasks: Promise<unknown>[] = [];

  const env = {
    KV: {
      async get(key: string) {
        return key === `keyhash:${expectedHash}` ? 'dom_acme_01' : null;
      },
    },
    R2_LOGS: {
      async put(key: string, value: string) {
        r2Writes.push({ key, value });
      },
    },
    DB: {
      prepare() {
        const statement = {
          bind(...values: Array<string | number>) {
            d1Bound.push(values);
            return statement;
          },
        };
        return statement;
      },
      async batch(statements: unknown[]) {
        return statements;
      },
    },
  };

  const ctx = {
    waitUntil(promise: Promise<unknown>) {
      waitUntilTasks.push(promise);
    },
  };

  const healthRes = await worker.fetch(new Request('https://edge.aitrafficgravity.com/health'), env, ctx);
  assert.equal(healthRes.status, 200);

  const badAuthRes = await worker.fetch(
    new Request('https://edge.aitrafficgravity.com/v1/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Gravity-Key': 'atg_live_wrong_key_123456' },
      body: JSON.stringify([{ path: '/pricing', statusCode: 200, latencyMs: 120 }]),
    }),
    env,
    ctx
  );
  assert.equal(badAuthRes.status, 401);

  const validRes = await worker.fetch(
    new Request('https://edge.aitrafficgravity.com/v1/ingest', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Gravity-Key': rawKey,
        Cookie: 'session=should_never_be_stored',
      },
      body: JSON.stringify([
        {
          timestamp: '2026-12-27T14:05:00Z',
          path: '/pricing',
          statusCode: 200,
          latencyMs: 100,
          userAgent: 'OAI-SearchBot/1.0',
          botVerified: true,
        },
        {
          timestamp: '2026-12-27T14:45:00Z',
          path: '/pricing',
          statusCode: 200,
          latencyMs: 200,
          userAgent: 'OAI-SearchBot/1.0',
          botVerified: true,
        },
      ]),
    }),
    env,
    ctx
  );
  assert.equal(validRes.status, 202);
  const payload = (await validRes.json()) as { accepted: number; rollups: number };
  assert.equal(payload.accepted, 2);
  assert.equal(payload.rollups, 1); // Compacted into 1 hourly D1 rollup row

  await Promise.all(waitUntilTasks);
  assert.equal(r2Writes.length, 1);
  assert.equal(r2Writes[0].value.includes('should_never_be_stored'), false);
  assert.equal(d1Bound.length, 1);
  assert.equal(d1Bound[0][7], 2); // hit_count = 2
  assert.equal(d1Bound[0][8], 300); // total_latency_ms = 300
});

test('0002_harden_rls.sql prevents org_members recursion and protects all 7 billing columns', () => {
  const hardenSql = fs.readFileSync(
    path.join(process.cwd(), 'supabase/migrations/0002_harden_rls.sql'),
    'utf8'
  );

  // 1. Non-recursive SECURITY DEFINER helper with fixed search_path
  assert.match(hardenSql, /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.is_org_admin\(target_org_id\s+UUID\)/i);
  assert.match(hardenSql, /SECURITY\s+DEFINER/i);
  assert.match(hardenSql, /SET\s+search_path\s*=\s*public/i);
  assert.match(hardenSql, /REVOKE\s+ALL\s+ON\s+FUNCTION\s+public\.is_org_admin\(UUID\)\s+FROM\s+PUBLIC/i);

  // 2. Replaces org_owner_manage_org_members without self-referencing org_members inside the policy
  assert.match(hardenSql, /DROP\s+POLICY\s+IF\s+EXISTS\s+"org_owner_manage_org_members"\s+ON\s+public\.org_members/i);
  const policyMatch = hardenSql.match(
    /CREATE\s+POLICY\s+"org_owner_manage_org_members"[\s\S]*?;/i
  );
  assert.ok(policyMatch, 'Expected recreated org_owner_manage_org_members policy');
  assert.equal(policyMatch[0].includes('public.is_org_admin(org_members.org_id)'), true);
  assert.equal(/SELECT[\s\S]*FROM\s+public\.org_members/i.test(policyMatch[0]), false);

  // 3. Protects all 7 server-managed billing columns via BEFORE UPDATE trigger
  const billingColumns = [
    'plan',
    'dodo_customer_id',
    'dodo_subscription_id',
    'subscription_status',
    'current_period_end',
    'past_due_ends_at',
    'flagged_for_review',
  ];
  for (const col of billingColumns) {
    assert.equal(
      hardenSql.includes(`NEW.${col} IS DISTINCT FROM OLD.${col}`),
      true,
      `Expected billing trigger guard for column "${col}"`
    );
  }
  assert.match(hardenSql, /current_user\s+IN\s*\(\s*'service_role',\s*'postgres'/i);
  assert.match(hardenSql, /DROP\s+TRIGGER\s+IF\s+EXISTS\s+trg_protect_organization_billing_columns\s+ON\s+public\.organizations/i);
  assert.match(hardenSql, /BEFORE\s+UPDATE\s+ON\s+public\.organizations/i);

  // 4. Never grants anon/authenticated access to billing_webhook_events
  assert.equal(/GRANT\s+[^;]*ON\s+public\.billing_webhook_events\s+TO\s+[^;]*(anon|authenticated)/i.test(hardenSql), false);
  assert.match(hardenSql, /REVOKE\s+ALL\s+ON\s+public\.billing_webhook_events\s+FROM\s+anon,\s*authenticated/i);
});

