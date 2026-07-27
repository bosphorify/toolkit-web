# The Process

How work moves through a toolcase repo: **spec → build → review at a
COMPUTED level → ship**. The structural gates (docs/CHECKS.md) watch every
step mechanically; this document owns the part machines cannot do — the
spec conversation and the adversarial review — and makes the *when and how
hard* of that review deterministic, so rigor is computed from the diff, never
remembered by a person.

```text
$toolcase-spec  →  $toolcase-build  →  $toolcase-review  →  $toolcase-ship
 scoped intent →    implement with       battery at the       explicit verify,
 smallest spec      gates green as       computed level,      then merge
                    you go               receipt + commit     --no-ff
```

The Codex names above correspond to Claude Code's `/toolcase:spec`,
`/toolcase:build`, `/toolcase:review`, and `/toolcase:ship` commands.

## The flow

1. **Spec** (`$toolcase-spec` / `/toolcase:spec`) — turn intent into a feature spec before any
   implementation: deterministic acceptance scenarios, the contract's stable
   strings, and an acceptance skeleton. Spec-first is unconditional — the
   size of the change decides how *small* the spec is, never whether one
   exists. A concrete scoped request supplies intent authority; only genuine
   product-policy ambiguity interrupts before build.

2. **Build** (`$toolcase-build` / `/toolcase:build`) — implement with the law in the prompt
   (AGENTS.md) and the gates green continuously: run
   `run-checks.mjs --gates` and the repo's inner-loop tests as you go, not as
   a final cleanup. A red gate is fixed at the moment it turns red, when the
   cause is one edit old.

3. **Review** (`$toolcase-review` / `/toolcase:review`) — run the battery the diff requires. The
   *level* is computed (below); the battery's content stays creative —
   determinism picks when and how hard to look, never what the reviewer
   finds. The review ends by writing a **receipt**.

4. **Ship** (`$toolcase-ship` / `/toolcase:ship`) — verify the receipt against the *current*
   diff and merge `--no-ff`. No valid receipt, no merge — the command
   refuses with the exact remedy instead of proceeding.

## Safe-local autonomy

`process.autonomy.mode: "safe-local"` is the default operating protocol. A
concrete scoped request authorizes behavior-preserving local work through
spec, build, computed review, and one scoped local commit. Agents select the
next evidence-backed refactor or hardening tranche without returning a menu
for routine approval. A clean review is commit authority; it is not push,
deploy, release, merge, or migration authority.

`process.autonomy.notifications: "exceptions-only"` suppresses standalone
routine progress, tranche-selection, review-completion, and commit-completion
notifications. Host-required updates and the final task handoff remain.

Clear, reproducible security findings inside the approved scope are prioritized
and remediated autonomously with regression evidence. They are must-fix review
findings and cannot be silently deferred or declined into a passing receipt.

Escalate only at one of these boundaries:

- genuine product-policy ambiguity with materially different valid outcomes;
- credentials or spend, paid/provider calls, or security configuration;
- a production/shared migration;
- push, deploy, release, or merge;
- a destructive or irreversible action;
- an unresolved behavior change beyond the approved spec;
- a safety or resource limit, including unavailable regression authority or
  unrelated user changes that prevent a clean scoped commit.

Specs, gates, tests, capability-surface evidence, computed review, and receipts
remain mandatory. Autonomy removes redundant approval loops; it does not remove
evidence or widen scope.

## Control plane and outcome evidence

Toolcase's control plane is the durable source of truth for brownfield
discovery, developer decisions, outcomes, capability/provider topology,
sequential admissions, QA, queue state, and release authority.

Before migration, deterministic scripts generate a revision/hash-bound static
plane: inventory, canonical graph, routes/public surfaces, server/data
boundaries, UI surfaces, tests, and evidence index. Static facts prove
structure, not intent or runtime behavior. The Archaeologist/Specifier attaches
evidence-linked behavior candidates classified as proven, inferred, or
hypothesis. Untested current behavior remains a hypothesis. Material ambiguity
produces a concise per-feature question and versioned decision; other eligible
features continue.

Every requested outcome lives in `*.outcomes.json` with prohibited behaviors,
target state, acceptance-evidence requirements, capability matrix, durable
prioritized queue, and the states `Specified`, `Implemented`, `Tested`,
`Runtime-Verified`, `Deployed`, `Live-Verified`, or terminal `Blocked`.
`tools/process/outcome-ledger.mjs` computes the highest evidenced state. No
review level, speed setting, connection, compile, provider response, receipt,
or commit promotes it by inference.

Logical ownership is sequential and resource-aware by default:
Archaeologist/Specifier → Coder → Cleaner → Architect → Hardener → independent
QA. Durable handoffs bind each admission to every outcome. Completion is QA
admission for every target outcome, not code/review/local-commit completion.
The immediate dispatcher advances the highest-priority eligible item; an open
decision blocks only its feature.

Observatory is a read-only projection of the canonical graph and validated
control-plane artifacts. It never invents nodes, edges, previews, or success.
Verified previews require a portable fixture manifest, Target Preview Host,
and evidence. Inferred, hypothetical, failed, blocked, deployed, live, and
unproved states remain distinct and visible.

## Capability surface evidence

