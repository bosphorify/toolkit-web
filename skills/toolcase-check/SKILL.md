---
name: toolcase-check
description: Run Toolcase's configured structural gates and optional audits, fix gate failures without weakening policy, rerun to green, and report any enforcement-policy changes. Use when the user asks to check, lint, audit, validate, or fix an FSD repository with Toolcase, including --gates, --audits, or --all.
---

# Toolcase Check

1. Read `../toolcase-runtime.md` completely.
2. Read `../../workflows/check.md` completely.
3. Resolve the runtime placeholders and follow the canonical check
   workflow exactly.
4. Call out tier, allow-list, ledger, and socket edits as policy changes.
   Autonomously remediate clear in-scope security findings; do not turn routine
   audit-fix selection into another approval round.
