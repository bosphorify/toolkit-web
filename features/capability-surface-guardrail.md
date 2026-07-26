# Capability-surface evidence guardrail

Status: **APPROVED BY AUTONOMOUS DELIVERY PROTOCOL — 2026-07-26**

Frontend: none

The behavior being bought is:

> A new user-invokable control that claims to start an agent, workflow, domain
> command, or mutation cannot pass Toolcase review as a visual promise alone.
> The change must bind the control to declared user intent, an authorized
> entrypoint, an observable effect (or an explicitly labelled dev-only tool),
> and an acceptance scenario.

The guardrail is general-purpose. It does not know React, Presser, button
components, or product vocabulary. Stack adapters identify UI files by
extension, and exact source markers bind evidence without heuristic parsing.

## Scope

This contract owns:

- machine-readable capability-surface review evidence;
- positive bindings for user-invokable agent/workflow/mutation controls;
- negative-scope evidence for presentational UI;
- rejection of UI changes inside a feature that declares `frontend: "none"`;
- exact source/spec marker validation;
- diff-bound review output.

This contract does not:

- ban presentational UI;
- infer whether arbitrary UI copy is a product capability;
- execute a control or prove runtime authorization dynamically;
- replace acceptance tests;
- prescribe a frontend framework;
- alter Pilot, Observatory, or any consuming application.

## Evidence document

Every new feature spec supplies a repository-owned `*.capability.json` sidecar.
This keeps `frontend: "none"` enforceable when a later change introduces UI:

```text
CapabilitySurfaceEvidence
  contract              = "toolcase.capability-surface/v1"
  spec                  = repo-relative approved feature-spec path
  frontend              = "none" | "presentational" | "interactive"
  scope.sourceRoots[]   = repo-relative source directories owned by the spec
  uiExtensions[]?       = stack UI extensions; defaults to
                          .tsx, .jsx, .vue, .svelte, .html
  controls[]            = positive capability bindings
  negativeScopes[]      = explicitly non-invoking presentational bindings

CapabilityBinding
  id                    = stable unique id
  surface.file          = changed UI source file
  surface.marker        = exact marker placed on the invokable control
  intent.file?          = defaults to evidence.spec
  intent.marker         = exact approved-intent text or stable scenario marker
  entrypoint.file       = authorized API/domain-command source file
  entrypoint.marker     = exact exported entrypoint or command marker
  entrypoint.authority.file
  entrypoint.authority.marker
  outcome               = EffectOutcome | DevOnlyOutcome
  acceptance.file?      = defaults to evidence.spec
  acceptance.scenario   = exact scenario title or stable scenario marker

EffectOutcome
  kind                  = "effect"
  file                  = source/test file containing observable/persisted result
  marker                = exact effect marker

DevOnlyOutcome
  kind                  = "dev-only"
  label                 = explicit user-visible dev-only label
  file?                 = defaults to surface.file
  marker?               = defaults to label

NegativeScope
  file                  = changed UI source file
  marker                = exact presentational element/region marker
  reason                = why it is not an agent/workflow/mutation invocation
```

Paths MUST be repository-relative, MUST remain inside the repository, and MUST
not contain `..`.

Markers are exact substrings, not regular expressions. A stack may use
`data-toolcase-capability="run-agent"`, a command id, an exported symbol, a
template annotation, or another stable source representation.

The approved spec MUST contain the exact line `Frontend: <mode>` matching the
sidecar's `frontend` value.

## Frontend modes

### `none`

- `controls` and `negativeScopes` MUST be empty.
- Any changed file with a configured UI extension under `scope.sourceRoots`
  fails review.
- UI outside the declared source roots is not attributed to this spec.

### `presentational`

- `controls` MUST be empty.
- Every changed UI file under `scope.sourceRoots` MUST be covered by at least
  one `negativeScopes` entry.
- Each negative-scope marker and non-empty reason MUST validate.

### `interactive`

- At least one positive control MUST be declared.
- Every changed UI file under `scope.sourceRoots` MUST be covered by a control
  surface or negative scope.
- Every control MUST bind all four evidence classes.
- A file may contain both a positive control and explicitly negative-scoped
  presentational regions.

