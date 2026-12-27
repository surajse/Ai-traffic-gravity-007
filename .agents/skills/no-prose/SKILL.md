---
name: no-prose
description: Audits AGENTS.md and rules, deleting redundant prose and encoding recurring rules into lint/type/test checks.
---
# /no-prose — Rule & Instruction Audit

1. Inspect `AGENTS.md`, `.agents/skills/*`, and record byte sizes before edits.
2. Delete rules that restate code/types; convert mechanically enforceable rules into ESLint, TypeScript, or automated tests.
3. Report before/after byte sizes and newly added deterministic checks.
