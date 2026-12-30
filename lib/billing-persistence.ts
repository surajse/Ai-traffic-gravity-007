import { z } from 'zod';
import {
  applyDodoWebhookTransition,
  parseProductPlanMap,
  type DodoWebhookEvent,
} from './billing-state';
import { PlanTierSchema, SubscriptionStatusSchema } from './persistence-contracts';
import type { OrgBillingState, PlanTier } from './types';

export interface SupabaseBillingConfig {
  supabaseUrl: string;
  serviceRoleKey: string;
  productPlanMap?: Record<string, PlanTier>;
}

export interface PersistedWebhookResult {
  statusCode: 200 | 400 | 404 | 502 | 503;
  body: {
    received?: boolean;
    duplicate?: boolean;
    ignoredOutOfOrder?: boolean;
    periodExtended?: boolean;
    note?: string;
    plan?: OrgBillingState['plan'];
    status?: OrgBillingState['status'];
    error?: string;
    blocked?: boolean;
  };
}

const OrgIdSchema = z.string().uuid();
const TimestampSchema = z.string().datetime({ offset: true });

const OrganizationBillingRowSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1),
  plan: PlanTierSchema,
  subscription_status: SubscriptionStatusSchema,
  dodo_customer_id: z.string().min(1).nullable().default(null),
  dodo_subscription_id: z.string().min(1).nullable().default(null),
  current_period_end: TimestampSchema.nullable().default(null),
  past_due_ends_at: TimestampSchema.nullable().default(null),
  flagged_for_review: z.boolean().default(false),
});

const WebhookHistoryRowSchema = z.object({
  webhook_id: z.string().min(1),
  payload: z.unknown(),
  processed_at: TimestampSchema.optional(),
});

const WebhookHistoryListSchema = z.array(WebhookHistoryRowSchema);
const OrganizationBillingListSchema = z.array(OrganizationBillingRowSchema);

const POSTGREST_TIMEOUT_MS = 8000;
const RECENT_WEBHOOK_LIMIT = 20;
const MAX_CAS_RETRIES = 2;

export function loadSupabaseBillingConfig(
  env: Record<string, string | undefined> = process.env
): SupabaseBillingConfig | null {
  const rawUrl = env.SUPABASE_URL?.trim();
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!rawUrl || !serviceRoleKey) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (
    parsed.protocol !== 'https:' ||
    parsed.username !== '' ||
    parsed.password !== '' ||
    parsed.search !== '' ||
    parsed.hash !== ''
  ) {
    return null;
  }

  const normalizedUrl = parsed.toString().replace(/\/+$/, '');
  const productPlanMap = parseProductPlanMap(env.DODO_PRODUCT_PLAN_MAP);
  const config: SupabaseBillingConfig = {
    supabaseUrl: normalizedUrl,
    serviceRoleKey,
  };
  if (Object.keys(productPlanMap).length > 0) {
    config.productPlanMap = productPlanMap;
  }
  return config;
}

function buildCasPatchUrl(
  supabaseUrl: string,
  encodedOrgId: string,
  orgRow: z.infer<typeof OrganizationBillingRowSchema>
): string {
  const periodFilter =
    orgRow.current_period_end === null
      ? 'current_period_end=is.null'
      : `current_period_end=eq.${encodeURIComponent(orgRow.current_period_end)}`;
  return `${supabaseUrl}/rest/v1/organizations?id=eq.${encodedOrgId}&plan=eq.${encodeURIComponent(orgRow.plan)}&subscription_status=eq.${encodeURIComponent(orgRow.subscription_status)}&${periodFilter}`;
}

