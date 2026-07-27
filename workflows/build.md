# Toolcase Build

The implementation loop (docs/PROCESS.md): law-in-prompt, gates green
continuously — never a final cleanup pass.

1. **Load the law.** Read AGENTS.md (and `docs/philosophy.md` if present)
   before writing code; place new files by the layer/segment rules
   (the Toolcase Slice workflow scaffolds a new slice correct by construction).

2. **Load the control-plane artifacts.** Refuse a behavior-preserving migration
   without a revision/hash-bound static plane, accepted behavior map, and either
   resolved versioned decisions or explicit no-ambiguity evidence. Load the
   outcome ledger, capability matrix, Gherkin, and manual UI/outcome QA
   procedure before editing.

3. **Implement the accepted spec** ($ARGUMENTS, else the most recently
   accepted one) slice by slice: failing test first for pure-core logic
   (`lib/`), then minimal code; bind the acceptance skeleton's scenarios as
   their behavior lands. Stable strings come from the spec's contract-string
   constants — exported once, referenced everywhere.

   Keep the durable prioritized queue current. The immediate dispatcher selects
   the highest-priority eligible item whose dependencies are done. Do not leave
   the task idle while eligible scoped work exists and do not return routine
   tranche selection to the user as an approval menu.
   Select the next routine tranche from evidence without a user-selection round.

4. **Run the six logical admissions sequentially and resource-consciously.**
   Default to one active role in one worktree:
   Archaeologist/Specifier → Coder → Cleaner → Architect → Hardener → QA.
   Each transition writes a durable source-tagged handoff covering every
   requested outcome.
   - Coder: implementation, unit tests, acceptance tests.
   - Cleaner: coverage, CRAP, DRY, and explicit behavior preservation.
   - Architect: FSD/boundary review and property tests.
   - Hardener: language mutation and acceptance/Gherkin mutation.
   - QA: independent automation of the manual procedure through the public
     UI/CLI only, verifying final observable state.
   QA defects return through the scoped coder-to-hardener fix loop; QA does not
   broaden behavior. Do not launch uncontrolled parallel heavyweight runners.

5. **Bind the capability surface.** Keep the feature spec's
   `*.capability.json` evidence current as behavior lands. For interactive
   agent/workflow/mutation controls it binds the control marker, approved intent, authorized
   entrypoint and authority seam, effect (or visibly labelled dev-only tool),
   and acceptance scenario must resolve to real files. Presentational UI uses
   negative-scope evidence. A `frontend: none` spec and a scoped UI change are
   a contradiction — stop rather than inventing a frontend. The sidecar mode
   must match the spec's exact `Frontend: <mode>` declaration.

6. **Keep the gates and ledger green as you go**: after each coherent step run
   `node "<toolcase plugin root>/tools/run-checks.mjs" --gates` and the repo's
   inner-loop tests (unit + acceptance; read package.json scripts). Fix a red
   gate the moment it appears — the cause is one edit old. Never weaken a
   check to pass it; config/policy edits (ledger lines, allow-lists, tier
   moves) are called out explicitly, not slipped in. Run the feature's
   capability-surface evidence:
   `node "<toolcase plugin root>/tools/process/capability-surface.mjs"
   <evidence.capability.json> --ref <comparison-ref>`.
   Also run
   `node "<toolcase plugin root>/tools/process/outcome-ledger.mjs"
   <task.outcomes.json>`. Update evidence records only from actual
   source-tagged observations. A connection, compile, provider response, or
   local commit never advances runtime, deployment, or live state by inference.
   An external or material decision boundary sets terminal `Blocked` for the
   affected outcome with the exact next authority; it never says “continues.”

   A clear, reproducible security finding inside scope is a must-fix item:
   add regression evidence, remediate it autonomously, and rerun the affected
   gates/tests. Escalate only when remediation requires new product policy,
   external authority, destructive impact, unresolved behavior change, or
   unavailable safety evidence/resources.

7. **Stop on contradiction.** If the spec and reality conflict (a scenario
   unimplementable as written, a contract string collision), stop and ask —
   never silently reinterpret an approved spec.

8. **Close the loop**: full inner-loop suite, admissions, gates, and ledger
   validation green, then continue
   directly to Toolcase Review (the level is computed there, not guessed).
   Build/review/local commit is not outcome completion. Under exceptions-only
   notifications, emit no routine progress or completion claim.
