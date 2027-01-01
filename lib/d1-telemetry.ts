import { z } from 'zod';
import { buildSupabaseRestHeaders } from './billing-persistence';
import { DomainIdSchema, OrgIdSchema, type SupabaseDomainConfig } from './domain-provisioning';
import { HourlyRollupRowSchema } from './persistence-contracts';

export interface CloudflareD1Config {
  accountId: string;
  databaseId: string;
  apiToken: string;
}

export const TelemetryRangeSchema = z.enum(['24h', '7d', '30d']);
export type TelemetryRange = z.infer<typeof TelemetryRangeSchema>;

export type HourlyRollupRow = z.infer<typeof HourlyRollupRowSchema>;

export interface EngineBucketSummary {
  engine: HourlyRollupRow['engine'];
  hits: number;
}

export interface HourBucketSummary {
  hourBucket: string;
  crawlerHits: number;
  referralHits: number;
  totalHits: number;
}

export interface PathBucketSummary {
  path: string;
  hits: number;
  avgLatencyMs: number;
}

export interface TelemetrySummary {
  totalHits: number;
  verifiedCrawlerHits: number;
  unverifiedCrawlerHits: number;
  referralHits: number;
  status402Hits: number;
  avgLatencyMs: number;
  byEngine: EngineBucketSummary[];
  byHour: HourBucketSummary[];
  topPaths: PathBucketSummary[];
}

export type TelemetryApiResult =
  | {
      statusCode: 200;
      body: {
        domainId: string;
        orgId: string;
        range: TelemetryRange;
        since: string;
        summary: TelemetrySummary;
        rows: HourlyRollupRow[];
      };
    }
  | {
      statusCode: 400 | 401 | 403 | 404 | 502 | 503;
      body: { error: string; blocked?: boolean };
    };

export type DomainOwnershipResult =
  | { ok: true }
  | { ok: false; statusCode: 400 | 404 | 502 | 503; error: string };

const CLOUDFLARE_ACCOUNT_ID_REGEX = /^[0-9a-f]{32}$/i;
const D1_DATABASE_ID_SCHEMA = z.string().uuid();
const CLOUDFLARE_API_BASE = 'https://api.cloudflare.com/client/v4';
const TELEMETRY_TIMEOUT_MS = 8000;
const DEFAULT_ROW_LIMIT = 500;
const TOP_PATHS_LIMIT = 20;

const TELEMETRY_ROLLUP_SQL =
  'SELECT domain_id, hour_bucket, actor_type, engine, bot_verified, path, status_class, hit_count, total_latency_ms FROM hourly_ai_traffic WHERE domain_id = ? AND hour_bucket >= ? ORDER BY hour_bucket DESC LIMIT ?';

const D1QueryResponseSchema = z.object({
  success: z.boolean(),
  result: z
    .array(
      z.object({
        success: z.boolean().optional(),
        results: z.array(z.unknown()).default([]),
      })
    )
    .default([]),
});

const DomainIdRowListSchema = z.array(z.object({ id: z.string().uuid() }));

export function loadCloudflareD1Config(
  env: Record<string, string | undefined> = process.env
): CloudflareD1Config | null {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const databaseId = env.CLOUDFLARE_D1_DATABASE_ID?.trim();
  const apiToken = env.CLOUDFLARE_API_TOKEN?.trim();

  if (!accountId || !databaseId || !apiToken) {
    return null;
  }

  if (!CLOUDFLARE_ACCOUNT_ID_REGEX.test(accountId)) {
    return null;
  }

  const parsedDbId = D1_DATABASE_ID_SCHEMA.safeParse(databaseId);
  if (!parsedDbId.success) {
    return null;
  }

  return {
    accountId: accountId.toLowerCase(),
    databaseId: parsedDbId.data.toLowerCase(),
    apiToken,
  };
}

export function computeRangeStartIso(
  range: TelemetryRange,
  now: Date = new Date()
): string {
  const hours = range === '24h' ? 24 : range === '7d' ? 24 * 7 : 24 * 30;
  const targetMs = now.getTime() - hours * 3600_000;
  const truncated = new Date(targetMs);
  truncated.setUTCMinutes(0, 0, 0);
  return truncated.toISOString().replace('.000Z', 'Z');
}

