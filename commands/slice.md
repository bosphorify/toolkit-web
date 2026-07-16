---
description: Scaffold a new FSD slice (feature or entity) correct by construction
argument-hint: "<feature|entity> <kebab-name> [--no-server] [--no-state]"
---

Scaffold a new slice from the toolcase templates. Generation beats checking:
the generated structure already satisfies every gate (barrel purity, server
isolation, naming, view purity, fake/live pairing).

Parse from $ARGUMENTS: the variant (`feature` or `entity`), the slice name
(**kebab-case**; features are verb–noun like `run-report`, entities are nouns
like `document`), and flags. If the variant or name is missing or the name is
not kebab-case, ask instead of guessing.

1. Read `fsd.config.json` (repo root) for `srcDir` and the layer paths — the
   target directory is `<srcDir>/<features-or-entities-path>/<name>/`. If the
   slice already exists, stop and say so.

2. Copy the matching template tree from
   `${CLAUDE_PLUGIN_ROOT}/templates/slice/<variant>/`, replacing:
   - `__name__` in file names → the kebab name (e.g. `run-report`)
   - `{{name}}` → kebab name; `{{Name}}` → PascalCase (`RunReport`);
     `{{camelName}}` → camelCase (`runReport`);
     `{{CONST_NAME}}` → CONST_CASE (`RUN_REPORT`)
   - remaining brand slots (`{{ORM}}`, `{{PG_HOST}}`) → the values already in
     this repo's AGENTS.md, or drop the comment line if unknown.

3. Honor flags:
   - `--no-server`: skip `server/` (and remove server-only lines from the
     barrel). No fake/live pair is generated — the pairing check only fires
     on `*-live.*` files, so this stays green.
   - `--no-state`: skip `model/` (`*-store.ts`, `use-*.ts`); the wrapper then
     renders the view with static props. Keep the view + wrapper split
     regardless — the props seam is the point.

4. The ui/ segment is always generated as the split (feature variant):
   `<name>-view.tsx` (pure view: Props type + states fixture referencing the
   slice's stable-error constants) and `<name>.tsx` (wrapper wiring
   store→view). Entities get no ui/ by default — presentation of an entity
   usually belongs to the feature using it.

5. Verify: run
   `node "${CLAUDE_PLUGIN_ROOT}/tools/run-checks.mjs" --gates`
   and the repo's unit test command on the new colocated test. Both must be
   green before you report.

6. Report: the file list, the slice's public surface (barrel exports), and —
   if contract-snapshot is enabled — remind that the snapshot needs
   `--update` in the same commit.
