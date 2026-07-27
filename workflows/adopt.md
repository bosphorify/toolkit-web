# Toolcase Adopt

Adopt toolcase in an EXISTING repo without a big-bang rewrite — but the end
state is the repo moved **both logically and structurally** into the
canonical FSD layout. The AS-IS layer mapping is temporary scaffolding that
makes migration safe, never the destination. The split is explicit:
**the Phase-0 scan may run unprompted** (when you detect a
compatible-but-unadopted repo, scanning read-only and reporting is
legitimate), but writes never begin merely because Toolcase was detected.
One scoped adoption request authorizes the behavior-preserving phases that its
objective requires. Do not request separate approval for each routine phase or
slice; the adoption report selects the safe pace and tranche order.

## Phase 0 — scan (READ-ONLY) + adoption report

No application file is written or modified. For the selected immutable Git
revision, deterministically generate hash-bound inventory, canonical graph,
route/public-surface, server/data-boundary, UI-surface, test, and evidence-index
artifacts. If the selected revision has no Toolcase config yet, use an explicit
repository-local observation config with `--config-source working-tree`; bind
its exact path and sha256 hash into the manifest and every artifact. Never
silently treat a proposed classification as revision-owned fact. Survey: repo
shape (source dir, tsconfig path alias, framework,
routes home), a best-guess FSD layer mapping (or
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
phase plan). If the user only authorized assessment, stop. If the user
requested adoption and the referee supports the next phase, continue without a
new phase-approval loop.

## Phase 1 — observe (the mess made visible)

Write `fsd.config.json` describing the repo **AS-IS** — real directories
mapped to layers, even ugly ones; nothing moves *yet* (Phase 4 moves it). Generate the graph
(`node "<toolcase plugin root>/tools/fsd-graph.mjs" --summary` and `--html`)
so every lateral/upward cable is visible. Run all checks in **audit tier
only** (empty `gate` list) — reports, no red CI. Deliverable: the map and an
honest findings list.

For each selected route/slice, the Archaeologist/Specifier consumes the static
plane plus existing code/tests/docs and records behavior candidates as proven,
inferred, or hypothesis with confidence and evidence. Ask the developer only
scenario-specific questions whose answers materially change behavior, policy,
authority, or migration handling; persist answers as versioned decisions tied
to the spec. An open question blocks only its feature while another eligible
queue item advances. No behavior-preservation claim exists without this
baseline plus resolved decisions or explicit no-ambiguity evidence.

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
pure views + thin wrappers + framework-free stores — the Toolcase Slice
workflow shapes new slices; existing ones split only where touched), fake/live seams
for external IO, boxed per-slice analytics (the `checks.analytics`
convention). Referee green between every step.

## Phase 4 — migrate (the structural move)

Physically relocate code into the canonical FSD directory tree only after the
feature's behavior baseline and decisions are accepted. Then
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
`receiptsDir`; add that receipt directory to `.gitignore` so its proof is not
part of the diff it hashes. From then on the Toolcase Spec, Build, Review, and Ship
workflows govern changes, with the review level computed from the diff.

## Rules

- Never infer write authority from detection or a read-only assessment request.
  A concrete adoption request is one scope grant for its routine,
  behavior-preserving phases; it is not authority for product behavior,
  credentials/spend, production/shared migration, push/deploy/release/merge,
  destructive action, or unsafe work without regression authority.
- Every phase is behavior-preserving; the referee runs green before and
  after.
- Select and complete routine migration/security tranches autonomously, clear
  security findings first. Stop only at the safe-local escalation boundary.
- Config seeded from reality is honest debt, not hypocrisy — the ratchet's
  value is stopping NEW drift on day one.
- Never describe toolcase as "law only" or structural migration as
  unnecessary/optional. The AS-IS mapping and debt ledger exist to make the
  physical move safe and incremental — the canonical FSD structure is the
  committed end state of adoption.
