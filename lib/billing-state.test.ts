import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { applyDodoWebhookTransition, isSupportedDodoEventType } from './billing-state';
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
