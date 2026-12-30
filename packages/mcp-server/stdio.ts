#!/usr/bin/env node
import { realpathSync } from 'node:fs';
import readline from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { handleMcpRequest, type JsonRpcResponse, type McpHandlerOptions } from './index';

function writeJsonLine(output: Writable, payload: JsonRpcResponse): void {
  output.write(`${JSON.stringify(payload)}\n`);
}

export async function runMcpStdio(
  input: Readable = process.stdin,
  output: Writable = process.stdout,
  options: McpHandlerOptions = {}
): Promise<void> {
  const rl = readline.createInterface({
    input,
    crlfDelay: Infinity,
  });

  try {
    for await (const rawLine of rl) {
      const line = rawLine.trim();
      if (line.length === 0) {
        continue;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(line);
      } catch {
        writeJsonLine(output, {
          jsonrpc: '2.0',
          id: null,
          error: {
            code: -32700,
            message: 'Parse error: invalid JSON.',
          },
        });
        continue;
      }

      const response = await handleMcpRequest(parsed, options);
      writeJsonLine(output, response);
    }
  } finally {
    rl.close();
  }
}

function isDirectStdioExecution(entryArg: string | undefined): boolean {
  if (!entryArg) return false;
  try {
    return pathToFileURL(realpathSync(entryArg)).href === import.meta.url;
  } catch {
    return pathToFileURL(entryArg).href === import.meta.url;
  }
}

if (isDirectStdioExecution(process.argv[1])) {
  runMcpStdio().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Unexpected MCP stdio error.';
    console.error(message);
    process.exitCode = 1;
  });
}
