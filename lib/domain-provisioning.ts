import crypto from 'node:crypto';
import { z } from 'zod';
import { parseShareDomain } from './audit-share';
import { buildSupabaseRestHeaders, loadSupabaseBillingConfig } from './billing-persistence';
import { AI_BOT_REGISTRY } from './bot-registry';
import {
  deleteDomainKeyHashFromKv,
  loadCloudflareKvConfig,
  syncDomainKeyHashToKv,
  type CloudflareKvConfig,
  type KvSyncResult,
} from './kv-sync';
import { INGEST_KEY_PREFIX, Sha256HexSchema, hashIngestKey } from './persistence-contracts';
import type { BotAction } from './types';

export interface SupabaseDomainConfig {
  supabaseUrl: string;
  serviceRoleKey: string;
  adminToken?: string;
}

export const PolicyPresetSchema = z.enum([
  'visibility',
  'protect_training',
  'monetize_402',
]);

export type PolicyPreset = z.infer<typeof PolicyPresetSchema>;

export const OrgIdSchema = z.string().uuid();

export const CreateDomainRequestSchema = z.object({
  orgId: OrgIdSchema,
  hostname: z.string().trim().min(1).max(255),
  policyPreset: PolicyPresetSchema.optional().default('visibility'),
});

export const DomainIdSchema = z.string().uuid();

export const RotateDomainKeyRequestSchema = z.object({
  orgId: OrgIdSchema,
});

const KNOWN_BOT_IDS = new Set<string>(AI_BOT_REGISTRY.map((bot) => bot.id));

export const BotActionSchema = z.enum([
  'allow',
  'markdown',
  'rate_limit',
  'charge_402',
  'block',
]);

export const BotOverridesSchema = z
  .record(z.string(), BotActionSchema)
  .superRefine((overrides, ctx) => {
    for (const botId of Object.keys(overrides)) {
      if (!KNOWN_BOT_IDS.has(botId)) {
        ctx.addIssue({
          code: 'custom',
          message: `Unknown AI bot id: ${botId}`,
          path: [botId],
        });
      }
    }
  });

export const UpdateDomainPolicyRequestSchema = z.object({
  orgId: OrgIdSchema,
  policyPreset: PolicyPresetSchema,
  botOverrides: BotOverridesSchema.optional(),
});

export const SafeDomainRecordSchema = z.object({
  id: z.string().uuid(),
  org_id: z.string().uuid(),
  hostname: z.string().trim().min(1),
  ingest_key_prefix: z.string().startsWith(INGEST_KEY_PREFIX),
  verified_at: z.string().datetime({ offset: true }).nullable().default(null),
  latest_gravity_score: z.number().int().min(0).max(100).nullable().default(null),
  policy_json: z.record(z.string(), z.unknown()),
  created_at: z.string().datetime({ offset: true }),
});

export interface PublicDomainRecord {
  id: string;
  orgId: string;
  hostname: string;
  ingestKeyPrefix: string;
  verifiedAt: string | null;
  latestGravityScore: number | null;
  policy: Record<string, unknown>;
  createdAt: string;
}

export interface GeneratedIngestKey {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
}

export type DomainApiResult<T> =
  | { statusCode: 200 | 201; body: T }
  | { statusCode: 400 | 401 | 403 | 404 | 409 | 502 | 503; body: { error: string; blocked?: boolean } };

export type DomainAuthResult =
  | { ok: true; kind: 'admin' }
  | { ok: true; kind: 'user'; userId: string }
  | { ok: false; statusCode: 401 | 403 | 502 | 503; error: string };

const OrgMemberRoleRowSchema = z.object({
  role: z.enum(['owner', 'admin', 'member']),
});

const SupabaseAuthUserSchema = z.object({
  id: z.string().uuid(),
});

const SAFE_DOMAIN_COLUMNS =
  'id,org_id,hostname,ingest_key_prefix,verified_at,latest_gravity_score,policy_json,created_at';
const POSTGREST_TIMEOUT_MS = 8000;
const KEY_RANDOM_BYTES = 24;
const KEY_PREFIX_RANDOM_CHARS = 8;

