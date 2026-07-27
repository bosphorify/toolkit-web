# toolcase

A reusable, brand-agnostic engineering toolkit for **Feature-Sliced Design
(FSD) TypeScript apps**, packaged for both Codex and Claude Code. Extracted
from a production system (presser) where every piece earned its keep; nothing
here is speculative.

It works for TS / TanStack Start / shadcn / SSR / FSD projects **regardless
of ORM (Drizzle/Prisma), Postgres host (Neon/Supabase), runtime
(Node/Cloudflare Workers), or auth library**: import analysis never sees
brands; brand names appear only as slots in templates and values in your
config.

## What's in the case

- **`tools/fsd-graph.mjs`** — the dependency-graph extractor. Computes slices
  (boxes) and every cross-slice import (cables) straight from the source.
  Edge kinds: `down` (lawful), `transport` (a declared socket), `sanctioned`
  (@x cross-import), `lateral`/`up` (debt). Modes: JSON, `--summary`,
  `--check` (the exact-match debt-ledger gate), `--changed [gitref]` (blast
  radius: diff → touched slices → downstream dependents → suggested test
  scope), `--html` (self-contained interactive map: layer bands, segment
  chips, colored cables, click panels, light/dark).
- **`tools/checks/*.mjs`** — one-rule scripts, each exiting nonzero on
  violation, all reading `fsd.config.json`. See [docs/CHECKS.md](docs/CHECKS.md)
  for the full manifest (including planned checks).
- **`tools/run-checks.mjs`** — the single CI entry:
  `node tools/run-checks.mjs --gates` (blocking) / `--audits` (advisory).
- **`templates/`** — AGENTS.md law (brand slots: `{{ORM}}`, `{{PG_HOST}}`,
  `{{RUNTIME}}`, `{{AUTH_LIB}}`), the design philosophy, config + debt-ledger
  defaults, a CI snippet, and slice scaffolds (feature/entity) that are
  correct by construction — including the store/view split (`*-view.tsx` pure
  views + thin wrappers + framework-free `*-store.ts`).
- **The process feature** ([docs/PROCESS.md](docs/PROCESS.md)) — spec →
  build → review at a **computed** level → ship. `tools/process/
  review-level.mjs` derives L0/L1/L2 deterministically from the diff
  (docs-only / runtime change / blast radius into `process.trustSlices`,
  new debt line, contract or migrations change); `tools/process/receipt.mjs`
  writes and verifies hash-bound review receipts, and `/toolcase:ship`
  refuses to merge without a valid one. The L2 full battery carries the
  quality ladder (mutation audit, CRAP/DRY). Successor to the retired
  six-pack pipeline — the machine gates absorbed the architect/cleaner
  stages. Its default `safe-local` autonomy carries a concrete scoped request
  through behavior-preserving spec, build, review, and local commit; routine
  notifications are exceptions-only.
- **Capability-surface evidence** — a process guardrail against speculative
  interactive UI. Every new feature owns a stack-neutral `*.capability.json`
  sidecar; interactive evidence binds a changed
  user-invokable control to intent, authorized entrypoint, effect/dev-only
  label, and acceptance; negative scopes preserve presentational UI, while
  `frontend: none` rejects scoped UI changes.
- **Control-plane outcome evidence** — `tools/process/outcome-ledger.mjs`
  validates brownfield behavior baselines and decisions, a full capability/
  provider/cost matrix, the sequential Archaeologist/Specifier → Coder →
  Cleaner → Architect → Hardener → QA admissions, durable prioritized
  dispatch, and per-outcome evidence states through runtime/deploy/live.
  Completion requires independent QA admission; receipts and commits never
  masquerade as runtime or release proof. Observatory is specified as a
  read-only projection of revision/hash-bound static artifacts and this ledger,
  never hand-authored graph or preview data.
- **Workflows** — Codex skills `$toolcase-init`, `$toolcase-adopt`,
  `$toolcase-slice`, `$toolcase-graph`, `$toolcase-check`,
  `$toolcase-changed`, `$toolcase-spec`, `$toolcase-build`,
  `$toolcase-review`, `$toolcase-ship`; the same workflows remain available
  as Claude Code commands under `/toolcase:*`.

## Install

### Codex

Codex installs plugins from a marketplace. Clone this repository at the
personal marketplace's conventional plugin path:

