import { NextRequest, NextResponse } from 'next/server';
import {
  DomainIdSchema,
  OrgIdSchema,
  UpdateDomainPolicyRequestSchema,
  authorizeDomainRequest,
  deleteDomainWithKvRevocation,
  extractBearerToken,
  loadSupabaseDomainConfig,
  updateDomainPolicyPreset,
} from '@/lib/domain-provisioning';

export const runtime = 'nodejs';

function noStoreJson(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const config = loadSupabaseDomainConfig();
  if (!config) {
    return noStoreJson(
      {
        error:
          'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not configured. Domain deletion is blocked until configured in Settings > Secrets.',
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

  const orgIdParam = req.nextUrl.searchParams.get('orgId') ?? '';
  const parsedOrgId = OrgIdSchema.safeParse(orgIdParam);
  if (!parsedOrgId.success) {
    return noStoreJson({ error: 'Missing or invalid orgId query UUID.' }, 400);
  }

  const auth = await authorizeDomainRequest(authHeader, parsedOrgId.data, 'write', config);
  if (!auth.ok) {
    return noStoreJson(
      auth.statusCode === 503
        ? { error: auth.error, blocked: true }
        : { error: auth.error },
      auth.statusCode
    );
  }

  const result = await deleteDomainWithKvRevocation(
    parsedDomainId.data,
    parsedOrgId.data,
    config
  );
  return noStoreJson(result.body, result.statusCode);
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const config = loadSupabaseDomainConfig();
  if (!config) {
    return noStoreJson(
      {
        error:
          'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not configured. Policy updates are blocked until configured in Settings > Secrets.',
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

  const parsedBody = UpdateDomainPolicyRequestSchema.safeParse(rawJson);
  if (!parsedBody.success) {
    const firstIssue = parsedBody.error.issues[0]?.message;
    return noStoreJson(
      {
        error: firstIssue
          ? `Invalid policy update payload: ${firstIssue}`
          : 'Invalid orgId UUID, policyPreset (expected visibility, protect_training, or monetize_402), or botOverrides.',
      },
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

  const result = await updateDomainPolicyPreset(
    parsedDomainId.data,
    parsedBody.data.orgId,
    parsedBody.data.policyPreset,
    config,
    fetch,
    parsedBody.data.botOverrides
  );
  return noStoreJson(result.body, result.statusCode);
}
