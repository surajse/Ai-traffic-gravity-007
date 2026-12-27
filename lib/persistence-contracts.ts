import { z } from 'zod';
import type { HourlyRollup } from './types';

export const INGEST_KEY_PREFIX = 'atg_live_';
export const MAX_INGEST_BATCH_SIZE = 100;

export const PlanTierSchema = z.enum(['free', 'starter', 'growth', 'agency', 'enterprise']);
export const SubscriptionStatusSchema = z.enum([
  'inactive',
  'active',
  'past_due',
  'on_hold',
  'paused',
  'cancelled',
]);
export const OrgRoleSchema = z.enum(['owner', 'admin', 'member']);
export const ActorTypeSchema = z.enum(['crawler', 'human_referral']);
export const BotEngineSchema = z.enum([
  'openai',
  'anthropic',
  'perplexity',
  'google_ai',
  'apple',
  'meta',
  'other',
]);
export const StatusClassSchema = z.enum(['2xx', '3xx', '4xx', '5xx', '402']);

export const Sha256HexSchema = z.string().regex(/^[0-9a-f]{64}$/, 'Expected 64-char lowercase SHA-256 hex digest');

export const OrganizationRowSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1),
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{1,62}$/),
  plan: PlanTierSchema.default('free'),
  dodo_customer_id: z.string().min(1).nullable().default(null),
  dodo_subscription_id: z.string().min(1).nullable().default(null),
  subscription_status: SubscriptionStatusSchema.default('inactive'),
  current_period_end: z.string().datetime().nullable().default(null),
  past_due_ends_at: z.string().datetime().nullable().default(null),
  flagged_for_review: z.boolean().default(false),
  created_at: z.string().datetime(),
});

export const OrgMemberRowSchema = z.object({
  org_id: z.string().uuid(),
  user_id: z.string().uuid(),
  role: OrgRoleSchema,
  created_at: z.string().datetime(),
});

export const DomainRowSchema = z.object({
  id: z.string().uuid(),
  org_id: z.string().uuid(),
  hostname: z.string().trim().min(1),
  ingest_key_hash: Sha256HexSchema,
  ingest_key_prefix: z.string().startsWith(INGEST_KEY_PREFIX),
  verified_at: z.string().datetime().nullable().default(null),
  latest_gravity_score: z.number().int().min(0).max(100).nullable().default(null),
  policy_json: z.record(z.string(), z.unknown()),
  created_at: z.string().datetime(),
});

export const GravityAuditRowSchema = z.object({
  id: z.string().uuid(),
  domain_id: z.string().uuid().nullable(),
  url: z.string().url().refine((val) => val.startsWith('http://') || val.startsWith('https://'), {
    message: 'Audit URL must use http:// or https://',
  }),
  score: z.number().int().min(0).max(100),
  checks_json: z.unknown(),
  generated_llms_txt: z.string().nullable().default(null),
  generated_jsonld: z.string().nullable().default(null),
  is_public: z.boolean().default(false),
  created_at: z.string().datetime(),
});

export const BillingWebhookEventRowSchema = z.object({
  webhook_id: z.string().trim().min(1),
  event_type: z.string().trim().min(1),
  org_id: z.string().uuid().nullable().default(null),
  payload: z.record(z.string(), z.unknown()),
  processed_at: z.string().datetime(),
});

export const IngestEventInputSchema = z.object({
  timestamp: z.string().datetime().optional(),
  path: z.string().trim().min(1).max(512).startsWith('/'),
  statusCode: z.number().int().min(100).max(599),
  latencyMs: z.number().finite().min(0).max(600000),
  userAgent: z.string().max(512).optional(),
  referrer: z.string().max(512).nullable().optional(),
  botVerified: z.boolean().optional(),
  actorType: ActorTypeSchema.optional(),
});

export const IngestBatchSchema = z
  .array(IngestEventInputSchema)
  .min(1, 'At least one telemetry event is required.')
  .max(MAX_INGEST_BATCH_SIZE, `Batch cannot exceed ${MAX_INGEST_BATCH_SIZE} events.`);

