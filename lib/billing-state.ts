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

export interface DodoServicePeriod {
  kind?: string;
  end?: string;
  subscription_id?: string;
  starts_at?: string;
  ends_at?: string;
  proration_factor?: string;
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
    next_billing_date?: string;
    service_periods?: DodoServicePeriod[];
    metadata?: { org_id?: string };
  };
}

export interface TransitionOptions {
  productPlanMap?: Record<string, PlanTier>;
}

export interface TransitionResult {
  nextState: OrgBillingState;
  duplicate: boolean;
  ignoredOutOfOrder: boolean;
  periodExtended: boolean;
  note: string;
}

const VALID_PLAN_TIERS = new Set<PlanTier>(['starter', 'growth', 'agency', 'enterprise']);

const PRODUCT_TO_PLAN: Record<string, PlanTier> = {
  prod_starter: 'starter',
  prod_growth: 'growth',
  prod_agency: 'agency',
  prod_enterprise: 'enterprise',
};

export function parseProductPlanMap(raw?: string): Record<string, PlanTier> {
  if (!raw || !raw.trim()) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, PlanTier> = {};
    for (const [productId, plan] of Object.entries(parsed)) {
      const trimmedId = productId.trim();
      if (trimmedId.length > 0 && typeof plan === 'string' && VALID_PLAN_TIERS.has(plan as PlanTier)) {
        result[trimmedId] = plan as PlanTier;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function mapProductToPlan(
  productId?: string,
  productPlanMap?: Record<string, PlanTier>
): PlanTier {
  if (!productId) return 'starter';
  const trimmed = productId.trim();
  return productPlanMap?.[trimmed] ?? PRODUCT_TO_PLAN[trimmed] ?? 'starter';
}

function findMatchingSubscriptionServicePeriod(
  data: DodoWebhookEvent['data']
): DodoServicePeriod | null {
  if (!Array.isArray(data.service_periods) || data.service_periods.length === 0) {
    return null;
  }
  const targetSubId =
    typeof data.subscription_id === 'string' ? data.subscription_id.trim() : '';

  for (const period of data.service_periods) {
    if (period.kind === 'subscription') {
      return period;
    }
    const periodSubId =
      typeof period.subscription_id === 'string' ? period.subscription_id.trim() : '';
    const periodEndsAt =
      typeof period.ends_at === 'string' ? period.ends_at.trim() : '';
    if (periodSubId.length > 0 && periodEndsAt.length > 0) {
      if (!targetSubId || periodSubId === targetSubId) {
        return period;
      }
    }
  }

  return null;
}

function resolveIncomingPeriodEnd(data: DodoWebhookEvent['data']): string | undefined {
  if (typeof data.current_period_end === 'string' && data.current_period_end.trim().length > 0) {
    return data.current_period_end.trim();
  }
  if (typeof data.next_billing_date === 'string' && data.next_billing_date.trim().length > 0) {
    return data.next_billing_date.trim();
  }
  return undefined;
}

export function applyDodoWebhookTransition(
  current: OrgBillingState,
  event: DodoWebhookEvent,
  options: TransitionOptions = {}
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
      const nextPlan = mapProductToPlan(event.data.product_id, options.productPlanMap);
      const resolvedPlan =
        event.type === 'subscription.unpaused'
          ? current.plan === 'free'
            ? nextPlan
            : current.plan
          : nextPlan;
      const incomingPeriodEnd = resolveIncomingPeriodEnd(event.data);
      return {
        nextState: {
          ...baseState,
          plan: resolvedPlan,
          status: 'active',
          pastDueEndsAt: null,
          currentPeriodEnd: incomingPeriodEnd ?? current.currentPeriodEnd,
        },
        duplicate: false,
        ignoredOutOfOrder: false,
        periodExtended: Boolean(incomingPeriodEnd),
        note: `Plan synced to ${resolvedPlan} (active).`,
      };
    }

    case 'subscription.renewed': {
      const matchingPeriod = findMatchingSubscriptionServicePeriod(event.data);
      const hasSubscriptionPeriod = matchingPeriod !== null;
      const nextPeriodEnd = hasSubscriptionPeriod
        ? event.data.current_period_end?.trim() ||
          matchingPeriod.ends_at?.trim() ||
          event.data.next_billing_date?.trim() ||
          current.currentPeriodEnd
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

export type SubscriptionStatusTone = 'positive' | 'warning' | 'danger' | 'neutral';

export function formatSubscriptionStatus(status: string): string {
  return status
    .trim()
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export function getSubscriptionStatusTone(status: string): SubscriptionStatusTone {
  switch (status.trim().toLowerCase()) {
    case 'active':
    case 'trialing':
      return 'positive';
    case 'past_due':
      return 'warning';
    case 'cancelled':
    case 'on_hold':
      return 'danger';
    case 'paused':
    case 'inactive':
    default:
      return 'neutral';
  }
}

export function formatUtcDate(iso: string | null): string | null {
  if (!iso) return null;
  const trimmed = iso.trim();
  if (!trimmed) return null;
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return trimmed;
  return new Date(parsed).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}
