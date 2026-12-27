# AI Traffic Gravity — Agent Rules

- Be empirical: run typecheck, lint, and tests and inspect real output before claiming success.
- Return `PASS`, `FAIL`, or `BLOCKED` with evidence. Missing keys or fixtures are `BLOCKED`, never `PASS`.
- Never write band-aid patches or silence errors (`@ts-ignore`, `eslint-disable`, `any`). Fix root causes cleanly.
- Preserve `gemini-helium` verbatim for semantic Gemini tasks; keep Gravity Score 100% deterministic.
- All Dodo webhooks, D1 rollups, SSRF checks, and RLS rules must have automated regression tests.
