---
description: Turn intent into a feature spec, acceptance skeleton, and contract strings — before any implementation
argument-hint: "[what the user wants to build, in their words]"
---

The specifier move (docs/PROCESS.md): spec first, unconditionally — the size
of the change decides how small the spec is, never whether one exists. This
is done **inline with the human**: draft, show, revise, and get explicit
approval before `/toolcase:build` starts.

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
   - Adversarial cases for any trust boundary the feature touches (a slice in
     `process.trustSlices` means the QA-procedure section is not optional).

3. **Write the acceptance skeleton**: the scenario list wired into the repo's
   acceptance harness as pending/unbound entries (marked so the runner skips
   them until bound), so build starts with a failing-by-omission contract,
   not a blank page.

4. **Ask for approval.** Present the spec and skeleton; do not start
   `/toolcase:build` (or dispatch any implementation) before the human
   explicitly approves. On approval, commit the spec by explicit path.
