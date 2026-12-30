import type { OrgBillingState, PlanTier } from './types';

export const SUPPORTED_DODO_EVENT_TYPES = [
  'subscription.active',
  'subscription.renewed',
  'subscription.plan_changed',
  'subscription.past_due',
  'subscription.on_hold',
  'subscription.paused',
  'subscription.unpaused',
  'subscription.cancelled',
  'dispute.opened',
] as const;

export type DodoEventType = (typeof SUPPORTED_DODO_EVENT_TYPES)[number];

export function isSupportedDodoEventType(value: unknown): value is DodoEventType {
  return (
    typeof value === 'string' &&
    (SUPPORTED_DODO_EVENT_TYPES as readonly string[]).includes(value)
  );
}

export interface DodoWebhookEvent {
  webhookId: string;
  type: DodoEventType;
  timestamp: string;
  data: {
    product_id?: string;
    customer_id?: string;
    customer?: { customer_id?: string };
    subscription_id?: string;
    past_due_ends_at?: string;
    current_period_end?: string;
    service_periods?: Array<{ kind?: string; end?: string }>;
    metadata?: { org_id?: string };
  };
}

export interface TransitionResult {
  nextState: OrgBillingState;
  duplicate: boolean;
  ignoredOutOfOrder: boolean;
  periodExtended: boolean;
  note: string;
}

const PRODUCT_TO_PLAN: Record<string, PlanTier> = {
  prod_starter: 'starter',
  prod_growth: 'growth',
  prod_agency: 'agency',
  prod_enterprise: 'enterprise',
};

export function mapProductToPlan(productId?: string): PlanTier {
  if (!productId) return 'starter';
  return PRODUCT_TO_PLAN[productId] ?? 'starter';
}

export function applyDodoWebhookTransition(
  current: OrgBillingState,
  event: DodoWebhookEvent
): TransitionResult {
  if (current.processedWebhookIds.includes(event.webhookId)) {
    return {
      nextState: current,
      duplicate: true,
      ignoredOutOfOrder: false,
      periodExtended: false,
      note: `Ignored duplicate webhook-id ${event.webhookId}.`,
    };
  }

  const eventMs = new Date(event.timestamp).getTime();
  const lastMs = current.lastWebhookAt ? new Date(current.lastWebhookAt).getTime() : 0;
  if (!Number.isNaN(eventMs) && lastMs > 0 && eventMs < lastMs) {
    return {
      nextState: {
        ...current,
        processedWebhookIds: [...current.processedWebhookIds, event.webhookId].slice(-100),
      },
      duplicate: false,
      ignoredOutOfOrder: true,
      periodExtended: false,
      note: `Ignored out-of-order ${event.type} older than last processed event.`,
    };
  }

  const topLevelCustomerId =
    typeof event.data.customer_id === 'string' ? event.data.customer_id.trim() : '';
  const nestedCustomerId =
    typeof event.data.customer?.customer_id === 'string'
      ? event.data.customer.customer_id.trim()
      : '';
  const resolvedCustomerId = topLevelCustomerId || nestedCustomerId || current.dodoCustomerId;

  const baseState: OrgBillingState = {
    ...current,
    processedWebhookIds: [...current.processedWebhookIds, event.webhookId].slice(-100),
    lastWebhookAt: event.timestamp,
    dodoCustomerId: resolvedCustomerId,
  };

  switch (event.type) {
    case 'subscription.active':
    case 'subscription.plan_changed':
    case 'subscription.unpaused': {
      const nextPlan = mapProductToPlan(event.data.product_id);
      const resolvedPlan =
        event.type === 'subscription.unpaused'
          ? current.plan === 'free'
            ? nextPlan
            : current.plan
          : nextPlan;
      return {
        nextState: {
          ...baseState,
          plan: resolvedPlan,
          status: 'active',
          pastDueEndsAt: null,
          currentPeriodEnd: event.data.current_period_end ?? current.currentPeriodEnd,
        },
        duplicate: false,
        ignoredOutOfOrder: false,
        periodExtended: Boolean(event.data.current_period_end),
        note: `Plan synced to ${resolvedPlan} (active).`,
      };
    }

    case 'subscription.renewed': {
      const hasSubscriptionPeriod = Boolean(
        event.data.service_periods?.some((period) => period.kind === 'subscription')
      );
      const nextPeriodEnd = hasSubscriptionPeriod
        ? event.data.current_period_end ?? current.currentPeriodEnd
        : current.currentPeriodEnd;

      return {
        nextState: {
          ...baseState,
          status: hasSubscriptionPeriod ? 'active' : current.status,
          pastDueEndsAt: hasSubscriptionPeriod ? null : current.pastDueEndsAt,
          currentPeriodEnd: nextPeriodEnd,
        },
        duplicate: false,
        ignoredOutOfOrder: false,
        periodExtended: hasSubscriptionPeriod,
        note: hasSubscriptionPeriod
          ? 'Subscription renewed and billing period extended.'
          : 'Usage-only threshold charge recorded; subscription period and status preserved.',
      };
    }

    case 'subscription.past_due': {
      // Keep paid plan active throughout grace period
      return {
        nextState: {
          ...baseState,
          status: 'past_due',
          pastDueEndsAt: event.data.past_due_ends_at ?? null,
        },
        duplicate: false,
        ignoredOutOfOrder: false,
        periodExtended: false,
        note: 'Entered past_due grace period; paid entitlements remain active.',
      };
    }

    case 'subscription.on_hold':
    case 'subscription.paused':
    case 'subscription.cancelled': {
      const mappedStatus = event.type.replace('subscription.', '') as
        | 'on_hold'
        | 'paused'
        | 'cancelled';
      return {
        nextState: {
          ...baseState,
          plan: 'free',
          status: mappedStatus,
          pastDueEndsAt: null,
        },
        duplicate: false,
        ignoredOutOfOrder: false,
        periodExtended: false,
        note: `Entitlement downgraded to free (${mappedStatus}).`,
      };
    }

    case 'dispute.opened': {
      return {
        nextState: {
          ...baseState,
          flaggedForReview: true,
        },
        duplicate: false,
        ignoredOutOfOrder: false,
        periodExtended: false,
        note: 'Organization flagged for dispute review.',
      };
    }
  }
}
