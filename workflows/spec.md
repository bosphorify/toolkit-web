# Toolcase Spec

The specifier move (docs/PROCESS.md): spec first, unconditionally — the size
of the change decides how small the spec is, never whether one exists. This
is done **inline with the human**: draft, show, revise, and get explicit
approval before the Toolcase Build workflow starts.

1. **Clarify intent.** Restate $ARGUMENTS as the observable behavior being
   bought. Ask about anything genuinely ambiguous (one round, concrete
   options); never guess a contract.

2. **Write the feature spec** in the repo's spec home (existing `features/`
   convention if present, else propose one):
   - Deterministic acceptance scenarios (Gherkin where the repo uses it;
     example tables for values that vary, columns pruned where every row is
     identical). Behavior not observable end-to-end (an internal contract, a
     security invariant) goes as a binding comment block, unit-tested.
   - **Contract strings**: every stable user-visible string the scenarios
     assert (error messages, empty states, labels) declared once in the spec
     — these become exported constants in code, referenced never retyped.
   - **Capability surface**: declare the exact line `Frontend: <mode>` where
     mode is `none`, `presentational`, or `interactive`, plus the feature's
     source roots. Every new feature spec gets a sibling `*.capability.json`
     evidence draft; this remains present even for `none`, so later UI drift is
     detectable. An interactive agent/workflow/mutation control binds its exact
     source marker to approved intent, an
     authorized entrypoint and authority marker, an observable effect (or
     visible `dev-only` label), and an acceptance scenario. Presentational UI
     gets explicit negative-scope entries. `frontend: none` means the approved
     change contains no UI file under those roots.
   - Adversarial cases for any trust boundary the feature touches (a slice in
     `process.trustSlices` means the QA-procedure section is not optional).

3. **Write the acceptance skeleton**: the scenario list wired into the repo's
   acceptance harness as pending/unbound entries (marked so the runner skips
   them until bound), so build starts with a failing-by-omission contract,
   not a blank page. Include the capability-surface sidecar in the presented
   spec artifacts for every new feature.

4. **Ask for approval.** Present the spec and skeleton; do not start
   the Toolcase Build workflow (or dispatch any implementation) before the human
   explicitly approves. On approval, commit the spec by explicit path.