The tool validates declared evidence. The reviewer remains responsible for
identifying any user-invokable control omitted from the evidence document; the
review workflow makes that comparison mandatory. Every changed UI file must
resolve to a governing sidecar by source root; an absent or ambiguous owner
fails review.

## Positive evidence rules

For every control:

1. **User intent** — `intent.marker` MUST exist in the approved spec.
2. **Authorized entrypoint** — the entrypoint marker and its separate authority
   marker MUST both exist and MUST NOT alias the same source marker. A visual
   handler alone is not an entrypoint.
3. **Resulting effect** — an `effect` marker MUST identify persisted or
   observable result behavior; alternatively, `dev-only` MUST provide a label
   visible in the declared source.
4. **Acceptance** — the exact scenario marker MUST exist in the acceptance
   spec/skeleton.

Intent and acceptance MAY share a scenario marker. Surface, entrypoint,
authority, and effect references MUST use distinct marker identities, though
they MAY live in the same file. Missing or stale references fail.

## Diff binding and review evidence

The validator receives a comparison ref and includes:

- the current diff hash;
- the evidence-document hash;
- changed UI files inside the declared scope;
- validated control ids;
- validated negative-scope markers;
- findings and verdict.

Review evidence becomes stale when either the diff or evidence changes.

## Stable diagnostic strings

| Symbol | Stable string |
| --- | --- |
| `CAPABILITY_EVIDENCE_INVALID` | `Capability surface evidence is invalid.` |
| `CAPABILITY_FRONTEND_FORBIDDEN` | `Capability surface blocked: the approved spec declares no frontend.` |
| `CAPABILITY_UI_UNBOUND` | `Capability surface blocked: changed UI file {file} has no positive or negative binding.` |
| `CAPABILITY_REFERENCE_MISSING` | `Capability surface blocked: {kind} reference {file} does not contain marker {marker}.` |
| `CAPABILITY_DEV_LABEL_MISSING` | `Capability surface blocked: dev-only control {id} does not expose label {label}.` |

## Deterministic acceptance scenarios

| Scenario | Given | When | Then |
| --- | --- | --- | --- |
| Accept complete capability evidence | an interactive control binds intent, authority, entrypoint, effect, and acceptance | validation runs | verdict is `pass` |
| Reject a visual promise | an interactive control has UI evidence but no entrypoint/effect binding | validation runs | verdict is `fail` |
| Reject missing authority | an entrypoint exists without its authority marker | validation runs | verdict is `fail` |
| Reject aliased authority | authority points to the same marker as the entrypoint | validation runs | verdict is `fail` |
| Accept a dev-only tool | a control has an explicit dev-only outcome and visible label | validation runs | verdict is `pass` |
| Reject an implicit dev tool | a dev-only outcome label is absent from source | validation runs | verdict is `fail` |
| Accept presentational UI | changed UI is covered by a marker and negative-scope reason | validation runs | verdict is `pass` |
| Reject unbound UI | changed scoped UI has neither positive nor negative evidence | validation runs | verdict is `fail` |
| Reject frontend for a no-frontend spec | scoped UI changes while `frontend` is `none` | validation runs | verdict is `fail` |
| Ignore removed frontend | a UI file is deleted while `frontend` is `none` | validation runs | the deletion is not treated as a new surface |
| Bind frontend declaration | the sidecar mode is absent from the approved spec | validation runs | verdict is `fail` |
| Ignore unrelated UI | UI changes outside the declared source roots | validation runs | they do not affect this evidence verdict |
| Stay stack-aware | a configured non-React UI extension changes | validation runs | the same rules apply |
| Reject path escape | an evidence path is absolute or contains `..` | validation runs | verdict is `fail` |
| Reject symlink escape | an evidence path resolves outside the repository | CLI validation runs | exit is nonzero before evidence is read |
| Bind review provenance | a valid document and diff are reviewed | validation runs | output contains diff and evidence hashes |

## Binding review invariants

- Validation performs no target-code execution.
- Evidence markers are matched literally.
- A missing evidence file never becomes an inferred pass.
- Malformed evidence produces findings rather than an exception.
- The tool emits no source contents in its result.
- The workflow must treat validator failures as review must-fix findings.

## Delivery boundary

This change implements only the Toolcase evidence contract, validator, workflow
integration, and focused tests. Consuming-app adoption remains separate work.