```sh
git clone https://github.com/bosphorify/toolkit-web.git ~/plugins/toolcase
```

Then create the default personal marketplace file at
`~/.agents/plugins/marketplace.json` if it does not already exist:

```json
{
  "name": "personal",
  "interface": {
    "displayName": "Personal"
  },
  "plugins": [
    {
      "name": "toolcase",
      "source": {
        "source": "local",
        "path": "./plugins/toolcase"
      },
      "policy": {
        "installation": "AVAILABLE",
        "authentication": "ON_INSTALL"
      },
      "category": "Engineering"
    }
  ]
}
```

If the file already exists, preserve it and append only the `toolcase` entry
to its `plugins` array. Install the plugin and start a new Codex task so the
skills are loaded:

```sh
codex plugin add toolcase@personal
```

Invoke a workflow explicitly (for example, “Use `$toolcase-graph` to map this
repository”) or describe the matching task naturally. Codex may select the
skill from its description.

The platform-neutral files under `workflows/` are canonical. Codex skills read
them through `skills/toolcase-runtime.md`; Claude Code's `/toolcase:*` command
files are thin wrappers over the same workflows. The plugin has no Claude
hook, MCP server, or tool-call dependency to replace.

### Claude Code

```jsonc
// ~/.claude/settings.json → plugins, or a marketplace entry
{ "plugins": { "toolcase": { "source": "/path/to/toolcase" } } }
```

### Direct tools and dependencies

The bundled tools are plain ESM Node scripts with no npm dependencies. They
require Node.js and, for diff/tracked-file workflows, Git. A configured
`schema-drift` check may additionally run the project-owned command declared
in `fsd.config.json` (for example, an ORM migration generator).

```sh
node /path/to/toolcase/tools/fsd-graph.mjs --config fsd.config.json --summary
```

## Adopting in a repo — `$toolcase-init` / `/toolcase:init`

`$toolcase-init` (Codex) or `/toolcase:init` (Claude Code) surveys the repo,
fills the brand slots, and writes the
**entire per-project footprint**:

1. `fsd.config.json` — the ONE file the repo owns for all structural tooling
2. `AGENTS.md` — the law
3. `docs/philosophy.md` — the why
4. `fsd-debt.json` — the honest starting debt, ledgered with reasons
5. one CI snippet — `node <toolcase>/tools/run-checks.mjs --gates`

Everything else stays in the plugin. Upgrading toolcase never touches your
repo.

## Adopting in a brownfield repo — `$toolcase-adopt` / `/toolcase:adopt`

For an existing repo, adoption is phased (observe → ratchet → conventions →
migrate → process), each phase behavior-preserving with the repo's referee
green between. The end state is the repo moved **both logically and
structurally** into the canonical FSD layout — the AS-IS mapping is
scaffolding for a safe migration, not the destination. The split is
explicit: **the Phase-0 scan may run unprompted** — detecting a
compatible-but-unadopted repo and producing a READ-ONLY adoption report
(repo shape, layer mapping guess, referee grade) is legitimate. Writes require
a concrete adoption request; that one scoped request authorizes routine,
behavior-preserving phases without per-phase approval loops. Phase 2's ratchet seeds the debt
ledger and allow-lists from reality (reason: `"pre-adoption"`), so gates go
green immediately and NO new drift lands from day one; Phase 4 then pays
that ledger down to zero by physically relocating code into the canonical
directories, slice by slice, referee green after every move.

## The three tiers

Declared in `fsd.config.json` → `tiers`; **promoting audit→gate is a config
edit, not a code change**.

| Tier | Behavior | Default members |
| --- | --- | --- |
| gate | CI-blocking (`--gates`, nonzero exit) | graph-debt, server-isolation, barrel-purity, single-loader, cycles, secret-hygiene, view-purity |
| audit | Advisory report (`--audits`, always exit 0) | env-discipline, naming, fake-live-pairing, contract-snapshot, bundle-isolation, schema-drift, root-hygiene |
| view | A lens, never an exit code | the graph (`--summary`/`--html`/`--changed`), the planned workbench |

## Design rules

1. **Brand-agnostic core.** No source dir, alias, layer name, socket path,
   or @x path is hardcoded — everything comes from `fsd.config.json`.
2. **One enforcement per rule.** Each check owns its rule exclusively.
3. **Generation beats checking.** `$toolcase-init` / `/toolcase:init` and
   `$toolcase-slice` / `/toolcase:slice` produce structure the gates already
   accept.
