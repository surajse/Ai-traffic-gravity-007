import dns from 'node:dns/promises';
import net from 'node:net';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { BoundedTtlCache } from '@/lib/bounded-cache';
import { evaluateGravityAudit } from '@/lib/geo-auditor';
import { isBlockedIpAddress, normalizeAuditUrl } from '@/lib/ssrf-guard';
import type { GravityAuditResult } from '@/lib/types';

export const runtime = 'nodejs';

const RequestSchema = z.object({
  url: z.string().min(1).max(2048),
  forceRefresh: z.boolean().optional(),
});

const CACHE_TTL_MS = 15 * 60 * 1000;
const FETCH_TIMEOUT_MS = 6000;
const MAX_HTML_BYTES = 1_500_000;

const MAX_AUDIT_CACHE_ENTRIES = 200;

const auditCache = new BoundedTtlCache<GravityAuditResult>(MAX_AUDIT_CACHE_ENTRIES, CACHE_TTL_MS);

function noStoreJson(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

async function assertPublicDnsResolution(hostname: string): Promise<void> {
  const cleanHost = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIP(cleanHost) !== 0) {
    if (isBlockedIpAddress(cleanHost)) {
      throw new Error('Target IP address is blocked.');
    }
    return;
  }

  let records: Array<{ address: string }>;
  try {
    records = await dns.lookup(cleanHost, { all: true, verbatim: true });
  } catch {
    throw new Error(`Could not resolve DNS for ${cleanHost}.`);
  }

  if (records.length === 0) {
    throw new Error(`No DNS records found for ${cleanHost}.`);
  }

  for (const record of records) {
    if (isBlockedIpAddress(record.address)) {
      throw new Error('Resolved destination points to a private or reserved network address.');
    }
  }
}

async function safeFetchText(
  url: string,
  maxBytes = MAX_HTML_BYTES
): Promise<{ text: string; status: number; elapsedMs: number } | null> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; AITrafficGravityAuditor/1.0; +https://aitrafficgravity.com)',
        Accept: 'text/html,text/plain,application/xml;q=0.9,*/*;q=0.8',
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (location) {
        const nextUrl = normalizeAuditUrl(new URL(location, url).href);
        await assertPublicDnsResolution(nextUrl.hostname);
        const follow = await fetch(nextUrl.href, {
          method: 'GET',
          redirect: 'error',
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; AITrafficGravityAuditor/1.0; +https://aitrafficgravity.com)',
            Accept: 'text/html,text/plain,application/xml;q=0.9,*/*;q=0.8',
          },
        });
        const buf = await follow.arrayBuffer();
        const sliced = buf.byteLength > maxBytes ? buf.slice(0, maxBytes) : buf;
        return {
          text: new TextDecoder('utf-8').decode(sliced),
          status: follow.status,
          elapsedMs: Date.now() - started,
        };
      }
    }

    const buf = await res.arrayBuffer();
    const sliced = buf.byteLength > maxBytes ? buf.slice(0, maxBytes) : buf;
    return {
      text: new TextDecoder('utf-8').decode(sliced),
      status: res.status,
      elapsedMs: Date.now() - started,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: NextRequest) {
  let parsedBody: z.infer<typeof RequestSchema>;
  try {
    const json = await req.json();
    const checked = RequestSchema.safeParse(json);
    if (!checked.success) {
      return noStoreJson(
        { error: 'Please provide a valid URL to scan.' },
        400
      );
    }
    parsedBody = checked.data;
  } catch {
    return noStoreJson({ error: 'Invalid JSON request body.' }, 400);
  }

  let targetUrl: URL;
  try {
    targetUrl = normalizeAuditUrl(parsedBody.url);
    await assertPublicDnsResolution(targetUrl.hostname);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid URL.';
    return noStoreJson({ error: message }, 400);
  }

  const cacheKey = targetUrl.href;
  const cached = auditCache.get(cacheKey);
  if (!parsedBody.forceRefresh && cached) {
    return noStoreJson({ ...cached, cached: true }, 200);
  }

  const origin = targetUrl.origin;

  const [htmlRes, robotsRes, llmsRes, sitemapRes] = await Promise.all([
    safeFetchText(targetUrl.href, MAX_HTML_BYTES),
    safeFetchText(`${origin}/robots.txt`, 200_000),
    safeFetchText(`${origin}/llms.txt`, 200_000),
    safeFetchText(`${origin}/sitemap.xml`, 200_000),
  ]);

  if (!htmlRes) {
    return noStoreJson(
      {
        error: `Unable to reach ${targetUrl.hostname} from the scanner environment (timeout or outbound network restricted). You can still inspect the pre-loaded sample audit in Console.`,
        blocked: true,
      },
      502
    );
  }

  const sitemapValid =
    Boolean(sitemapRes && sitemapRes.status >= 200 && sitemapRes.status < 300 && sitemapRes.text.includes('<loc'));
  const sitemapFresh = Boolean(sitemapValid && sitemapRes?.text.includes('<lastmod'));

  const result = evaluateGravityAudit({
    url: targetUrl.href,
    hostname: targetUrl.hostname,
    html: htmlRes.text,
    robotsTxt: robotsRes && robotsRes.status >= 200 && robotsRes.status < 300 ? robotsRes.text : null,
    llmsTxt: llmsRes && llmsRes.status >= 200 && llmsRes.status < 300 ? llmsRes.text : null,
    hasSitemap: sitemapValid,
    sitemapFresh,
    ttfbMs: htmlRes.elapsedMs,
    httpStatus: htmlRes.status,
  });

  auditCache.set(cacheKey, result);

  return noStoreJson({ ...result, cached: false }, 200);
}
