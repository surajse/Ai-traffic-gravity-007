import crypto from 'node:crypto';
import { z } from 'zod';
import { parseShareDomain } from './audit-share';
import { buildSupabaseRestHeaders, loadSupabaseBillingConfig } from './billing-persistence';
import {
  loadCloudflareKvConfig,
  syncDomainKeyHashToKv,
  type CloudflareKvConfig,
  type KvSyncResult,
} from './kv-sync';
import { INGEST_KEY_PREFIX, hashIngestKey } from './persistence-contracts';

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
  | { statusCode: 400 | 401 | 403 | 409 | 502 | 503; body: { error: string; blocked?: boolean } };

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
