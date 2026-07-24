---
name: toolcase-ship
description: Verify a Toolcase review receipt against the exact current diff, rerun gates and project tests, then merge with --no-ff only when every ship condition passes. Use when the user explicitly asks to ship or merge a reviewed Toolcase change; never use it merely to review or prepare a merge.
---

# Toolcase Ship

1. Read `../toolcase-runtime.md` completely.
2. Read `../../workflows/ship.md` completely.
3. Resolve the runtime placeholders and follow the canonical ship
   workflow exactly.
4. Treat merge as an explicit destructive/external-state boundary. Verify
   the target and authorization, never bypass a missing/stale/failed receipt,
   and report the merge hash only after success.