export function summarizeHourlyRollups(rows: readonly HourlyRollupRow[]): TelemetrySummary {
  let totalHits = 0;
  let totalLatencyMs = 0;
  let verifiedCrawlerHits = 0;
  let unverifiedCrawlerHits = 0;
  let referralHits = 0;
  let status402Hits = 0;

  const engineTotals = new Map<HourlyRollupRow['engine'], number>();
  const hourTotals = new Map<string, { crawlerHits: number; referralHits: number; totalHits: number }>();
  const pathTotals = new Map<string, { hits: number; latencyMs: number }>();

  for (const row of rows) {
    const hits = row.hit_count;
    totalHits += hits;
    totalLatencyMs += row.total_latency_ms;

    if (row.actor_type === 'crawler') {
      if (row.bot_verified === 1) {
        verifiedCrawlerHits += hits;
      } else {
        unverifiedCrawlerHits += hits;
      }
    } else {
      referralHits += hits;
    }

    if (row.status_class === '402') {
      status402Hits += hits;
    }

    engineTotals.set(row.engine, (engineTotals.get(row.engine) ?? 0) + hits);

    const existingHour = hourTotals.get(row.hour_bucket) ?? {
      crawlerHits: 0,
      referralHits: 0,
      totalHits: 0,
    };
    if (row.actor_type === 'crawler') {
      existingHour.crawlerHits += hits;
    } else {
      existingHour.referralHits += hits;
    }
    existingHour.totalHits += hits;
    hourTotals.set(row.hour_bucket, existingHour);

    const existingPath = pathTotals.get(row.path) ?? { hits: 0, latencyMs: 0 };
    existingPath.hits += hits;
    existingPath.latencyMs += row.total_latency_ms;
    pathTotals.set(row.path, existingPath);
  }

  const byEngine: EngineBucketSummary[] = Array.from(engineTotals.entries())
    .map(([engine, hits]) => ({ engine, hits }))
    .sort((a, b) => b.hits - a.hits || a.engine.localeCompare(b.engine));

  const byHour: HourBucketSummary[] = Array.from(hourTotals.entries())
    .map(([hourBucket, counts]) => ({
      hourBucket,
      crawlerHits: counts.crawlerHits,
      referralHits: counts.referralHits,
      totalHits: counts.totalHits,
    }))
    .sort((a, b) => a.hourBucket.localeCompare(b.hourBucket));

  const topPaths: PathBucketSummary[] = Array.from(pathTotals.entries())
    .map(([path, stats]) => ({
      path,
      hits: stats.hits,
      avgLatencyMs: stats.hits > 0 ? Math.round(stats.latencyMs / stats.hits) : 0,
    }))
    .sort((a, b) => b.hits - a.hits || a.path.localeCompare(b.path))
    .slice(0, TOP_PATHS_LIMIT);

  return {
    totalHits,
    verifiedCrawlerHits,
    unverifiedCrawlerHits,
    referralHits,
    status402Hits,
    avgLatencyMs: totalHits > 0 ? Math.round(totalLatencyMs / totalHits) : 0,
    byEngine,
    byHour,
    topPaths,
  };
}

export async function verifyDomainBelongsToOrg(
  domainId: string,
  orgId: string,
  config: SupabaseDomainConfig | null,
  fetchImpl: typeof fetch = fetch
): Promise<DomainOwnershipResult> {
  if (!config) {
    return {
      ok: false,
      statusCode: 503,
      error: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured.',
    };
  }

  const parsedDomainId = DomainIdSchema.safeParse(domainId);
  const parsedOrgId = OrgIdSchema.safeParse(orgId);
  if (!parsedDomainId.success || !parsedOrgId.success) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Missing or invalid domainId or orgId UUID.',
    };
  }

  try {
    const url = `${config.supabaseUrl}/rest/v1/domains?select=id&id=eq.${encodeURIComponent(parsedDomainId.data)}&org_id=eq.${encodeURIComponent(parsedOrgId.data)}&limit=1`;
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: buildSupabaseRestHeaders(config.serviceRoleKey),
      signal: AbortSignal.timeout(TELEMETRY_TIMEOUT_MS),
    });

    if (!response.ok) {
      return {
        ok: false,
        statusCode: 502,
        error: 'Failed to verify domain ownership.',
      };
    }

    const parsedRows = DomainIdRowListSchema.safeParse(await response.json());
    if (!parsedRows.success) {
      return {
        ok: false,
        statusCode: 502,
        error: 'Domain ownership response failed schema validation.',
      };
    }

    if (!parsedRows.data[0]) {
      return {
        ok: false,
        statusCode: 404,
        error: 'Domain not found for this organization.',
      };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      statusCode: 502,
      error: 'Domain ownership verification request failed.',
    };
  }
}

