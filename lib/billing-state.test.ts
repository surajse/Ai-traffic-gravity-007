import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { applyDodoWebhookTransition } from './billing-state';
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

  // Out-of-order older event must not overwrite newer state
  const oldRes = applyDodoWebhookTransition(pastDueRes.nextState, {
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
});

test('Standard Webhooks HMAC signature verification accepts valid and rejects tampered payloads', () => {
  const secretRaw = Buffer.from('super-secret-signing-key-bytes-1234', 'utf8').toString('base64');
  const secret = `whsec_${secretRaw}`;
  const rawBody = JSON.stringify({ type: 'subscription.active' });
  const webhookId = 'msg_test_1';
  const webhookTimestamp = '1766840000';

  const expectedSig = crypto
    .createHmac('sha256', Buffer.from(secretRaw, 'base64'))
    .update(`${webhookId}.${webhookTimestamp}.${rawBody}`)
    .digest('base64');

  assert.equal(
    verifyStandardWebhookSignature(
      rawBody,
      { webhookId, webhookTimestamp, webhookSignature: `v1,${expectedSig}` },
      secret
    ),
    true
  );

  assert.equal(
    verifyStandardWebhookSignature(
      `${rawBody} `,
      { webhookId, webhookTimestamp, webhookSignature: `v1,${expectedSig}` },
      secret
    ),
    false
  );
});
