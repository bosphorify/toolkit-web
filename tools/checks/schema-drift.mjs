#!/usr/bin/env node
// CHECK schema-drift — the committed migrations match the schema code. Runs a
// configured generator command (brand-slotted: drizzle-kit generate, prisma
// migrate diff, atlas, …) and fails if it changes or creates anything under
// the watched paths — a generated migration means schema code drifted past
// the committed migrations. Config: checks.schemaDrift
//   { command: "npx drizzle-kit generate", watch: ["drizzle"] }
// Unconfigured → skipped (exit 0). The probe leaves the tree dirty on failure
// so you can inspect (git status shows exactly the drift).
import { execSync } from 'node:child_process';
import { loadConfig } from '../lib/fsd-core.mjs';

const { config, root } = loadConfig();
const cfg = config.checks.schemaDrift;
if (!cfg?.command || !cfg?.watch?.length) {
  process.stderr.write('· schema-drift — not configured (checks.schemaDrift), skipping\n');
  process.exit(0);
}

const status = () =>
  execSync(`git status --porcelain -- ${cfg.watch.map((w) => JSON.stringify(w)).join(' ')}`, { cwd: root, encoding: 'utf8' })
    .split('\n').filter(Boolean).sort();

const before = status();
try {
  execSync(cfg.command, { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
} catch (e) {
  process.stderr.write(`✗ schema-drift — generator command failed: ${cfg.command}\n`);
  process.exit(1);
}
const after = status();
const drift = after.filter((l) => !before.includes(l));

if (drift.length) {
  process.stderr.write(`✗ schema-drift — "${cfg.command}" produced changes under ${cfg.watch.join(', ')}:\n`);
  for (const d of drift) process.stderr.write(`    ${d}\n`);
  process.stderr.write(`  The schema code has drifted past the committed migrations. Commit the\n  generated migration (after review), or revert the schema change.\n`);
  process.exit(1);
}
process.stderr.write(`✓ schema-drift — schema code matches committed migrations (${cfg.watch.join(', ')})\n`);
