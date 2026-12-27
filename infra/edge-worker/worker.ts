import {
  aggregateIntoHourlyRollups,
  classifyAiReferrer,
  classifyUserAgent,
  toHourBucketUtc,
  toStatusClass,
} from '../../lib/bot-registry';
import type { ActorType, RawTelemetryEvent } from '../../lib/types';

// Minimal structural interfaces so this Worker compiles under strict Next.js TypeScript
// without requiring @cloudflare/workers-types to be installed in the root app.
export interface KvNamespaceBinding {
  get(key: string): Promise<string | null>;
}

export interface D1PreparedStatementBinding {
  bind(...values: Array<string | number>): D1PreparedStatementBinding;
}

export interface D1DatabaseBinding {
  prepare(query: string): D1PreparedStatementBinding;
  batch(statements: D1PreparedStatementBinding[]): Promise<unknown[]>;
}

export interface R2BucketBinding {
  put(
    key: string,
    value: string,
    options?: { httpMetadata?: { contentType?: string } }
  ): Promise<unknown>;
}

export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

export interface WorkerEnv {
  KV: KvNamespaceBinding;
  DB: D1DatabaseBinding;
  R2_LOGS: R2BucketBinding;
  MAX_INGEST_BATCH_SIZE?: string;
}

interface IncomingEventPayload {
  timestamp?: unknown;
  path?: unknown;
  statusCode?: unknown;
  latencyMs?: unknown;
  userAgent?: unknown;
  referrer?: unknown;
  botVerified?: unknown;
  actorType?: unknown;
}

const INGEST_KEY_PREFIX = 'atg_live_';
const DEFAULT_MAX_BATCH_SIZE = 100;
const MAX_PATH_LENGTH = 512;
const MAX_UA_LENGTH = 512;

const UPSERT_ROLLUP_SQL = `
INSERT INTO hourly_ai_traffic (
  domain_id,
  hour_bucket,
  actor_type,
  engine,
  bot_verified,
  path,
  status_class,
  hit_count,
  total_latency_ms
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (domain_id, hour_bucket, actor_type, engine, bot_verified, path, status_class)
DO UPDATE SET
  hit_count = hourly_ai_traffic.hit_count + excluded.hit_count,
  total_latency_ms = hourly_ai_traffic.total_latency_ms + excluded.total_latency_ms
`;

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function sanitizeControlChars(value: string, maxLength: number): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, maxLength);
}

function normalizePath(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = sanitizeControlChars(value.trim(), MAX_PATH_LENGTH);
  if (!cleaned.startsWith('/')) return null;
  return cleaned;
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function parseMaxBatchSize(rawValue: string | undefined): number {
  const parsed = Number.parseInt(rawValue ?? '', 10);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > DEFAULT_MAX_BATCH_SIZE) {
    return DEFAULT_MAX_BATCH_SIZE;
  }
  return parsed;
}

function normalizeEvents(
  rawList: unknown[],
  domainId: string
): RawTelemetryEvent[] | null {
  const normalized: RawTelemetryEvent[] = [];

  for (let i = 0; i < rawList.length; i += 1) {
    const item = rawList[i];
    if (!item || typeof item !== 'object') return null;
    const candidate = item as IncomingEventPayload;

    const path = normalizePath(candidate.path);
    if (!path) return null;

    const statusCode = candidate.statusCode;
    if (
      typeof statusCode !== 'number' ||
      !Number.isInteger(statusCode) ||
      statusCode < 100 ||
      statusCode > 599
    ) {
      return null;
    }

    const latencyMs = candidate.latencyMs;
    if (
      typeof latencyMs !== 'number' ||
      !Number.isFinite(latencyMs) ||
      latencyMs < 0 ||
      latencyMs > 600000
    ) {
      return null;
    }

    const userAgent =
      typeof candidate.userAgent === 'string'
        ? sanitizeControlChars(candidate.userAgent, MAX_UA_LENGTH)
        : '';
    const referrer =
      typeof candidate.referrer === 'string'
        ? sanitizeControlChars(candidate.referrer, MAX_PATH_LENGTH)
        : null;
    const timestamp =
      typeof candidate.timestamp === 'string' && !Number.isNaN(Date.parse(candidate.timestamp))
        ? candidate.timestamp
        : new Date().toISOString();

    const botInfo = classifyUserAgent(userAgent);
    const refInfo = classifyAiReferrer(referrer);
    const requestedActor =
      candidate.actorType === 'crawler' || candidate.actorType === 'human_referral'
        ? candidate.actorType
        : null;
    const actorType: ActorType =
      requestedActor ?? (botInfo.bot ? 'crawler' : refInfo.isAiReferral ? 'human_referral' : 'crawler');

    const engine = actorType === 'human_referral' && refInfo.isAiReferral ? refInfo.engine : botInfo.engine;
    const botName = actorType === 'human_referral' && refInfo.isAiReferral ? refInfo.label : botInfo.botName;

    // Never store raw IP addresses or cookie headers; verification flag comes from upstream IP/rDNS check.
    const botVerified = candidate.botVerified === true;

    normalized.push({
      id: `edge_${Date.now()}_${i}`,
      domainId,
      timestamp,
      actorType,
      engine,
      botName,
      botVerified,
      verificationMethod: botVerified ? 'Verified at edge' : 'User-Agent only',
      path,
      statusCode,
      statusClass: toStatusClass(statusCode),
      latencyMs: Math.round(latencyMs),
      userAgent,
      referrer,
    });
  }

  return normalized;
}

