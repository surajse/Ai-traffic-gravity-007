# `@aitrafficgravity/cli`

MIT-licensed CLI command runner for **AI Traffic Gravity** (`aitrafficgravity.com`), exposing deterministic Gravity Audits, verified AI crawler lookups, and `robots.txt` policy generation.

> **Note:** This package manifest is prepared locally for future npm publishing; it is not yet published to the public npm registry.

## Commands (`runCli(argv, io)`)

```text
gravity --help
gravity bots [--purpose search|training|user_fetch|mixed]
gravity bot <slug>
gravity robots <visibility|protect_training|monetize_402>
gravity audit <url> [--json]
```

`gravity audit <url>` delegates directly to `handleMcpRequest()` in `packages/mcp-server`, enforcing full SSRF URL and DNS validation and returning the deterministic `0–100` Gravity Score.

## Verification

```bash
npx --yes tsx --test packages/cli/cli.test.ts
```

## License

MIT — see [`./LICENSE`](./LICENSE).
