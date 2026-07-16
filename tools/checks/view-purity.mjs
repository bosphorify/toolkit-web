#!/usr/bin/env node
// CHECK view-purity — a pure view stays pure. Files matching *-view.tsx (or
// the configured viewGlob) take everything through the props seam: they may
// import only the configured allowlist — by default react and the shared/ui
// path prefix (config: "viewImports", srcDir-relative prefixes for internal
// imports; bare package names allowed via "viewPackages", default ["react"]).
// Never a store, never the transport client, never a host-framework wrapper.
// That is what makes every view renderable in isolation: the app, the
// workbench grid, a screenshot harness. `import type` is always allowed.
import { readFileSync } from 'node:fs';
import { relative, basename } from 'node:path';
import { loadConfig, collectFiles, parseImports, resolveSpec, underAny } from '../lib/fsd-core.mjs';

const { config, root } = loadConfig();
const { src, files } = collectFiles(config, root);
const posix = (p) => p.replaceAll('\\', '/');

const viewGlob = new RegExp(config.viewGlob ?? '-view\\.[jt]sx$');
const viewImports = config.viewImports ?? ['shared/ui'];
const viewPackages = config.viewPackages ?? ['react'];
const pkgOk = (spec) => viewPackages.some((p) => spec === p || spec.startsWith(`${p}/`));

const views = files.filter((f) => viewGlob.test(posix(relative(src, f))));
const offenders = [];

for (const file of views) {
  const rel = posix(relative(src, file));
  for (const imp of parseImports(readFileSync(file, 'utf8'))) {
    if (imp.typeOnly) continue;
    const r = resolveSpec(imp.spec, file, config, src);
    if (r.external) {
      if (!pkgOk(r.external)) offenders.push(`${rel} → '${imp.spec}' (package outside viewPackages)`);
      continue;
    }
    if (!r.file) continue;
    const dstRel = posix(relative(src, r.file));
    // Another pure view is fine (views compose views); anything else must be allowlisted.
    if (viewGlob.test(dstRel) || underAny(dstRel, viewImports)) continue;
    offenders.push(`${rel} → '${imp.spec}' (${imp.names.join(', ')}) — not in viewImports`);
  }
}

if (offenders.length) {
  process.stderr.write(`✗ view-purity — ${offenders.length} impure import(s) in pure views:\n`);
  for (const o of offenders) process.stderr.write(`    ${o}\n`);
  process.stderr.write(`  A *-view file takes everything through props. Move the store/transport/framework\n  wiring to the wrapper component, or pass the value in as a prop.\n`);
  process.exit(1);
}
process.stderr.write(`✓ view-purity — ${views.length} pure view(s), imports confined to the allowlist\n`);
