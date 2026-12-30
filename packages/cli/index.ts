#!/usr/bin/env node
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { AI_BOT_REGISTRY, buildRobotsSnippet } from '../../lib/bot-registry';
import type { BotPurpose, GravityAuditResult, PolicyPresetId } from '../../lib/types';
import { buildRobotsPolicyDocument, handleMcpRequest } from '../mcp-server/index';

export interface CliIo {
  stdout?: (line: string) => void;
  stderr?: (line: string) => void;
  fetchImpl?: typeof fetch;
  dnsLookup?: (hostname: string) => Promise<Array<{ address: string }>>;
}

const VALID_PURPOSES = new Set<BotPurpose>(['search', 'training', 'user_fetch', 'mixed']);
const VALID_PRESETS = new Set<PolicyPresetId>(['visibility', 'protect_training', 'monetize_402']);

const HELP_TEXT = [
  'AI Traffic Gravity CLI (MIT)',
  '',
  'Usage:',
  '  gravity --help',
  '  gravity bots [--purpose search|training|user_fetch|mixed]',
  '  gravity bot <slug>',
  '  gravity robots <visibility|protect_training|monetize_402>',
  '  gravity audit <url> [--json]',
].join('\n');

function formatAuditSummary(audit: GravityAuditResult): string {
  const lines = [
    `AI Traffic Gravity Audit — ${audit.hostname}`,
    `URL: ${audit.url}`,
    `Score: ${audit.score}/100 (Grade ${audit.grade}) | TTFB: ${audit.ttfbMs} ms | SSR Words: ${audit.wordCount}`,
    '',
  ];
  for (const check of audit.checks) {
    lines.push(`[${check.status.padEnd(7)}] ${check.score}/${check.weight}  ${check.title}`);
  }
  return lines.join('\n');
}

export async function runCli(argv: string[], io: CliIo = {}): Promise<number> {
  const stdout = io.stdout ?? ((line: string) => console.log(line));
  const stderr = io.stderr ?? ((line: string) => console.error(line));

  if (argv.length === 0 || argv.includes('--help') || argv.includes('-h')) {
    stdout(HELP_TEXT);
    return 0;
  }

  const [command, ...rest] = argv;

  if (command === 'bots') {
    let purposeFilter: BotPurpose | null = null;
    const purposeIdx = rest.indexOf('--purpose');
    if (purposeIdx !== -1) {
      const value = rest[purposeIdx + 1];
      if (!value || !VALID_PURPOSES.has(value as BotPurpose)) {
        stderr('Invalid --purpose value. Expected: search, training, user_fetch, or mixed.');
        return 1;
      }
      purposeFilter = value as BotPurpose;
    }

    const list = purposeFilter
      ? AI_BOT_REGISTRY.filter((bot) => bot.purpose === purposeFilter)
      : AI_BOT_REGISTRY;

    stdout(
      list
        .map((bot) => `${bot.slug.padEnd(20)} ${bot.operator.padEnd(14)} ${bot.purpose.padEnd(12)} ${bot.name}`)
        .join('\n')
    );
    return 0;
  }

  if (command === 'bot') {
    const slug = rest[0]?.trim().toLowerCase();
    if (!slug) {
      stderr('Usage: gravity bot <slug>');
      return 1;
    }
    const bot = AI_BOT_REGISTRY.find((entry) => entry.slug === slug);
    if (!bot) {
      stderr(`Unknown AI bot slug: ${slug}`);
      return 1;
    }

    stdout(
      [
        `${bot.name} (${bot.operator})`,
        `Engine: ${bot.engine} | Purpose: ${bot.purpose}`,
        `Verification: ${bot.verificationMethod}`,
        `Sample UA: ${bot.sampleUserAgent}`,
        `Docs: ${bot.officialDocsUrl}`,
        '',
        '# Allow',
        buildRobotsSnippet(bot, true),
        '',
        '# Block',
        buildRobotsSnippet(bot, false),
      ].join('\n')
    );
    return 0;
  }

  if (command === 'robots') {
    const preset = rest[0]?.trim();
    if (!preset || !VALID_PRESETS.has(preset as PolicyPresetId)) {
      stderr('Usage: gravity robots <visibility|protect_training|monetize_402>');
      return 1;
    }
    stdout(buildRobotsPolicyDocument(preset as PolicyPresetId));
    return 0;
  }

  if (command === 'audit') {
    const jsonOutput = rest.includes('--json');
    const url = rest.find((arg) => !arg.startsWith('--'));
    if (!url) {
      stderr('Usage: gravity audit <url> [--json]');
      return 1;
    }

    const response = await handleMcpRequest(
      {
        jsonrpc: '2.0',
        id: 'cli-audit',
        method: 'tools/call',
        params: {
          name: 'audit_site_gravity',
          arguments: { url },
        },
      },
      {
        fetchImpl: io.fetchImpl,
        dnsLookup: io.dnsLookup,
      }
    );

    if (response.error) {
      stderr(response.error.message);
      return 1;
    }

    const audit = response.result?.structuredContent as GravityAuditResult | undefined;
    if (!audit) {
      stderr('Audit returned no structured result.');
      return 1;
    }

    stdout(jsonOutput ? JSON.stringify(audit, null, 2) : formatAuditSummary(audit));
    return 0;
  }

  stderr(`Unknown command: ${command}\nRun "gravity --help" for usage.`);
  return 1;
}

function isDirectCliExecution(entryArg: string | undefined): boolean {
  if (!entryArg) return false;
  try {
    return pathToFileURL(realpathSync(entryArg)).href === import.meta.url;
  } catch {
    return pathToFileURL(entryArg).href === import.meta.url;
  }
}

if (isDirectCliExecution(process.argv[1])) {
  runCli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : 'Unexpected CLI error.';
      console.error(message);
      process.exitCode = 1;
    });
}

