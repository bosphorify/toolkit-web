#!/usr/bin/env node
// CHECK naming — the file-naming conventions, one place:
//   1. kebab-case file names (dots allowed for role suffixes: x.service.ts,
//      x.router.ts). Framework-named trees (e.g. file-based routes) are
//      exempted via checks.naming.exempt (path prefixes, srcDir-relative).
//   2. a use-*.ts(x) file exports a use* hook — the file name promises a
//      hook; the export must keep the promise.
//   3. no runtime React import inside lib/ segments — lib/ is pure logic;
//      components and hooks live in ui/ and model/. Reviewed exceptions:
//      checks.naming.libReactExempt.
import { readFileSync } from 'node:fs';
import { relative, basename } from 'node:path';
import { loadConfig, collectFiles, parseImports, underAny } from '../lib/fsd-core.mjs';

const { config, root } = loadConfig();
const { src, files } = collectFiles(config, root);
const cfg = config.checks.naming ?? {};
const exempt = cfg.exempt ?? [];
const libReactExempt = cfg.libReactExempt ?? [];
const posix = (p) => p.replaceAll('\\', '/');

const KEBAB = /^(?:@?[a-z0-9]+(?:-[a-z0-9]+)*)(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)*\.[a-z]+$/;
const offenders = [];

for (const file of files) {
  const rel = posix(relative(src, file));
  if (underAny(rel, exempt)) continue;
  const name = basename(rel);

  if (!KEBAB.test(name)) offenders.push(`${rel} — not kebab-case`);

  if (/^use-.+\.[jt]sx?$/.test(name)) {
    const text = readFileSync(file, 'utf8');
    const exportsHook = /export\s+(?:function|const)\s+use[A-Z]\w*/.test(text)
      || /export\s*\{[^}]*\buse[A-Z]\w*/.test(text);
    if (!exportsHook) offenders.push(`${rel} — a use-* file must export a use* hook`);
  }

  if (/(^|\/)lib\//.test(rel) && !libReactExempt.map(posix).includes(rel)) {
    for (const imp of parseImports(readFileSync(file, 'utf8'))) {
      if (imp.typeOnly) continue;
      if (imp.spec === 'react' || imp.spec.startsWith('react/') || imp.spec === 'react-dom' || imp.spec.startsWith('react-dom/')) {
        offenders.push(`${rel} — runtime React import in a lib/ segment (pure logic only)`);
      }
    }
  }
}

if (offenders.length) {
  process.stderr.write(`✗ naming — ${offenders.length} violation(s):\n`);
  for (const o of offenders) process.stderr.write(`    ${o}\n`);
  process.exit(1);
}
process.stderr.write(`✓ naming — ${files.length} files: kebab-case, use-* exports its hook, lib/ React-free\n`);