export async function queryDomainTelemetry(
  input: {
    domainId: string;
    orgId: string;
    range: TelemetryRange;
    now?: Date;
    limit?: number;
  },
  supabaseConfig: SupabaseDomainConfig | null,
  d1Config: CloudflareD1Config | null,
  fetchImpl: typeof fetch = fetch
): Promise<TelemetryApiResult> {
  if (!supabaseConfig || !d1Config) {
    return {
      statusCode: 503,
      body: {
        error:
          'SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID, and CLOUDFLARE_API_TOKEN must be configured for live telemetry.',
        blocked: true,
      },
    };
  }

  const parsedDomainId = DomainIdSchema.safeParse(input.domainId);
  const parsedOrgId = OrgIdSchema.safeParse(input.orgId);
  const parsedRange = TelemetryRangeSchema.safeParse(input.range);
  if (!parsedDomainId.success || !parsedOrgId.success || !parsedRange.success) {
    return {
      statusCode: 400,
      body: { error: 'Invalid domainId, orgId, or range parameter (expected 24h, 7d, or 30d).' },
    };
  }

  const ownership = await verifyDomainBelongsToOrg(
    parsedDomainId.data,
    parsedOrgId.data,
    supabaseConfig,
    fetchImpl
  );
  if (!ownership.ok) {
    return {
      statusCode: ownership.statusCode,
      body:
        ownership.statusCode === 503
          ? { error: ownership.error, blocked: true }
          : { error: ownership.error },
    };
  }

  if (
    !CLOUDFLARE_ACCOUNT_ID_REGEX.test(d1Config.accountId) ||
    !D1_DATABASE_ID_SCHEMA.safeParse(d1Config.databaseId).success
  ) {
    return {
      statusCode: 503,
      body: {
        error: 'Cloudflare D1 configuration is invalid.',
        blocked: true,
      },
    };
  }

  const since = computeRangeStartIso(parsedRange.data, input.now);
  const rowLimit = Math.max(
    1,
    Math.min(DEFAULT_ROW_LIMIT, Math.trunc(input.limit ?? DEFAULT_ROW_LIMIT))
  );
  const d1Url = `${CLOUDFLARE_API_BASE}/accounts/${d1Config.accountId.toLowerCase()}/d1/database/${d1Config.databaseId.toLowerCase()}/query`;

  try {
    const response = await fetchImpl(d1Url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${d1Config.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sql: TELEMETRY_ROLLUP_SQL,
        params: [parsedDomainId.data, since, rowLimit],
      }),
      signal: AbortSignal.timeout(TELEMETRY_TIMEOUT_MS),
    });

    if (!response.ok) {
      return {
        statusCode: 502,
        body: { error: `Cloudflare D1 query failed with HTTP ${response.status}.` },
      };
    }

    const parsedResponse = D1QueryResponseSchema.safeParse(
      await response.json().catch(() => null)
    );
    if (!parsedResponse.success || !parsedResponse.data.success) {
      return {
        statusCode: 502,
        body: { error: 'Cloudflare D1 returned an unexpected response.' },
      };
    }

    const statementResult = parsedResponse.data.result[0];
    if (statementResult?.success === false) {
      return {
        statusCode: 502,
        body: { error: 'Cloudflare D1 SQL statement failed.' },
      };
    }

    const rawRows = statementResult?.results ?? [];
    const parsedRows = z.array(HourlyRollupRowSchema).safeParse(rawRows);
    if (!parsedRows.success) {
      return {
        statusCode: 502,
        body: { error: 'Cloudflare D1 rollup rows failed schema validation.' },
      };
    }

    return {
      statusCode: 200,
      body: {
        domainId: parsedDomainId.data,
        orgId: parsedOrgId.data,
        range: parsedRange.data,
        since,
        summary: summarizeHourlyRollups(parsedRows.data),
        rows: parsedRows.data,
      },
    };
  } catch {
    return {
      statusCode: 502,
      body: { error: 'Cloudflare D1 telemetry request failed or timed out.' },
    };
  }
}
