import { NextRequest, NextResponse } from 'next/server';

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ domain: string }> }
) {
  const { domain } = await context.params;
  const rawScore = Number.parseInt(req.nextUrl.searchParams.get('score') ?? '84', 10);
  const score = Number.isNaN(rawScore) ? 84 : Math.max(0, Math.min(100, rawScore));
  const safeDomain = escapeXml(domain.slice(0, 48));

  const accent = score >= 80 ? '#059669' : score >= 55 ? '#D97706' : '#DC2626';
  const softBg = score >= 80 ? '#ECFDF5' : score >= 55 ? '#FFFBEB' : '#FEF2F2';
  const label = `AI Gravity · ${safeDomain}`;
  const value = `${score}/100`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="276" height="28" role="img" aria-label="${label}: ${value}">
  <rect x="0.5" y="0.5" width="275" height="27" rx="6" fill="#FFFFFF" stroke="#E5E7EB"/>
  <rect x="205" y="1" width="70" height="26" rx="5" fill="${softBg}"/>
  <text x="12" y="18" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="11.5" font-weight="500" fill="#0F172A">${label}</text>
  <text x="240" y="18" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, monospace" font-size="11.5" font-weight="600" fill="${accent}">${value}</text>
</svg>`;

  return new NextResponse(svg, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