A user-visible control that claims to trigger an agent, workflow, domain
command, or mutation is a product capability, not presentation. Every new feature
spec declares its frontend mode and source roots in a `*.capability.json`
sidecar. This includes `none`, so later UI drift remains detectable.
Interactive changes bind the exact control marker to:

1. approved user intent;
2. an authorized API/domain-command entrypoint plus authority marker;
3. an observable/persisted effect, or an explicitly visible `dev-only` label;
4. an acceptance scenario.

The validator binds the sidecar mode to the spec's exact
`Frontend: <mode>` declaration.

Presentational UI remains lawful through negative-scope evidence. A spec with
`frontend: none` rejects UI changes within its declared source roots.

`tools/process/capability-surface.mjs <evidence.capability.json> --ref <gitref>`
validates exact source/spec markers and emits diff/evidence hashes, covered UI
files, and findings. It is review evidence, not a framework parser: the reviewer
must still identify any invokable control omitted from the sidecar. A missing
binding or validator failure is must-fix.

## Review levels — deterministic from the diff

Computed by `tools/process/review-level.mjs` from `git diff` vs the target
ref plus `fsd.config.json`. Output: `{ level, reasons[], diffHash }`.

| Level | Condition (mechanical) | Review required |
| --- | --- | --- |
| **L0** | Docs/comments only: every changed file is docs-like (`.md`, `.feature`, `docs/`…), or a runtime source file whose change vanishes when comments are stripped — which also guarantees no new graph edges (imports are code). | None. |
| **L1** | Any runtime source change (or any non-doc change: tests, configs, scripts). | **Targeted adversarial review**: behavioral equivalence with the spec, stale references outside typecheck's reach (strings, paths, docs, env names), and what the gates can't see (logic inversions, boundary conditions, missed error paths). |
| **L2** | Any of: the blast radius (reverse-edge dependents, the `--changed` logic) reaches a `process.trustSlices` entry; the debt ledger gained a line; the contract snapshot changed; a configured `process.migrationPaths` path changed. | **Full battery** (below). |

Levels are strictly ordered; L2 conditions are independent of L1 (a
migrations-only diff is L2 even with no runtime source touched). Trust
slices are the repo's declared crown jewels — auth, quota, signing, payment —
listed once in `fsd.config.json` (`process.trustSlices`) so "this area is
sensitive" is config, not memory.

## The L2 full battery

- **Multi-lens adversarial review** — separate passes, each with one lens:
  the attacker (forge the reference, race the check, leak the existence),
  the maintainer (will the next person misuse this surface?), and the
  spec-lawyer (does the code do exactly what the spec froze — no more).
- **The quality ladder** — mutation audit on any security/money module that
  was born or rewritten in this diff (keep the killer tests it produces);
  CRAP and DRY sweeps over the changed set. The quality ladder **lives
  here**: these are process audits run when the process says so, not
  manifest checks — docs/CHECKS.md deliberately excludes them.

## Receipts

The review's output is a **receipt** — proof, bound to the diff by hash,
that the required review happened:

- `tools/process/review-level.mjs [gitref]` — computes `{ level, reasons[],
  diffHash }`. `diffHash` is a stable sha256 of the per-file patches in
  filename order, so the same tree vs the same ref always hashes the same.
- `tools/process/receipt.mjs write --level … --verdict … [--finding "…"]…
  [--decline "…"]… [gitref]` — records `{ diffHash, level, verdict,
  findings[], declines[] }` to `process.receiptsDir` (default
  `.toolcase/reviews/`).
- `tools/process/receipt.mjs verify [gitref]` — recomputes the required
  level and current hash, then requires: a receipt exists **for this exact
  diff**, its level ≥ required, and its verdict is `pass`. A stale hash (the
  tree changed after review) is invalid — exit nonzero with the reason. A
  required level of L0 verifies with no receipt at all.

Keep the configured receipt directory ignored from the reviewed Git diff:
including a receipt in the diff it hashes would make the proof
self-referential. Receipts remain local durable review/ship evidence; archive a
post-commit copy separately when longer retention is required.

## Control-plane tools

- `tools/process/static-plane.mjs --revision <commit> [--config <path>]
  [--config-source revision|working-tree] [--out <directory>]` — archives the
  selected commit and generates the hash-bound structural artifacts. A
  pre-adoption observation config is permitted only as an explicit,
  separately hashed working-tree input.
- `tools/process/outcome-ledger.mjs <task.outcomes.json>` — validates the
  control-plane contract, computes each outcome's highest evidenced state, and
  verifies every static artifact and evidence-source hash through the public
  CLI.

## The flywheel rule (law)

**Every adversarial finding becomes a `docs/CHECKS.md` row or a documented
decline in the review receipt.** A finding that a machine could have caught
is a missing check — file it in the manifest (implemented or planned) so the
class of bug dies, not the instance. A finding you choose not to act on is
recorded in the receipt's `declines[]` with its one-line why. Nothing is
allowed to be merely *noticed*.

## Lineage

This process descends from the six-pack/swarmforge pipeline (specifier →
coder → cleaner → architect → hardener → QA), now retired. The machine gates
absorbed the architect and cleaner stages (import law, purity, confinement,
naming are checks now); the specifier move is `$toolcase-spec` /
`/toolcase:spec`; the hardener
and QA stances live on inside the review battery. What survived is the
doctrine: spec first, adversarial review of trust boundaries, and findings
that become permanent checks.
