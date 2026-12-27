import dns from 'node:dns/promises';
import net from 'node:net';
import { AI_BOT_REGISTRY, buildRobotsSnippet } from '../../lib/bot-registry';
import { evaluateGravityAudit } from '../../lib/geo-auditor';
import { isBlockedIpAddress, normalizeAuditUrl } from '../../lib/ssrf-guard';
import type { PolicyPresetId } from '../../lib/types';
import { resolveBotAction } from '../edge-sdk/index';

export const MCP_PROTOCOL_VERSION = '2025-06-18';
export const AUDIT_TIMEOUT_MS = 6000;
export const MAX_AUDIT_BYTES = 1_500_000;

export interface McpToolDescriptor {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: Record<string, unknown>;
  error?: JsonRpcError;
}

export interface McpHandlerOptions {
  fetchImpl?: typeof fetch;
  dnsLookup?: (hostname: string) => Promise<Array<{ address: string }>>;
}

export const MCP_TOOLS: McpToolDescriptor[] = [
  {
    name: 'audit_site_gravity',
    description:
      'Run the deterministic 10-point AI Traffic Gravity Audit (0-100 score) on a public website URL or supplied HTML/robots/llms snapshot. Enforces SSRF protection.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Public http or https website URL.' },
        html: { type: 'string', description: 'Optional HTML snapshot to audit deterministically without fetching.' },
        robotsTxt: { type: 'string', description: 'Optional robots.txt text snapshot.' },
        llmsTxt: { type: 'string', description: 'Optional /llms.txt text snapshot.' },
        hasSitemap: { type: 'boolean', description: 'Optional sitemap existence flag.' },
        sitemapFresh: { type: 'boolean', description: 'Optional sitemap freshness flag.' },
        ttfbMs: { type: 'number', description: 'Optional TTFB timing in milliseconds.' },
        httpStatus: { type: 'number', description: 'Optional HTTP status code.' },
      },
      required: ['url'],
    },
  },
  {
    name: 'lookup_ai_bot',
    description:
      'Look up verified AI crawlers in the AI Traffic Gravity registry by bot name, slug, operator, or User-Agent token.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Bot name, slug, operator, or keyword (e.g. ClaudeBot, OpenAI).' },
      },
      required: ['query'],
    },
  },
  {
    name: 'generate_robots_policy',
    description:
      'Generate a complete robots.txt policy for all 16 verified AI crawlers based on a preset: visibility, protect_training, or monetize_402.',
    inputSchema: {
      type: 'object',
      properties: {
        preset: {
          type: 'string',
          enum: ['visibility', 'protect_training', 'monetize_402'],
          description: 'Edge policy preset to render as robots.txt directives.',
        },
      },
      required: ['preset'],
    },
  },
];

const VALID_PRESETS = new Set<PolicyPresetId>([
  'visibility',
  'protect_training',
  'monetize_402',
]);

