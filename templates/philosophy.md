# Design Philosophy

The transferable ideas behind how this codebase is built — the ones worth
carrying to the next project. Repo-specific rules (the exact layers, file
naming, testing doctrine, the dependency gate) live in `AGENTS.md`; this file is
the *why*, stated to travel.

---

## Build-time contracts beat runtime contracts

Organize code as black boxes with a public contract, and make that contract a
**type the compiler checks**. A module's boundary is its exported surface;
everything else is private. When a boundary changes and a consumer relied on the
old shape, the build breaks *before merge* — you get the decoupling of a
service-oriented split without the runtime machinery (schema registries, contract
tests) that a network boundary forces on you. The compiler is your schema
registry, for free.

The corollary: keep dependencies pointing one way — a layer imports only what is
below it. A new sideways or upward edge is new coupling; make it a **visible,
reviewable event**, not a silent rot.

*In practice:* every slice exposes an `index.ts` barrel, the typecheck is a CI
gate, and a generated import-graph fails CI when a new cross-layer edge appears.

## Segment names are roles, not domains

When you split a module by technical role (ui / state / logic / server), the
folder names describe *where code runs and what job it does* — not domain nouns.
The classic trap: **`model` is client-side state, not the database model.** In
MVC, "model" is the ORM entity; in this layout it is the opposite end of the
wire. Read a segment name as a role and you will never hunt for a database query
in the wrong place.

*In practice:* `model/` holds hooks and client stores; database code lives in
`server/`. They are siblings across the wire, not the same thing.

## One typed client, generated from the server

Give the client **one** typed entry point *derived from the server's contract*,
not a hand-written client per module. One source of truth means a wrong call is a
compile error, and the wire/auth/bundling decisions are written once, correctly.
The transport is shared infrastructure; each module owns only *how it calls* —
not its own copy of the plumbing. One socket, many appliances.

And when the same code runs in two environments, pick the environment **at build
time, not with a runtime `if`**. Deleting the unused branch during the build is
what actually keeps server-only code (drivers, secrets) out of the client bundle
— a runtime guard cannot, because both branches would still ship.

## Two lines of authorization; never trust one

Scope every query by the caller in your code **and** re-enforce the same rule in
the datastore. A forgotten `WHERE owner = ?` should be a bug, not a breach.
"The service layer is the authorization story" is precisely the single point of
failure to avoid — the second line (row-level security) is what still holds when
the first line has a hole.

## Reject by throwing when it's an error; return when it's a state

Whether "unauthenticated / empty / missing" is an *exception* or a *valid view*
is a per-operation decision, and it dictates how you reject. If signed-out has a
natural representation — an empty list, a public page — **return** it as an
ordinary value the UI renders. If it is a hard precondition failure (you cannot do
this at all), **throw**. Don't make every absence an exception, and don't launder
every real rejection into a value.

A nuance for anything sensitive: reject **before** validation, so a prober learns
"you can't" and nothing about the shape of what sits behind the gate.

## Stable, detail-free error strings are the contract

Decide the handful of error messages a caller can receive and treat them as API.
Validate at the boundary where **you** own the error shape, return one stable
string, and log the raw detail server-side where it cannot leak. A caller should
never see a stack, an internal field name, or an existence-revealing difference
between "not found" and "not allowed."

## One seam, a fake and a live adapter, chosen by env

Put every external dependency (auth, storage, third-party APIs) behind **one
interface** with an in-memory fake and a real adapter, selected by an env flag,
**fake by default**. Then the whole app runs in tests, CI, and local dev with no
database, no keys, no network — and a deterministic end-to-end suite falls out
for free. A change that breaks the fake seam is wrong by definition: the fake
*is* the contract the live adapter must honor.

## State that outlives the component lives outside it

Component-scoped state belongs in the component; state that must survive a remount
or be shared across views belongs in a **store the component subscribes to**, kept
outside the render tree. That subscription is the same mechanism the
state-management libraries use internally. And the honest reason to reach for one
of them is **fewer wasted re-renders** through fine-grained subscriptions — not
raw speed. Adopt it when re-render cost is a *measured* bottleneck, not by default.

The UI corollary is the **store/view split** — the pure-core/IO-shell idea applied
to components. A *pure view* takes everything through props and returns JSX; a
thin *wrapper* knows the store, the transport, and the host framework, and hands
plain values down. The general principle: **every dependency sits behind a seam
you can substitute** — the props seam for views, the transport seam for the
server, the adapter seam for external services. Fake/live is that principle's
transport instance; store/view is its props instance. A view you can render with
stub props is a view you can review in a grid, screenshot in CI, and test without
a running backend.

## Untrusted code runs in a sandbox it can't escape

If you execute code you did not write — user-supplied, AI-generated, third-party
— run it in an isolated context with no path back to the host: a separate origin,
no reach into the host's storage, cookies, session, or DOM, and a strict
content-security-policy on the host itself. Show the *output*, not the code. This
is what makes rendering someone else's document survivable.

---

## Two habits underneath all of it

- **Start simple; earn structure.** Don't add a layer, an abstraction, or an
  empty folder before a second real consumer needs it. Name things for their
  domain, not their mechanism.
- **Make change legible by *where* it lands.** When the architecture is black
  boxes with typed contracts, you can tell what a diff touches — and how risky it
  is — before reading a line of it. That legibility is the whole return on the
  discipline above.
