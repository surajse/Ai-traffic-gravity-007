import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  aggregateIntoHourlyRollups,
  classifyAiReferrer,
  classifyUserAgent,
  toStatusClass,
} from '@/lib/bot-registry';
import type { RawTelemetryEvent } from '@/lib/types';

export const runtime = 'nodejs';

const EventSchema = z.object({
  domainId: z.string().min(1).max(128),
  path: z.string().min(1).max(512).default('/'),
  statusCode: z.number().int().min(100).max(599).default(200),
  latencyMs: z.number().int().min(0).max(60000).default(45),
  userAgent: z.string().max(1024).default(''),
  referrer: z.string().max(1024).nullable().optional(),
  timestamp: z.string().optional(),
});

const BatchSchema = z.object({
  events: z.array(EventSchema).min(1).max(100),
});

export async function POST(req: NextRequest) {
  const key = req.headers.get('x-gravity-key') ?? '';
  if (!key.startsWith('atg_live_')) {
    return NextResponse.json(
      { error: 'Missing or invalid X-Gravity-Key header (expected atg_live_... prefix).' },
      { status: 401 }
    );
  }

  let body: z.infer<typeof BatchSchema>;
  try {
    const json = await req.json();
    const checked = BatchSchema.safeParse(json);
    if (!checked.success) {
      return NextResponse.json(
        { error: 'Invalid telemetry batch payload.' },
        { status: 400 }
      );
    }
    body = checked.data;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const normalized: RawTelemetryEvent[] = body.events.map((item, idx) => {
    const uaInfo = classifyUserAgent(item.userAgent);
    const refInfo = classifyAiReferrer(item.referrer);
    const isReferral = refInfo.isAiReferral && !uaInfo.bot;

    return {
      id: `evt_ing_${Date.now()}_${idx}`,
      domainId: item.domainId,
      timestamp: item.timestamp ?? new Date().toISOString(),
      actorType: isReferral ? 'human_referral' : 'crawler',
      engine: isReferral ? refInfo.engine : uaInfo.engine,
      botName: isReferral ? refInfo.label : uaInfo.botName,
      botVerified: false,
      verificationMethod: isReferral
        ? 'HTTP Referrer (unverified)'
        : uaInfo.bot?.verificationMethod ?? 'UA-only',
      path: item.path,
      statusCode: item.statusCode,
      statusClass: toStatusClass(item.statusCode),
      latencyMs: item.latencyMs,
      userAgent: item.userAgent,
      referrer: item.referrer ?? null,
    };
  });

  const rollups = aggregateIntoHourlyRollups(normalized);

  return NextResponse.json(
    {
      accepted: normalized.length,
      d1RowsWritten: rollups.length,
      rollups,
    },
    {
      status: 202,
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}
