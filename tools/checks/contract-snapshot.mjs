#!/usr/bin/env node
// CHECK contract-snapshot — the public surface of every slice (root + server
// barrel exports) matches the committed snapshot. A changed export is a
// contract change: visible in review as a one-line snapshot diff, never a
// silent break of downstream consumers.
//
//   node tools/checks/contract-snapshot.mjs            # verify (CI)
//   node tools/checks/contract-snapshot.mjs --update   # rewrite the snapshot
// Config: checks.contractSnapshot.file (default "fsd-contracts.json",
// project-root-relative, committed).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, isAbsolute } from 'node:path';
import { loadConfig, buildGraph } from '../lib/fsd-core.mjs';

const { config, root } = loadConfig();
const file = config.checks.contractSnapshot?.file ?? 'fsd-contracts.json';
const path = isAbsolute(file) ? file : join(root, file);

const graph = buildGraph(config, root);
const current = {};
for (const s of graph.slices) {
  if (s.contract.root === null && s.contract.server === null) continue;
  current[s.id] = {
    ...(s.contract.root !== null && { root: [...s.contract.root].sort() }),
    ...(s.contract.server !== null && { server: [...s.contract.server].sort() }),
  };
}

if (process.argv.includes('--update')) {
  writeFileSync(path, `${JSON.stringify(current, null, 2)}\n`);
  process.stderr.write(`✓ contract-snapshot — wrote ${file} (${Object.keys(current).length} slices). Commit it.\n`);
  process.exit(0);
}

if (!existsSync(path)) {
  process.stderr.write(`✗ contract-snapshot — no snapshot at ${file}.\n  Run: node tools/checks/contract-snapshot.mjs --update  (then commit the file)\n`);
  process.exit(1);
}

const committed = JSON.parse(readFileSync(path, 'utf8'));
const diffs = [];
const sliceIds = new Set([...Object.keys(current), ...Object.keys(committed)]);
for (const id of [...sliceIds].sort()) {
  const a = committed[id], b = current[id];
  if (!a) { diffs.push(`+ new slice surface: ${id}`); continue; }
  if (!b) { diffs.push(`- slice surface gone: ${id}`); continue; }
  for (const kind of ['root', 'server']) {
    const olds = a[kind] ?? [], news = b[kind] ?? [];
    for (const n of news.filter((x) => !olds.includes(x))) diffs.push(`+ ${id} (${kind}): ${n}`);
    for (const o of olds.filter((x) => !news.includes(x))) diffs.push(`- ${id} (${kind}): ${o}`);
  }
}

if (diffs.length) {
  process.stderr.write(`✗ contract-snapshot — public surface drifted from ${file}:\n`);
  for (const d of diffs) process.stderr.write(`    ${d}\n`);
  process.stderr.write(`  If the contract change is intended: re-run with --update and commit the diff.\n`);
  process.exit(1);
}
process.stderr.write(`✓ contract-snapshot — ${Object.keys(current).length} slice surfaces match ${file}\n`);
