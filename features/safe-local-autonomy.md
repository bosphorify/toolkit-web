# Safe-local autonomy

Status: **APPROVED BY USER REQUEST — 2026-07-26**

Frontend: none

The behavior being bought is:

> Once a user gives Toolcase a concrete local delivery objective, agents carry
> safe, behavior-preserving work through spec, build, review, and a scoped
> local commit without asking the user to approve routine tranches, review, or
> commit. Agents interrupt only when the next action needs authority or a
> material decision the original scope did not provide.

## Scope

This policy owns:

- the default authority of a scoped Toolcase request;
- routine-tranche selection inside that scope;
- treatment of clear security findings;
- notification discipline;
- the escalation boundary;
- the clean-review-to-local-commit transition.

It does not authorize:

- new product behavior or scope inferred by the agent;
- credentials, spend, paid/provider calls, or security configuration;
- production/shared data or schema migrations;
- push, deploy, release, merge, or other shared-state publication;
- destructive or irreversible actions;
- bypassing Toolcase specs, tests, gates, capability-surface evidence, review,
  or receipts.

## Config declaration

Projects declare:

```json
{
  "process": {
    "autonomy": {
      "mode": "safe-local",
      "notifications": "exceptions-only"
    }
  }
}
```

`safe-local` is the Toolcase default. It means an explicit scoped request is
authority for behavior-preserving local edits and a local commit. The stop
boundary is law, not a configurable allow-list.

`exceptions-only` suppresses standalone routine progress, tranche-selection,
approval, review-completion, and commit-completion notifications. Host-required
updates and the final task handoff remain; material blockers and required
decisions are reported immediately.

## Operating rules

1. Derive the smallest deterministic spec consistent with the scoped request.
   Ask only when product behavior or policy has multiple materially different
   valid answers; resolve routine architecture choices from repository law and
   evidence.
2. Build behavior-preservingly within scope. Select the next routine refactor
   or hardening tranche from evidence; do not return it to the user as a menu.
3. Treat a clear, reproducible security finding inside scope as the highest
   priority must-fix item. Add regression evidence, remediate it, and rerun the
   affected checks without waiting for approval.
4. Review at the computed Toolcase level. A clear security finding cannot be
   silently declined or converted into a passing receipt.
5. When review has no unresolved must-fix finding and the diff contains only
   approved-scope changes, create the scoped local commit automatically for a
   scope-authorized delivery. A review-only request remains review-only.
6. Stop before the first action requiring external authority, destructive
   impact, new behavior, unavailable safety evidence, or unsafe resource use.

## Deterministic acceptance scenarios

| Scenario | Given | When | Then |
| --- | --- | --- | --- |
| Continue a scoped delivery | the request is concrete and the next step is local, reversible, behavior-preserving, and in scope | a routine spec/build/review/commit boundary is reached | the agent continues without an approval request |
| Select the next tranche | several evidence-backed refactor or hardening tasks remain inside the approved objective | the current tranche closes cleanly | the agent selects the highest-value safe next tranche |
| Fix a clear security finding | review or validation reproduces a security defect inside scope | a behavior-preserving remediation is known | the agent adds regression evidence, fixes it, and reruns validation |
| Suppress routine notifications | work crosses ordinary progress, review, or local-commit milestones without a blocker | the workflow advances | no standalone notification or approval ping is sent |
| Escalate product policy | two materially different user-visible or policy outcomes remain valid | the agent cannot derive intent from the request or repository law | work stops with the smallest concrete decision |
| Escalate external authority | the next action needs credentials, spend, a paid/provider call, security configuration, production/shared migration, push, deploy, release, or merge | that boundary is reached | the action is not performed and the required authority is reported |
| Escalate destructive impact | the next action is destructive or irreversible | no recoverable equivalent exists | work stops before the action |
| Escalate behavior change | a remediation changes externally observable behavior beyond the approved spec | review detects the change | work stops with the unresolved behavior called out |
| Escalate safety or limits | required evidence is unavailable, unrelated user changes contaminate the scoped diff, or safe resource limits would be exceeded | work cannot continue safely | work stops with the concrete constraint |
| Commit a clean result | computed review passes with no unresolved must-fix finding and the diff is entirely in scope | local delivery closes | one scoped local commit is created automatically |
| Preserve capability evidence | the change adds or alters a user-invokable capability surface | safe-local delivery runs | the capability sidecar and governing review remain mandatory |

## Delivery boundary

This change updates Toolcase process law, default config, generated repository
law, canonical workflows, skill instructions, adoption semantics, and focused
acceptance tests. It adds no provider calls, deployment, or consuming-app code.