export function loadSupabaseDomainConfig(
  env: Record<string, string | undefined> = process.env
): SupabaseDomainConfig | null {
  const base = loadSupabaseBillingConfig(env);
  if (!base) {
    return null;
  }
  const rawAdminToken = env.DOMAINS_ADMIN_TOKEN?.trim();
  const config: SupabaseDomainConfig = {
    supabaseUrl: base.supabaseUrl,
    serviceRoleKey: base.serviceRoleKey,
  };
  if (rawAdminToken && rawAdminToken.length >= 16) {
    config.adminToken = rawAdminToken;
  }
  return config;
}

function toPublicDomainRecord(row: z.infer<typeof SafeDomainRecordSchema>): PublicDomainRecord {
  return {
    id: row.id,
    orgId: row.org_id,
    hostname: row.hostname,
    ingestKeyPrefix: row.ingest_key_prefix,
    verifiedAt: row.verified_at,
    latestGravityScore: row.latest_gravity_score,
    policy: row.policy_json,
    createdAt: row.created_at,
  };
}

function timingSafeTokenMatch(candidate: string, expected: string): boolean {
  const digestA = crypto.createHash('sha256').update(candidate, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function extractBearerToken(authorizationHeader: string | null): string | null {
  if (!authorizationHeader) {
    return null;
  }
  const match = /^Bearer\s+(\S+)$/i.exec(authorizationHeader.trim());
  if (!match || !match[1]) {
    return null;
  }
  return match[1];
}

export async function generateIngestKey(): Promise<GeneratedIngestKey> {
  const randomToken = crypto.randomBytes(KEY_RANDOM_BYTES).toString('base64url');
  const rawKey = `${INGEST_KEY_PREFIX}${randomToken}`;
  const keyPrefix = `${INGEST_KEY_PREFIX}${randomToken.slice(0, KEY_PREFIX_RANDOM_CHARS)}`;
  const keyHash = await hashIngestKey(rawKey);
  return { rawKey, keyPrefix, keyHash };
}

export async function authorizeDomainRequest(
  authorizationHeader: string | null,
  orgId: string,
  requiredAccess: 'read' | 'write',
  config: SupabaseDomainConfig | null,
  fetchImpl: typeof fetch = fetch
): Promise<DomainAuthResult> {
  if (!config) {
    return {
      ok: false,
      statusCode: 503,
      error:
        'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured for domain management.',
    };
  }

  const token = extractBearerToken(authorizationHeader);
  if (!token) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Missing or invalid Authorization Bearer token.',
    };
  }

  if (config.adminToken && timingSafeTokenMatch(token, config.adminToken)) {
    return { ok: true, kind: 'admin' };
  }

  try {
    const authUserRes = await fetchImpl(`${config.supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: buildSupabaseRestHeaders(config.serviceRoleKey, {
        Authorization: `Bearer ${token}`,
      }),
      signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
    });

    if (authUserRes.status === 401 || authUserRes.status === 403) {
      return {
        ok: false,
        statusCode: 401,
        error: 'Unauthorized caller token.',
      };
    }

    if (!authUserRes.ok) {
      return {
        ok: false,
        statusCode: 502,
        error: 'Failed to verify caller identity.',
      };
    }

    const parsedUser = SupabaseAuthUserSchema.safeParse(await authUserRes.json());
    if (!parsedUser.success) {
      return {
        ok: false,
        statusCode: 401,
        error: 'Invalid caller identity response.',
      };
    }

    const userId = parsedUser.data.id;
    const memberUrl = `${config.supabaseUrl}/rest/v1/org_members?select=role&org_id=eq.${encodeURIComponent(orgId)}&user_id=eq.${encodeURIComponent(userId)}&limit=1`;
    const memberRes = await fetchImpl(memberUrl, {
      method: 'GET',
      headers: buildSupabaseRestHeaders(config.serviceRoleKey),
      signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
    });

    if (!memberRes.ok) {
      return {
        ok: false,
        statusCode: 502,
        error: 'Failed to verify organization membership.',
      };
    }

    const parsedMembers = z.array(OrgMemberRoleRowSchema).safeParse(await memberRes.json());
    if (!parsedMembers.success) {
      return {
        ok: false,
        statusCode: 502,
        error: 'Organization membership response failed schema validation.',
      };
    }

    const member = parsedMembers.data[0];
    if (!member) {
      return {
        ok: false,
        statusCode: 403,
        error: 'Caller is not a member of this organization.',
      };
    }

    if (requiredAccess === 'write' && member.role === 'member') {
      return {
        ok: false,
        statusCode: 403,
        error: 'Only organization owners or admins can register domains.',
      };
    }

    return { ok: true, kind: 'user', userId };
  } catch {
    return {
      ok: false,
      statusCode: 502,
      error: 'Authorization verification request failed.',
    };
  }
}

async function isDuplicateDomainConflict(response: Response): Promise<boolean> {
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

export async function createDomainRecord(
  input: unknown,
  config: SupabaseDomainConfig | null,
  fetchImpl: typeof fetch = fetch,
  options?: { kvConfig?: CloudflareKvConfig | null }
): Promise<
  DomainApiResult<{
    domain: PublicDomainRecord;
    ingestKey: string;
    notice: string;
    edgeSync: KvSyncResult;
  }>
> {
  if (!config) {
    return {
      statusCode: 503,
      body: {
        error:
          'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured for domain provisioning.',
        blocked: true,
      },
    };
  }

  const parsedInput = CreateDomainRequestSchema.safeParse(input);
  if (!parsedInput.success) {
    return {
      statusCode: 400,
      body: { error: 'Invalid domain registration request (expected orgId UUID and hostname).' },
    };
  }

  const parsedDomain = parseShareDomain(parsedInput.data.hostname);
  if (!parsedDomain.ok) {
    return {
      statusCode: 400,
      body: { error: parsedDomain.error },
    };
  }

  try {
    const generated = await generateIngestKey();
    const insertUrl = `${config.supabaseUrl}/rest/v1/domains?select=${SAFE_DOMAIN_COLUMNS}`;
    const insertPayload = {
      org_id: parsedInput.data.orgId,
      hostname: parsedDomain.domain,
      ingest_key_hash: generated.keyHash,
      ingest_key_prefix: generated.keyPrefix,
      policy_json: {
        preset: parsedInput.data.policyPreset,
        bots: {},
      },
    };

    const insertRes = await fetchImpl(insertUrl, {
      method: 'POST',
      headers: buildSupabaseRestHeaders(config.serviceRoleKey, {
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      }),
      body: JSON.stringify(insertPayload),
      signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
    });

    if (!insertRes.ok) {
      if (await isDuplicateDomainConflict(insertRes)) {
        return {
          statusCode: 409,
          body: { error: 'Domain is already registered for this organization.' },
        };
      }
      return {
        statusCode: 502,
        body: { error: 'Failed to register domain record.' },
      };
    }

    const parsedRows = z.array(SafeDomainRecordSchema).safeParse(await insertRes.json());
    if (!parsedRows.success || !parsedRows.data[0]) {
      return {
        statusCode: 502,
        body: { error: 'Created domain record failed schema validation.' },
      };
    }

    const createdDomain = toPublicDomainRecord(parsedRows.data[0]);
    const resolvedKvConfig =
      options && 'kvConfig' in options
        ? (options.kvConfig ?? null)
        : loadCloudflareKvConfig();
    const edgeSync = await syncDomainKeyHashToKv(
      { keyHash: generated.keyHash, domainId: createdDomain.id },
      resolvedKvConfig,
      fetchImpl
    );

    return {
      statusCode: 201,
      body: {
        domain: createdDomain,
        ingestKey: generated.rawKey,
        notice:
          'Copy this ingest key now. Only its SHA-256 hash is stored and it cannot be shown again.',
        edgeSync,
      },
    };
  } catch {
    return {
      statusCode: 502,
      body: { error: 'Domain provisioning request failed.' },
    };
  }
}

export async function listDomainRecords(
  orgId: string,
  config: SupabaseDomainConfig | null,
  fetchImpl: typeof fetch = fetch
): Promise<DomainApiResult<{ domains: PublicDomainRecord[] }>> {
  if (!config) {
    return {
      statusCode: 503,
      body: {
        error:
          'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured for domain listing.',
        blocked: true,
      },
    };
  }

  const parsedOrgId = OrgIdSchema.safeParse(orgId);
  if (!parsedOrgId.success) {
    return {
      statusCode: 400,
      body: { error: 'Missing or invalid orgId UUID.' },
    };
  }

  try {
    const listUrl = `${config.supabaseUrl}/rest/v1/domains?select=${SAFE_DOMAIN_COLUMNS}&org_id=eq.${encodeURIComponent(parsedOrgId.data)}&order=created_at.desc`;
    const listRes = await fetchImpl(listUrl, {
      method: 'GET',
      headers: buildSupabaseRestHeaders(config.serviceRoleKey),
      signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
    });

    if (!listRes.ok) {
      return {
        statusCode: 502,
        body: { error: 'Failed to load domains for organization.' },
      };
    }

    const parsedRows = z.array(SafeDomainRecordSchema).safeParse(await listRes.json());
    if (!parsedRows.success) {
      return {
        statusCode: 502,
        body: { error: 'Domain list response failed schema validation.' },
      };
    }

    return {
      statusCode: 200,
      body: {
        domains: parsedRows.data.map(toPublicDomainRecord),
      },
    };
  } catch {
    return {
      statusCode: 502,
      body: { error: 'Domain listing request failed.' },
    };
  }
}

const CurrentDomainKeyRowSchema = z.object({
  id: z.string().uuid(),
  ingest_key_hash: Sha256HexSchema,
});

export async function rotateDomainIngestKey(
  domainId: string,
  orgId: string,
  config: SupabaseDomainConfig | null,
  fetchImpl: typeof fetch = fetch,
  options?: { kvConfig?: CloudflareKvConfig | null }
): Promise<
  DomainApiResult<{
    domain: PublicDomainRecord;
    ingestKey: string;
    notice: string;
    edgeSync: KvSyncResult;
    oldKeyRevoked: KvSyncResult;
  }>
> {
  if (!config) {
    return {
      statusCode: 503,
      body: {
        error:
          'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured for key rotation.',
        blocked: true,
      },
    };
  }

  const parsedDomainId = DomainIdSchema.safeParse(domainId);
  const parsedOrgId = OrgIdSchema.safeParse(orgId);
  if (!parsedDomainId.success || !parsedOrgId.success) {
    return {
      statusCode: 400,
      body: { error: 'Missing or invalid domainId or orgId UUID.' },
    };
  }

  const encodedDomainId = encodeURIComponent(parsedDomainId.data);
  const encodedOrgId = encodeURIComponent(parsedOrgId.data);

  try {
    // 1. Fetch existing key hash server-side strictly to perform CAS update and KV revocation.
    const lookupUrl = `${config.supabaseUrl}/rest/v1/domains?select=id,ingest_key_hash&id=eq.${encodedDomainId}&org_id=eq.${encodedOrgId}&limit=1`;
    const lookupRes = await fetchImpl(lookupUrl, {
      method: 'GET',
      headers: buildSupabaseRestHeaders(config.serviceRoleKey),
      signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
    });

    if (!lookupRes.ok) {
      return {
        statusCode: 502,
        body: { error: 'Failed to load existing domain key metadata.' },
      };
    }

    const parsedLookup = z.array(CurrentDomainKeyRowSchema).safeParse(await lookupRes.json());
    if (!parsedLookup.success) {
      return {
        statusCode: 502,
        body: { error: 'Domain lookup response failed schema validation.' },
      };
    }

    const existing = parsedLookup.data[0];
    if (!existing) {
      return {
        statusCode: 404,
        body: { error: 'Domain not found for this organization.' },
      };
    }

    const oldKeyHash = existing.ingest_key_hash;
    const generated = await generateIngestKey();

    // 2. Atomically replace key hash/prefix using CAS filter on old hash and org scope.
    const patchUrl = `${config.supabaseUrl}/rest/v1/domains?select=${SAFE_DOMAIN_COLUMNS}&id=eq.${encodedDomainId}&org_id=eq.${encodedOrgId}&ingest_key_hash=eq.${encodeURIComponent(oldKeyHash)}`;
    const patchRes = await fetchImpl(patchUrl, {
      method: 'PATCH',
      headers: buildSupabaseRestHeaders(config.serviceRoleKey, {
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      }),
      body: JSON.stringify({
        ingest_key_hash: generated.keyHash,
        ingest_key_prefix: generated.keyPrefix,
      }),
      signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
    });

    if (!patchRes.ok) {
      return {
        statusCode: 502,
        body: { error: 'Failed to rotate domain ingest key.' },
      };
    }

    const parsedUpdated = z.array(SafeDomainRecordSchema).safeParse(await patchRes.json());
    if (!parsedUpdated.success) {
      return {
        statusCode: 502,
        body: { error: 'Rotated domain record failed schema validation.' },
      };
    }

    const updatedRow = parsedUpdated.data[0];
    if (!updatedRow) {
      return {
        statusCode: 409,
        body: { error: 'Concurrent key rotation detected; please retry.' },
      };
    }

    const updatedDomain = toPublicDomainRecord(updatedRow);
    const resolvedKvConfig =
      options && 'kvConfig' in options
        ? (options.kvConfig ?? null)
        : loadCloudflareKvConfig();

    // 3. Sync new hash first so edge ingestion continues uninterrupted.
    const edgeSync = await syncDomainKeyHashToKv(
      { keyHash: generated.keyHash, domainId: updatedDomain.id },
      resolvedKvConfig,
      fetchImpl
    );

    // 4. Revoke old hash only after the new hash is safely synced (prevents live traffic outage).
    const oldKeyRevoked: KvSyncResult =
      edgeSync.status === 'synced'
        ? await deleteDomainKeyHashFromKv(oldKeyHash, resolvedKvConfig, fetchImpl)
        : {
            status: 'skipped',
            reason:
              edgeSync.status === 'skipped'
                ? 'Cloudflare KV sync env vars are not configured.'
                : 'Skipped old key revocation because new key KV sync did not succeed.',
          };

    return {
      statusCode: 200,
      body: {
        domain: updatedDomain,
        ingestKey: generated.rawKey,
        notice:
          'Key rotated. Copy this new ingest key now. Only its SHA-256 hash is stored and it cannot be shown again.',
        edgeSync,
        oldKeyRevoked,
      },
    };
  } catch {
    return {
      statusCode: 502,
      body: { error: 'Domain key rotation request failed.' },
    };
  }
}

const DeleteDomainLookupRowSchema = z.object({
  id: z.string().uuid(),
  org_id: z.string().uuid(),
  hostname: z.string().trim().min(1),
  ingest_key_hash: Sha256HexSchema,
});

const DeletedDomainIdListSchema = z.array(z.object({ id: z.string().uuid() }));

export async function deleteDomainWithKvRevocation(
  domainId: string,
  orgId: string,
  config: SupabaseDomainConfig | null,
  fetchImpl: typeof fetch = fetch,
  options?: { kvConfig?: CloudflareKvConfig | null }
): Promise<
  DomainApiResult<{
    deleted: true;
    domainId: string;
    orgId: string;
    hostname: string;
    edgeKeyRevoked: KvSyncResult;
  }>
> {
  if (!config) {
    return {
      statusCode: 503,
      body: {
        error:
          'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured for domain deletion.',
        blocked: true,
      },
    };
  }

  const parsedDomainId = DomainIdSchema.safeParse(domainId);
  const parsedOrgId = OrgIdSchema.safeParse(orgId);
  if (!parsedDomainId.success || !parsedOrgId.success) {
    return {
      statusCode: 400,
      body: { error: 'Missing or invalid domainId or orgId UUID.' },
    };
  }

  const encodedDomainId = encodeURIComponent(parsedDomainId.data);
  const encodedOrgId = encodeURIComponent(parsedOrgId.data);

  try {
    // 1. Fetch existing key hash server-side strictly for CAS delete and KV revocation.
    const lookupUrl = `${config.supabaseUrl}/rest/v1/domains?select=id,org_id,hostname,ingest_key_hash&id=eq.${encodedDomainId}&org_id=eq.${encodedOrgId}&limit=1`;
    const lookupRes = await fetchImpl(lookupUrl, {
      method: 'GET',
      headers: buildSupabaseRestHeaders(config.serviceRoleKey),
      signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
    });

    if (!lookupRes.ok) {
      return {
        statusCode: 502,
        body: { error: 'Failed to load domain metadata for deletion.' },
      };
    }

    const parsedLookup = z.array(DeleteDomainLookupRowSchema).safeParse(await lookupRes.json());
    if (!parsedLookup.success) {
      return {
        statusCode: 502,
        body: { error: 'Domain lookup response failed schema validation.' },
      };
    }

    const existing = parsedLookup.data[0];
    if (!existing) {
      return {
        statusCode: 404,
        body: { error: 'Domain not found for this organization.' },
      };
    }

    // 2. Delete atomically using CAS filter on id, org_id, and current key hash.
    const deleteUrl = `${config.supabaseUrl}/rest/v1/domains?select=id&id=eq.${encodedDomainId}&org_id=eq.${encodedOrgId}&ingest_key_hash=eq.${encodeURIComponent(existing.ingest_key_hash)}`;
    const deleteRes = await fetchImpl(deleteUrl, {
      method: 'DELETE',
      headers: buildSupabaseRestHeaders(config.serviceRoleKey, {
        Prefer: 'return=representation',
      }),
      signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
    });

    if (!deleteRes.ok) {
      return {
        statusCode: 502,
        body: { error: 'Failed to delete domain record.' },
      };
    }

    const parsedDeleted = DeletedDomainIdListSchema.safeParse(await deleteRes.json());
    if (!parsedDeleted.success) {
      return {
        statusCode: 502,
        body: { error: 'Domain deletion response failed schema validation.' },
      };
    }

    if (!parsedDeleted.data[0]) {
      return {
        statusCode: 409,
        body: { error: 'Concurrent domain change detected; please retry deletion.' },
      };
    }

    // 3. Revoke the deleted domain's key hash from Cloudflare Workers KV (best-effort, reported honestly).
    const resolvedKvConfig =
      options && 'kvConfig' in options
        ? (options.kvConfig ?? null)
        : loadCloudflareKvConfig();

    const edgeKeyRevoked = await deleteDomainKeyHashFromKv(
      existing.ingest_key_hash,
      resolvedKvConfig,
      fetchImpl
    );

    return {
      statusCode: 200,
      body: {
        deleted: true,
        domainId: existing.id,
        orgId: existing.org_id,
        hostname: existing.hostname,
        edgeKeyRevoked,
      },
    };
  } catch {
    return {
      statusCode: 502,
      body: { error: 'Domain deletion request failed.' },
    };
  }
}

const CurrentDomainPolicyRowSchema = z.object({
  id: z.string().uuid(),
  policy_json: z.record(z.string(), z.unknown()),
});

export async function updateDomainPolicyPreset(
  domainId: string,
  orgId: string,
  policyPreset: PolicyPreset,
  config: SupabaseDomainConfig | null,
  fetchImpl: typeof fetch = fetch,
  botOverrides?: Record<string, BotAction>
): Promise<DomainApiResult<{ domain: PublicDomainRecord }>> {
  if (!config) {
    return {
      statusCode: 503,
      body: {
        error:
          'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured for policy updates.',
        blocked: true,
      },
    };
  }

  const parsedDomainId = DomainIdSchema.safeParse(domainId);
  const parsedOrgId = OrgIdSchema.safeParse(orgId);
  const parsedPreset = PolicyPresetSchema.safeParse(policyPreset);
  const parsedBotOverrides =
    botOverrides === undefined ? null : BotOverridesSchema.safeParse(botOverrides);
  if (!parsedDomainId.success || !parsedOrgId.success || !parsedPreset.success) {
    return {
      statusCode: 400,
      body: {
        error:
          'Invalid domainId UUID, orgId UUID, or policyPreset (expected visibility, protect_training, or monetize_402).',
      },
    };
  }
  if (parsedBotOverrides && !parsedBotOverrides.success) {
    const detail = parsedBotOverrides.error.issues[0]?.message ?? 'Invalid botOverrides payload.';
    return {
      statusCode: 400,
      body: {
        error: `Invalid botOverrides: ${detail}`,
      },
    };
  }

  const encodedDomainId = encodeURIComponent(parsedDomainId.data);
  const encodedOrgId = encodeURIComponent(parsedOrgId.data);

  try {
    // 1. Read current policy_json strictly scoped to (id, org_id) so existing bots overrides are preserved.
    const lookupUrl = `${config.supabaseUrl}/rest/v1/domains?select=id,policy_json&id=eq.${encodedDomainId}&org_id=eq.${encodedOrgId}&limit=1`;
    const lookupRes = await fetchImpl(lookupUrl, {
      method: 'GET',
      headers: buildSupabaseRestHeaders(config.serviceRoleKey),
      signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
    });

    if (!lookupRes.ok) {
      return {
        statusCode: 502,
        body: { error: 'Failed to load existing domain policy.' },
      };
    }

    const parsedLookup = z.array(CurrentDomainPolicyRowSchema).safeParse(await lookupRes.json());
    if (!parsedLookup.success) {
      return {
        statusCode: 502,
        body: { error: 'Domain policy lookup response failed schema validation.' },
      };
    }

    const existing = parsedLookup.data[0];
    if (!existing) {
      return {
        statusCode: 404,
        body: { error: 'Domain not found for this organization.' },
      };
    }

    const existingBotsRaw = existing.policy_json.bots;
    const mergedBots: Record<string, unknown> = {};
    if (existingBotsRaw && typeof existingBotsRaw === 'object' && !Array.isArray(existingBotsRaw)) {
      for (const [key, value] of Object.entries(existingBotsRaw)) {
        if (key !== '__proto__' && key !== 'constructor' && key !== 'prototype') {
          mergedBots[key] = value;
        }
      }
    }
    if (parsedBotOverrides?.success) {
      for (const [botId, action] of Object.entries(parsedBotOverrides.data)) {
        mergedBots[botId] = action;
      }
    }
    const mergedPolicy: Record<string, unknown> = {
      ...existing.policy_json,
      preset: parsedPreset.data,
      bots: mergedBots,
    };

    // 2. Patch only policy_json returning safe columns (never ingest_key_hash).
    const patchUrl = `${config.supabaseUrl}/rest/v1/domains?select=${SAFE_DOMAIN_COLUMNS}&id=eq.${encodedDomainId}&org_id=eq.${encodedOrgId}`;
    const patchRes = await fetchImpl(patchUrl, {
      method: 'PATCH',
      headers: buildSupabaseRestHeaders(config.serviceRoleKey, {
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      }),
      body: JSON.stringify({
        policy_json: mergedPolicy,
      }),
      signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
    });

    if (!patchRes.ok) {
      return {
        statusCode: 502,
        body: { error: 'Failed to update domain policy.' },
      };
    }

    const parsedUpdated = z.array(SafeDomainRecordSchema).safeParse(await patchRes.json());
    if (!parsedUpdated.success) {
      return {
        statusCode: 502,
        body: { error: 'Updated domain record failed schema validation.' },
      };
    }

    const updatedRow = parsedUpdated.data[0];
    if (!updatedRow) {
      return {
        statusCode: 404,
        body: { error: 'Domain not found for this organization.' },
      };
    }

    return {
      statusCode: 200,
      body: {
        domain: toPublicDomainRecord(updatedRow),
      },
    };
  } catch {
    return {
      statusCode: 502,
      body: { error: 'Domain policy update request failed.' },
    };
  }
}

export const SafeOrgDetailsSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1),
  slug: z.string().trim().min(1),
  plan: z.enum(['free', 'starter', 'growth', 'agency', 'enterprise']),
  subscription_status: z.enum([
    'inactive',
    'active',
    'past_due',
    'on_hold',
    'paused',
    'cancelled',
  ]),
  current_period_end: z.string().datetime({ offset: true }).nullable().default(null),
  past_due_ends_at: z.string().datetime({ offset: true }).nullable().default(null),
});

export const SafeOrgMembershipRowSchema = z.object({
  role: z.enum(['owner', 'admin', 'member']),
  organizations: SafeOrgDetailsSchema.nullable(),
});

export interface CallerOrganization {
  id: string;
  name: string;
  slug: string;
  role: 'owner' | 'admin' | 'member';
  plan: 'free' | 'starter' | 'growth' | 'agency' | 'enterprise';
  subscriptionStatus:
    | 'inactive'
    | 'active'
    | 'past_due'
    | 'on_hold'
    | 'paused'
    | 'cancelled';
  currentPeriodEnd: string | null;
  pastDueEndsAt: string | null;
}

export type ListCallerOrganizationsResponse =
  | { mode: 'admin'; organizations: [] }
  | { mode: 'user'; userId: string; organizations: CallerOrganization[] };

const SAFE_ORG_MEMBERSHIP_SELECT =
  'role,organizations(id,name,slug,plan,subscription_status,current_period_end,past_due_ends_at)';

export async function listCallerOrganizations(
  authorizationHeader: string | null,
  config: SupabaseDomainConfig | null,
  fetchImpl: typeof fetch = fetch
): Promise<DomainApiResult<ListCallerOrganizationsResponse>> {
  if (!config) {
    return {
      statusCode: 503,
      body: {
        error:
          'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured for organization lookup.',
        blocked: true,
      },
    };
  }

  const token = extractBearerToken(authorizationHeader);
  if (!token) {
    return {
      statusCode: 401,
      body: { error: 'Missing or invalid Authorization Bearer token.' },
    };
  }

  if (config.adminToken && timingSafeTokenMatch(token, config.adminToken)) {
    return {
      statusCode: 200,
      body: {
        mode: 'admin',
        organizations: [],
      },
    };
  }

  try {
    const authUserRes = await fetchImpl(`${config.supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: buildSupabaseRestHeaders(config.serviceRoleKey, {
        Authorization: `Bearer ${token}`,
      }),
      signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
    });

    if (authUserRes.status === 401 || authUserRes.status === 403) {
      return {
        statusCode: 401,
        body: { error: 'Unauthorized caller token.' },
      };
    }

    if (!authUserRes.ok) {
      return {
        statusCode: 502,
        body: { error: 'Failed to verify caller identity.' },
      };
    }

    const parsedUser = SupabaseAuthUserSchema.safeParse(await authUserRes.json());
    if (!parsedUser.success) {
      return {
        statusCode: 401,
        body: { error: 'Invalid caller identity response.' },
      };
    }

    const userId = parsedUser.data.id;
    const membershipsUrl = `${config.supabaseUrl}/rest/v1/org_members?select=${SAFE_ORG_MEMBERSHIP_SELECT}&user_id=eq.${encodeURIComponent(userId)}&order=created_at.asc`;
    const membershipsRes = await fetchImpl(membershipsUrl, {
      method: 'GET',
      headers: buildSupabaseRestHeaders(config.serviceRoleKey),
      signal: AbortSignal.timeout(POSTGREST_TIMEOUT_MS),
    });

    if (!membershipsRes.ok) {
      return {
        statusCode: 502,
        body: { error: 'Failed to query organization memberships.' },
      };
    }

    const parsedRows = z
      .array(SafeOrgMembershipRowSchema)
      .safeParse(await membershipsRes.json());
    if (!parsedRows.success) {
      return {
        statusCode: 502,
        body: { error: 'Organization membership response failed schema validation.' },
      };
    }

    const organizations: CallerOrganization[] = [];
    for (const row of parsedRows.data) {
      if (!row.organizations) continue;
      organizations.push({
        id: row.organizations.id,
        name: row.organizations.name,
        slug: row.organizations.slug,
        role: row.role,
        plan: row.organizations.plan,
        subscriptionStatus: row.organizations.subscription_status,
        currentPeriodEnd: row.organizations.current_period_end,
        pastDueEndsAt: row.organizations.past_due_ends_at,
      });
    }

    return {
      statusCode: 200,
      body: {
        mode: 'user',
        userId,
        organizations,
      },
    };
  } catch {
    return {
      statusCode: 502,
      body: { error: 'Organization lookup request failed.' },
    };
  }
}