4. **Exact ledgers.** The debt ledger and the env allow-list fail on *stale*
   entries too — they never overstate reality.
5. **Minimal footprint.** Five files in your repo; the toolkit stays here.

## Dogfood status (verified against presser)

Run against the presser repo with `examples/presser.fsd.config.json`:

- **Graph parity with presser's own tool: exact.** 17 slices (identical ids),
  46 cross-slice edges (identical pairs, kinds, type-only flags): 39 down,
  **5 transport**, **2 sanctioned @x** (`document→profile`,
  `session→profile`), **0 lateral/up debt**. One deliberate delta: presser
  counts a `import '../styles.css'` side-effect inside its pages→app edge
  (count 3 vs 2) — toolcase does not treat stylesheets as module dependency
  edges; the stylesheet's single-entry law is covered by a `single-loader`
  rule instead.
- **All 10 gates pass**: graph-debt, server-isolation, barrel-purity,
  single-loader (6 confinement rules: DB driver, cookie IO, CSP policy,
  stylesheet entry, frame-side modules, forbidden render-harness), cycles,
  secret-hygiene (332 tracked files), env-discipline (14 declared env seams),
  view-purity (3 pure views since presser's store/view split),
  event-registry + analytics-purity (presser's boxed-telemetry
  instrumentation: 6 events across 3 registries, emit sites on contract;
  pii-guard audits the declared payload fields clean).
- **contract-snapshot** round-trips (`--update` then verify, 15 slice
  surfaces); presser does not commit a snapshot yet.
- **bundle-isolation** scans presser's `dist/client` clean of 5 server-only
  markers. **schema-drift** is left unconfigured for presser (running
  `drizzle-kit generate` would write into the repo; wire it in presser's own
  CI instead).
- Negative verification: a deliberately-violating fixture repo trips **all
  15 implemented checks** (and the debt gate) with the expected findings —
  for the analytics trio: string-literal emits, non-registry constants,
  namespace mismatches, cross-slice name collisions, emitter/hook imports in
  a pure view, and PII-shaped payload fields (with `*_length`-style metric
  fields correctly passing).

### Findings in presser (real, not check weaknesses)

1. **`features/run-agent/model/use-run.ts` exports no `use*` hook** — it is
   an external store (`startRun`/`subscribeRun`/`runState`) consumed via
   `useSyncExternalStore`. Under toolcase conventions it should be named
   `run-store.ts`. (naming, audit — as of presser's committed HEAD; a rename
   to `run-store.ts` is already staged in presser's working tree, at which
   point the audit passes. Resolved: presser's store-view-split merge renamed
   it; the audit now passes.)
2. **`entities/run-quota/server/run-quota-live.ts` has no fake sibling** —
   the fake path is inlined in the service rather than an adapter pair.
   (fake-live-pairing, audit)
3. **`shared/lib/runner/render-harness.ts` runtime-imports React from a
   `lib/` segment.** Deliberate (a node-only test harness, un-importable by
   app code — enforced by presser's own architecture test and toolcase's
   `single-loader[render-harness]` forbidden rule), but it sits in the wrong
   segment for what it is; exempted via config with this note. (naming)
4. **Env reads spread across 14 modules** — legitimate seams, but not
   centralized; the env-discipline allow-list now makes that surface explicit
   and gate-able. (env-discipline, passes as declared)

## Layout

```
.codex-plugin/plugin.json    the Codex plugin manifest
skills/                      Codex workflow skills + runtime guidance
.claude-plugin/plugin.json   the Claude Code plugin manifest
commands/                    thin Claude Code command wrappers
workflows/                   platform-neutral canonical workflows
tools/fsd-graph.mjs          graph + --check + --changed + --html
tools/run-checks.mjs         tiered orchestrator (the CI entry)
tools/checks/*.mjs           one rule each
tools/process/               review, receipts, static plane, outcome/capability evidence
tools/lib/                   shared core (config, graph build, HTML page)
templates/                   AGENTS.md, philosophy, config, ledger, CI, slices
docs/CHECKS.md               the check manifest (implemented + planned)
docs/PROCESS.md              the process feature (spec/build/review/ship)
docs/DESIGN-REVIEW.md        verified-vs-stated design review and gaps
examples/presser.fsd.config.json   the dogfood config
```
