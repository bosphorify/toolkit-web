# Toolcase Review

Review the current diff at the level it REQUIRES (docs/PROCESS.md). The
level is computed, never guessed; the battery's content stays creative —
determinism picks when and how hard to look, never what you find. Evidence
first, opinion second.

1. **Compute the level**:
   `node "<toolcase plugin root>/tools/process/review-level.mjs" <comparison-ref>`
   → `{ level, reasons[], diffHash }`. If **L0** (docs/comments only), skip the
   architecture/adversarial battery and receipt, but still validate scope
   purity, capability evidence, and every outcome ledger. Outcome evidence is
   mandatory including L0; review weight never waives it. When those validations
   pass, continue to the safe-local close step.

2. Gather evidence:
   - `node "<toolcase plugin root>/tools/fsd-graph.mjs" --changed <comparison-ref>`
     (blast radius)
   - `node "<toolcase plugin root>/tools/run-checks.mjs" --all` (gates + audits)
   - For every changed `*.capability.json`, and every sidecar governing a
     changed UI file by declared source root,
     `node "<toolcase plugin root>/tools/process/capability-surface.mjs"
     <evidence.capability.json> --ref <comparison-ref>`.
     The JSON result is diff- and evidence-hash-bound review evidence. A changed
     UI file with no governing sidecar, or with multiple governing sidecars, is
     a must-fix finding.
   - `git diff <comparison-ref>` (default `HEAD`) for the actual changes.
   - For every changed `*.outcomes.json`, and every ledger governing a changed
     feature, run
     `node "<toolcase plugin root>/tools/process/outcome-ledger.mjs"
     <task.outcomes.json>`.
     Confirm the revision/hash-bound static plane, accepted behavior baseline
     or decision record, explicit capability/provider topology, non-idle
     immediate queue, sequential admissions/handoffs, and independent QA
     target-state admission.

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
   - **Capability surface**: identify every new user-invokable control that
     claims to start an agent, workflow, domain command, or mutation. It must
     appear in capability-surface evidence with intent, authorized entrypoint
     and authority, observable effect or visible dev-only label, and acceptance
     binding. Changed presentational UI may be negative-scoped. A scoped UI
     change under `frontend: none`, an omitted invokable control, or a failing
     capability-surface validator is a must-fix finding.
   - **Safe-local autonomy**: verify the diff remains inside the scoped request,
     behavior changes are spec-bound, and no external/destructive boundary was
     crossed. Routine tranche choice, review approval, and local commit are not
     escalation points.
   - **Evidence state**: compare every assertion with the validator's highest
     evidenced state. Connection/provider success cannot prove audio
     input/output; a write cannot prove persistence without authenticated
     readback; a local commit cannot prove deployment; review cannot prove live
     behavior.
   - **Observatory projection**: graph nodes/edges come only from the canonical
     hash-bound graph. A verified preview requires its portable fixture
     manifest, Target Preview Host, and verification evidence. Inferred,
     hypothetical, failed, blocked, and unproved states remain visible.
     An external blocker is terminal `Blocked` for its outcome and names the
     exact next authority; it is never reported as continuing work.

4. **L1 targeted adversarial pass**: behavioral equivalence with the spec
   (does the code do exactly what was approved — no more); stale references
   outside typecheck's reach (strings, paths, docs, env var names, test
   selectors); speculative controls that render but never reach the declared
   domain flow; and what the gates can't see (logic inversions, boundary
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

   A clear security finding is always must-fix and cannot be declined into a
   passing review. Remediate it with regression evidence and recompute review,
   unless the fix crosses an explicit safe-local escalation boundary.

7. **Write the receipt** (the flywheel rule is law — every finding becomes a
   docs/CHECKS.md row or a documented decline here):
   `node "<toolcase plugin root>/tools/process/receipt.mjs" write
   --level <computed> --verdict <pass|fail> [--finding "…"]…
   [--decline "…"]… <comparison-ref>`
   Verdict is `pass` only when every must-fix finding is fixed (re-run the
   level computation after fixes — the hash changed). Declines are for
   non-blocking consider findings only; a must-fix, security finding, or
   unresolved behavior change cannot be declined into a pass.

8. **Close safe-local delivery.** When the required receipt verifies (or L0
   requires none), no must-fix finding remains, and `git status --short` plus
   diff evidence contain only approved-scope changes, create the scoped local
   commit automatically for a scope-authorized delivery. Stage only the exact
   reviewed paths, recheck status/diff scope, then commit. Do not request review
   or commit approval and do not send a standalone completion notification.
   A local commit is never deployment/live evidence. Emit terminal completion
   only when every requested outcome reaches its target and independent QA
   admission passes. A
   request explicitly limited to review remains review-only and does not
   authorize a commit. Stop before push, deploy, release, merge,
   production/shared migration, credentials, spend, security configuration,
   destructive action, unresolved behavior change, or a safety/resource limit.
