# Toolcase Control Plane: evidence-first execution

Status: **AUTHORIZED BY USER REQUEST — 2026-07-27**

Frontend: none

The behavior being bought is:

> Toolcase-managed work may claim only the highest outcome state proved by
> declared evidence. A clean diff, successful provider call, open transport,
> local commit, or configured integration is never promoted into runtime,
> deployment, or live capability without the evidence declared for that state.

The control plane is the canonical durable record for discovery, developer
decisions, requested outcomes, capability topology, staged delivery, QA,
evidence, and release authority. Observatory is a read-only projection of that
record plus Toolcase's canonical FSD graph.

A developer who did not author the repository must be able to determine from
Observatory what every important entity, UI, route, slice, and dependency does;
which claims are statically proven, runtime-proven, inferred, or hypothetical;
which spec/decision is authoritative; and which questions remain open.

## Archaeology and remediation basis

No `Sixpack` or `Swanforge` implementation is present in the Toolcase working
tree, reachable history, branches, deleted paths, or the single unreachable
initial commit. Reachable history refers to an external, repo-agnostic
`six-pack`/`swarmforge` pipeline.

Commit `b4f7ba9c81ac133588a97104b0cffe494cd9cd32` retired that pipeline in favor
of computed L0/L1/L2 review and hash-bound receipts. Its stated rationale was
that machine gates absorbed the architect/cleaner stages while hardener/QA
stances moved into the review battery. The history does not state that
comprehensive verification was removed because it was costly or slow.

Commit `3abed0f08be2b3314a95c102bc2e1cf9d3f67ee8` introduced a two-speed testing
doctrine: unit plus acceptance in the inner loop and the full quality ladder
once per batch. Commit `b4f7ba9c81ac133588a97104b0cffe494cd9cd32`
later limited that ladder to computed L2 changes. Those rules control repeated
code-quality work; they do not establish outcome evidence.

The current guardrails leave three gaps:

- capability-surface evidence proves declared source bindings, not that a
  microphone captured, audio played, a mutation persisted, or a readback
  authenticated;
- a review receipt proves that the exact diff received its computed review,
  not that it was deployed or live-verified;
- safe-local autonomy supplies commit authority and suppresses routine updates,
  but has no durable outcome state machine or prioritized work queue.

This contract closes those gaps. Outcome evidence is mandatory at every review
level. No speed, cost, notification, or review-weight setting may waive it.

## Pinned SwarmForge comparison

