# Toolcase design and implementation review

This note separates behavior visible in the repository from architectural
intent that is documented but not mechanically established.

## Executive view

Toolcase's strongest idea is to make architecture observable and ratcheted:
classify the source tree from one config, derive the import graph, allow only
explicit debt, and bind review evidence to the exact diff. It applies FSD to a
full-stack TypeScript monolith rather than only to React components. That claim
is substantially represented in code, but framework compatibility and the
Gherkin-first process are presently workflow guidance rather than verified
integrations. TanStack Start is the assumed shape; Next.js should not yet be
presented as supported without a preset and boundary tests.

Labels below mean:

- **Verified** — implemented by a script or generated template in this repo.
- **Stated** — required by documentation/agent workflow, but not enforced here.
- **Not established** — no implementation fixture or validation in this repo.

## FSD beyond the frontend

**Verified.** `tools/lib/fsd-core.mjs` classifies every configured `.ts`/`.tsx`
file into a layer, slice, and segment, including `server/`, and builds runtime
and type-only cross-slice edges. `tools/fsd-graph.mjs --check` compares
lateral/upward edges with an exact debt ledger. Configured transport sockets
and consumer-specific `server/@x` surfaces are separately classified. Root and
server barrels are extracted for contract snapshots. The feature/entity
templates place pure policy in `lib/`, client state in `model/`, UI in `ui/`,
and IO in `server/`.

This is genuinely broader than frontend folder organization: the same
dependency direction and public-surface rules cover service code, adapters,
database loaders, analytics relays, and route composition.

**Strength.** The graph is brand-agnostic and zero-dependency; the exact-ledger
rule catches both new debt and stale exemptions. `single-loader` generalizes
well from database-driver confinement to any uniquely owned infrastructure.

**Risk.** The parser is regex-based. It understands common static, side-effect,
and string-literal dynamic imports, but not `require`, computed imports,
multiple tsconfig aliases, package export maps, or framework compiler
semantics. `shared` peers are broadly lawful when `peersAllowed` is true, which
can hide a shared-infrastructure knot. A layer configured as one slice (the
default `pages` layer) also makes internal route-to-route coupling invisible.

**Improve.** Add fixture-driven tests for the resolver/classifier and use the
TypeScript compiler API (or an optional parser adapter) for imports. Offer a
strict shared mode and per-route page slices. Validate config ambiguity, such
as overlapping paths, duplicate ranks, unknown tiers, and overly broad
exemptions.

## Server-side behavior

**Verified.**

- `server-isolation` rejects static runtime imports of `server/` modules from
  non-server code, while allowing `import type` and dynamic imports.
- `barrel-purity` prevents a client-safe root barrel from re-exporting runtime
  server code.
- `single-loader`, `env-discipline`, `secret-hygiene`, and `bundle-isolation`
  cover loader ownership, env access, tracked secrets, and post-build marker
  leakage.
- Feature templates validate in a pure decision function, select fake by
  default and live by explicit env mode, and normalize live failures to a
  stable error.
- Entity templates scope fake records by owner and make “missing” and
  “not-owned” indistinguishable.

**Stated.** Two-line authorization (service scoping plus database RLS),
owner-bound signed references, authorization-before-validation, and fake/live
behavioral parity are engineering law, but no check proves them. The
`fake-live-pairing` check proves only that a sibling or declared fake file
exists; it does not prove a shared interface or equivalent behavior.

**Risk.** Every configured dynamic import is treated as a safe server seam,
although a bundler may still expose or reject it. Default exemptions include
all routes and `app`, so a framework preset can accidentally exempt a large
part of the product. The generated live adapters are intentional TODO stubs;
their security properties depend on the adopting project and its tests.

**Improve.** Require live/fake adapters to `satisfies` one exported interface,
add contract tests that execute both adapters, narrow exemptions to concrete
entry files, and make transport-seam patterns framework-specific. Add optional
checks for server-only directives/packages and for sensitive services missing
an authorization test tag.

## TanStack Start routing and Next.js compatibility

