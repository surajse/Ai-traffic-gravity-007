---
name: verify
description: Runs full empirical verification (typecheck, lint, tests, and browser check) and returns PASS, FAIL, or BLOCKED.
---
# /verify — Empirical Verification Gate

1. Execute real typecheck, lint, and unit/integration test commands.
2. For UI changes, verify in the browser at `1440px` and `390px`.
3. Report Verdict (`PASS` | `FAIL` | `BLOCKED`), exact evidence, and any untested or missing env items.