async function handleIngest(
  request: Request,
  env: WorkerEnv,
  ctx: WorkerExecutionContext
): Promise<Response> {
  const rawKey = request.headers.get('X-Gravity-Key')?.trim() ?? '';
  if (!rawKey.startsWith(INGEST_KEY_PREFIX) || rawKey.length < INGEST_KEY_PREFIX.length + 12) {
    return jsonResponse({ error: 'Invalid or missing X-Gravity-Key header.' }, 401);
  }

  const keyHash = await sha256Hex(rawKey);
  const domainId = await env.KV.get(`keyhash:${keyHash}`);
  if (!domainId) {
    return jsonResponse({ error: 'Ingest key not recognized.' }, 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Request body must be valid JSON.' }, 400);
  }

  const rawList = Array.isArray(body)
    ? body
    : body && typeof body === 'object' && Array.isArray((body as { events?: unknown }).events)
      ? (body as { events: unknown[] }).events
      : null;

  const maxBatchSize = parseMaxBatchSize(env.MAX_INGEST_BATCH_SIZE);
  if (!rawList || rawList.length === 0 || rawList.length > maxBatchSize) {
    return jsonResponse(
      { error: `Payload must contain between 1 and ${maxBatchSize} telemetry events.` },
      400
    );
  }

  const events = normalizeEvents(rawList, domainId);
  if (!events) {
    return jsonResponse({ error: 'One or more events failed schema validation.' }, 400);
  }

  const rollups = aggregateIntoHourlyRollups(events);
  const hourBucket = toHourBucketUtc(events[0].timestamp);
  const batchId = crypto.randomUUID();
  const r2Key = `raw/${domainId}/${hourBucket}/${Date.now()}-${batchId}.ndjson`;
  const ndjson = events.map((event) => JSON.stringify(event)).join('\n');

  // Execute R2 archival and D1 rollup upserts strictly off the response critical path.
  ctx.waitUntil(
    Promise.all([
      env.R2_LOGS.put(r2Key, ndjson, {
        httpMetadata: { contentType: 'application/x-ndjson; charset=utf-8' },
      }),
      env.DB.batch(
        rollups.map((rollup) =>
          env.DB.prepare(UPSERT_ROLLUP_SQL).bind(
            rollup.domain_id,
            rollup.hour_bucket,
            rollup.actor_type,
            rollup.engine,
            rollup.bot_verified,
            rollup.path,
            rollup.status_class,
            rollup.hit_count,
            rollup.total_latency_ms
          )
        )
      ),
    ])
  );

  return jsonResponse(
    {
      status: 'queued',
      accepted: events.length,
      rollups: rollups.length,
    },
    202
  );
}

const worker = {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx: WorkerExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/health') {
      if (request.method !== 'GET') {
        return jsonResponse({ error: 'Method not allowed.' }, 405);
      }
      return jsonResponse(
        { status: 'ok', service: 'ai-traffic-gravity-edge' },
        200
      );
    }

    if (url.pathname === '/v1/ingest') {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'Method not allowed.' }, 405);
      }
      return handleIngest(request, env, ctx);
    }

    return jsonResponse({ error: 'Not found.' }, 404);
  },
};

export default worker;