**TanStack Start — represented, not integrated.** The default config maps
`src/routes` to the pages layer, `router.tsx` and `server.ts` to app
composition, and app API/server paths to transport sockets. The presser
example excludes `routeTree.gen.ts` and names concrete route files. The law
describes one typed client derived from the composed router, which matches the
TanStack Start style.

There is no TanStack package dependency, route generator, sample application,
or executable routing compatibility test here. Toolcase observes the resulting
source layout; it does not implement routing.

**Next.js — not established.** The config engine can describe arbitrary paths,
so a project could manually map `app/` or `pages/`. However, no Next.js preset,
example, or test exists. The default meaning of FSD `app` conflicts with the
Next App Router's `app/` route tree, and the default `serverIsolation.exempt:
["app"]` would be too broad. Toolcase does not interpret React Server
Components, `"use client"`, `"use server"`, Server Actions, Route Handlers, or
Next's generated boundaries. A dynamic import is not a general replacement for
those seams.

**Improve.** Ship separate `tanstack-start` and `next-app-router` config
presets plus tiny fixture apps run in CI. For Next.js, model route groups and
private folders explicitly, narrow exemptions to route handlers/composition
files, and add directive-aware client/server checks. Until those land, describe
Next.js as “configurable in principle,” not compatible.

## Gherkin-first specification workflow

**Stated.** `$toolcase-spec` / `/toolcase:spec` requires a spec before build,
deterministic scenarios, stable contract strings, adversarial trust-boundary
cases, and a pending acceptance skeleton. A concrete scoped request supplies
intent authority under safe-local autonomy; only genuine product-policy
ambiguity interrupts before build. Build binds those scenarios before review.
The generated `AGENTS.md` names
`features/*.feature` as the default contract home.

**Not established.** Toolcase contains no Gherkin parser, `.feature` template,
step-binding generator, acceptance harness adapter, example feature, or check
that implementation covers scenarios and stable strings. The command is
deliberately adaptive (“Gherkin where the repo uses it”), while the law says
Gherkin is unconditional; that policy needs one answer.

There is also a concrete review ambiguity: `review-level.mjs` treats
`.feature` as docs-like, so a behavior-contract-only change can compute L0 and
need no receipt. That may be intentional for prose, but it is weak for
executable specifications.

**Improve.** Add a minimal feature template and configurable harness adapters,
lint deterministic scenarios/example tables, verify that pending scenarios are
bound before ship, and make `.feature` changes at least L1 (or configurable).
Add a contract-string registry check linking scenario literals to exported
constants.

## Process and validation gaps

**Verified.** Review level and diff hash are computed from tracked and untracked
changes; receipts are accepted only for the same hash and a sufficient level.
Gates and audits are tiered in config, and `ship` refuses a missing, stale,
failed, or under-level receipt.

**Strength.** Risk selection is deterministic while the review itself remains
judgment-based. The flywheel rule—turn findings into checks or documented
declines—is a good mechanism for evolving the toolkit.

**Gap.** README reports successful dogfooding and negative verification, but
the referenced presser source and deliberate violation fixture are not included,
so those claims are not reproducible from this repository alone. Several
planned checks are documented without implementations, and audit-tier defaults
may be mistaken for guarantees.

**Improve.** Commit a small positive/negative fixture matrix and run every
implemented check in CI; label external dogfood evidence with the commit/tool
version that produced it. Add self-tests for graph edge kinds, stale ledgers,
route presets, receipt invalidation, and generated slice output.

## Recommended discussion decisions

1. Is Toolcase a TanStack Start toolkit with a config-driven core, or a
   framework-neutral toolkit? The latter requires maintained presets and
   fixtures, not only configurable paths.
2. Is Gherkin mandatory or preferred when already present? Align the command,
   generated law, and review-level treatment.
3. Should dynamic imports be universally sanctioned, or only at declared
   framework transport seams?
4. Which stated security laws must become executable checks or contract tests
   before they are advertised as guarantees?
5. Should routes remain one `pages` slice, or should the graph expose
   route/page-level coupling?