export const HourlyRollupRowSchema = z.object({
  domain_id: z.string().trim().min(1),
  hour_bucket: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:00:00Z$/, 'Expected UTC hour bucket ISO timestamp'),
  actor_type: ActorTypeSchema,
  engine: BotEngineSchema,
  bot_verified: z.union([z.literal(0), z.literal(1)]),
  path: z.string().min(1).startsWith('/'),
  status_class: StatusClassSchema,
  hit_count: z.number().int().min(0),
  total_latency_ms: z.number().int().min(0),
});

export type OrgRole = z.infer<typeof OrgRoleSchema>;
export type TenantTable =
  | 'organizations'
  | 'org_members'
  | 'domains'
  | 'gravity_audits'
  | 'billing_webhook_events';
export type TenantOperation = 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE';

export interface AccessEvaluationInput {
  table: TenantTable;
  operation: TenantOperation;
  actorRole: 'anon' | 'authenticated' | 'service_role';
  actorUserId: string | null;
  targetOrgId: string | null;
  isPublicAudit?: boolean;
  memberships: Array<{ orgId: string; userId: string; role: OrgRole }>;
}

export async function hashIngestKey(rawKey: string): Promise<string> {
  const trimmed = rawKey.trim();
  if (!trimmed.startsWith(INGEST_KEY_PREFIX)) {
    throw new Error(`Ingest key must start with "${INGEST_KEY_PREFIX}".`);
  }
  if (trimmed.length < INGEST_KEY_PREFIX.length + 12) {
    throw new Error('Ingest key is too short.');
  }
  const bytes = new TextEncoder().encode(trimmed);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export function buildHourlyRollupKey(row: Pick<
  HourlyRollup,
  'domain_id' | 'hour_bucket' | 'actor_type' | 'engine' | 'bot_verified' | 'path' | 'status_class'
>): string {
  return [
    row.domain_id,
    row.hour_bucket,
    row.actor_type,
    row.engine,
    String(row.bot_verified),
    row.path,
    row.status_class,
  ].join('|');
}

export function evaluateTenantAccess(input: AccessEvaluationInput): boolean {
  if (input.actorRole === 'service_role') {
    return true;
  }

  // Webhook event table is strictly server-side service role only.
  if (input.table === 'billing_webhook_events') {
    return false;
  }

  // Public read-only access applies solely to opted-in gravity_audits.
  if (input.table === 'gravity_audits' && input.operation === 'SELECT' && input.isPublicAudit === true) {
    return true;
  }

  if (input.actorRole !== 'authenticated' || !input.actorUserId || !input.targetOrgId) {
    return false;
  }

  const membership = input.memberships.find(
    (entry) => entry.orgId === input.targetOrgId && entry.userId === input.actorUserId
  );
  if (!membership) {
    return false;
  }

  const isAdmin = membership.role === 'owner' || membership.role === 'admin';
  const isOwner = membership.role === 'owner';

  if (input.table === 'organizations') {
    if (input.operation === 'SELECT') return true;
    if (input.operation === 'UPDATE') return isAdmin;
    return false;
  }

  if (input.table === 'org_members') {
    if (input.operation === 'SELECT') return true;
    return isAdmin;
  }

  if (input.table === 'domains') {
    if (input.operation === 'SELECT') return true;
    if (input.operation === 'INSERT' || input.operation === 'UPDATE') return isAdmin;
    if (input.operation === 'DELETE') return isOwner;
    return false;
  }

  if (input.table === 'gravity_audits') {
    if (input.operation === 'SELECT' || input.operation === 'INSERT') return true;
    if (input.operation === 'UPDATE') return isAdmin;
    return false;
  }

  return false;
}

export interface WebhookIdempotencyResult {
  inserted: boolean;
  duplicate: boolean;
  seenIds: Set<string>;
}

export function recordWebhookEventIdempotent(
  seenIds: ReadonlySet<string>,
  webhookId: string
): WebhookIdempotencyResult {
  const normalized = webhookId.trim();
  if (!normalized) {
    throw new Error('webhook_id cannot be empty.');
  }
  const next = new Set(seenIds);
  if (next.has(normalized)) {
    return { inserted: false, duplicate: true, seenIds: next };
  }
  next.add(normalized);
  return { inserted: true, duplicate: false, seenIds: next };
}

export interface SqlContractReport {
  valid: boolean;
  failures: string[];
}

export function verifySqlMigrationContracts(rlsSql: string, d1Sql: string): SqlContractReport {
  const failures: string[] = [];
  const requiredRlsTables = [
    'public.organizations',
    'public.org_members',
    'public.domains',
    'public.gravity_audits',
    'public.billing_webhook_events',
  ];

  for (const table of requiredRlsTables) {
    const pattern = new RegExp(`ALTER\\s+TABLE\\s+${table.replace('.', '\\.')}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`, 'i');
    if (!pattern.test(rlsSql)) {
      failures.push(`Missing ENABLE ROW LEVEL SECURITY for ${table}.`);
    }
  }

  if (!/auth\.uid\(\)/i.test(rlsSql)) {
    failures.push('Supabase RLS policies must scope tenant access with auth.uid().');
  }
  if (!/is_public\s*=\s*true/i.test(rlsSql)) {
    failures.push('gravity_audits must restrict public reads to is_public = true.');
  }
  if (!/billing_webhook_events[\s\S]*webhook_id\s+TEXT\s+PRIMARY\s+KEY/i.test(rlsSql)) {
    failures.push('billing_webhook_events must define webhook_id TEXT PRIMARY KEY.');
  }
  const rlsWithoutComments = rlsSql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
  const policyStatements = rlsWithoutComments.match(/CREATE\s+POLICY[^;]+;/gi) ?? [];
  const exposesWebhookEvents = policyStatements.some((stmt) =>
    /\bON\s+public\.billing_webhook_events\b/i.test(stmt)
  );
  if (exposesWebhookEvents) {
    failures.push('billing_webhook_events must not expose anon/authenticated RLS policies.');
  }
  if (!/REVOKE\s+ALL\s+ON\s+public\.billing_webhook_events\s+FROM\s+anon,\s*authenticated/i.test(rlsSql)) {
    failures.push('billing_webhook_events must revoke access from anon and authenticated roles.');
  }
  if (!/dodo_customer_id\s+TEXT\s+UNIQUE/i.test(rlsSql) || !/dodo_subscription_id\s+TEXT\s+UNIQUE/i.test(rlsSql)) {
    failures.push('organizations must carry org-scoped dodo_customer_id and dodo_subscription_id columns.');
  }
  if (!/ingest_key_hash\s+TEXT\s+UNIQUE\s+NOT\s+NULL/i.test(rlsSql)) {
    failures.push('domains must store unique SHA-256 ingest_key_hash.');
  }

  // Cloudflare D1 checks
  if (
    !/PRIMARY\s+KEY\s*\(\s*domain_id\s*,\s*hour_bucket\s*,\s*actor_type\s*,\s*engine\s*,\s*bot_verified\s*,\s*path\s*,\s*status_class\s*\)/i.test(
      d1Sql
    )
  ) {
    failures.push('D1 hourly_ai_traffic is missing the required 7-column composite PRIMARY KEY.');
  }
  if (
    !/CREATE\s+INDEX\s+IF\s+NOT\s+EXISTS\s+idx_hourly_domain_bucket\s+ON\s+hourly_ai_traffic\s*\(\s*domain_id\s*,\s*hour_bucket\s+DESC\s*\)/i.test(
      d1Sql
    )
  ) {
    failures.push('D1 hourly_ai_traffic is missing composite index idx_hourly_domain_bucket.');
  }
  if (!/ON\s+CONFLICT[\s\S]*DO\s+UPDATE\s+SET/i.test(d1Sql)) {
    failures.push('D1 schema must document the ON CONFLICT DO UPDATE rollup upsert.');
  }

  return { valid: failures.length === 0, failures };
}
