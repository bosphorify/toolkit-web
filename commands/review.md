---
description: Architecture review of the current diff against the FSD law, using the graph and checks as evidence
argument-hint: "[gitref to diff against, default HEAD]"
---

Review the current diff architecturally — structure, not style. Evidence
first, opinion second.

1. Gather evidence:
   - `node "${CLAUDE_PLUGIN_ROOT}/tools/fsd-graph.mjs" --changed $ARGUMENTS`
     (blast radius)
   - `node "${CLAUDE_PLUGIN_ROOT}/tools/run-checks.mjs" --all` (gates + audits)
   - `git diff $ARGUMENTS` (default HEAD) for the actual changes.

2. Review against the law (AGENTS.md) and the why (docs/philosophy.md):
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
   - **Trust boundaries**: anything crossing auth/quota/signing gets the
     adversarial eye — parse-don't-cast at the boundary, uniform misses,
     detail-free errors.

3. Report findings ordered by blast radius (evidence from step 1), each with
   file:line, the rule it bends, and a concrete fix. Separate "must fix"
   (gate-relevant) from "consider" (audit-tier / judgment). No praise
   padding; if the diff is clean, say exactly that.
