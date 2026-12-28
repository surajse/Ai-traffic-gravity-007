import { NextRequest, NextResponse } from 'next/server';
import { renderBadgeSvg } from '@/lib/badge-svg';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ domain: string }> }
) {
  const { domain } = await context.params;
  const rawScore = req.nextUrl.searchParams.get('score');
  const svg = renderBadgeSvg(domain, rawScore);

  return new NextResponse(svg, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
