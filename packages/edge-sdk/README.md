# `@aitrafficgravity/edge`

MIT-licensed, fail-open edge telemetry SDK and zero-cookie AI referral beacon for **AI Traffic Gravity** (`aitrafficgravity.com`).

> **Note:** This package manifest is prepared locally for future npm publishing; it is not yet published to the public npm registry.

## Key Guarantees

- **Fail-open:** Enforces a strict `<= 1500ms` abort timeout (`DEFAULT_INGEST_TIMEOUT_MS = 1200`) and swallows network/callback errors so customer requests never slow down or break.
- **Zero PII / Zero cookies:** Ignores `Cookie`, `Authorization`, and client IP headers; strips URLs to pathname and referrers to origin.
- **Bounded memory:** Caps pending buffers at `MAX_SDK_BATCH_SIZE = 100` events and flushes via `ctx.waitUntil()`.
- **Deterministic policy lookup:** Resolves `allow`, `markdown`, `rate_limit`, `charge_402`, or `block` via `resolveBotAction()`.

## Exports (`./index.ts`)

- `createGravityEdgeTracker(config)` — returns `{ trackRequest, flush, getPendingCount }`.
- `resolveBotAction(userAgent, policy)` — deterministic bot routing resolver.
- `buildReferralBeaconScript(options)` — generates a cookie-less, storage-free, eval-free inline beacon snippet with script-tag escaping.
- Constants: `DEFAULT_INGEST_TIMEOUT_MS`, `MAX_INGEST_TIMEOUT_MS`, `MAX_SDK_BATCH_SIZE`.

## Verification

```bash
npx --yes tsx --test packages/edge-sdk/edge-sdk.test.ts
```

## License

MIT — see [`./LICENSE`](./LICENSE).