async function assertPublicDns(
  hostname: string,
  dnsLookup: (host: string) => Promise<Array<{ address: string }>>
): Promise<void> {
  const cleanHost = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIP(cleanHost) !== 0) {
    if (isBlockedIpAddress(cleanHost)) {
      throw new Error('Target IP address is blocked for safety.');
    }
    return;
  }

  let records: Array<{ address: string }>;
  try {
    records = await dnsLookup(cleanHost);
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

export async function safeFetchAuditText(
  url: string,
  fetchImpl: typeof fetch,
  dnsLookup: (host: string) => Promise<Array<{ address: string }>>,
  maxBytes = MAX_AUDIT_BYTES
): Promise<{ text: string; status: number; elapsedMs: number } | null> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AUDIT_TIMEOUT_MS);

  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; AITrafficGravityMCP/1.0; +https://aitrafficgravity.com)',
        Accept: 'text/html,text/plain,application/xml;q=0.9,*/*;q=0.8',
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (location) {
        const nextUrl = normalizeAuditUrl(new URL(location, url).href);
        await assertPublicDns(nextUrl.hostname, dnsLookup);
        const follow = await fetchImpl(nextUrl.href, {
          method: 'GET',
          redirect: 'error',
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; AITrafficGravityMCP/1.0; +https://aitrafficgravity.com)',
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

export function buildRobotsPolicyDocument(preset: PolicyPresetId): string {
  const blocks = AI_BOT_REGISTRY.map((bot) => {
    const action = resolveBotAction(bot.sampleUserAgent, { preset, bots: {} });
    const allow = action === 'allow' || action === 'markdown';
    return `# ${bot.name} (${bot.operator}) -> edge action: ${action}\n${buildRobotsSnippet(bot, allow)}`;
  });

  return [
    `# AI Traffic Gravity — robots.txt policy (preset: ${preset})`,
    '# Generated deterministically from AI_BOT_REGISTRY & resolveBotAction().',
    '',
    ...blocks,
    '',
  ].join('\n');
}

function defaultDnsLookup(host: string): Promise<Array<{ address: string }>> {
  return dns.lookup(host, { all: true, verbatim: true });
}

function errorResponse(id: string | number | null, code: number, message: string): JsonRpcResponse {
  return {
    jsonrpc: '2.0',
    id,
    error: { code, message },
  };
}

function textResult(id: string | number | null, payload: unknown): JsonRpcResponse {
  return {
    jsonrpc: '2.0',
    id,
    result: {
      content: [
        {
          type: 'text',
          text: JSON.stringify(payload, null, 2),
        },
      ],
      structuredContent: payload,
    },
  };
}

export async function handleMcpRequest(
  rawRequest: unknown,
  options: McpHandlerOptions = {}
): Promise<JsonRpcResponse> {
  if (!rawRequest || typeof rawRequest !== 'object') {
    return errorResponse(null, -32600, 'Invalid JSON-RPC request.');
  }

  const req = rawRequest as Partial<JsonRpcRequest>;
  const id =
    typeof req.id === 'string' || typeof req.id === 'number' || req.id === null
      ? req.id
      : null;

  if (req.jsonrpc !== '2.0' || typeof req.method !== 'string') {
    return errorResponse(id, -32600, 'Invalid JSON-RPC 2.0 envelope.');
  }

  if (req.method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: 'ai-traffic-gravity-mcp', version: '0.1.0' },
      },
    };
  }

  if (req.method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: { tools: MCP_TOOLS },
    };
  }

  if (req.method !== 'tools/call') {
    return errorResponse(id, -32601, `Method not found: ${req.method}`);
  }

  const params = req.params;
  if (!params || typeof params !== 'object' || typeof params.name !== 'string') {
    return errorResponse(id, -32602, 'tools/call requires params.name.');
  }

  const toolName = params.name;
  const args =
    params.arguments && typeof params.arguments === 'object'
      ? (params.arguments as Record<string, unknown>)
      : {};

  if (toolName === 'audit_site_gravity') {
    if (typeof args.url !== 'string' || args.url.trim().length === 0) {
      return errorResponse(id, -32602, 'audit_site_gravity requires a non-empty string "url".');
    }

    let parsedUrl: URL;
    try {
      parsedUrl = normalizeAuditUrl(args.url);
    } catch (error) {
      return errorResponse(
        id,
        -32602,
        error instanceof Error ? error.message : 'Blocked or invalid audit URL.'
      );
    }

    if (typeof args.html === 'string') {
      const result = evaluateGravityAudit({
        url: parsedUrl.href,
        hostname: parsedUrl.hostname,
        html: args.html,
        robotsTxt: typeof args.robotsTxt === 'string' ? args.robotsTxt : null,
        llmsTxt: typeof args.llmsTxt === 'string' ? args.llmsTxt : null,
        hasSitemap: args.hasSitemap === true,
        sitemapFresh: args.sitemapFresh === true,
        ttfbMs: typeof args.ttfbMs === 'number' && Number.isFinite(args.ttfbMs) ? args.ttfbMs : 180,
        httpStatus:
          typeof args.httpStatus === 'number' && Number.isInteger(args.httpStatus)
            ? args.httpStatus
            : 200,
      });
      return textResult(id, result);
    }

    const fetchImpl = options.fetchImpl ?? fetch;
    const dnsLookup = options.dnsLookup ?? defaultDnsLookup;

    try {
      await assertPublicDns(parsedUrl.hostname, dnsLookup);
    } catch (error) {
      return errorResponse(
        id,
        -32602,
        error instanceof Error ? error.message : 'Destination blocked by SSRF policy.'
      );
    }

    const origin = parsedUrl.origin;
    const [pageRes, robotsRes, llmsRes, sitemapRes] = await Promise.all([
      safeFetchAuditText(parsedUrl.href, fetchImpl, dnsLookup),
      safeFetchAuditText(`${origin}/robots.txt`, fetchImpl, dnsLookup, 200_000),
      safeFetchAuditText(`${origin}/llms.txt`, fetchImpl, dnsLookup, 200_000),
      safeFetchAuditText(`${origin}/sitemap.xml`, fetchImpl, dnsLookup, 200_000),
    ]);

    if (!pageRes) {
      return errorResponse(id, -32602, `Unable to fetch ${parsedUrl.href}.`);
    }

    const sitemapOk = Boolean(sitemapRes && sitemapRes.status >= 200 && sitemapRes.status < 300);
    const sitemapFresh = Boolean(
      sitemapOk && sitemapRes?.text && /<lastmod>\s*202[5-9]-/i.test(sitemapRes.text)
    );

    const audit = evaluateGravityAudit({
      url: parsedUrl.href,
      hostname: parsedUrl.hostname,
      html: pageRes.text,
      robotsTxt: robotsRes && robotsRes.status >= 200 && robotsRes.status < 300 ? robotsRes.text : null,
      llmsTxt: llmsRes && llmsRes.status >= 200 && llmsRes.status < 300 ? llmsRes.text : null,
      hasSitemap: sitemapOk,
      sitemapFresh,
      ttfbMs: pageRes.elapsedMs,
      httpStatus: pageRes.status,
    });

    return textResult(id, audit);
  }

  if (toolName === 'lookup_ai_bot') {
    if (typeof args.query !== 'string' || args.query.trim().length === 0) {
      return errorResponse(id, -32602, 'lookup_ai_bot requires a non-empty string "query".');
    }
    const q = args.query.trim().toLowerCase();
    const matches = AI_BOT_REGISTRY.filter(
      (bot) =>
        bot.slug.toLowerCase().includes(q) ||
        bot.name.toLowerCase().includes(q) ||
        bot.operator.toLowerCase().includes(q) ||
        bot.userAgentMatch.toLowerCase().includes(q)
    );
    return textResult(id, {
      query: args.query.trim(),
      count: matches.length,
      matches,
    });
  }

  if (toolName === 'generate_robots_policy') {
    const preset = args.preset;
    if (typeof preset !== 'string' || !VALID_PRESETS.has(preset as PolicyPresetId)) {
      return errorResponse(
        id,
        -32602,
        'generate_robots_policy requires preset: "visibility", "protect_training", or "monetize_402".'
      );
    }
    const policyPreset = preset as PolicyPresetId;
    return textResult(id, {
      preset: policyPreset,
      robotsTxt: buildRobotsPolicyDocument(policyPreset),
    });
  }

  return errorResponse(id, -32602, `Unknown tool: ${toolName}`);
}
