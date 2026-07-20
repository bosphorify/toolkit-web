---
description: Compute the required review level, run that battery (architecture + adversarial), and write the receipt
argument-hint: "[gitref to diff against, default HEAD]"
---

Review the current diff at the level it REQUIRES (docs/PROCESS.md). The
level is computed, never guessed; the battery's content stays creative —
determinism picks when and how hard to look, never what you find. Evidence
first, opinion second.

1. **Compute the level**:
   `node "${CLAUDE_PLUGIN_ROOT}/tools/process/review-level.mjs" $ARGUMENTS`
   → `{ level, reasons[], diffHash }`. If **L0** (docs/comments only), say
   so and stop — no review, no receipt needed.

2. Gather evidence:
   - `node "${CLAUDE_PLUGIN_ROOT}/tools/fsd-graph.mjs" --changed $ARGUMENTS`
     (blast radius)
   - `node "${CLAUDE_PLUGIN_ROOT}/tools/run-checks.mjs" --all` (gates + audits)
   - `git diff $ARGUMENTS` (default HEAD) for the actual changes.

3. **Architecture pass** (every level ≥ L1) — structure against the law
   (AGENTS.md) and the why (docs/philosophy.md):
   - **Placement**: does each new file sit in the right layer/segment? Logic
     in `lib/`, state in `model/` (`*-store.ts` framework-free), IO in
     `server/` adapters, pure views in `*-view.tsx`, glue in wrappers.
   - **Direction**: any new cross-slice edge — is it down? If lateral/up, was
     the pay-down ladder (merge → extract down → compose higher → @x)
     genuinely exhausted before a ledger line was added?
   - **Contract**: do barrel changes shrink or grow the public surface, and
     is the growth deliberate (contract-snapshot diff should appear in the
     same commit)?
   - **Seams**: does new external IO arrive behind a fake/live pair? Do new
     env reads land in a declared module? Are stable error strings exported
     once and referenced, never retyped?

4. **L1 targeted adversarial pass**: behavioral equivalence with the spec
   (does the code do exactly what was approved — no more); stale references
   outside typecheck's reach (strings, paths, docs, env var names, test
   selectors); and what the gates can't see (logic inversions, boundary
   conditions, missed error paths).

5. **L2 full battery** (in addition): multi-lens adversarial review — the
   attacker (forge the reference, race the check, leak the existence), the
   maintainer (will this surface be misused?), the spec-lawyer — plus the
   quality ladder: a mutation audit on any security/money module born or
   rewritten in this diff (keep the killer tests), and CRAP/DRY sweeps over
   the changed set.

6. Report findings ordered by blast radius, each with file:line, the rule it
   bends, and a concrete fix. Separate "must fix" (gate-relevant) from
   "consider" (audit-tier / judgment). No praise padding; if the diff is
   clean, say exactly that.

7. **Write the receipt** (the flywheel rule is law — every finding becomes a
   docs/CHECKS.md row or a documented decline here):
   `node "${CLAUDE_PLUGIN_ROOT}/tools/process/receipt.mjs" write
   --level <computed> --verdict <pass|fail> [--finding "…"]…
   [--decline "…"]… $ARGUMENTS`
   Verdict is `pass` only when every must-fix finding is fixed (re-run the
   level computation after fixes — the hash changed) or documented as a
   decline with its why.
