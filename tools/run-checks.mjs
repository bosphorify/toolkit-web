#!/usr/bin/env node
// toolcase orchestrator — the single CI entry point.
//
//   node tools/run-checks.mjs --gates      # CI-blocking tier: nonzero exit on any failure
//   node tools/run-checks.mjs --audits     # advisory tier: report only, always exit 0
//   node tools/run-checks.mjs --all        # both tiers (gates decide the exit code)
//   plus: --config <path> --root <path> --fail-fast
//
// Which check sits in which tier is fsd.config.json's `tiers` — promoting an
// audit to a gate is a config edit, not a code change. Check names map to
// tools/checks/<name>.mjs, except "graph-debt" → fsd-graph.mjs --check.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './lib/fsd-core.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const { config, configPath, root } = loadConfig();
const argv = process.argv.slice(2);

const scriptFor = (name) =>
  name === 'graph-debt'
    ? { path: join(here, 'fsd-graph.mjs'), extra: ['--check'] }
    : { path: join(here, 'checks', `${name}.mjs`), extra: [] };

function run(name) {
  const { path, extra } = scriptFor(name);
  if (!existsSync(path)) return { name, status: 'unknown', code: 1 };
  const r = spawnSync(process.execPath, [path, ...extra, '--config', configPath, '--root', root], {
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  return { name, status: r.status === 0 ? 'pass' : 'fail', code: r.status ?? 1 };
}

const tiers = [];
if (argv.includes('--gates') || argv.includes('--all')) tiers.push(['gate', config.tiers.gate ?? []]);
if (argv.includes('--audits') || argv.includes('--all')) tiers.push(['audit', config.tiers.audit ?? []]);
if (!tiers.length) {
  process.stderr.write('usage: node tools/run-checks.mjs --gates | --audits | --all [--fail-fast] [--config <path>] [--root <path>]\n');
  process.exit(2);
}

let gateFailures = 0;
const results = [];
for (const [tier, names] of tiers) {
  process.stderr.write(`\n━━ ${tier}s (${names.length}) ━━\n`);
  for (const name of names) {
    const r = run(name);
    results.push({ ...r, tier });
    if (r.status === 'unknown') process.stderr.write(`✗ ${name} — no such check (tools/checks/${name}.mjs)\n`);
    if (tier === 'gate' && r.status !== 'pass') {
      gateFailures += 1;
      if (argv.includes('--fail-fast')) break;
    }
  }
  if (argv.includes('--fail-fast') && gateFailures) break;
}

process.stderr.write('\n━━ summary ━━\n');
for (const r of results) {
  process.stderr.write(`  ${r.status === 'pass' ? '✓' : '✗'} [${r.tier}]  ${r.name}\n`);
}
const auditFailures = results.filter((r) => r.tier === 'audit' && r.status !== 'pass').length;
if (auditFailures) process.stderr.write(`  (${auditFailures} advisory audit finding(s) — not blocking)\n`);
process.stderr.write(gateFailures ? `\n✗ ${gateFailures} gate(s) failed\n` : '\n✓ all gates green\n');
process.exit(gateFailures ? 1 : 0);
