#!/usr/bin/env node
// CHECK env-discipline — `process.env` (and import.meta.env) is read only in
// declared modules (checks.envDiscipline.allow, srcDir-relative). Everything
// else receives configuration as parameters, so the env surface of the app is
// one greppable, reviewable list. String/comment contents are stripped first,
// so a 'process.env.X' key inside a bundler define map does not count.
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { loadConfig, collectFiles, stripNonCode, underAny } from '../lib/fsd-core.mjs';

const { config, root } = loadConfig();
const { src, files } = collectFiles(config, root);
const allow = config.checks.envDiscipline?.allow ?? [];
const posix = (p) => p.replaceAll('\\', '/');
const PATTERN = /\bprocess\.env\b|\bimport\.meta\.env\b/;

const offenders = [];
const used = new Set();
for (const file of files) {
  const rel = posix(relative(src, file));
  if (!PATTERN.test(stripNonCode(readFileSync(file, 'utf8')))) continue;
  if (underAny(rel, allow)) { used.add(allow.find((a) => underAny(rel, [a]))); continue; }
  offenders.push(rel);
}

if (offenders.length) {
  process.stderr.write(`✗ env-discipline — ${offenders.length} undeclared module(s) read the environment:\n`);
  for (const o of offenders) process.stderr.write(`    ${o}\n`);
  process.stderr.write(`  Fix: pass config in as a parameter from a declared module, or (if this module\n  is genuinely an env seam) add it to checks.envDiscipline.allow.\n`);
  process.exit(1);
}
// The allow list is an exact ledger (same doctrine as the debt ledger): an
// entry that no longer reads env must be removed, so the list never overstates
// the surface.
const stale = allow.filter((a) => !used.has(a));
if (stale.length) {
  process.stderr.write(`✗ env-discipline — ${stale.length} allow entr(y/ies) no longer read env — remove from checks.envDiscipline.allow:\n`);
  for (const s of stale) process.stderr.write(`    ${s}\n`);
  process.exit(1);
}
process.stderr.write(`✓ env-discipline — env reads confined to ${allow.length} declared module(s)\n`);
