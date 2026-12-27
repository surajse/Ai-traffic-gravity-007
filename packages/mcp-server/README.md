# `@aitrafficgravity/mcp-server`

MIT-licensed JSON-RPC 2.0 **Model Context Protocol (MCP)** tool handler for **AI Traffic Gravity** (`aitrafficgravity.com`).

> **Note:** This package manifest is prepared locally for future npm publishing; it is not yet published to the public npm registry.

## Supported Methods & Tools

- `initialize` — returns MCP protocol metadata (`MCP_PROTOCOL_VERSION = '2025-06-18'`).
- `tools/list` — exposes `MCP_TOOLS` descriptors.
- `tools/call` — dispatches:
  - `audit_site_gravity` — runs the deterministic `0–100` Gravity Audit (accepts supplied HTML/robots/llms snapshots or performs SSRF-protected live fetches after DNS validation).
  - `lookup_ai_bot` — queries all 16 verified crawlers by slug, name, operator, or User-Agent token.
  - `generate_robots_policy` — renders `robots.txt` policies for `visibility`, `protect_training`, or `monetize_402`.

## MCP Client (`stdio`) Setup

Run the line-delimited JSON-RPC 2.0 server over `stdin`/`stdout` (Claude Desktop, Cursor, Windsurf):

```json
{
  "mcpServers": {
    "ai-traffic-gravity": {
      "command": "npx",
      "args": ["--yes", "tsx", "packages/mcp-server/stdio.ts"]
    }
  }
}
```

Malformed JSON lines return a `-32700` parse error without terminating the session.

## Security

Every outbound fetch validates the URL scheme (`http`/`https`), blocks loopback, RFC1918 private ranges, link-local metadata endpoints, and IPv6 ULA addresses, and re-validates DNS on redirects.

## Verification

```bash
npx --yes tsx --test packages/mcp-server/mcp-server.test.ts
```

## License

MIT — see [`./LICENSE`](./LICENSE).
