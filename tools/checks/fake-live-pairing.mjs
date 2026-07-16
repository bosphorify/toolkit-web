#!/usr/bin/env node
// CHECK fake-live-pairing — every live adapter has a fake behind the same
// seam. Convention: a file matching *-live.<ext> must have a *-fake.<ext>
// sibling in the same directory. A pair whose fake legitimately lives
// elsewhere is declared in checks.fakeLivePairing.pairs { livePath: fakePath }
// (both srcDir-relative); the declared fake must exist. This is what keeps the
// deterministic no-credentials test story honest: a live path with no fake is
// a path the suite cannot exercise.
import { existsSync } from 'node:fs';
import { join, relative, dirname, basename } from 'node:path';
import { loadConfig, collectFiles } from '../lib/fsd-core.mjs';

const { config, root } = loadConfig();
const { src, files } = collectFiles(config, root);
const pairs = config.checks.fakeLivePairing?.pairs ?? {};
const posix = (p) => p.replaceAll('\\', '/');

const offenders = [];
let paired = 0;
for (const file of files) {
  const rel = posix(relative(src, file));
  const name = basename(rel);
  const m = name.match(/^(.*)-live(\.[a-z]+)$/);
  if (!m) continue;
  if (pairs[rel]) {
    if (existsSync(join(src, pairs[rel]))) { paired += 1; continue; }
    offenders.push(`${rel} → declared fake ${pairs[rel]} does not exist`);
    continue;
  }
  const sibling = join(dirname(file), `${m[1]}-fake${m[2]}`);
  if (existsSync(sibling)) { paired += 1; continue; }
  offenders.push(`${rel} → no ${m[1]}-fake${m[2]} sibling (and no pair declared)`);
}

if (offenders.length) {
  process.stderr.write(`✗ fake-live-pairing — ${offenders.length} live adapter(s) without a fake:\n`);
  for (const o of offenders) process.stderr.write(`    ${o}\n`);
  process.stderr.write(`  Fix: add the fake adapter behind the same interface, or declare the pair in\n  checks.fakeLivePairing.pairs if the fake lives elsewhere.\n`);
  process.exit(1);
}
process.stderr.write(`✓ fake-live-pairing — ${paired} live adapter(s), each with a fake\n`);
