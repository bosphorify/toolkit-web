#!/usr/bin/env node
// CHECK server-isolation — nothing outside a server segment statically
// runtime-imports server code. `import type` is always allowed (erased at
// build); dynamic `import()` is the sanctioned seam for crossing the boundary
// from client-reachable code. Exemptions (framework entry, route handlers,
// build plugins, the composition root) come from config:
// checks.serverIsolation.exempt — path prefixes relative to srcDir.
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import {
  loadConfig, collectFiles, parseImports, resolveSpec, inServerSegment, underAny,
} from '../lib/fsd-core.mjs';

const { config, root } = loadConfig();
const { src, files } = collectFiles(config, root);
const exempt = config.checks.serverIsolation?.exempt ?? [];
const posix = (p) => p.replaceAll('\\', '/');

const offenders = [];
for (const file of files) {
  const rel = posix(relative(src, file));
  if (inServerSegment(rel, config) || underAny(rel, exempt)) continue;
  for (const imp of parseImports(readFileSync(file, 'utf8'))) {
    if (imp.typeOnly || imp.dynamic) continue;
    const r = resolveSpec(imp.spec, file, config, src);
    if (!r.file) continue;
    const dstRel = posix(relative(src, r.file));
    if (inServerSegment(dstRel, config)) offenders.push(`${rel} → ${imp.spec}`);
  }
}

if (offenders.length) {
  process.stderr.write(`✗ server-isolation — ${offenders.length} client-reachable module(s) statically import server code:\n`);
  for (const o of offenders) process.stderr.write(`    ${o}\n`);
  process.stderr.write(`  Fix: move the code into a ${config.serverSegments[0]}/ segment, cross via dynamic import()\n  behind the transport seam, or make the import \`import type\`.\n`);
  process.exit(1);
}
process.stderr.write(`✓ server-isolation — no client-side static import of server segments (${files.length} files)\n`);
