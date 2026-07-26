# Toolcase Build

The implementation loop (docs/PROCESS.md): law-in-prompt, gates green
continuously — never a final cleanup pass.

1. **Load the law.** Read AGENTS.md (and `docs/philosophy.md` if present)
   before writing code; place new files by the layer/segment rules
   (the Toolcase Slice workflow scaffolds a new slice correct by construction).

2. **Implement the approved spec** ($ARGUMENTS, else the most recently
   approved one) slice by slice: failing test first for pure-core logic
   (`lib/`), then minimal code; bind the acceptance skeleton's scenarios as
   their behavior lands. Stable strings come from the spec's contract-string
   constants — exported once, referenced everywhere.

   Select the next routine tranche from current evidence: highest-risk clear
   security issue first, then the smallest behavior-preserving refactor that
   advances the approved objective. Do not return routine tranche selection to
   the user as an approval menu.

3. **Bind the capability surface.** Keep the feature spec's
   `*.capability.json` evidence current as behavior lands. For interactive
   agent/workflow/mutation controls it binds the control marker, approved intent, authorized
   entrypoint and authority seam, effect (or visibly labelled dev-only tool),
   and acceptance scenario must resolve to real files. Presentational UI uses
   negative-scope evidence. A `frontend: none` spec and a scoped UI change are
   a contradiction — stop rather than inventing a frontend. The sidecar mode
   must match the spec's exact `Frontend: <mode>` declaration.

4. **Keep the gates green as you go**: after each coherent step run
   `node "<toolcase plugin root>/tools/run-checks.mjs" --gates` and the repo's
   inner-loop tests (unit + acceptance; read package.json scripts). Fix a red
   gate the moment it appears — the cause is one edit old. Never weaken a
   check to pass it; config/policy edits (ledger lines, allow-lists, tier
   moves) are called out explicitly, not slipped in. Run the feature's
   capability-surface evidence:
   `node "<toolcase plugin root>/tools/process/capability-surface.mjs"
   <evidence.capability.json> --ref <comparison-ref>`.

   A clear, reproducible security finding inside scope is a must-fix item:
   add regression evidence, remediate it autonomously, and rerun the affected
   gates/tests. Escalate only when remediation requires new product policy,
   external authority, destructive impact, unresolved behavior change, or
   unavailable safety evidence/resources.

5. **Stop on contradiction.** If the spec and reality conflict (a scenario
   unimplementable as written, a contract string collision), stop and ask —
   never silently reinterpret an approved spec.

6. **Close the loop**: full inner-loop suite green, gates green, then continue
   directly to Toolcase Review (the level is computed there, not guessed).
   Under exceptions-only notifications, do not emit a standalone build-complete
   or review-approval request.
