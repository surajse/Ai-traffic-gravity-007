import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  loadSupabaseBillingConfig,
  persistDodoWebhookEvent,
  type SupabaseBillingConfig,
} from './billing-persistence';
import { SUPPORTED_DODO_EVENT_TYPES, type DodoWebhookEvent } from './billing-state';

const TEST_ORG_ID = '11111111-1111-4111-8111-111111111111';
const TEST_SERVICE_KEY = 'test-service-role-placeholder-value';
const TEST_CONFIG: SupabaseBillingConfig = {
  supabaseUrl: 'https://example-project.supabase.co',
  serviceRoleKey: TEST_SERVICE_KEY,
};

interface RecordedCall {
  url: string;
  method: string;
  body: string | null;
  headers: Headers;
}

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeEmptyResponse(status = 204): Response {
  return new Response(null, { status });
}

function makeOrgRow(overrides: Record<string, unknown> = {}) {
  return {
    id: TEST_ORG_ID,
    name: 'Acme AI Labs',
    plan: 'free',
    subscription_status: 'inactive',
    dodo_customer_id: null,
    dodo_subscription_id: null,
    current_period_end: null,
    past_due_ends_at: null,
    flagged_for_review: false,
    ...overrides,
  };
}

function createMockFetch(
  handler: (call: RecordedCall, index: number) => Response | Promise<Response>
): { fetchImpl: typeof fetch; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? init.body : null;
    const headers = new Headers(init?.headers);
    const call: RecordedCall = { url, method, body, headers };
    calls.push(call);
    return handler(call, calls.length - 1);
  };
  return { fetchImpl, calls };
}

function makeEvent(overrides: Partial<DodoWebhookEvent> = {}): DodoWebhookEvent {
  return {
    webhookId: 'msg_test_001',
    type: 'subscription.active',
    timestamp: '2026-12-29T10:00:00.000Z',
    data: {
      product_id: 'prod_growth',
      customer_id: 'cus_test_001',
      subscription_id: 'sub_test_001',
      current_period_end: '2027-01-29T10:00:00.000Z',
      metadata: { org_id: TEST_ORG_ID },
    },
    ...overrides,
  };
}

test('loadSupabaseBillingConfig accepts strict HTTPS URL and trims trailing slashes', () => {
  const config = loadSupabaseBillingConfig({
    SUPABASE_URL: 'https://demo-project.supabase.co///',
    SUPABASE_SERVICE_ROLE_KEY: `  ${TEST_SERVICE_KEY}  `,
  });
  assert.deepEqual(config, {
    supabaseUrl: 'https://demo-project.supabase.co',
    serviceRoleKey: TEST_SERVICE_KEY,
  });
});

test('loadSupabaseBillingConfig rejects missing, non-HTTPS, credentialed, or query-bearing URLs', () => {
  assert.equal(loadSupabaseBillingConfig({}), null);
  assert.equal(
    loadSupabaseBillingConfig({
      SUPABASE_URL: 'http://demo-project.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: TEST_SERVICE_KEY,
    }),
    null
  );
  assert.equal(
    loadSupabaseBillingConfig({
      SUPABASE_URL: 'https://user:pass@demo-project.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: TEST_SERVICE_KEY,
    }),
    null
  );
  assert.equal(
    loadSupabaseBillingConfig({
      SUPABASE_URL: 'https://demo-project.supabase.co?foo=bar',
      SUPABASE_SERVICE_ROLE_KEY: TEST_SERVICE_KEY,
    }),
    null
  );
  assert.equal(
    loadSupabaseBillingConfig({
      SUPABASE_URL: 'https://demo-project.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: '   ',
    }),
    null
  );
});

test('persistDodoWebhookEvent fails closed with 503 when Supabase config is missing', async () => {
  const { fetchImpl, calls } = createMockFetch(() => makeEmptyResponse(200));
  const result = await persistDodoWebhookEvent(makeEvent(), null, fetchImpl);
  assert.equal(result.statusCode, 503);
  assert.equal(result.body.blocked, true);
  assert.equal(calls.length, 0);
});

