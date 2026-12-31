import { NextRequest, NextResponse } from 'next/server';
import {
  CreateDomainRequestSchema,
  OrgIdSchema,
  authorizeDomainRequest,
  createDomainRecord,
  extractBearerToken,
  listDomainRecords,
  loadSupabaseDomainConfig,
} from '@/lib/domain-provisioning';

export const runtime = 'nodejs';

function noStoreJson(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function GET(req: NextRequest) {
  const config = loadSupabaseDomainConfig();
  if (!config) {
    return noStoreJson(
      {
        error:
          'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not configured. Domain listing is blocked until configured in Settings > Secrets.',
        blocked: true,
      },
      503
    );
  }

  const authHeader = req.headers.get('authorization');
  if (!extractBearerToken(authHeader)) {
    return noStoreJson({ error: 'Missing or invalid Authorization Bearer token.' }, 401);
  }

  const orgIdParam = req.nextUrl.searchParams.get('orgId') ?? '';
  const parsedOrgId = OrgIdSchema.safeParse(orgIdParam);
  if (!parsedOrgId.success) {
    return noStoreJson({ error: 'Missing or invalid orgId UUID query parameter.' }, 400);
  }

  const auth = await authorizeDomainRequest(authHeader, parsedOrgId.data, 'read', config);
  if (!auth.ok) {
    return noStoreJson(
      auth.statusCode === 503
        ? { error: auth.error, blocked: true }
        : { error: auth.error },
      auth.statusCode
    );
  }

  const result = await listDomainRecords(parsedOrgId.data, config);
  return noStoreJson(result.body, result.statusCode);
}

export async function POST(req: NextRequest) {
  const config = loadSupabaseDomainConfig();
  if (!config) {
    return noStoreJson(
      {
        error:
          'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not configured. Domain provisioning is blocked until configured in Settings > Secrets.',
        blocked: true,
      },
      503
    );
  }

  const authHeader = req.headers.get('authorization');
  if (!extractBearerToken(authHeader)) {
    return noStoreJson({ error: 'Missing or invalid Authorization Bearer token.' }, 401);
  }

  let rawJson: unknown;
  try {
    rawJson = await req.json();
  } catch {
    return noStoreJson({ error: 'Malformed JSON body.' }, 400);
  }

  const parsedBody = CreateDomainRequestSchema.safeParse(rawJson);
  if (!parsedBody.success) {
    return noStoreJson(
      { error: 'Invalid domain registration request (expected orgId UUID and hostname).' },
      400
    );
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

  const result = await createDomainRecord(parsedBody.data, config);
  return noStoreJson(result.body, result.statusCode);
}
