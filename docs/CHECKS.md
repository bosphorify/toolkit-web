# The Check Manifest

One row per check — the complete catalog, including checks not yet
implemented (marked **planned** / **bring-your-own**), so this table is the
single place to see what the toolkit can enforce. One enforcement per rule:
each check owns its rule exclusively; no two scripts ever check the same
thing.

Tiers (declared in `fsd.config.json` → `tiers`): **gate** = CI-blocking,
**audit** = advisory report, **view** = a lens, never an exit code. Promoting
audit→gate is a config edit, not a code change.

| Check | Script | Default tier | What failing means | How to fix |
| --- | --- | --- | --- | --- |
| graph-debt | `tools/fsd-graph.mjs --check` | gate | A lateral (same-layer peer) or upward runtime edge exists that is not in `fsd-debt.json` — new coupling drifted in; or a ledgered edge no longer exists — the ledger overstates debt. | Pay the edge down (merge → extract down → compose higher → @x), or ledger it with a reason. For paid debt: delete the ledger line. |
| server-isolation | `tools/checks/server-isolation.mjs` | gate | Client-reachable code statically runtime-imports a `server/` segment — server code (drivers, secrets) can reach the client bundle. | Move code into a server segment, cross via dynamic `import()` at the transport seam, or make it `import type`. Exemptions: `checks.serverIsolation.exempt`. |
| barrel-purity | `tools/checks/barrel-purity.mjs` | gate | A slice's root `index.ts` re-exports **runtime** server code — the client-safe surface is contaminated. | Make the re-export `export type { … }`, or move it to the slice's `server/index.ts` barrel. |
| single-loader | `tools/checks/single-loader.mjs` | gate | A declared module (DB driver, cookie IO, a policy file, an asset) is imported by a file outside its declared loader set — a confinement law broke. `loaders: []` entries are forbidden-import rules. | Route the dependency through the declared seam module; update `checks.singleLoader` only when the seam deliberately moved. |
| cycles | `tools/checks/cycles.mjs` | gate | Slices runtime-import each other in a loop (through peer-lawful layers or @x). Type-only and declared-socket (transport) edges are excluded — the socket IS the sanctioned composition-root loop. | Extract the shared part downward, or invert the weaker dependency. |
| secret-hygiene | `tools/checks/secret-hygiene.mjs` | gate | A key-shaped string (PEM, AWS/GitHub/Slack/Google/sk-style token, JWT, passworded connection string) is git-tracked, or `.env` is not git-ignored. | Rotate the credential (it is burned), purge it, ignore `.env`. False positive → `checks.secretHygiene.allow` with review. |
| view-purity | `tools/checks/view-purity.mjs` | gate | A `*-view.tsx` pure view imports outside its allowlist (`viewImports` prefixes / `viewPackages`) — a store, transport client, or host-framework wrapper leaked into the props seam. | Move the wiring to the wrapper component; pass the value in as a prop. Views may import other views and `shared/ui`. |
| env-discipline | `tools/checks/env-discipline.mjs` | audit | `process.env` / `import.meta.env` is read outside the declared modules (`checks.envDiscipline.allow`) — the app's env surface is no longer one reviewable list. Stale allow entries also fail (exact-ledger doctrine). | Pass config down as a parameter from a declared seam, or declare the new seam. Remove stale entries. |
| naming | `tools/checks/naming.mjs` | audit | A file is not kebab-case, a `use-*` file exports no `use*` hook, or a `lib/` module runtime-imports React (lib is pure logic). | Rename; export the promised hook (or rename to `*-store.ts` if it is a store); move React code to `ui/`/`model/`. Framework-named trees: `checks.naming.exempt`. |
| fake-live-pairing | `tools/checks/fake-live-pairing.mjs` | audit | A `*-live.*` adapter has no `*-fake.*` sibling (or declared pair) — a live path the deterministic suite cannot exercise. | Write the fake behind the same interface; or declare the cross-directory pair in `checks.fakeLivePairing.pairs`. |
| contract-snapshot | `tools/checks/contract-snapshot.mjs` | audit | A slice's public surface (root/server barrel exports) drifted from the committed snapshot — an unreviewed contract change. | If intended: `--update` and commit the diff alongside the change. If not: restore the export. |
| bundle-isolation | `tools/checks/bundle-isolation.mjs` | audit | Post-build: a configured server-only marker (driver name, secret env var) appears in the client dist — the build shipped server code. Skips when no build output (use `--strict` in CI after the build step). | Find the static import that crossed the seam (server-isolation narrows it); check the build-time env split. |
| schema-drift | `tools/checks/schema-drift.mjs` | audit | The configured generator command (brand slot: `drizzle-kit generate`, `prisma migrate diff`, …) produced changes under the watched migration dirs — schema code drifted past committed migrations. Skips when unconfigured. | Review and commit the generated migration, or revert the schema change. |
| root-hygiene | `tools/checks/root-hygiene.mjs` | audit | A repo-root entry (file or directory) is not declared in `checks.rootHygiene.allow` — clutter drifted into the curated root surface; or a stale allow entry names something no longer at root — the ledger overstates reality (exact-ledger doctrine). Dotfiles are excluded when `ignoreDotfiles` (default true); git-ignored entries (build output) when `ignoreGitIgnored` (default true). Skips when unconfigured. | Move or delete the stray entry, or add it to `checks.rootHygiene.allow` deliberately; remove stale allow entries. |
| workbench | — (template, lives in the consuming app) | view — **planned** | Not a pass/fail: a dev-only route (`workbenchRoute`, default `/workbench`) rendering every slice's `*-view.tsx` in a grid of its states, driven by each view's exported states fixture (pending, each stable error, settled). Per-slice visual review with stub values; lives inside the consuming app so shared infra (e.g. an iframe runner route) is available. The graph HTML's slice panels already link to it. Stub vocabulary comes from the stable-error-strings contract — fixtures reference exported constants, never retyped literals. | n/a (a lens, not a gate) |
| visual-regression | — | audit — **planned** | A screenshot of a view×state fixture (the workbench grid cells) differs from the committed baseline — an unreviewed visual change. Fixture states come from the same exported constants as the workbench (never retyped literals). | Review the diff; re-baseline if intended. Bring-your-own runner (Playwright screenshots + pixel diff) until the toolcase script lands. |
| dead-exports | — | audit — **planned** | A barrel export no consumer imports — public surface wider than reality (API to maintain, contract-snapshot noise). The graph already collects import names per edge; the diff against barrel exports is the planned implementation. | Delete the export (and its snapshot line). |
| event-registry | `tools/checks/event-registry.mjs` | gate | An analytics event is emitted that is not a declared constant traced to a registry (`checks.analytics.registryGlob`) — a string-literal event name at an emit call site, or a constant imported from a non-registry module; or a registry's `defineEvents` namespace is not its owning slice; or a full `<slice>.<event>` name collides across registries — telemetry drifted from contract (the stable-error-strings doctrine applied to events). Emit sites are calls to functions imported from the emitter (`checks.analytics.emitter`, string or array of prefixes) whose local name starts with `track`/`emit` (`checks.analytics.emitNames` overrides). Skips when unconfigured. | Declare the event in the slice's registry, namespaced `<slice>.<event>`; emit only the imported constant. |
| analytics-purity | `tools/checks/analytics-purity.mjs` | gate | A `*-view.tsx` pure view (the configured `viewGlob`) runtime-imports the analytics emitter (`checks.analytics.emitter`) or a `use-analytics*` hook module — a side effect leaked into the props seam. Emission belongs in the wrapper (client) or the service (server). `import type` is allowed. Skips when unconfigured. | Move the `track()` call to the wrapper callback / service; the view just invokes the callback prop. |
| pii-guard | `tools/checks/pii-guard.mjs` | audit | A payload field declared in a registry's `defineEvents` shape matches the configured denylist (`checks.analytics.piiDenylist`: email, ip, prompt, content, …) — telemetry may be carrying PII or user content. Fields split into words (`_`/camelCase); a word matching the denylist flags the field unless its last word is a metric (length, count, size, chars, total, num, hash) — `prompt` fails, `prompt_length` passes. Heuristic by nature; an audit, honestly. Skips when unconfigured. | Send lengths/counts/enums instead of the value; extend the denylist as the domain teaches you. |

## Boundary: what this manifest deliberately excludes

The quality ladder — **mutation audits, CRAP, DRY/clone detection** — belongs
to the **process tier** ([docs/PROCESS.md](PROCESS.md)): they are process
audits, run when the computed review level (L2's full battery) says so, not
manifest checks that run on every CI pass. This manifest enforces what can be
read deterministically from the source's *structure*; the process feature
governs how code is produced, reviewed, and hardened — including when the
ladder runs. (The six-pack skill that once owned the ladder is retired; the
process feature is its successor.) One owner per concern — this manifest
never lists a rule the process tier owns.

## Conventions all checks share

- Every script reads `fsd.config.json` (`--config <path>`, `--root <path>`;
  defaults: `<cwd>/fsd.config.json`, root = the config's directory).
- Exit 0 = pass, nonzero = violation; findings go to stderr, one line each,
  with a "how to fix" tail.
- Unconfigured optional checks skip with a `·` notice and exit 0 — CI stays
  green until you opt in.
- Import analysis never sees brand names; brands appear only as values inside
  `fsd.config.json` slots (`checks.singleLoader[].modules`,
  `checks.schemaDrift.command`, `checks.bundleIsolation.markers`, …).
