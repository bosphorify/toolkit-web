#!/usr/bin/env node
// CHECK barrel-purity — a slice's root index barrel may re-export TYPES from
// server code, never runtime server code. The client-safe surface is the root
// barrel; runtime server exports belong in the slice's <server>/index barrel.
import { readFileSync, existsSync } from 'node:fs';
import { join, relative, dirname, resolve } from 'node:path';
import {
  loadConfig, collectFiles, parseImports, resolveSpec, inServerSegment,
} from '../lib/fsd-core.mjs';

const { config, root } = loadConfig();
const { src, files } = collectFiles(config, root);
const posix = (p) => p.replaceAll('\\', '/');

// Root barrels = index.<ext> files that are NOT inside a server segment.
const barrels = files.filter((f) => {
  const rel = posix(relative(src, f));
  return /(^|\/)index\.[jt]sx?$/.test(rel) && !inServerSegment(rel, config);
});

const offenders = [];
for (const barrel of barrels) {
  const rel = posix(relative(src, barrel));
  const text = readFileSync(barrel, 'utf8');
  // `export * from './server...'` re-exports runtime values wholesale.
  for (const m of text.matchAll(/export\s+\*\s+from\s+['"]([^'"]+)['"]/g)) {
    const r = resolveSpec(m[1], barrel, config, src);
    if (r.file && inServerSegment(posix(relative(src, r.file)), config)) {
      offenders.push(`${rel} → export * from '${m[1]}' (runtime re-export of server code)`);
    }
  }
  for (const imp of parseImports(text)) {
    if (imp.typeOnly) continue;
    const r = resolveSpec(imp.spec, barrel, config, src);
    if (!r.file) continue;
    if (inServerSegment(posix(relative(src, r.file)), config)) {
      offenders.push(`${rel} → '${imp.spec}' (${imp.names.join(', ')}) — not type-only`);
    }
  }
}

if (offenders.length) {
  process.stderr.write(`✗ barrel-purity — ${offenders.length} root barrel(s) re-export runtime server code:\n`);
  for (const o of offenders) process.stderr.write(`    ${o}\n`);
  process.stderr.write(`  Fix: make it \`export type { … }\`, or move the export to the slice's server barrel.\n`);
  process.exit(1);
}
process.stderr.write(`✓ barrel-purity — ${barrels.length} root barrel(s) export only types from server code\n`);