test('persistDodoWebhookEvent returns 400 when metadata.org_id is missing or invalid UUID', async () => {
  const { fetchImpl, calls } = createMockFetch(() => makeEmptyResponse(200));

  const missingOrg = await persistDodoWebhookEvent(
    makeEvent({ data: { product_id: 'prod_growth' } }),
    TEST_CONFIG,
    fetchImpl
  );
  assert.equal(missingOrg.statusCode, 400);

  const invalidOrg = await persistDodoWebhookEvent(
    makeEvent({ data: { product_id: 'prod_growth', metadata: { org_id: 'not-a-uuid' } } }),
    TEST_CONFIG,
    fetchImpl
  );
  assert.equal(invalidOrg.statusCode, 400);
  assert.equal(calls.length, 0);
});

test('persistDodoWebhookEvent inserts webhook claim and patches organization entitlements on first delivery', async () => {
  const { fetchImpl, calls } = createMockFetch((call) => {
    if (call.method === 'GET' && call.url.includes('/rest/v1/organizations')) {
      return makeJsonResponse([makeOrgRow()]);
    }
    if (call.method === 'GET' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeJsonResponse([]);
    }
    if (call.method === 'POST' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeEmptyResponse(201);
    }
    if (call.method === 'PATCH' && call.url.includes('/rest/v1/organizations')) {
      return makeEmptyResponse(204);
    }
    return makeJsonResponse({ error: 'unexpected call' }, 500);
  });

  const result = await persistDodoWebhookEvent(makeEvent(), TEST_CONFIG, fetchImpl);
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.received, true);
  assert.equal(result.body.duplicate, false);
  assert.equal(result.body.ignoredOutOfOrder, false);
  assert.equal(result.body.plan, 'growth');
  assert.equal(result.body.status, 'active');

  assert.equal(calls.length, 4);
  for (const call of calls) {
    assert.equal(call.headers.get('apikey'), TEST_SERVICE_KEY);
    assert.equal(call.headers.get('authorization'), `Bearer ${TEST_SERVICE_KEY}`);
  }

  const patchCall = calls[3];
  assert.equal(patchCall.method, 'PATCH');
  const patched = JSON.parse(patchCall.body ?? '{}') as Record<string, unknown>;
  assert.equal(patched.plan, 'growth');
  assert.equal(patched.subscription_status, 'active');
  assert.equal(patched.dodo_customer_id, 'cus_test_001');
  assert.equal(patched.dodo_subscription_id, 'sub_test_001');
  assert.equal(patched.current_period_end, '2027-01-29T10:00:00.000Z');
  assert.equal(patched.past_due_ends_at, null);
});

test('persistDodoWebhookEvent returns 200 duplicate:true on HTTP 409 or Postgres 23505 without patching organizations', async () => {
  for (const conflictResponse of [
    () => makeJsonResponse({ message: 'duplicate key value violates unique constraint' }, 409),
    () => makeJsonResponse({ code: '23505', message: 'duplicate key' }, 400),
  ]) {
    const { fetchImpl, calls } = createMockFetch((call) => {
      if (call.method === 'GET' && call.url.includes('/rest/v1/organizations')) {
        return makeJsonResponse([makeOrgRow({ plan: 'growth', subscription_status: 'active' })]);
      }
      if (call.method === 'GET' && call.url.includes('/rest/v1/billing_webhook_events')) {
        return makeJsonResponse([]);
      }
      if (call.method === 'POST' && call.url.includes('/rest/v1/billing_webhook_events')) {
        return conflictResponse();
      }
      return makeJsonResponse({ error: 'should not patch' }, 500);
    });

    const result = await persistDodoWebhookEvent(makeEvent(), TEST_CONFIG, fetchImpl);
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.received, true);
    assert.equal(result.body.duplicate, true);
    assert.equal(result.body.plan, 'growth');
    assert.equal(result.body.status, 'active');
    assert.equal(calls.some((call) => call.method === 'PATCH'), false);
  }
});

