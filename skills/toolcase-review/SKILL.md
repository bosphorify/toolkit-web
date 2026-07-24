---
name: toolcase-review
description: Compute the Toolcase review level required by a git diff, gather graph/check/diff evidence, run the corresponding architecture and adversarial battery, report findings, and write a hash-bound review receipt. Use when the user asks to review, audit, or approve a change in a Toolcase-managed repository.
---

# Toolcase Review

1. Read `../toolcase-runtime.md` completely.
2. Read `../../workflows/review.md` completely.
3. Resolve the runtime placeholders and follow the canonical review
   workflow exactly.
4. Do not write a receipt for L0. For L1/L2, bind the receipt to the current
   recomputed diff and never pass unresolved must-fix findings silently.
