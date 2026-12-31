import net from 'node:net';
import { isBlockedHostname } from './ssrf-guard';

export const DEFAULT_PUBLIC_ORIGIN = 'https://aitrafficgravity.com';

export type ShareDomainResult =
  | { ok: true; domain: string; url: string }
  | { ok: false; error: string };

const DNS_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const TLD_REGEX = /^[a-z]{2,63}$/;

export function parseShareDomain(rawParam: string): ShareDomainResult {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawParam);
  } catch {
    return { ok: false, error: 'Malformed domain parameter.' };
  }

  const trimmed = decoded.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please provide a public domain name.' };
  }

  if (/[\u0000-\u001f\u007f\s'"<>\\`]/.test(trimmed)) {
    return { ok: false, error: 'Domain contains invalid characters.' };
  }

  if (trimmed.includes('@')) {
    return { ok: false, error: 'Domains with embedded credentials are not permitted.' };
  }

  // Strip optional http(s):// scheme and any trailing path/query/hash
  let candidate = trimmed;
  if (/^https?:\/\//i.test(candidate)) {
    candidate = candidate.replace(/^https?:\/\//i, '');
  } else if (/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
    return { ok: false, error: 'Only public http/https domains are supported.' };
  }

  candidate = candidate.split(/[/?#]/, 1)[0] ?? '';

  // Reject explicit port suffixes (e.g. example.com:8080) unless IPv6 literal caught below
  if (candidate.startsWith('[') && candidate.endsWith(']')) {
    return { ok: false, error: 'Private, loopback, or IP-literal targets are blocked for safety.' };
  }
  if (candidate.includes(':')) {
    if (net.isIPv6(candidate.replace(/^\[|\]$/g, ''))) {
      return { ok: false, error: 'Private, loopback, or IP-literal targets are blocked for safety.' };
    }
    return { ok: false, error: 'Custom ports are not permitted on shareable domain audits.' };
  }

  const clean = candidate.toLowerCase().replace(/\.+$/, '');
  if (!clean || clean.length > 253) {
    return { ok: false, error: 'Please provide a valid public domain name.' };
  }

  if (net.isIP(clean) !== 0) {
    return { ok: false, error: 'Private, loopback, or IP-literal targets are blocked for safety.' };
  }

  if (isBlockedHostname(clean)) {
    return { ok: false, error: 'Private, loopback, or internal hostnames are blocked for safety.' };
  }

  const labels = clean.split('.');
  if (labels.length < 2) {
    return { ok: false, error: 'Please enter a full public domain (for example, example.com).' };
  }

  for (const label of labels) {
    if (!DNS_LABEL_REGEX.test(label)) {
      return { ok: false, error: 'Domain contains invalid DNS label characters.' };
    }
  }

  const tld = labels[labels.length - 1] ?? '';
  if (!TLD_REGEX.test(tld)) {
    return { ok: false, error: 'Domain must end with a valid top-level domain.' };
  }

  return {
    ok: true,
    domain: clean,
    url: `https://${clean}/`,
  };
}

export function escapeMarkdownAlt(text: string): string {
  return text
    .replace(/[\r\n]+/g, ' ')
    .replace(/([\\[\]`])/g, '\\$1')
    .trim();
}

export function buildShareAuditUrl(
  domain: string,
  origin: string = DEFAULT_PUBLIC_ORIGIN
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/audit/${encodeURIComponent(domain)}`;
}

export function buildBadgeImagePath(domain: string, score?: number): string {
  const base = `/api/badge/${encodeURIComponent(domain)}`;
  if (typeof score === 'number' && Number.isFinite(score)) {
    const clamped = Math.max(0, Math.min(100, Math.round(score)));
    return `${base}?score=${clamped}`;
  }
  return base;
}

export function buildBadgeMarkdown(
  domain: string,
  score?: number,
  origin: string = DEFAULT_PUBLIC_ORIGIN
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const badgePath = buildBadgeImagePath(domain, score);
  const reportUrl = buildShareAuditUrl(domain, cleanOrigin);
  const label =
    typeof score === 'number' && Number.isFinite(score)
      ? `AI Gravity Score for ${domain}: ${Math.max(0, Math.min(100, Math.round(score)))}/100`
      : `AI Gravity Score for ${domain}`;
  return `[![${escapeMarkdownAlt(label)}](${cleanOrigin}${badgePath})](${reportUrl})`;
}

export function buildEdgeSdkSnippet(domain: string): string {
  const safeDomain = domain.replace(/['"\\`\r\n]/g, '');
  return `import { createGravityEdgeTracker } from '@aitrafficgravity/edge';

const tracker = createGravityEdgeTracker({
  domain: '${safeDomain}',
  ingestKey: process.env.GRAVITY_INGEST_KEY ?? '',
});

// Zero-cookie, fail-open (<5ms) async tracking via waitUntil()
export default {
  async fetch(request: Request, _env: unknown, ctx: { waitUntil(p: Promise<unknown>): void }) {
    tracker.trackRequest(request, { waitUntil: (p) => ctx.waitUntil(p) });
    return new Response('ok');
  },
};`;
}
