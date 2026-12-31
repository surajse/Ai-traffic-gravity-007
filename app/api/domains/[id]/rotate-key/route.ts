import { NextRequest, NextResponse } from 'next/server';
import {
  DomainIdSchema,
  RotateDomainKeyRequestSchema,
  authorizeDomainRequest,
  extractBearerToken,
  loadSupabaseDomainConfig,
  rotateDomainIngestKey,
} from '@/lib/domain-provisioning';

export const runtime = 'nodejs';

function noStoreJson(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const config = loadSupabaseDomainConfig();
  if (!config) {
    return noStoreJson(
      {
        error:
          'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not configured. Key rotation is blocked until configured in Settings > Secrets.',
        blocked: true,
      },
      503
    );
  }

  const authHeader = req.headers.get('authorization');
  if (!extractBearerToken(authHeader)) {
    return noStoreJson({ error: 'Missing or invalid Authorization Bearer token.' }, 401);
  }

  const { id } = await context.params;
  const parsedDomainId = DomainIdSchema.safeParse(id);
  if (!parsedDomainId.success) {
    return noStoreJson({ error: 'Missing or invalid domain UUID path parameter.' }, 400);
  }

  let rawJson: unknown;
  try {
    rawJson = await req.json();
  } catch {
    return noStoreJson({ error: 'Malformed JSON body.' }, 400);
  }

  const parsedBody = RotateDomainKeyRequestSchema.safeParse(rawJson);
  if (!parsedBody.success) {
    return noStoreJson({ error: 'Missing or invalid orgId UUID.' }, 400);
  }

  const auth = await authorizeDomainRequest(authHeader, parsedBody.data.orgId, 'write', config);
  if (!auth.ok) {
    return noStoreJson(
      auth.statusCode === 503
        ? { error: auth.error, blocked: true }
        : { error: auth.error },
      auth.statusCode
    );
  }

  const result = await rotateDomainIngestKey(parsedDomainId.data, parsedBody.data.orgId, config);
  return noStoreJson(result.body, result.statusCode);
}
