#!/usr/bin/env node
// CHECK bundle-isolation — post-build: the client bundle contains none of the
// configured server-only markers (driver package names, secret env var names).
// Server isolation at the source level (server-isolation.mjs) says imports
// point the right way; this proves the BUILD kept server code out of what
// ships to browsers. Config: checks.bundleIsolation { clientDir, markers }.
// If the build output is absent the check is skipped (exit 0) — order CI as
// build → bundle-isolation. Pass --strict to fail when output is missing.
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { loadConfig } from '../lib/fsd-core.mjs';

const { config, root } = loadConfig();
const cfg = config.checks.bundleIsolation;
if (!cfg?.clientDir || !cfg?.markers?.length) {
  process.stderr.write('· bundle-isolation — not configured (checks.bundleIsolation), skipping\n');
  process.exit(0);
}

const dir = join(root, cfg.clientDir);
if (!existsSync(dir)) {
  const strict = process.argv.includes('--strict');
  process.stderr.write(`${strict ? '✗' : '·'} bundle-isolation — no build output at ${cfg.clientDir}${strict ? '' : ', skipping (run the build first)'}\n`);
  process.exit(strict ? 1 : 0);
}

const findings = [];
let scanned = 0;
(function walk(d) {
  for (const name of readdirSync(d)) {
    const p = join(d, name);
    if (statSync(p).isDirectory()) { walk(p); continue; }
    if (!/\.(m?js|css|html|json|txt|map)$/.test(name)) continue;
    scanned += 1;
    const text = readFileSync(p, 'utf8');
    for (const marker of cfg.markers) {
      if (text.includes(marker)) findings.push(`${relative(root, p)}: contains "${marker}"`);
    }
  }
})(dir);

if (findings.length) {
  process.stderr.write(`✗ bundle-isolation — server-only markers in the client bundle:\n`);
  for (const f of findings) process.stderr.write(`    ${f}\n`);
  process.stderr.write(`  Fix: the import graph leaked server code into the client build — check for a\n  static import crossing the server seam, or a build-time env split that regressed.\n`);
  process.exit(1);
}
process.stderr.write(`✓ bundle-isolation — ${scanned} bundle file(s) free of ${cfg.markers.length} server-only marker(s)\n`);
