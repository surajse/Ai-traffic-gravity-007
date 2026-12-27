import { NextRequest, NextResponse } from 'next/server';
import {
  applyDodoWebhookTransition,
  isSupportedDodoEventType,
  type DodoWebhookEvent,
} from '@/lib/billing-state';
import { verifyStandardWebhookSignature } from '@/lib/webhook-verify';
import { INITIAL_BILLING_STATE } from '@/lib/sample-data';

export const runtime = 'nodejs';

let liveOrgState = { ...INITIAL_BILLING_STATE };

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const webhookSecret = process.env.DODO_PAYMENTS_WEBHOOK_KEY;

  if (!webhookSecret) {
    return NextResponse.json(
      {
        error:
          'DODO_PAYMENTS_WEBHOOK_KEY is not configured. Live webhook verification is blocked until configured in Settings > Secrets.',
        blocked: true,
      },
      { status: 503 }
    );
  }

  const webhookId = req.headers.get('webhook-id') ?? '';
  const webhookTimestamp = req.headers.get('webhook-timestamp') ?? '';
  const webhookSignature = req.headers.get('webhook-signature') ?? '';

  const valid = verifyStandardWebhookSignature(
    rawBody,
    { webhookId, webhookTimestamp, webhookSignature },
    webhookSecret
  );

  if (!valid) {
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 401 });
  }

  let event: DodoWebhookEvent;
  try {
    const parsed = JSON.parse(rawBody) as {
      type?: unknown;
      timestamp?: string;
      data?: DodoWebhookEvent['data'];
    };
    if (!isSupportedDodoEventType(parsed.type)) {
      return NextResponse.json({ error: 'Unsupported webhook event type.' }, { status: 400 });
    }
    event = {
      webhookId,
      type: parsed.type,
      timestamp: parsed.timestamp ?? new Date().toISOString(),
      data: parsed.data ?? {},
    };
  } catch {
    return NextResponse.json({ error: 'Malformed JSON body.' }, { status: 400 });
  }

  const outcome = applyDodoWebhookTransition(liveOrgState, event);
  liveOrgState = outcome.nextState;

  return NextResponse.json(
    {
      received: true,
      duplicate: outcome.duplicate,
      ignoredOutOfOrder: outcome.ignoredOutOfOrder,
      periodExtended: outcome.periodExtended,
      note: outcome.note,
      plan: liveOrgState.plan,
      status: liveOrgState.status,
    },
    { status: 200 }
  );
}
