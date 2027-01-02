import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  applyDodoWebhookTransition,
  formatSubscriptionStatus,
  formatUtcDate,
  getSubscriptionStatusTone,
  isSupportedDodoEventType,
  parseProductPlanMap,
} from './billing-state';
import { verifyStandardWebhookSignature } from './webhook-verify';
import { INITIAL_BILLING_STATE } from './sample-data';

test('Dodo subscription lifecycle handles active, past_due grace, renewal, and downgrade', () => {
  const activeRes = applyDodoWebhookTransition(INITIAL_BILLING_STATE, {
    webhookId: 'wh_001',
    type: 'subscription.active',
    timestamp: '2026-12-01T10:00:00Z',
    data: {
      product_id: 'prod_growth',
      customer_id: 'cus_123',
      current_period_end: '2027-01-01T10:00:00Z',
    },
  });
  assert.equal(activeRes.nextState.plan, 'growth');
  assert.equal(activeRes.nextState.status, 'active');

  // Duplicate webhook-id must be ignored cleanly
  const dupRes = applyDodoWebhookTransition(activeRes.nextState, {
    webhookId: 'wh_001',
    type: 'subscription.active',
    timestamp: '2026-12-01T10:00:01Z',
    data: { product_id: 'prod_agency' },
  });
  assert.equal(dupRes.duplicate, true);
  assert.equal(dupRes.nextState.plan, 'growth');

  // Usage-only renewal without service_periods kind="subscription" must NOT extend period
  const usageRenewRes = applyDodoWebhookTransition(activeRes.nextState, {
    webhookId: 'wh_002',
    type: 'subscription.renewed',
    timestamp: '2026-12-15T10:00:00Z',
    data: {
      current_period_end: '2027-02-01T10:00:00Z',
      service_periods: [{ kind: 'usage' }],
    },
  });
  assert.equal(usageRenewRes.periodExtended, false);
  assert.equal(usageRenewRes.nextState.currentPeriodEnd, '2027-01-01T10:00:00Z');

  // past_due preserves paid access until grace expires
  const pastDueRes = applyDodoWebhookTransition(usageRenewRes.nextState, {
    webhookId: 'wh_003',
    type: 'subscription.past_due',
    timestamp: '2027-01-02T10:00:00Z',
    data: { past_due_ends_at: '2027-01-09T10:00:00Z' },
  });
  assert.equal(pastDueRes.nextState.plan, 'growth');
  assert.equal(pastDueRes.nextState.status, 'past_due');

  // Usage-only renewal during past_due must NOT clear past_due status or grace timestamp
  const usageDuringPastDue = applyDodoWebhookTransition(pastDueRes.nextState, {
    webhookId: 'wh_003b',
    type: 'subscription.renewed',
    timestamp: '2027-01-03T10:00:00Z',
    data: { service_periods: [{ kind: 'usage' }] },
  });
  assert.equal(usageDuringPastDue.nextState.status, 'past_due');
  assert.equal(usageDuringPastDue.nextState.pastDueEndsAt, '2027-01-09T10:00:00Z');
  assert.equal(usageDuringPastDue.periodExtended, false);

  // Out-of-order older event must not overwrite newer state
  const oldRes = applyDodoWebhookTransition(usageDuringPastDue.nextState, {
    webhookId: 'wh_004',
    type: 'subscription.cancelled',
    timestamp: '2026-12-10T10:00:00Z',
    data: {},
  });
  assert.equal(oldRes.ignoredOutOfOrder, true);
  assert.equal(oldRes.nextState.plan, 'growth');

  // on_hold downgrades cleanly to free
  const holdRes = applyDodoWebhookTransition(oldRes.nextState, {
    webhookId: 'wh_005',
    type: 'subscription.on_hold',
    timestamp: '2027-01-10T10:00:00Z',
    data: {},
  });
  assert.equal(holdRes.nextState.plan, 'free');
  assert.equal(holdRes.nextState.status, 'on_hold');

  // Unpausing from free resolves product plan and records accurate note
  const unpausedRes = applyDodoWebhookTransition(holdRes.nextState, {
    webhookId: 'wh_006',
    type: 'subscription.unpaused',
    timestamp: '2027-01-11T10:00:00Z',
    data: { product_id: 'prod_starter' },
  });
  assert.equal(unpausedRes.nextState.plan, 'starter');
  assert.equal(unpausedRes.nextState.status, 'active');
  assert.equal(unpausedRes.note, 'Plan synced to starter (active).');

  // Event type allowlist rejects unknown event names
  assert.equal(isSupportedDodoEventType('subscription.active'), true);
  assert.equal(isSupportedDodoEventType('subscription.unknown_event'), false);
  assert.equal(isSupportedDodoEventType(null), false);
});

