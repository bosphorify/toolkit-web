---
description: Verify the review receipt against the current diff, then merge --no-ff — never bypass
argument-hint: "[target branch to merge into, default the repo's main branch]"
---

The ship gate (docs/PROCESS.md): a change merges only with a valid review
receipt for the exact diff being merged. This command **never bypasses** —
no "just this once", no manual override; the remedy for a missing receipt is
a review, not a skip.

1. Determine the target branch (from $ARGUMENTS, else the repo's default
   branch) and the merge base ref to diff against.

2. Compute the required level:
   `node "${CLAUDE_PLUGIN_ROOT}/tools/process/review-level.mjs" <target-ref>`

3. Verify the receipt:
   `node "${CLAUDE_PLUGIN_ROOT}/tools/process/receipt.mjs" verify <target-ref>`
   - **Exit 0** (includes the L0 no-receipt-needed case) → proceed to merge.
   - **Nonzero** → REFUSE to merge and relay the tool's exact remedy:
     - no receipt → run `/toolcase:review`, then ship;
     - stale hash (tree changed since review) → re-run `/toolcase:review`;
     - under-leveled (e.g. reviewed L1, diff computes L2) → re-run
       `/toolcase:review` so the full battery runs;
     - verdict `fail` → address the findings, then re-review.
     Do not edit receipts, do not re-write one at a lower level, do not merge
     "provisionally".

4. On a green verify: final sanity — gates green
   (`node "${CLAUDE_PLUGIN_ROOT}/tools/run-checks.mjs" --gates`) and the
   repo's inner-loop suite — then merge with `--no-ff` (merge commit message
   from a file via `git merge --no-ff <branch> -F <msgfile>`), preserving the
   branch shape in history.

5. Report: level required, receipt verdict, findings/declines counts, and
   the merge hash.
