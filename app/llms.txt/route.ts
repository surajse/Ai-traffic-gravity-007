import { NextResponse } from 'next/server';

export function GET() {
  const baseUrl = process.env.APP_URL?.startsWith('http')
    ? process.env.APP_URL
    : 'https://aitrafficgravity.com';

  const body = [
    '# AI Traffic Gravity',
    '',
    '> Open-source AI traffic control plane for verified crawler telemetry, deterministic GEO auditing, edge routing, and HTTP 402 bot monetization.',
    '',
    '## Core Surfaces',
    `- [Public Gravity Scanner](${baseUrl}/): Instant deterministic 0–100 AI crawler readiness audit.`,
    `- [Control Plane Overview](${baseUrl}/dashboard): AI crawler volume, human AI referrals, and action queue.`,
    `- [Live AI Traffic](${baseUrl}/traffic): Filterable bot and referral stream with verification metadata.`,
    `- [Gravity Auditor](${baseUrl}/audit): 10-check technical audit with llms.txt, robots.txt, and JSON-LD generation.`,
    `- [Edge Policies](${baseUrl}/policies): Per-bot routing presets including HTTP 402 Pay-Per-Crawl.`,
    `- [Verified AI Bot Directory](${baseUrl}/bots): Reference directory of 16 major AI crawler User-Agents and verification docs.`,
    `- [Documentation](${baseUrl}/docs): SDK installation, edge architecture, and API contracts.`,
    '',
    '## Licensing',
    '- Client SDKs, CLI, GEO Auditor, and MCP Server: MIT License',
    '- Core Control Plane & Edge Worker: AGPL-3.0 + Commercial License',
    '',
  ].join('\n');

  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