test('persistDodoWebhookEvent ignores out-of-order event older than persisted webhook history without mutating organizations', async () => {
  const { fetchImpl, calls } = createMockFetch((call) => {
    if (call.method === 'GET' && call.url.includes('/rest/v1/organizations')) {
      return makeJsonResponse([makeOrgRow({ plan: 'growth', subscription_status: 'active' })]);
    }
    if (call.method === 'GET' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeJsonResponse([
        {
          webhook_id: 'msg_newer',
          payload: { timestamp: '2026-12-29T12:00:00.000Z' },
          processed_at: '2026-12-29T12:00:01+00:00',
        },
      ]);
    }
    if (call.method === 'POST' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeEmptyResponse(201);
    }
    return makeJsonResponse({ error: 'should not patch' }, 500);
  });

  const result = await persistDodoWebhookEvent(
    makeEvent({
      webhookId: 'msg_older',
      type: 'subscription.cancelled',
      timestamp: '2026-12-29T09:00:00.000Z',
    }),
    TEST_CONFIG,
    fetchImpl
  );

  assert.equal(result.statusCode, 200);
  assert.equal(result.body.ignoredOutOfOrder, true);
  assert.equal(result.body.plan, 'growth');
  assert.equal(result.body.status, 'active');
  assert.equal(calls.some((call) => call.method === 'PATCH'), false);
});

test('persistDodoWebhookEvent keeps paid plan active during subscription.past_due grace period and stores past_due_ends_at', async () => {
  let patchedBody: Record<string, unknown> = {};
  const { fetchImpl } = createMockFetch((call) => {
    if (call.method === 'GET' && call.url.includes('/rest/v1/organizations')) {
      return makeJsonResponse([
        makeOrgRow({
          plan: 'agency',
          subscription_status: 'active',
          dodo_customer_id: 'cus_existing',
          current_period_end: '2027-01-15T00:00:00+00:00',
        }),
      ]);
    }
    if (call.method === 'GET' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeJsonResponse([]);
    }
    if (call.method === 'POST' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeEmptyResponse(201);
    }
    if (call.method === 'PATCH' && call.url.includes('/rest/v1/organizations')) {
      patchedBody = JSON.parse(call.body ?? '{}') as Record<string, unknown>;
      return makeEmptyResponse(204);
    }
    return makeJsonResponse({ error: 'unexpected' }, 500);
  });

  const result = await persistDodoWebhookEvent(
    makeEvent({
      webhookId: 'msg_past_due',
      type: 'subscription.past_due',
      data: {
        past_due_ends_at: '2027-01-05T10:00:00.000Z',
        metadata: { org_id: TEST_ORG_ID },
      },
    }),
    TEST_CONFIG,
    fetchImpl
  );

  assert.equal(result.statusCode, 200);
  assert.equal(result.body.plan, 'agency');
  assert.equal(result.body.status, 'past_due');
  assert.equal(patchedBody.plan, 'agency');
  assert.equal(patchedBody.subscription_status, 'past_due');
  assert.equal(patchedBody.past_due_ends_at, '2027-01-05T10:00:00.000Z');
});

test('persistDodoWebhookEvent preserves current_period_end on usage-only subscription.renewed without subscription service period', async () => {
  const existingPeriodEnd = '2027-01-15T00:00:00+00:00';
  let patchedBody: Record<string, unknown> = {};
  const { fetchImpl } = createMockFetch((call) => {
    if (call.method === 'GET' && call.url.includes('/rest/v1/organizations')) {
      return makeJsonResponse([
        makeOrgRow({
          plan: 'growth',
          subscription_status: 'past_due',
          current_period_end: existingPeriodEnd,
          past_due_ends_at: '2027-01-05T00:00:00+00:00',
        }),
      ]);
    }
    if (call.method === 'GET' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeJsonResponse([]);
    }
    if (call.method === 'POST' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeEmptyResponse(201);
    }
    if (call.method === 'PATCH' && call.url.includes('/rest/v1/organizations')) {
      patchedBody = JSON.parse(call.body ?? '{}') as Record<string, unknown>;
      return makeEmptyResponse(204);
    }
    return makeJsonResponse({ error: 'unexpected' }, 500);
  });

  const result = await persistDodoWebhookEvent(
    makeEvent({
      webhookId: 'msg_usage_charge',
      type: 'subscription.renewed',
      data: {
        current_period_end: '2027-02-15T00:00:00.000Z',
        service_periods: [{ kind: 'usage' }],
        metadata: { org_id: TEST_ORG_ID },
      },
    }),
    TEST_CONFIG,
    fetchImpl
  );

  assert.equal(result.statusCode, 200);
  assert.equal(result.body.periodExtended, false);
  assert.equal(result.body.status, 'past_due');
  assert.equal(patchedBody.current_period_end, existingPeriodEnd);
  assert.equal(patchedBody.past_due_ends_at, '2027-01-05T00:00:00+00:00');
});

