#!/usr/bin/env node
// CHECK single-loader — declared modules are imported by exactly the declared
// set of files, no more and no fewer. Config: checks.singleLoader is a list of
//   { name, modules?: [bare specifiers, prefix-matched],
//     targets?: [srcDir-relative files, resolved-import-matched],
//     loaders: [srcDir-relative files allowed to import them] }
// loaders: [] means "no production file may import this" (a forbidden module).
// This one mechanism covers: the DB driver confined to one loader, cookie IO
// confined to the auth adapters, a policy module with exactly N consumers, a
// test-only harness importable by nothing.
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { loadConfig, collectFiles, parseImports, resolveSpec } from '../lib/fsd-core.mjs';

const { config, root } = loadConfig();
const entries = config.checks.singleLoader ?? [];
const posix = (p) => p.replaceAll('\\', '/');

if (!entries.length) {
  process.stderr.write('· single-loader — no entries configured (checks.singleLoader), nothing to enforce\n');
  process.exit(0);
}

const { src, files } = collectFiles(config, root);
const moduleMatch = (spec, mods = []) => mods.some((m) => spec === m || spec.startsWith(`${m}/`));

let failed = 0;
for (const entry of entries) {
  const actual = new Set();
  for (const file of files) {
    const rel = posix(relative(src, file));
    for (const imp of parseImports(readFileSync(file, 'utf8'))) {
      if (moduleMatch(imp.spec, entry.modules)) { actual.add(rel); continue; }
      if (entry.targets?.length) {
        const r = resolveSpec(imp.spec, file, config, src, true); // any file kind (assets too)
        if (r.file && entry.targets.map(posix).includes(posix(relative(src, r.file)))) actual.add(rel);
      }
    }
  }
  const declared = new Set((entry.loaders ?? []).map(posix));
  // A declared target importing its own siblings within the target set is
  // internal composition, not a load: e.g. a frame module importing another.
  for (const t of entry.targets ?? []) if (!declared.has(posix(t))) actual.delete(posix(t));

  const extra = [...actual].filter((f) => !declared.has(f)).sort();
  const missing = [...declared].filter((f) => !actual.has(f)).sort();
  if (extra.length || missing.length) {
    failed += 1;
    process.stderr.write(`✗ single-loader[${entry.name}] — loader set drifted:\n`);
    for (const f of extra) process.stderr.write(`    UNDECLARED loader: ${f}\n`);
    for (const f of missing) process.stderr.write(`    declared but no longer loads: ${f}\n`);
  } else {
    process.stderr.write(`✓ single-loader[${entry.name}] — exactly ${declared.size} declared loader(s)\n`);
  }
}

if (failed) {
  process.stderr.write(`  Fix the import, or update checks.singleLoader in fsd.config.json if the change is deliberate.\n`);
  process.exit(1);
}
