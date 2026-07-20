---
description: Brownfield adoption — read-only scan and report first, then consent-gated phases from observation to ratchet to conventions to structural migration to process
argument-hint: "[brand notes, e.g. 'drizzle on neon, node, better-auth'] [--phase 0|1|2|3|4|5]"
---

Adopt toolcase in an EXISTING repo without a big-bang rewrite — but the end
state is the repo moved **both logically and structurally** into the
canonical FSD layout. The AS-IS layer mapping is temporary scaffolding that
makes migration safe, never the destination. The split is explicit:
**the Phase-0 scan may run unprompted** (when you detect a
compatible-but-unadopted repo, scanning read-only and reporting is
legitimate), but **every action is consent-gated** — refactoring never
begins on inference. The adoption report is the consent artifact: present it
and WAIT. Each later phase is separately consented, behavior-preserving, and
ends with the repo's referee green.

## Phase 0 — scan (READ-ONLY) + adoption report

No file is written or modified. Survey: repo shape (source dir, tsconfig
path alias, framework, routes home), a best-guess FSD layer mapping (or
"not FSD-shaped; here is the mapping I would propose"), existing test
infrastructure, and the repo-root inventory. Grade the **referee** — the
regression authority every later phase must keep green:

- **acceptance-like e2e suite exists** → full pace: structural moves can be
  verified behaviorally.
- **typecheck-only** → conservative pace: only structural moves the compiler
  can vouch for.
- **no tests** → Phase 1 only (pure observation), plus an OFFER to build a
  characterization suite first — never refactor an untested repo.

Present the report (shape, proposed layer mapping, referee grade, proposed
phase plan) and **STOP — wait for explicit consent** before any phase below.

## Phase 1 — observe (the mess made visible)

Write `fsd.config.json` describing the repo **AS-IS** — real directories
mapped to layers, even ugly ones; nothing moves *yet* (Phase 4 moves it). Generate the graph
(`node "${CLAUDE_PLUGIN_ROOT}/tools/fsd-graph.mjs" --summary` and `--html`)
so every lateral/upward cable is visible. Run all checks in **audit tier
only** (empty `gate` list) — reports, no red CI. Deliverable: the map and an
honest findings list.

## Phase 2 — ratchet (green today, no new drift tomorrow)

Seed `fsd-debt.json` with **ALL** existing lateral/upward edges, each with
reason `"pre-adoption"` (refine reasons later; honesty first). Seed
`checks.envDiscipline.allow` and the other allow-lists/exemptions from
reality the same way — including `checks.rootHygiene.allow` from the actual
root inventory. Promote the checks to the gate tier: gates go green
**immediately** — the ratchet holds the line (NO new drift) while paydown
happens incrementally, one ledger line at a time. Add the CI snippet
(`templates/ci.yml.snippet`).

## Phase 3 — conventions (behavior-preserving refactors)

At the pace the referee grade allows: the store/view split (`*-view.tsx`
pure views + thin wrappers + framework-free stores — `/toolcase:slice`
shapes new slices; existing ones split only where touched), fake/live seams
for external IO, boxed per-slice analytics (the `checks.analytics`
convention). Referee green between every step.

## Phase 4 — migrate (the structural move)

Physically relocate code into the canonical FSD directory tree
(`app/pages/widgets/features/entities/shared` under `srcDir`), at the pace
the referee grade allows — slice by slice, imports updated, referee green
after every move. Each move rewrites `fsd.config.json` from AS-IS mapping
toward the canonical layout and pays down the matching `"pre-adoption"`
lines in `fsd-debt.json`. Done when the config's layer paths ARE the
canonical directories and the pre-adoption ledger is empty. This phase is
not optional and not "someday": adoption is incomplete until it lands.

## Phase 5 — process

Adopt the process feature (docs/PROCESS.md): fill `process.trustSlices`
(auth/quota/signing/payment slices), `process.migrationPaths`, and
`receiptsDir`; from then on `/toolcase:spec|build|review|ship` govern
changes, with the review level computed from the diff.

## Rules

- Never run a phase the user has not consented to in this conversation;
  never treat consent to one phase as consent to the next.
- Every phase is behavior-preserving; the referee runs green before and
  after.
- Config seeded from reality is honest debt, not hypocrisy — the ratchet's
  value is stopping NEW drift on day one.
- Never describe toolcase as "law only" or structural migration as
  unnecessary/optional. The AS-IS mapping and debt ledger exist to make the
  physical move safe and incremental — the canonical FSD structure is the
  committed end state of adoption.