test('persistDodoWebhookEvent rolls back webhook claim on transient PATCH failure so Dodo retry can succeed', async () => {
  const { fetchImpl, calls } = createMockFetch((call) => {
    if (call.method === 'GET' && call.url.includes('/rest/v1/organizations')) {
      return makeJsonResponse([makeOrgRow()]);
    }
    if (call.method === 'GET' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeJsonResponse([]);
    }
    if (call.method === 'POST' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeEmptyResponse(201);
    }
    if (call.method === 'PATCH' && call.url.includes('/rest/v1/organizations')) {
      return makeJsonResponse({ error: 'temporary failure' }, 503);
    }
    if (call.method === 'DELETE' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeEmptyResponse(204);
    }
    return makeJsonResponse({ error: 'unexpected' }, 500);
  });

  const result = await persistDodoWebhookEvent(
    makeEvent({ webhookId: 'msg_retry_001' }),
    TEST_CONFIG,
    fetchImpl
  );
  assert.equal(result.statusCode, 502);
  const deleteCall = calls.find((call) => call.method === 'DELETE');
  assert.ok(deleteCall, 'Expected compensating DELETE on billing_webhook_events');
  assert.match(deleteCall.url, /webhook_id=eq\.msg_retry_001/);
  assert.equal(JSON.stringify(result.body).includes(TEST_SERVICE_KEY), false);
});

test('persistDodoWebhookEvent returns 404 when organization does not exist and never leaks serviceRoleKey', async () => {
  const { fetchImpl } = createMockFetch((call) => {
    if (call.method === 'GET' && call.url.includes('/rest/v1/organizations')) {
      return makeJsonResponse([]);
    }
    return makeJsonResponse({ error: `unexpected ${TEST_SERVICE_KEY}` }, 500);
  });

  const notFound = await persistDodoWebhookEvent(makeEvent(), TEST_CONFIG, fetchImpl);
  assert.equal(notFound.statusCode, 404);
  assert.equal(JSON.stringify(notFound.body).includes(TEST_SERVICE_KEY), false);

  const throwingFetch: typeof fetch = async () => {
    throw new Error(`network failure containing ${TEST_SERVICE_KEY}`);
  };
  const failed = await persistDodoWebhookEvent(makeEvent(), TEST_CONFIG, throwingFetch);
  assert.equal(failed.statusCode, 502);
  assert.equal(JSON.stringify(failed.body).includes(TEST_SERVICE_KEY), false);
});

test('dodo webhook route removes in-memory state, enforces no-store fail-closed guards, and DEPLOY.md lists all 9 event types', () => {
  const routeSource = fs.readFileSync(
    path.join(process.cwd(), 'app/api/webhooks/dodo/route.ts'),
    'utf8'
  );
  assert.equal(/liveOrgState/.test(routeSource), false);
  assert.equal(/INITIAL_BILLING_STATE/.test(routeSource), false);
  assert.equal(/unsafeUnwrap/.test(routeSource), false);
  assert.match(routeSource, /await req\.text\(\)/);
  assert.match(routeSource, /loadSupabaseBillingConfig/);
  assert.match(routeSource, /persistDodoWebhookEvent/);
  assert.match(routeSource, /'Cache-Control':\s*'no-store'/);

  const deployDoc = fs.readFileSync(path.join(process.cwd(), 'DEPLOY.md'), 'utf8');
  for (const eventType of SUPPORTED_DODO_EVENT_TYPES) {
    assert.equal(
      deployDoc.includes(`\`${eventType}\``),
      true,
      `DEPLOY.md must list supported event type ${eventType}`
    );
  }
  assert.match(deployDoc, /SUPABASE_URL/);
  assert.match(deployDoc, /SUPABASE_SERVICE_ROLE_KEY/);

  const envExample = fs.readFileSync(path.join(process.cwd(), '.env.example'), 'utf8');
  assert.match(envExample, /^SUPABASE_URL=/m);
  assert.match(envExample, /^SUPABASE_SERVICE_ROLE_KEY=/m);
  assert.equal(/NEXT_PUBLIC_SUPABASE_SERVICE/.test(envExample), false);
  assert.equal(/NEXT_PUBLIC_DODO/.test(envExample), false);
});

