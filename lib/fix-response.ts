import { z } from 'zod';

export class TimeoutError extends Error {
  readonly timeoutMs: number;

  constructor(timeoutMs: number, message?: string) {
    super(message ?? `Operation timed out after ${timeoutMs} ms.`);
    this.name = 'TimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

export const GeneratedFixesResponseSchema = z.object({
  llmsTxt: z.string().trim().min(1).max(20000),
  robotsTxt: z.string().trim().min(1).max(20000),
  jsonLd: z.string().trim().min(2).max(20000),
  summary: z.string().trim().min(1).max(6000),
});

export type GeneratedFixesResponse = z.infer<typeof GeneratedFixesResponseSchema>;

export type ParseFixesResult =
  | { ok: true; data: GeneratedFixesResponse }
  | { ok: false; error: string };

const SCRIPT_TAG_PATTERN = /<\/?\s*script\b/i;

export function parseAndValidateFixesResponse(rawText: string): ParseFixesResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, error: 'The model returned an empty response.' };
  }

  let rawParsed: unknown;
  try {
    rawParsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: 'The model returned malformed JSON.' };
  }

  const checked = GeneratedFixesResponseSchema.safeParse(rawParsed);
  if (!checked.success) {
    return { ok: false, error: 'The model response did not match the expected schema.' };
  }

  if (SCRIPT_TAG_PATTERN.test(checked.data.jsonLd)) {
    return { ok: false, error: 'Generated JSON-LD contained disallowed script tags.' };
  }

  let jsonLdParsed: unknown;
  try {
    jsonLdParsed = JSON.parse(checked.data.jsonLd);
  } catch {
    return { ok: false, error: 'Generated JSON-LD was not valid JSON.' };
  }

  if (!jsonLdParsed || typeof jsonLdParsed !== 'object') {
    return { ok: false, error: 'Generated JSON-LD must be a JSON object or array.' };
  }

  return { ok: true, data: checked.data };
}

export async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new TimeoutError(timeoutMs));
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}