test('Standard Webhooks HMAC signature verification accepts fresh valid, rejects tampered and stale payloads', () => {
  const secretRaw = Buffer.from('super-secret-signing-key-bytes-1234', 'utf8').toString('base64');
  const secret = `whsec_${secretRaw}`;
  const rawBody = JSON.stringify({ type: 'subscription.active' });
  const webhookId = 'msg_test_1';
  const nowSeconds = 1766840000;
  const webhookTimestamp = String(nowSeconds - 30);

  const expectedSig = crypto
    .createHmac('sha256', Buffer.from(secretRaw, 'base64'))
    .update(`${webhookId}.${webhookTimestamp}.${rawBody}`)
    .digest('base64');

  assert.equal(
    verifyStandardWebhookSignature(
      rawBody,
      { webhookId, webhookTimestamp, webhookSignature: `v1,${expectedSig}` },
      secret,
      { nowSeconds }
    ),
    true
  );

  // Tampered body rejected
  assert.equal(
    verifyStandardWebhookSignature(
      `${rawBody} `,
      { webhookId, webhookTimestamp, webhookSignature: `v1,${expectedSig}` },
      secret,
      { nowSeconds }
    ),
    false
  );

  // Stale timestamp (> 300s old) rejected to stop replay attacks
  const staleTs = String(nowSeconds - 301);
  const staleSig = crypto
    .createHmac('sha256', Buffer.from(secretRaw, 'base64'))
    .update(`${webhookId}.${staleTs}.${rawBody}`)
    .digest('base64');
  assert.equal(
    verifyStandardWebhookSignature(
      rawBody,
      { webhookId, webhookTimestamp: staleTs, webhookSignature: `v1,${staleSig}` },
      secret,
      { nowSeconds }
    ),
    false
  );
});