test('persistDodoWebhookEvent resolves nested data.customer.customer_id when top-level customer_id is absent', async () => {
  let patchedBody: Record<string, unknown> = {};
  const { fetchImpl } = createMockFetch((call) => {
    if (call.method === 'GET' && call.url.includes('/rest/v1/organizations')) {
      return makeJsonResponse([makeOrgRow()]);
    }
    if (call.method === 'GET' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeJsonResponse([]);
    }
    if (call.method === 'POST' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeEmptyResponse(201);
    }
    if (call.method === 'PATCH' && call.url.includes('/rest/v1/organizations')) {
      patchedBody = JSON.parse(call.body ?? '{}') as Record<string, unknown>;
      return makeEmptyResponse(204);
    }
    return makeJsonResponse({ error: 'unexpected' }, 500);
  });

  const result = await persistDodoWebhookEvent(
    makeEvent({
      webhookId: 'msg_nested_cus',
      data: {
        product_id: 'prod_growth',
        customer: { customer_id: 'cus_nested_001' },
        subscription_id: 'sub_nested_001',
        metadata: { org_id: TEST_ORG_ID },
      },
    }),
    TEST_CONFIG,
    fetchImpl
  );

  assert.equal(result.statusCode, 200);
  assert.equal(patchedBody.dodo_customer_id, 'cus_nested_001');
  assert.equal(patchedBody.dodo_subscription_id, 'sub_nested_001');
});

test('persistDodoWebhookEvent prefers top-level data.customer_id over nested data.customer.customer_id', async () => {
  let patchedBody: Record<string, unknown> = {};
  const { fetchImpl } = createMockFetch((call) => {
    if (call.method === 'GET' && call.url.includes('/rest/v1/organizations')) {
      return makeJsonResponse([makeOrgRow()]);
    }
    if (call.method === 'GET' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeJsonResponse([]);
    }
    if (call.method === 'POST' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeEmptyResponse(201);
    }
    if (call.method === 'PATCH' && call.url.includes('/rest/v1/organizations')) {
      patchedBody = JSON.parse(call.body ?? '{}') as Record<string, unknown>;
      return makeEmptyResponse(204);
    }
    return makeJsonResponse({ error: 'unexpected' }, 500);
  });

  const result = await persistDodoWebhookEvent(
    makeEvent({
      webhookId: 'msg_top_cus',
      data: {
        product_id: 'prod_starter',
        customer_id: 'cus_top_001',
        customer: { customer_id: 'cus_nested_ignored' },
        metadata: { org_id: TEST_ORG_ID },
      },
    }),
    TEST_CONFIG,
    fetchImpl
  );

  assert.equal(result.statusCode, 200);
  assert.equal(patchedBody.dodo_customer_id, 'cus_top_001');
});

test('persistDodoWebhookEvent omits Authorization Bearer for modern sb_secret_ keys and keeps it for legacy JWT keys', async () => {
  const modernKey = 'sb_secret_mock';
  const modernConfig: SupabaseBillingConfig = {
    supabaseUrl: 'https://example-project.supabase.co',
    serviceRoleKey: modernKey,
  };

  const modernMock = createMockFetch((call) => {
    if (call.method === 'GET' && call.url.includes('/rest/v1/organizations')) {
      return makeJsonResponse([makeOrgRow()]);
    }
    if (call.method === 'GET' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeJsonResponse([]);
    }
    if (call.method === 'POST' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeEmptyResponse(201);
    }
    if (call.method === 'PATCH' && call.url.includes('/rest/v1/organizations')) {
      return makeEmptyResponse(204);
    }
    return makeJsonResponse({ error: 'unexpected' }, 500);
  });

  const modernResult = await persistDodoWebhookEvent(
    makeEvent({ webhookId: 'msg_modern_key' }),
    modernConfig,
    modernMock.fetchImpl
  );
  assert.equal(modernResult.statusCode, 200);
  assert.equal(modernMock.calls.length, 4);
  for (const call of modernMock.calls) {
    assert.equal(call.headers.get('apikey'), modernKey);
    assert.equal(call.headers.get('authorization'), null);
  }
});

