import { NextResponse } from 'next/server';
import { buildControlPlaneHealth } from '@/lib/health-check';

export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json(buildControlPlaneHealth(), {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
