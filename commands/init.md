---
description: Adopt toolcase in this repo — write fsd.config.json, AGENTS.md, philosophy, debt ledger, and the CI snippet
argument-hint: "[brand notes, e.g. 'drizzle on neon, node, better-auth']"
---

Adopt the toolcase toolkit in the current repository. The per-project
footprint is deliberately minimal — exactly these files; every tool stays in
the plugin:

1. `fsd.config.json` (repo root)
2. `AGENTS.md`
3. `docs/philosophy.md`
4. `fsd-debt.json`
5. one CI snippet pasted into the existing workflow

Steps:

1. **Survey the repo.** Read the source tree: where is the source dir, what
   path alias is configured (tsconfig `paths`), which FSD layers already
   exist, where do routes live, is there a composition-root client (the
   transport socket), which package is the DB driver, where is the client
   build output, what generates migrations. If the repo is not FSD-shaped
   yet, say so and route to `/toolcase:adopt` — the brownfield path that
   moves the repo both logically and structurally into the FSD layout.
   Never present a layer mapping over the legacy tree as the end state.

2. **Fill the brand slots.** From the survey and $ARGUMENTS, determine:
   `{{PROJECT}}` (repo name), `{{ORM}}` (e.g. Drizzle, Prisma), `{{PG_HOST}}`
   (e.g. Neon, Supabase, RDS), `{{RUNTIME}}` (e.g. Node, Cloudflare Workers),
   `{{AUTH_LIB}}` (e.g. better-auth, Auth.js), `{{DB_DRIVER_PACKAGE}}`,
   `{{CLIENT_DIST_DIR}}`, `{{AUTH_SECRET_ENV_VAR}}`,
   `{{SCHEMA_GENERATE_COMMAND}}`, `{{MIGRATIONS_DIR}}`. Brand names appear
   ONLY in these slots — never invent new brand references elsewhere.

3. **Write the files** (never overwrite an existing one without showing the
   user a diff first):
   - Copy `${CLAUDE_PLUGIN_ROOT}/templates/fsd.config.json` to the repo root
     and adapt: layer paths to the real tree, sockets to the real
     composition-root paths (drop the `sockets` entries if the repo has no
     upward socket), the `checks.*` blocks to the surveyed values. Remove
     check config blocks for tools the repo doesn't have (e.g. no
     `schemaDrift` when there is no migration generator) rather than leaving
     placeholder slots.
   - Copy `${CLAUDE_PLUGIN_ROOT}/templates/AGENTS.md.template` to `AGENTS.md`
     with slots filled. If an AGENTS.md exists, merge — the template's
     sections win only where the repo has no stated law.
   - Copy `${CLAUDE_PLUGIN_ROOT}/templates/philosophy.md` to
     `docs/philosophy.md` as-is.
   - Copy `${CLAUDE_PLUGIN_ROOT}/templates/fsd-debt.json` to `fsd-debt.json`.
   - Show the user `${CLAUDE_PLUGIN_ROOT}/templates/ci.yml.snippet` and add
     the gate step to the existing CI workflow.

4. **Baseline.** Run:
   `node "${CLAUDE_PLUGIN_ROOT}/tools/fsd-graph.mjs" --summary`
   then `node "${CLAUDE_PLUGIN_ROOT}/tools/run-checks.mjs" --all`.
   For every lateral/up edge the graph reports, add a ledger line with a
   one-line reason (this is the honest starting debt, not a failure). For
   every failing gate, either fix trivially or move that check to the audit
   tier in fsd.config.json and tell the user why. Re-run `--gates` until
   green, and run
   `node "${CLAUDE_PLUGIN_ROOT}/tools/checks/contract-snapshot.mjs" --update`
   if contract-snapshot is in a tier.

5. **Report**: files written, the graph headline (slices/edges/debt count),
   which checks gate vs audit, and anything deferred.