test('persistDodoWebhookEvent prevents concurrent subscription.renewed from clobbering subscription.active via CAS retry', async () => {
  const sharedTimestamp = '2026-12-30T16:33:00.862315Z';
  const dbRow = makeOrgRow();
  let patchCount = 0;

  const { fetchImpl } = createMockFetch((call) => {
    if (call.method === 'GET' && call.url.includes('/rest/v1/organizations')) {
      return makeJsonResponse([{ ...dbRow }]);
    }
    if (call.method === 'GET' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeJsonResponse([]);
    }
    if (call.method === 'POST' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeEmptyResponse(201);
    }
    if (call.method === 'PATCH' && call.url.includes('/rest/v1/organizations')) {
      patchCount += 1;
      const body = JSON.parse(call.body ?? '{}') as Record<string, unknown>;
      // Simulate subscription.active committing right before subscription.renewed's first CAS PATCH.
      if (patchCount === 1) {
        Object.assign(dbRow, {
          plan: 'growth',
          subscription_status: 'active',
          dodo_customer_id: 'cus_race_001',
          dodo_subscription_id: 'sub_race_001',
          current_period_end: '2027-01-30T16:33:00.862315Z',
        });
        // Stale filter plan=eq.free&subscription_status=eq.inactive matches 0 rows.
        return makeJsonResponse([]);
      }
      assert.match(call.url, /plan=eq\.growth/);
      assert.match(call.url, /subscription_status=eq\.active/);
      assert.equal(body.plan, 'growth');
      assert.equal(body.subscription_status, 'active');
      assert.equal(body.current_period_end, '2027-01-30T16:33:00.862315Z');
      Object.assign(dbRow, body);
      return makeJsonResponse([{ ...dbRow }]);
    }
    return makeJsonResponse({ error: 'unexpected' }, 500);
  });

  const config = loadSupabaseBillingConfig({
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: TEST_SERVICE_KEY,
    DODO_PRODUCT_PLAN_MAP: JSON.stringify({ pdt_demo_growth: 'growth' }),
  });
  assert.ok(config);

  const renewResult = await persistDodoWebhookEvent(
    makeEvent({
      webhookId: 'msg_race_renewed',
      type: 'subscription.renewed',
      timestamp: sharedTimestamp,
      data: {
        product_id: 'pdt_demo_growth',
        customer: { customer_id: 'cus_race_001' },
        subscription_id: 'sub_race_001',
        next_billing_date: '2027-01-30T16:33:00.862315Z',
        metadata: { org_id: TEST_ORG_ID },
      },
    }),
    config,
    fetchImpl
  );

  assert.equal(renewResult.statusCode, 200);
  assert.equal(renewResult.body.plan, 'growth');
  assert.equal(renewResult.body.status, 'active');
  assert.equal(dbRow.plan, 'growth');
  assert.equal(dbRow.subscription_status, 'active');
  assert.equal(patchCount, 2);
});

test('persistDodoWebhookEvent rolls back webhook claim and returns 502 when CAS retries are exhausted', async () => {
  const { fetchImpl, calls } = createMockFetch((call) => {
    if (call.method === 'GET' && call.url.includes('/rest/v1/organizations')) {
      return makeJsonResponse([makeOrgRow()]);
    }
    if (call.method === 'GET' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeJsonResponse([]);
    }
    if (call.method === 'POST' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeEmptyResponse(201);
    }
    if (call.method === 'PATCH' && call.url.includes('/rest/v1/organizations')) {
      return makeJsonResponse([]);
    }
    if (call.method === 'DELETE' && call.url.includes('/rest/v1/billing_webhook_events')) {
      return makeEmptyResponse(204);
    }
    return makeJsonResponse({ error: 'unexpected' }, 500);
  });

  const result = await persistDodoWebhookEvent(
    makeEvent({ webhookId: 'msg_cas_exhausted' }),
    TEST_CONFIG,
    fetchImpl
  );
  assert.equal(result.statusCode, 502);
  assert.equal(calls.filter((call) => call.method === 'PATCH').length, 3);
  assert.equal(calls.some((call) => call.method === 'DELETE'), true);
});