External archaeology is pinned to Robert C. Martin's
[`unclebob/swarm-forge` six-pack revision
`59803dadb38e0e09d5357d749452036e4a82ae60`](https://github.com/unclebob/swarm-forge/tree/59803dadb38e0e09d5357d749452036e4a82ae60).
That tree contains the six role prompts, constitution/articles, and
`swarmforge.conf`. Its launcher obtains shared orchestration scripts from the
main branch when they are absent; the companion script inspection is therefore
pinned separately to main revision
`9acd54d2239fef7e41ddacd8fd30dfb0e69672fe`.

The six-pack mechanisms and Toolcase decisions are:

| Mechanism | Pinned behavior | Toolcase decision |
| --- | --- | --- |
| Specifier | deterministic Gherkin plus a separate UI-driven end-to-end QA procedure; explicit user approval before coder | **Adapt** the two artifacts; retain Toolcase safe-local authority, so only genuine product ambiguity interrupts |
| Sequential ownership | specifier → coder → cleaner → architect → hardener → QA, each with a role-owned gate | **Adapt** the first role to Archaeologist/Specifier, then preserve logical admissions; one agent may execute them sequentially or safely delegate, but no stage may self-certify a later stage |
| Cleaner | coverage, CRAP ≤ 6, DRY, mutation-site count, behavior preservation | **Adapt** as explicit admission evidence; preserve Toolcase's no-behavior-change rule |
| Architect | boundary/direction review, property testing, architecture checks | **Adopt** and bind to FSD graph/law evidence rather than replacing Toolcase boundaries |
| Hardener | language mutation, soft Gherkin mutation, CRAP, DRY | **Adopt** as hardening admission evidence; do not let efficiency language waive meaningful mutants or manifests |
| QA | translates the specifier procedure into executable automation and drives only the user interface; independently verifies final state | **Adopt**; CLI is a user interface for frontend-free tools, but private project APIs are forbidden |
| Completion | QA notifies the chain after final verification | **Strengthen**: Toolcase completion requires QA admission for every requested outcome and the outcome ledger's target-state evidence |
| Handoffs | validated file messages with sender/recipient, priority, stable task name, commit, timestamps, and generated payload; queued state moves `new` → `in_process` → `completed` | **Adapt** to durable, source-tagged stage handoffs bound to outcome ids and admission evidence |
| Dispatcher | daemon wakes a role; `done_with_current` immediately serves the next prioritized task/batch | **Adopt** as an immediate deterministic dispatcher over the durable queue |
| Worktrees | one configured worktree/session per role | **Reject as the default** because six simultaneous heavyweight worktrees/agents create avoidable resource risk; default to one active role in one worktree, with isolated active-role worktrees only when justified |
| QA fixes | QA may fix bugs directly | **Constrain**: QA reproduces and returns defects through the coder → cleaner → architect → hardener → QA fix loop; it may not broaden scope |
| Deployment authority | not the six-pack's primary boundary | **Retain Toolcase law**: QA completion proves only the declared state; deploy/live states still require explicit authority and evidence |

The pinned six-pack handoff format validates metadata and commit identity, but
it does not carry Toolcase's per-outcome state/evidence lattice. Toolcase keeps
the durable queue/dispatcher idea and adds that missing admission contract.

## Scope

This feature owns:

- brownfield behavior discovery before migration;
- per-feature ambiguity questions and versioned developer decisions;
- a portable `toolcase.outcome-ledger/v1` JSON contract;
- explicit requested outcomes, prohibited behaviors, target state, evidence
  requirements, evidence records, and asserted state;
- the ordered states `Specified`, `Implemented`, `Tested`,
  `Runtime-Verified`, `Deployed`, and `Live-Verified`, plus terminal `Blocked`;
- a pre-build capability matrix for UI input/output, transport, provider,
  tools, mutations, persistence, and cost;
- explicit single-provider, no-provider, or hybrid-provider architecture;
- a durable, prioritized queue with deterministic active-work selection;
- explicit sequential admission stages for archaeologist/specifier, coder, cleaner,
  architect, hardener, and QA;
- durable source-tagged handoffs plus an immediate dispatcher;
- decision-required and terminal user-update envelopes;
- a zero-dependency validator and deterministic false-completion tests;
- Toolcase spec, build, review, runtime, generated-law, and adoption guidance.
- a deterministic read-only Observatory projection contract and information
  architecture.

It does not:

- execute target applications, providers, deployments, migrations, or live
  verification;
- make a connection, compile, provider response, or commit prove a higher
  state;
- replace capability-surface evidence or diff-bound review receipts;
- authorize credentials, spend, production/shared migration, push, deploy,
  release, merge, or destructive work;
- edit or adopt this contract in a consuming repository.
- implement the Observatory UI, a Preview Host, or a target-app adapter.

## Metaphor, stack, and genericity boundary

The “RTS map” is a navigation metaphor: zoom, ownership, dependencies,
blocked work, and visible effects. It is not the storage or execution model.
Concrete mechanisms are immutable static artifacts, versioned behavior/spec/
decision records, a directed dependency graph, a durable queue, validated
role handoffs, outcome evidence receipts, and explicit authority gates.

Toolcase starts opinionated where that buys reliable evidence: the first
deterministic analyzer targets TypeScript repositories shaped or being shaped
toward Toolcase FSD, the first future consumer is Etkinlik Planım, and React
Flow is the proposed Observatory graph renderer. The contracts remain
stack-aware rather than stack-assuming:

- canonical inventory, graph, behavior, decision, outcome, queue, and evidence
  records contain no React component types;
- analyzer adapters may add framework-specific route/UI/public-surface facts
  while preserving the same artifact envelope and proof limits;
- React rendering is one Target Preview Host adapter, never the definition of
  preview capability; and
- Observatory reads canonical contracts and cannot compensate for a missing
  analyzer or preview adapter by inventing data.

Generalize only after a second stack supplies a concrete incompatible case.
An abstraction is accepted when it preserves deterministic identity, proof
limits, and source hashes across both stacks; it is rejected when it weakens
those guarantees merely to look generic.

## Control-plane flow

```text
selected route/slice
  → deterministic static plane for selected Git revision
  → archaeologist/specifier behavior map + confidence/evidence
  → material Q/A decision, or explicit no-ambiguity evidence
  → outcomes + capability/provider/cost matrix
  → Gherkin + manual UI/outcome QA procedure
  → coder → cleaner → architect → hardener
  → independent UI/outcome QA
  → evidence ledger + diff-bound review receipt
  → release gate
```

Completion is per requested outcome. A commit, stage handoff, review receipt,
or release candidate may exist while one or more outcomes remain unproved.

### Deterministic static plane

Every selected Git revision is analyzed by scripts before an LLM interprets it.
The plane contains hash-bound artifacts for:

- repository inventory and classification;
- canonical FSD dependency graph;
- routes and public surfaces;
- server/transport/data boundaries;
- UI surfaces;
- test inventory and scenario bindings; and
- evidence index.

Every artifact names the revision, generator command/version, content hash,
what the analysis proves, and what it does not prove. Static analysis can prove
that a route, import edge, export, UI file, test, or boundary marker exists. It
cannot prove user intent, runtime success, persistence readback, audio
input/output, deployment, or live behavior.

Observatory nodes and edges come only from these artifacts. An
Archaeologist/Specifier may attach behavior candidates to deterministic ids but
may not create replacement graph facts.

### Brownfield discovery

Before a behavior-preserving migration:

1. select one route or FSD slice and its source roots;
2. inspect code, tests, public UI, transport, persistence, authorization, and
   other data boundaries;
3. record each observable behavior candidate with classification
   (`proven`, `inferred`, or `hypothesis`), confidence, authority, and
   source-tagged evidence;
4. identify only material ambiguity—different answers must imply different
   observable behavior, policy, authority, or migration handling;
5. either record explicit no-ambiguity evidence or open a concise developer
   question such as “Does this existing behavior intentionally mean X?”;
6. store each accepted answer as a versioned decision tied to the feature spec.

An open material question blocks only its feature's queue items. The dispatcher
continues another eligible in-scope feature. No migration may assert behavior
preservation until its baseline behavior map exists and every material question
has an accepted decision, or the map carries explicit no-ambiguity evidence.
Untested existing behavior is a hypothesis. It is neither silently preserved
nor redesigned.

### Release gate

The release gate composes, and does not replace:

- accepted discovery baseline/decisions;
- outcome-ledger validation;
- capability-surface evidence;
- Toolcase graph/check evidence;
- computed review and hash-bound receipt;
- external deploy/migration authority; and
- deployment/live evidence when those states are requested.

“Ready for release” and “live verified” are different assertions.

## Contract

Every Toolcase-managed delivery owns a durable `*.outcomes.json` ledger:

```text
OutcomeLedger
  contract             = "toolcase.outcome-ledger/v1"
  task
    id                  = stable non-empty id
    request             = original scoped request
    assertion           = "active" | "complete" | "blocked"
  staticPlane
    revision
      vcs               = "git"
      id                = full immutable commit id
    analysisConfig
      ref               = repository-relative classification config
      source            = "revision" | "working-tree"
      hash              = sha256 exact config content
    artifacts[]
      kind              = "inventory" | "graph" | "routes" |
                          "public-surfaces" | "server-boundaries" |
                          "ui-surfaces" | "tests" | "evidence-index"
      ref               = repository-relative generated artifact
      hash              = sha256 content hash
      generator
        command         = deterministic script command
        revision        = generator/tool revision
      proves[]          = exact static facts supported
      doesNotProve[]    = runtime/intent limits
  features[]
    id                  = stable feature id
    target
      kind              = "route" | "slice"
      id                = route/slice identifier
      sourceRoots[]     = repository-relative roots
    spec
      ref               = versioned spec reference
      version           = positive integer
    behaviorMap
      observations[]
        id              = stable observation id
        behavior        = observable current behavior
        surface         = public UI/CLI surface
        classification  = "proven" | "inferred" | "hypothesis"
        confidence      = "high" | "medium" | "low"
        authority
          kind          = "test" | "spec" | "decision" | "runtime" | "none"
          ref?          = required except for "none"
        evidence[]      = EvidenceSource
        dataBoundaries[]= explicit boundary names
    ambiguity
      status            = "none" | "resolved" | "blocked"
      noAmbiguityEvidence[] = EvidenceSource, required for "none"
      questions[]
        id              = stable question id
        scenario        = concrete user-visible case
        question        = concise material developer decision
        materialReason  = why answers change the outcome/policy
        evidence[]      = sources that caused the ambiguity
        status          = "open" | "answered"
        decisionId?     = required when answered
      decisions[]
        id              = stable decision id
        version         = positive integer
        questionId      = answered question
        answer          = accepted answer
        specRef         = same versioned spec
        source          = EvidenceSource for developer/authority answer
  capabilityMatrix
    uiInput             = CapabilityBinding
    uiOutput            = CapabilityBinding
    transport           = CapabilityBinding
    provider            = CapabilityBinding
    tools               = CapabilityBinding
    mutations           = CapabilityBinding
    persistence         = CapabilityBinding
    cost                = CapabilityBinding
    providerArchitecture
      mode              = "none" | "single" | "explicit-hybrid"
      providers[]       = explicit provider ids
      routes[]          = { capability, provider }
  pipeline
    sequence            = ["archaeologist-specifier", "coder", "cleaner", "architect",
                           "hardener", "QA"]
    currentRole         = one sequence role, or null after completion
    parallelism         = 1
    isolation
      mode              = "single-worktree" | "isolated-active-role"
      rationale         = required for isolated-active-role
    stages[]
      role              = sequence role
      status            = "pending" | "active" | "passed" | "blocked"
      admissionEvidence[]
        kind            = role-owned criterion
        outcomeId       = requested outcome
        requirementId?  = required for QA outcome admission
        source          = EvidenceSource; QA kind is "qa-public-surface"
    handoffs[]
      from              = adjacent sequence role
      to                = adjacent sequence role
      outcomes[]        = all requested outcome ids
      source            = durable handoff reference
  outcomes[]
    id                  = stable non-empty id
    featureId           = owning discovered feature
    request             = requested observable outcome
    prohibitedBehaviors[] = explicit non-empty constraints
    targetState         = highest state required for completion
    assertedState       = highest evidenced state, or "Blocked"
    acceptanceEvidence[]
      id                = stable requirement id
      state             = state proved by this requirement
      description       = observable proof
    evidence[]
      requirementId     = declared requirement id
      result            = "pass" | "fail"
      source            = EvidenceSource
    blocker?            = { reason, nextAuthority, source: EvidenceSource }
  queue
    storage             = durable repository path/reference
    dispatch            = "immediate"
    items[]
      id                = stable work item id
      outcomeId         = owning outcome
      owner             = one pipeline role
      priority          = positive integer; lower runs first
      status            = "eligible" | "active" | "blocked" | "done"
      dependsOn[]       = work item ids
  update?
    kind                = "decision-required" | "terminal"
    source              = EvidenceSource
    outcomes[]          = { id, state, evidence[] }
    decision?           = { question, nextAuthority }
  observatory
    canonicalGraph
      ref               = Toolcase graph artifact
      hash              = immutable graph hash
      revision          = same selected Git revision
    previews[]
      featureId         = owning feature
      status            = "verified" | "unavailable" | "failed" | "blocked"
      manifestRef?      = portable preview-fixture manifest
      hostRef?          = target Preview Host
      evidence[]        = required for "verified"
    comparisons[]
      featureId         = owning feature
      beforeRef         = baseline behavior map
      afterRef          = accepted spec/current evidence
      status            = "unchanged" | "changed-authorized" | "unproved"
      evidence[]        = source-tagged proof/decision
```

`EvidenceSource` is
`{ "kind", "ref", "revision", "hash" }`: a source type, repository-relative
durable receipt/artifact reference, immutable source revision or receipt
identity, and sha256 of the exact referenced content. The public CLI validator
checks every referenced source file and rejects missing, changed, escaping, or
symlink-escaping evidence. A QA target-state admission and the evidence record
it admits both use `kind: "qa-public-surface"`; naming an ordinary unit-test
record as QA proof is invalid.

`CapabilityBinding` is either:

- `{ "mode": "bound", "binding": "explicit contract or seam" }`; or
- `{ "mode": "not-applicable", "reason": "why this dimension is absent" }`.

Every dimension is present before build. There is no implicit default.
Multiple providers require `explicit-hybrid` plus a route for every provider.
`single` names exactly one provider. `none` is valid only when the provider
dimension is not applicable.

The behavior map is evidence, not generated prose detached from sources.
Every observation names a public surface, confidence, at least one evidence
reference, authority, and its data boundaries. Static structure alone normally
supports `inferred`, not `proven`, behavior. `proven` behavior requires test or
runtime authority; a spec or developer decision can be authoritative intent
without proving that the current repo actually behaves that way. Existing
behavior without a test or runtime observation is a `hypothesis` with
`authority.kind: "none"`. `low` or `medium` confidence is not itself a blocker;
material ambiguity is. Questions and decisions are scenario-specific and
scoped to one feature so unrelated queue work remains eligible.

## State and evidence law

1. `Specified` is earned by a structurally valid outcome declaration.
2. Every progressive state through `targetState` declares at least one
   acceptance-evidence requirement at that exact state.
3. A state is earned only when every declared requirement at that state has
   one passing, source-tagged evidence record and every earlier state is earned.
4. Evidence that is missing, failed, duplicated, undeclared, or lacks a source
   never advances state.
5. `assertedState` must equal the computed highest evidenced state. A lower or
   higher assertion is invalid; wording may not silently promote it.
6. A blocker makes the outcome terminal `Blocked` only when it contains a
   concrete reason, exact next authority, and source. `Blocked` never means
   “continues.”
7. Task `complete` is valid only when every outcome has reached its declared
   `targetState`, no blocker exists, and every queue item is done.
8. Task `blocked` is valid only when work is terminally blocked and no eligible
   or active in-scope queue item remains.
9. Task `active` with eligible work must have exactly one active item, and it
   must be the highest-priority runnable item.
10. The static plane, behavior baseline, capability matrix, and
    archaeologist/specifier admission must pass before coder work
    becomes active.
11. Stage ownership is sequential. A stage passes only with its role-owned
    admission evidence for every requested outcome:
    - archaeologist/specifier: deterministic inventory consumption, behavior
      map, Gherkin, and UI-driven QA procedure;
    - coder: implementation, unit tests, and acceptance tests;
    - cleaner: CRAP, DRY, coverage, and behavior preservation;
    - architect: FSD/boundary review and property tests;
    - hardener: language mutation and acceptance mutation;
    - QA: executable UI automation and independent final-state verification.
12. Every transition has a durable, source-tagged handoff covering all
    outcomes. The dispatcher immediately activates the highest-priority
    eligible item owned by the current role.
13. Completion requires all stages passed and each outcome's QA admission to
    reference passing target-state evidence. Code, review, or a local commit
    cannot emit completion before outcome QA.
14. A QA defect returns to coder through a scoped fix loop. It does not grant
    QA authority to broaden behavior or bypass intermediate admissions.
15. An outcome may not reach `Implemented` until its feature has an accepted
    behavior map plus either explicit no-ambiguity evidence or answered,
    versioned decisions tied to the current spec.
16. “Behavior preserved” is invalid without that baseline. A source-level
    resemblance, compile, or test pass cannot manufacture the missing map.

A WebSocket connection proves only its declared connection requirement. A
provider response proves only that response. A local commit proves only its
declared local state. None may stand in for microphone input, audio playback,
authenticated readback, deployment, or live verification.

## User-update law

Routine progress updates are invalid. An update is emitted only for:

- `decision-required`: a terminal blocker or material decision, naming the
  exact next authority; or
- `terminal`: a completed delivery.

Every update is source-tagged and includes every outcome's exact computed
state and the evidence ids supporting it. A blocked update names the same next
authority as the blocker. Host-mandated status messages may still occur, but
they must not contain unsupported capability/completion claims.

## Specifier and QA procedures

The Archaeologist/Specifier consumes the deterministic static plane, existing
tests/code/docs, and accepted decision records. It produces:

1. an evidence-linked behavior map that never upgrades hypothesis to fact;
2. scenario-specific developer questions only for material ambiguity;
3. deterministic Gherkin that defines accepted behavior; and
4. a separate end-to-end outcome QA procedure that names user-visible inputs,
   outputs, and final observable state.

```gherkin
Feature: Toolcase Control Plane evidence admission

  Scenario: Evidence admission 1 - reject false completion
    Given a requested outcome targets "Runtime-Verified"
    And its connection evidence passed
    But its final observable outcome evidence is absent
    When the ledger asserts "complete"
    Then validation fails
    And the reported outcome state is lower than "Runtime-Verified"

  Scenario: Evidence admission 2 - complete only after independent QA
    Given every outcome has passed evidence through its target state
    And the archaeologist/specifier, coder, cleaner, architect, and hardener admissions passed
    But independent QA admission is absent
    When the ledger asserts "complete"
    Then validation fails

  Scenario: Evidence admission 3 - continue around one blocked feature
    Given one feature has an open material developer question
    And another feature has an eligible in-scope queue item
    When the immediate dispatcher selects work
    Then the questioned feature remains blocked
    And the other feature becomes the next required work

  Scenario: Evidence admission 4 - reject invented preview proof
    Given Observatory declares a feature preview "verified"
    But no verified fixture manifest or Target Preview Host evidence exists
    When the control-plane artifact is validated
    Then validation fails
```

QA translates that procedure into executable UI automation. It may use the
application's real UI or, for a frontend-free tool, its public CLI. It may not
call a private project API, inspect internal state as a substitute for the
observable outcome, or reuse coder assertions as independent proof.

For this Toolcase feature, the public UI is:

```text
node tools/process/outcome-ledger.mjs <task.outcomes.json>
```

The manual procedure is:

1. prepare a ledger fixture for each false-completion scenario;
2. run the public CLI from the repository root;
3. verify exit status and JSON output without importing validator internals;
4. confirm the reported highest state never exceeds the present evidence;
5. confirm complete output appears only after QA target-state evidence and all
   six admissions are present;
6. confirm blocked output names the exact next authority and does not say work
   continues.

The executable acceptance suite also imports the pure validator for focused
contract tests, but those tests do not replace the independent CLI QA run.

## Composition with existing Toolcase evidence

- `*.capability.json` remains the source/diff binding for user-invokable
  capability surfaces.
- `*.outcomes.json` records what the requested behavior must prove and what it
  has actually proved.
- review receipts remain proof that the exact diff received the required
  review.

None substitutes for another. A valid review receipt cannot override a failed
outcome ledger. Outcome-ledger validation runs for every review level,
including L0.

## Observatory read-only projection

Observatory consumes:

1. Toolcase's canonical graph JSON for slices, entities, relationships, public
   surfaces, transport sockets, sanctions, and reverse-edge dependents; and
2. validated control-plane artifacts for discovery, decisions, outcomes,
   queue/pipeline state, QA, previews, blockers, and evidence.

It never invents a node, relationship, fixture, runtime state, or success
claim. Graph identity is hash-bound. A node preview is available only when a
portable preview-fixture manifest, Target Preview Host, and verification
evidence are present. Otherwise the projection says `unavailable`, `failed`,
or `blocked` plainly.

### React Flow information architecture

Each canonical graph node shows:

- slice/entity identity and FSD layer;
- public UI/CLI surfaces and dependency edges;
- preview status and verified host/fixture provenance;
- discovery confidence and behavior-map version;
- migration stage and current logical owner;
- active QA procedure, last result, and independent evidence source;
- highest state per outcome: static (`Specified`/`Implemented`), `Tested`,
  `Runtime-Verified`, `Deployed`, `Live-Verified`, or `Blocked`;
- open questions and accepted decision versions;
- reverse-dependency effects and the next queued work item.

The node inspector answers:

- What changed?
- Why did it change, and which decision authorized it?
- Which Gherkin and UI QA procedure governed it?
- Which stage and QA evidence passed or failed?
- What remains unproved?
- What external authority is required next?

Filters group by layer, behavior/migration state, outcome evidence state,
preview availability, decision status, and dependency blast radius. Failed
proof remains visible; it is not collapsed into a generic “in progress.”

## Brownfield adoption plan

For an existing repository such as Etkinlik Planım:

1. **Observe only.** Run the Toolcase graph and select one route/slice. Make no
   structural edit.
2. **Generate the static plane.** Run deterministic inventory/graph/surface/
   boundary/test/evidence scripts for the selected immutable revision.
3. **Baseline.** Produce its behavior map from code, tests, UI, transports,
   persistence, auth/data boundaries, and existing production-safe evidence.
4. **Decide narrowly.** Ask only material developer questions; version answers
   against the feature spec. Continue unrelated eligible features.
5. **Ratchet.** Add the outcome ledger, capability matrix, Gherkin, and manual
   UI QA procedure without changing behavior.
6. **Migrate one feature.** Run the six logical admissions sequentially in one
   resource-aware worktree by default.
7. **Verify independently.** QA drives the public UI/CLI and verifies final
   observable state. Defects return through the scoped fix loop.
8. **Review and receipt.** Run Toolcase graph/check/review; bind the receipt to
   the exact diff and keep it distinct from outcome evidence.
9. **Project.** Let Observatory join the canonical graph with validated
   artifacts. Do not hand-author map nodes or preview availability.
10. **Release separately.** Request migration/deploy authority only when the
   relevant outcome target requires it. Record deployed/live proof afterward.

Adoption is incremental. A feature without a baseline remains unmigrated, not
implicitly preserved. Existing functionality remains visible as current
behavior with confidence/evidence rather than being forced into speculative
FSD classification.

## Deterministic acceptance scenarios

| Scenario | Given | When | Then |
| --- | --- | --- | --- |
| Accept fully evidenced completion | every requested outcome declares and passes evidence through its target state and all queue items are done | validation runs | task state is `COMPLETE` |
| Reject connected-but-unplayed audio | a WebSocket connected but the declared audio-played evidence is absent | completion is asserted | verdict is `fail`; state stays below `Runtime-Verified` |
| Reject requested audio without microphone input | a Gemini audio request succeeded but declared microphone-captured evidence is absent | completion is asserted | verdict is `fail`; state stays below `Runtime-Verified` |
| Reject write without authenticated readback | an R2 write passed but its authenticated-readback requirement failed or is absent | completion is asserted | verdict is `fail`; persistence outcome is incomplete |
| Reject local commit as deployment | implementation and tests passed locally but deployment evidence is absent | `Deployed` completion is asserted | verdict is `fail`; state remains `Tested` |
| Block a production backfill | a migration needs production data/backfill authority and no other runnable item remains | the ledger is asserted blocked | state is terminal `BLOCKED` with the exact next authority |
| Reject an idle eligible queue | an eligible in-scope item exists but no item is active | validation runs | verdict is `fail` with deterministic next work |
| Reject implicit hybrid providers | multiple providers are named without explicit hybrid routing | validation runs | verdict is `fail` |
| Reject routine progress update | an active ledger includes a progress-style update | validation runs | verdict is `fail` |
| Reject completion before QA | implementation, review, and local-commit evidence pass but QA admission is absent | completion is asserted | verdict is `fail` |
| Reject skipped role admission | a later role is active or passed before the prior role's admission and handoff | validation runs | verdict is `fail` |
| Dispatch next queued work | the current item completes and another eligible in-scope item remains | the dispatcher evaluates the queue | the highest-priority item becomes the next required work without user selection |
| Reject migration without baseline | implementation evidence exists but the feature has no accepted behavior map/decision record | validation runs | verdict is `fail`; behavior preservation is unproved |
| Block one ambiguous feature | one feature has an open material question and another has eligible work | dispatch runs | the questioned feature is blocked and the other feature becomes active |
| Reject invented Observatory state | a projection declares a preview verified without manifest, host, and evidence | validation runs | verdict is `fail` |
| Preserve review rigor | an L0/L1/L2 or speed setting would otherwise reduce work | outcome evidence is incomplete | completion remains rejected |

## Stable contract strings

| Code | Stable message |
| --- | --- |
| `OUTCOME_LEDGER_INVALID` | `Outcome ledger is invalid.` |
| `OUTCOME_STATE_UNSUPPORTED` | `Outcome {id} asserted {asserted}; highest evidenced state is {actual}.` |
| `OUTCOME_COMPLETION_REJECTED` | `Completion rejected: outcome {id} has not reached {target}.` |
| `OUTCOME_BLOCKED` | `BLOCKED: outcome {id}; next authority: {authority}.` |
| `OUTCOME_QUEUE_IDLE` | `Execution queue is idle while eligible work {id} remains.` |
| `OUTCOME_CAPABILITY_UNBOUND` | `Capability matrix dimension {dimension} is not explicitly bound.` |

## Delivery boundary

This change is limited to Toolcase process law, the portable validator, focused
acceptance tests, canonical workflows, generated repository law/config, and
plugin documentation. It performs no downstream adoption, provider call,
migration, push, deploy, install, or destructive action.
