import { NextResponse } from 'next/server';
import { buildDocsMarkdown } from '@/lib/geo-dogfood';

export function GET() {
  const body = buildDocsMarkdown();

  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
