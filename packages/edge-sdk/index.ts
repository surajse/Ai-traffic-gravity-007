import {
  classifyAiReferrer,
  classifyUserAgent,
  toStatusClass,
} from '../../lib/bot-registry';
import type {
  ActorType,
  BotAction,
  BotEngine,
  DomainPolicy,
  StatusClass,
} from '../../lib/types';

export const DEFAULT_INGEST_TIMEOUT_MS = 1200;
export const MAX_INGEST_TIMEOUT_MS = 1500;
export const MAX_SDK_BATCH_SIZE = 100;

export interface EdgeExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

export interface EdgeTelemetryPayload {
  timestamp: string;
  actorType: ActorType;
  engine: BotEngine;
  path: string;
  statusCode: number;
  statusClass: StatusClass;
  latencyMs: number;
  userAgent: string;
  referrer: string | null;
  botVerified: boolean;
}

export interface GravityEdgeConfig {
  ingestUrl: string;
  apiKey: string;
  timeoutMs?: number;
  batchSize?: number;
  fetchImpl?: typeof fetch;
  onError?: (error: unknown) => void;
}

export interface TrackRequestResult {
  tracked: boolean;
  queued: number;
  flushed: boolean;
  actorType: ActorType | null;
  engine: BotEngine | null;
  statusClass: StatusClass;
}

export interface GravityEdgeTracker {
  trackRequest(
    request: Request,
    responseStatus: number,
    latencyMs: number,
    ctx?: EdgeExecutionContext
  ): TrackRequestResult;
  flush(ctx?: EdgeExecutionContext): Promise<void>;
  getPendingCount(): number;
}

export interface ReferralBeaconOptions {
  endpointUrl: string;
  siteId: string;
}

const AI_REFERRER_ALLOWLIST = [
  'chatgpt.com',
  'chat.openai.com',
  'perplexity.ai',
  'claude.ai',
  'gemini.google.com',
  'copilot.microsoft.com',
] as const;

function clampTimeout(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_INGEST_TIMEOUT_MS;
  }
  return Math.min(Math.max(Math.round(value), 50), MAX_INGEST_TIMEOUT_MS);
}

function clampBatchSize(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return MAX_SDK_BATCH_SIZE;
  }
  return Math.min(Math.max(Math.round(value), 1), MAX_SDK_BATCH_SIZE);
}

function sanitizeHttpUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('URL must use http:// or https:// protocol.');
  }
  return parsed.toString();
}

function stripToPathname(rawUrl: string): string {
  try {
    const pathname = new URL(rawUrl).pathname;
    return pathname.startsWith('/') ? pathname.slice(0, 512) : '/';
  } catch {
    return '/';
  }
}

