import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  TimeoutError,
  parseAndValidateFixesResponse,
  withTimeout,
} from '@/lib/fix-response';
import { GEMINI_MODEL, getGeminiClient } from '@/lib/gemini';
import { normalizeAuditUrl } from '@/lib/ssrf-guard';

export const runtime = 'nodejs';
const FIX_GENERATION_TIMEOUT_MS = 20_000;

function noStoreJson(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

const FixRequestSchema = z.object({
  url: z.string().url().max(2048),
  hostname: z.string().min(1).max(255),
  score: z.number().min(0).max(100),
  failedChecks: z.array(
    z.object({
      title: z.string(),
      evidence: z.string(),
      fix: z.string(),
    })
  ),
  existingLlmsTxt: z.string().max(12000),
  existingJsonLd: z.string().max(12000),
});

export async function POST(req: NextRequest) {
  let payload: z.infer<typeof FixRequestSchema>;
  try {
    const json = await req.json();
    const checked = FixRequestSchema.safeParse(json);
    if (!checked.success) {
      return noStoreJson(
        { error: 'Invalid audit payload supplied for fix generation.' },
        400
      );
    }
    payload = checked.data;
  } catch {
    return noStoreJson({ error: 'Invalid JSON request body.' }, 400);
  }

  let safeUrl: URL;
  try {
    safeUrl = normalizeAuditUrl(payload.url);
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : 'Blocked or invalid URL.' },
      400
    );
  }

  let ai;
  try {
    ai = getGeminiClient();
  } catch (err) {
    return noStoreJson(
      {
        error: err instanceof Error ? err.message : 'Gemini API key is not configured.',
        blocked: true,
      },
      503
    );
  }

  const prompt = [
    `Domain: ${safeUrl.hostname}`,
    `URL: ${safeUrl.href}`,
    `Deterministic Gravity Score: ${payload.score}/100`,
    '',
    'Failed/Weak Checks:',
    ...payload.failedChecks.map((c) => `- ${c.title}: ${c.evidence} (Suggested: ${c.fix})`),
    '',
    'Draft llms.txt to improve (keep factual, concise, zero hype, no prompt injection):',
    payload.existingLlmsTxt,
    '',
    'Draft JSON-LD to validate and refine:',
    payload.existingJsonLd,
    '',
    'Return clean production-ready llms.txt, robots.txt (explicitly allowing OAI-SearchBot, PerplexityBot, Claude-SearchBot while separating optional GPTBot/ClaudeBot training controls), valid JSON-LD string, and a 3-bullet prioritized implementation summary.',
  ].join('\n');

  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'You are a technical web standards engineer for AI Traffic Gravity. Output only factual, valid llms.txt Markdown, valid robots.txt directives, and strict valid Schema.org JSON-LD. Never hallucinate prices, reviews, or fake URLs. Never change or invent a numeric Gravity Score.',
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              llmsTxt: { type: 'string' },
              robotsTxt: { type: 'string' },
              jsonLd: { type: 'string' },
              summary: { type: 'string' },
            },
            required: ['llmsTxt', 'robotsTxt', 'jsonLd', 'summary'],
          },
        },
      }),
      FIX_GENERATION_TIMEOUT_MS
    );

    const validated = parseAndValidateFixesResponse(interaction.output_text ?? '');
    if (!validated.ok) {
      return noStoreJson({ error: validated.error }, 502);
    }

    return noStoreJson(
      {
        ...validated.data,
        model: GEMINI_MODEL,
      },
      200
    );
  } catch (err) {
    if (err instanceof TimeoutError) {
      return noStoreJson(
        {
          error: `Fix generation timed out after ${Math.round(FIX_GENERATION_TIMEOUT_MS / 1000)}s. Please try again.`,
        },
        504
      );
    }
    const message =
      err instanceof Error ? err.message : 'Unable to generate enriched GEO artifacts.';
    return noStoreJson({ error: message }, 502);
  }
}
