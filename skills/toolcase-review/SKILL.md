---
name: toolcase-review
description: Compute the Toolcase review level required by a git diff, gather evidence, run the adversarial battery, remediate clear security findings, write a hash-bound receipt, and create a clean scoped local commit automatically.
---

# Toolcase Review

1. Read `../toolcase-runtime.md` completely.
2. Read `../../workflows/review.md` completely.
3. Resolve the runtime placeholders and follow the canonical review
   workflow exactly.
4. Do not write a receipt for L0. For L1/L2, bind the receipt to the current
   recomputed diff and never pass unresolved must-fix findings silently. When
   review is clean and scope-pure, create the local commit without another
   approval request; stop before external/destructive boundaries.