test('Dodo real payload supports next_billing_date, subscription_id service_periods, and parseProductPlanMap', () => {
  const customMap = parseProductPlanMap(
    JSON.stringify({ pdt_demo_growth: 'growth', pdt_bad: 'superadmin', '  ': 'agency' })
  );
  assert.deepEqual(customMap, { pdt_demo_growth: 'growth' });
  assert.deepEqual(parseProductPlanMap('not-json'), {});
  assert.deepEqual(parseProductPlanMap('["growth"]'), {});

  const active = applyDodoWebhookTransition(
    INITIAL_BILLING_STATE,
    {
      webhookId: 'msg_real_active',
      type: 'subscription.active',
      timestamp: '2026-12-30T16:33:00.862315Z',
      data: {
        product_id: 'pdt_demo_growth',
        subscription_id: 'sub_demo_001',
        customer: { customer_id: 'cus_demo_001' },
        next_billing_date: '2027-01-30T16:33:00.862315Z',
      },
    },
    { productPlanMap: customMap }
  );
  assert.equal(active.nextState.plan, 'growth');
  assert.equal(active.nextState.status, 'active');
  assert.equal(active.nextState.currentPeriodEnd, '2027-01-30T16:33:00.862315Z');
  assert.equal(active.periodExtended, true);

  // Empty service_periods on subscription.renewed must NOT extend or clear past_due
  const emptyRenew = applyDodoWebhookTransition(
    { ...active.nextState, status: 'past_due', pastDueEndsAt: '2027-02-05T00:00:00Z' },
    {
      webhookId: 'msg_empty_renew',
      type: 'subscription.renewed',
      timestamp: '2027-01-31T00:00:00Z',
      data: {
        subscription_id: 'sub_demo_001',
        next_billing_date: '2027-02-28T00:00:00Z',
        service_periods: [],
      },
    }
  );
  assert.equal(emptyRenew.periodExtended, false);
  assert.equal(emptyRenew.nextState.status, 'past_due');
  assert.equal(emptyRenew.nextState.currentPeriodEnd, '2027-01-30T16:33:00.862315Z');

  // Real Dodo service_periods entry with matching subscription_id and ends_at extends and activates
  const realRenew = applyDodoWebhookTransition(emptyRenew.nextState, {
    webhookId: 'msg_real_renew',
    type: 'subscription.renewed',
    timestamp: '2027-02-01T00:00:00Z',
    data: {
      subscription_id: 'sub_demo_001',
      service_periods: [
        {
          subscription_id: 'sub_demo_001',
          starts_at: '2027-01-30T16:33:00.862315Z',
          ends_at: '2027-02-28T16:33:00.862315Z',
          proration_factor: '1',
        },
      ],
    },
  });
  assert.equal(realRenew.periodExtended, true);
  assert.equal(realRenew.nextState.status, 'active');
  assert.equal(realRenew.nextState.pastDueEndsAt, null);
  assert.equal(realRenew.nextState.currentPeriodEnd, '2027-02-28T16:33:00.862315Z');

  // Non-matching subscription_id in service_periods must NOT extend
  const mismatchRenew = applyDodoWebhookTransition(realRenew.nextState, {
    webhookId: 'msg_mismatch_renew',
    type: 'subscription.renewed',
    timestamp: '2027-02-02T00:00:00Z',
    data: {
      subscription_id: 'sub_demo_001',
      service_periods: [
        {
          subscription_id: 'sub_other_999',
          ends_at: '2027-04-01T00:00:00Z',
        },
      ],
    },
  });
  assert.equal(mismatchRenew.periodExtended, false);
  assert.equal(mismatchRenew.nextState.currentPeriodEnd, '2027-02-28T16:33:00.862315Z');
});

test('formatSubscriptionStatus and getSubscriptionStatusTone handle all billing statuses consistently', () => {
  const cases: Array<[string, string, 'positive' | 'warning' | 'danger' | 'neutral']> = [
    ['active', 'Active', 'positive'],
    ['trialing', 'Trialing', 'positive'],
    ['past_due', 'Past Due', 'warning'],
    ['cancelled', 'Cancelled', 'danger'],
    ['on_hold', 'On Hold', 'danger'],
    ['paused', 'Paused', 'neutral'],
    ['inactive', 'Inactive', 'neutral'],
    ['PAST_DUE', 'Past Due', 'warning'],
    ['On_Hold', 'On Hold', 'danger'],
    ['  Active  ', 'Active', 'positive'],
    ['pending_review', 'Pending Review', 'neutral'],
    ['', '', 'neutral'],
  ];

  for (const [input, expectedLabel, expectedTone] of cases) {
    assert.equal(
      formatSubscriptionStatus(input),
      expectedLabel,
      `Expected formatSubscriptionStatus("${input}") === "${expectedLabel}"`
    );
    assert.equal(
      getSubscriptionStatusTone(input),
      expectedTone,
      `Expected getSubscriptionStatusTone("${input}") === "${expectedTone}"`
    );
  }
});

test('formatUtcDate formats ISO timestamps and handles offsets, null, empty, and unparseable inputs', () => {
  assert.equal(formatUtcDate('2027-01-15T18:30:00.000Z'), '2027-01-15 18:30 UTC');
  assert.equal(formatUtcDate('2027-01-15T13:30:00-05:00'), '2027-01-15 18:30 UTC');
  assert.equal(formatUtcDate('  2027-02-01T00:00:45+00:00  '), '2027-02-01 00:00 UTC');
  assert.equal(formatUtcDate(null), null);
  assert.equal(formatUtcDate(''), null);
  assert.equal(formatUtcDate('   '), null);
  assert.equal(formatUtcDate('not-a-date'), 'not-a-date');
});
