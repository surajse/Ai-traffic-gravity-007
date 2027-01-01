import { NextRequest, NextResponse } from 'next/server';
import {
  TelemetryRangeSchema,
  loadCloudflareD1Config,
  queryDomainTelemetry,
} from '@/lib/d1-telemetry';
import {
  DomainIdSchema,
  OrgIdSchema,
  authorizeDomainRequest,
  extractBearerToken,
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
  const supabaseConfig = loadSupabaseDomainConfig();
  const d1Config = loadCloudflareD1Config();

  if (!supabaseConfig || !d1Config) {
    return noStoreJson(
      {
        error:
          'SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID, and CLOUDFLARE_API_TOKEN must be configured for live telemetry.',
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
  const domainIdParam = req.nextUrl.searchParams.get('domainId') ?? '';
  const rangeParam = req.nextUrl.searchParams.get('range') ?? '24h';

  const parsedOrgId = OrgIdSchema.safeParse(orgIdParam);
  const parsedDomainId = DomainIdSchema.safeParse(domainIdParam);
  const parsedRange = TelemetryRangeSchema.safeParse(rangeParam);

  if (!parsedOrgId.success || !parsedDomainId.success || !parsedRange.success) {
    return noStoreJson(
      {
        error:
          'Invalid query parameters (expected orgId UUID, domainId UUID, and range 24h|7d|30d).',
      },
      400
    );
  }

  const auth = await authorizeDomainRequest(authHeader, parsedOrgId.data, 'read', supabaseConfig);
  if (!auth.ok) {
    return noStoreJson(
      auth.statusCode === 503
        ? { error: auth.error, blocked: true }
        : { error: auth.error },
      auth.statusCode
    );
  }

  const result = await queryDomainTelemetry(
    {
      domainId: parsedDomainId.data,
      orgId: parsedOrgId.data,
      range: parsedRange.data,
    },
    supabaseConfig,
    d1Config
  );

  return noStoreJson(result.body, result.statusCode);
}
