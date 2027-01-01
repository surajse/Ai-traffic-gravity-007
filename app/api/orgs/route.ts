import { NextRequest, NextResponse } from 'next/server';
import {
  listCallerOrganizations,
  loadSupabaseDomainConfig,
} from '@/lib/domain-provisioning';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const result = await listCallerOrganizations(
    req.headers.get('authorization'),
    loadSupabaseDomainConfig()
  );
  return NextResponse.json(result.body, {
    status: result.statusCode,
    headers: { 'Cache-Control': 'no-store' },
  });
}
