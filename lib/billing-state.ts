import type { OrgBillingState, PlanTier } from './types';

export interface DodoWebhookEvent {
  webhookId: string;
  type:
    | 'subscription.active'
    | 'subscription.renewed'
    | 'subscription.plan_changed'
    | 'subscription.past_due'
    | 'subscription.on_hold'
    | 'subscription.paused'
    | 'subscription.unpaused'
    | 'subscription.cancelled'
    | 'dispute.opened';
  timestamp: string;
  data: {
    product_id?: string;
    customer_id?: string;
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

  const baseState: OrgBillingState = {
    ...current,
    processedWebhookIds: [...current.processedWebhookIds, event.webhookId].slice(-100),
    lastWebhookAt: event.timestamp,
    dodoCustomerId: event.data.customer_id ?? current.dodoCustomerId,
  };

  switch (event.type) {
    case 'subscription.active':
    case 'subscription.plan_changed':
    case 'subscription.unpaused': {
      const nextPlan = mapProductToPlan(event.data.product_id);
      return {
        nextState: {
          ...baseState,
          plan: event.type === 'subscription.unpaused' ? current.plan === 'free' ? nextPlan : current.plan : nextPlan,
          status: 'active',
          pastDueEndsAt: null,
          currentPeriodEnd: event.data.current_period_end ?? current.currentPeriodEnd,
        },
        duplicate: false,
        ignoredOutOfOrder: false,
        periodExtended: Boolean(event.data.current_period_end),
        note: `Plan synced to ${event.type === 'subscription.unpaused' ? current.plan : nextPlan} (active).`,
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
          status: 'active',
          pastDueEndsAt: null,
          currentPeriodEnd: nextPeriodEnd,
        },
        duplicate: false,
        ignoredOutOfOrder: false,
        periodExtended: hasSubscriptionPeriod,
        note: hasSubscriptionPeriod
          ? 'Subscription renewed and billing period extended.'
          : 'Usage-only threshold charge recorded; subscription period preserved.',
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