function stripReferrerToOrigin(rawReferrer: string | null): string | null {
  if (!rawReferrer) return null;
  try {
    const parsed = new URL(rawReferrer);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function resolveBotAction(
  userAgent: string,
  policy: Pick<DomainPolicy, 'preset' | 'bots'>
): BotAction {
  const { bot } = classifyUserAgent(userAgent);
  if (!bot) {
    return 'allow';
  }
  const explicit = policy.bots[bot.id] ?? policy.bots[bot.slug] ?? policy.bots[bot.name];
  if (explicit) {
    return explicit;
  }
  return bot.defaultAction[policy.preset];
}

export function createGravityEdgeTracker(config: GravityEdgeConfig): GravityEdgeTracker {
  const ingestUrl = sanitizeHttpUrl(config.ingestUrl);
  const apiKey = config.apiKey.trim();
  const timeoutMs = clampTimeout(config.timeoutMs);
  const batchSize = clampBatchSize(config.batchSize);
  const fetchFn = config.fetchImpl ?? fetch;
  const onError = config.onError;

  const buffer: EdgeTelemetryPayload[] = [];

  const sendBatchFailOpen = async (events: EdgeTelemetryPayload[]): Promise<void> => {
    if (events.length === 0 || !apiKey) return;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      await fetchFn(ingestUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Gravity-Key': apiKey,
        },
        body: JSON.stringify(events),
        signal: controller.signal,
      });
    } catch (error) {
      // Fail-open guarantee: telemetry failures must never disrupt customer traffic.
      if (onError) {
        try {
          onError(error);
        } catch {
          // Swallow observer callback errors as well.
        }
      }
    } finally {
      clearTimeout(timer);
    }
  };

  const scheduleFlush = (ctx?: EdgeExecutionContext): Promise<void> => {
    if (buffer.length === 0) {
      return Promise.resolve();
    }
    const batch = buffer.splice(0, batchSize);
    const task = sendBatchFailOpen(batch);
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(task);
    } else {
      void task.catch(() => undefined);
    }
    return task;
  };

  return {
    trackRequest(
      request: Request,
      responseStatus: number,
      latencyMs: number,
      ctx?: EdgeExecutionContext
    ): TrackRequestResult {
      const statusClass = toStatusClass(responseStatus);

      try {
        // Strictly ignore Cookie, Authorization, and client IP headers (zero PII).
        const userAgent = (request.headers.get('user-agent') ?? '').slice(0, 512);
        const rawReferrer = request.headers.get('referer') ?? request.headers.get('referrer');
        const botInfo = classifyUserAgent(userAgent);
        const refInfo = classifyAiReferrer(rawReferrer);

        if (!botInfo.bot && !refInfo.isAiReferral) {
          return {
            tracked: false,
            queued: buffer.length,
            flushed: false,
            actorType: null,
            engine: null,
            statusClass,
          };
        }

        const actorType: ActorType = botInfo.bot ? 'crawler' : 'human_referral';
        const engine: BotEngine = botInfo.bot ? botInfo.engine : refInfo.engine;
        const safeLatency = Number.isFinite(latencyMs) && latencyMs >= 0 ? Math.round(latencyMs) : 0;

        buffer.push({
          timestamp: new Date().toISOString(),
          actorType,
          engine,
          path: stripToPathname(request.url),
          statusCode: Math.min(Math.max(Math.round(responseStatus), 100), 599),
          statusClass,
          latencyMs: safeLatency,
          userAgent,
          referrer: refInfo.isAiReferral ? stripReferrerToOrigin(rawReferrer) : null,
          botVerified: false,
        });

        // Enforce strict upper bound so memory stays capped if flush is delayed.
        if (buffer.length > MAX_SDK_BATCH_SIZE) {
          buffer.splice(0, buffer.length - MAX_SDK_BATCH_SIZE);
        }

        let flushed = false;
        if (buffer.length >= batchSize) {
          void scheduleFlush(ctx);
          flushed = true;
        }

        return {
          tracked: true,
          queued: buffer.length,
          flushed,
          actorType,
          engine,
          statusClass,
        };
      } catch (error) {
        if (onError) {
          try {
            onError(error);
          } catch {
            // Never throw into customer request handling.
          }
        }
        return {
          tracked: false,
          queued: buffer.length,
          flushed: false,
          actorType: null,
          engine: null,
          statusClass,
        };
      }
    },

    async flush(ctx?: EdgeExecutionContext): Promise<void> {
      while (buffer.length > 0) {
        await scheduleFlush(ctx);
      }
    },

    getPendingCount(): number {
      return buffer.length;
    },
  };
}

function escapeForInlineScript(value: string): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

export function buildReferralBeaconScript(options: ReferralBeaconOptions): string {
  const endpointUrl = sanitizeHttpUrl(options.endpointUrl);
  const siteId = options.siteId.trim();
  if (!siteId) {
    throw new Error('siteId is required for the referral beacon snippet.');
  }

  const hostsLiteral = JSON.stringify(AI_REFERRER_ALLOWLIST).replace(/</g, '\\u003c');
  const endpointLiteral = escapeForInlineScript(endpointUrl);
  const siteIdLiteral = escapeForInlineScript(siteId);

  return `(()=>{try{var r=document.referrer;if(!r||!navigator.sendBeacon)return;var h=new URL(r).hostname.toLowerCase();var a=${hostsLiteral};var m=a.some(function(d){return h===d||h.endsWith('.'+d)});if(!m)return;var p=JSON.stringify({siteId:${siteIdLiteral},pathname:location.pathname,referrerHost:h,timestamp:new Date().toISOString()});navigator.sendBeacon(${endpointLiteral},new Blob([p],{type:'application/json'}));}catch(_){}})();`;
}