export function buildSupabaseRestHeaders(
  serviceRoleKey: string,
  extra: Record<string, string> = {}
): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: serviceRoleKey,
    Accept: 'application/json',
    ...extra,
  };
  // Legacy service_role JWTs accept Bearer auth; modern sb_secret_ keys authenticate strictly via apikey.
  if (!serviceRoleKey.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${serviceRoleKey}`;
  }
  return headers;
}

function findLatestWebhookTimestamp(rows: z.infer<typeof WebhookHistoryListSchema>): string | null {
  let latestMs = 0;
  let latestIso: string | null = null;

  for (const row of rows) {
    if (!row.payload || typeof row.payload !== 'object') {
      continue;
    }
    const candidate = (row.payload as { timestamp?: unknown }).timestamp;
    if (typeof candidate !== 'string') {
      continue;
    }
    const parsedMs = new Date(candidate).getTime();
    if (!Number.isNaN(parsedMs) && parsedMs > latestMs) {
      latestMs = parsedMs;
      latestIso = candidate;
    }
  }

  return latestIso;
}

async function isDuplicateInsertConflict(response: Response): Promise<boolean> {
  if (response.status === 409) {
    return true;
  }
  try {
    const body = (await response.json()) as { code?: unknown; message?: unknown };
    if (body.code === '23505') {
      return true;
    }
    if (typeof body.message === 'string' && /duplicate key/i.test(body.message)) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

async function rollbackWebhookClaim(
  config: SupabaseBillingConfig,
  webhookId: string,
  fetchImpl: typeof fetch
): Promise<void> {
  try {
    const deleteUrl = `${config.supabaseUrl}/rest/v1/billing_webhook_events?webhook_id=eq.${encodeURIComponent(webhookId)}`;
    await fetchImpl(deleteUrl, {
      method: 'DELETE',
      headers: buildSupabaseRestHeaders(config.serviceRoleKey),
      signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
    });
  } catch {
    // Best-effort cleanup so a transient PATCH failure can be retried safely.
  }
}

export async function persistDodoWebhookEvent(
  event: DodoWebhookEvent,
  config: SupabaseBillingConfig | null,
  fetchImpl: typeof fetch = fetch
): Promise<PersistedWebhookResult> {
  if (!config) {
    return {
      statusCode: 503,
      body: {
        error:
          'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured for persistent webhook processing.',
        blocked: true,
      },
    };
  }

  const webhookId = event.webhookId.trim();
  if (!webhookId) {
    return {
      statusCode: 400,
      body: { error: 'Missing webhook-id header.' },
    };
  }

  const parsedOrgId = OrgIdSchema.safeParse(event.data.metadata?.org_id);
  if (!parsedOrgId.success) {
    return {
      statusCode: 400,
      body: { error: 'Missing or invalid data.metadata.org_id UUID.' },
    };
  }
  const orgId = parsedOrgId.data;
  const encodedOrgId = encodeURIComponent(orgId);

  try {
    // 1. Load current organization billing snapshot via service role.
    const orgUrl = `${config.supabaseUrl}/rest/v1/organizations?select=id,name,plan,subscription_status,dodo_customer_id,dodo_subscription_id,current_period_end,past_due_ends_at,flagged_for_review&id=eq.${encodedOrgId}&limit=1`;
    const orgRes = await fetchImpl(orgUrl, {
      method: 'GET',
      headers: buildSupabaseRestHeaders(config.serviceRoleKey),
      signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
    });

    if (!orgRes.ok) {
      return {
        statusCode: 502,
        body: { error: 'Failed to load organization billing state.' },
      };
    }

    const parsedOrgRows = OrganizationBillingListSchema.safeParse(await orgRes.json());
    if (!parsedOrgRows.success) {
      return {
        statusCode: 502,
        body: { error: 'Organization billing record failed schema validation.' },
      };
    }

    const orgRow = parsedOrgRows.data[0];
    if (!orgRow) {
      return {
        statusCode: 404,
        body: { error: 'Organization not found.' },
      };
    }

    // 2. Read recent webhook history for deterministic out-of-order protection.
    const historyUrl = `${config.supabaseUrl}/rest/v1/billing_webhook_events?select=webhook_id,payload,processed_at&org_id=eq.${encodedOrgId}&order=processed_at.desc&limit=${RECENT_WEBHOOK_LIMIT}`;
    const historyRes = await fetchImpl(historyUrl, {
      method: 'GET',
      headers: buildSupabaseRestHeaders(config.serviceRoleKey),
      signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
    });

    if (!historyRes.ok) {
      return {
        statusCode: 502,
        body: { error: 'Failed to load webhook event history.' },
      };
    }

    const parsedHistory = WebhookHistoryListSchema.safeParse(await historyRes.json());
    if (!parsedHistory.success) {
      return {
        statusCode: 502,
        body: { error: 'Webhook history payload failed schema validation.' },
      };
    }

    const lastWebhookAt = findLatestWebhookTimestamp(parsedHistory.data);
    const currentState: OrgBillingState = {
      orgId: orgRow.id,
      orgName: orgRow.name,
      plan: orgRow.plan,
      status: orgRow.subscription_status,
      currentPeriodEnd: orgRow.current_period_end,
      pastDueEndsAt: orgRow.past_due_ends_at,
      lastWebhookAt,
      processedWebhookIds: [],
      dodoCustomerId: orgRow.dodo_customer_id,
      flaggedForReview: orgRow.flagged_for_review,
    };

    // 3. Atomically claim webhook_id (PRIMARY KEY guarantees cross-instance idempotency).
    const claimUrl = `${config.supabaseUrl}/rest/v1/billing_webhook_events`;
    const claimRes = await fetchImpl(claimUrl, {
      method: 'POST',
      headers: buildSupabaseRestHeaders(config.serviceRoleKey, {
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      }),
      body: JSON.stringify({
        webhook_id: webhookId,
        event_type: event.type,
        org_id: orgId,
        payload: {
          webhookId,
          type: event.type,
          timestamp: event.timestamp,
          data: event.data,
        },
      }),
      signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
    });

    if (!claimRes.ok) {
      if (await isDuplicateInsertConflict(claimRes)) {
        return {
          statusCode: 200,
          body: {
            received: true,
            duplicate: true,
            ignoredOutOfOrder: false,
            periodExtended: false,
            note: `Ignored duplicate webhook-id ${webhookId}.`,
            plan: currentState.plan,
            status: currentState.status,
          },
        };
      }
      return {
        statusCode: 502,
        body: { error: 'Failed to record webhook idempotency event.' },
      };
    }

    // 4-5. Compute transition and persist via optimistic CAS PATCH so concurrent webhooks
    // (e.g. subscription.active + subscription.renewed at the same timestamp) cannot clobber each other.
    let activeOrgRow = orgRow;
    for (let attempt = 0; attempt <= MAX_CAS_RETRIES; attempt += 1) {
      if (attempt > 0) {
        const refreshRes = await fetchImpl(orgUrl, {
          method: 'GET',
          headers: buildSupabaseRestHeaders(config.serviceRoleKey),
          signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
        });
        if (!refreshRes.ok) {
          await rollbackWebhookClaim(config, webhookId, fetchImpl);
          return {
            statusCode: 502,
            body: { error: 'Failed to refresh organization billing state.' },
          };
        }
        const refreshedRows = OrganizationBillingListSchema.safeParse(await refreshRes.json());
        if (!refreshedRows.success || !refreshedRows.data[0]) {
          await rollbackWebhookClaim(config, webhookId, fetchImpl);
          return {
            statusCode: 502,
            body: { error: 'Organization billing record failed schema validation.' },
          };
        }
        activeOrgRow = refreshedRows.data[0];
      }

      const freshState: OrgBillingState = {
        orgId: activeOrgRow.id,
        orgName: activeOrgRow.name,
        plan: activeOrgRow.plan,
        status: activeOrgRow.subscription_status,
        currentPeriodEnd: activeOrgRow.current_period_end,
        pastDueEndsAt: activeOrgRow.past_due_ends_at,
        lastWebhookAt,
        processedWebhookIds: [],
        dodoCustomerId: activeOrgRow.dodo_customer_id,
        flaggedForReview: activeOrgRow.flagged_for_review,
      };

      const outcome = applyDodoWebhookTransition(
        freshState,
        { ...event, webhookId },
        { productPlanMap: config.productPlanMap }
      );
      if (outcome.ignoredOutOfOrder) {
        return {
          statusCode: 200,
          body: {
            received: true,
            duplicate: false,
            ignoredOutOfOrder: true,
            periodExtended: false,
            note: outcome.note,
            plan: freshState.plan,
            status: freshState.status,
          },
        };
      }

      const patchPayload: Record<string, string | boolean | null> = {
        plan: outcome.nextState.plan,
        subscription_status: outcome.nextState.status,
        current_period_end: outcome.nextState.currentPeriodEnd,
        past_due_ends_at: outcome.nextState.pastDueEndsAt,
        flagged_for_review: outcome.nextState.flaggedForReview,
      };
      if (outcome.nextState.dodoCustomerId) {
        patchPayload.dodo_customer_id = outcome.nextState.dodoCustomerId;
      }
      if (typeof event.data.subscription_id === 'string' && event.data.subscription_id.trim().length > 0) {
        patchPayload.dodo_subscription_id = event.data.subscription_id.trim();
      }

      const patchUrl = buildCasPatchUrl(config.supabaseUrl, encodedOrgId, activeOrgRow);
      const patchRes = await fetchImpl(patchUrl, {
        method: 'PATCH',
        headers: buildSupabaseRestHeaders(config.serviceRoleKey, {
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        }),
        body: JSON.stringify(patchPayload),
        signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
      });

      if (!patchRes.ok) {
        await rollbackWebhookClaim(config, webhookId, fetchImpl);
        return {
          statusCode: 502,
          body: { error: 'Failed to update organization billing entitlements.' },
        };
      }

      if (patchRes.status !== 204) {
        const updatedRaw: unknown = await patchRes.json().catch(() => null);
        if (Array.isArray(updatedRaw) && updatedRaw.length === 0) {
          continue;
        }
      }

      return {
        statusCode: 200,
        body: {
          received: true,
          duplicate: false,
          ignoredOutOfOrder: false,
          periodExtended: outcome.periodExtended,
          note: outcome.note,
          plan: outcome.nextState.plan,
          status: outcome.nextState.status,
        },
      };
    }

    await rollbackWebhookClaim(config, webhookId, fetchImpl);
    return {
      statusCode: 502,
      body: { error: 'Concurrent billing update conflict; retry webhook delivery.' },
    };
  } catch {
    return {
      statusCode: 502,
      body: { error: 'Billing persistence request failed.' },
    };
  }
}
