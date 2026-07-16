#!/usr/bin/env node
// FSD dependency-graph extractor: computes the slice graph (boxes) and every
// cross-slice import (cables) straight from the source, so the repo map can
// never drift from the code — regenerate instead of redraw. Fully config-driven
// (fsd.config.json): no source dir, alias, layer name, socket, or @x path is
// hardcoded.
//
//   node tools/fsd-graph.mjs                      # JSON to stdout
//   node tools/fsd-graph.mjs --summary            # + human table to stderr
//   node tools/fsd-graph.mjs --check              # gate debt edges vs the ledger (CI)
//   node tools/fsd-graph.mjs --changed [gitref]   # blast radius of a diff (default HEAD)
//   node tools/fsd-graph.mjs --html [out.html]    # self-contained interactive map
//   all modes: --config <fsd.config.json> --root <project root>
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execSync } from 'node:child_process';
import { loadConfig, buildGraph, classify } from './lib/fsd-core.mjs';
import { renderHtml } from './lib/html-page.mjs';

const { config, root } = loadConfig();
const out = buildGraph(config, root);
const argv = process.argv.slice(2);

const warnUnclassified = () => {
  if (!out.unclassified.length) return;
  process.stderr.write(`\n! ${out.unclassified.length} file(s) match no layer in fsd.config.json (excluded from the graph):\n`);
  for (const f of out.unclassified.slice(0, 10)) process.stderr.write(`    ${f}\n`);
};

// ── --check: gate the debt-edge set against the committed ledger ────────────
// Debt = every lateral (same-layer peer) or upward (against the layer stack)
// runtime edge. The ledger is the EXACT allowed set; this exits nonzero if
// reality drifts from it in either direction, so a new debt cable is a
// reviewable event and a paid-down edge forces a one-line ledger update.

if (argv.includes('--check')) {
  const ledgerPath = join(root, config.debtLedger);
  const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8')).allow;
  const allow = new Map(ledger.map((d) => [`${d.from} -> ${d.to}`, d.reason]));
  const debt = out.edges.filter((e) => e.kind === 'lateral' || e.kind === 'up');
  const sanctioned = out.edges.filter((e) => e.kind === 'sanctioned');
  const transport = out.edges.filter((e) => e.kind === 'transport');
  const actual = new Map(debt.map((e) => [`${e.from} -> ${e.to}`, e]));

  const added = [...actual.keys()].filter((k) => !allow.has(k)); // new drift
  const paid = [...allow.keys()].filter((k) => !actual.has(k)); // debt removed

  const lines = [`\nFSD debt gate — ${debt.length} lateral/upward edge(s), ${allow.size} in ledger, ${transport.length} transport, ${sanctioned.length} sanctioned @x`];
  for (const [k, e] of actual) lines.push(`  ${allow.has(k) ? 'ok ' : 'NEW'}  ${e.kind.padEnd(9)} ${k}`);
  for (const e of sanctioned) lines.push(`  --   sanctioned @x  ${e.from} -> ${e.to}  (${e.names.slice(0, 4).join(', ')})`);
  process.stderr.write(`${lines.join('\n')}\n`);
  warnUnclassified();

  if (added.length) {
    process.stderr.write(`\n✗ ${added.length} NEW cross-slice debt edge(s) — not in ${config.debtLedger}:\n`);
    for (const k of added) {
      const e = actual.get(k);
      process.stderr.write(`    ${k}  (${e.typeOnly ? 'type-only; ' : ''}${e.count}: ${e.names.slice(0, 6).join(', ')})\n`);
      process.stderr.write(`      → ${e.samples[0] ?? ''}\n`);
    }
    process.stderr.write(`\n  Fix the coupling, or (if intentional and transitional) add each edge to\n  ${config.debtLedger} with a reason. See AGENTS.md "Import direction".\n`);
  }
  if (paid.length) {
    process.stderr.write(`\n✓ ${paid.length} ledger edge(s) no longer exist — debt paid down 🎉\n`);
    for (const k of paid) process.stderr.write(`    ${k}  — remove this line from ${config.debtLedger}\n`);
  }
  if (!added.length && !paid.length) process.stderr.write(`\n✓ no drift — the debt ledger matches the source.\n`);
  process.exit(added.length || paid.length ? 1 : 0);
}

// ── --changed [gitref]: blast radius of a diff ───────────────────────────────
// diff → touched slices → downstream dependents via reverse edges → suggested
// test scope. A view, not a gate: always exits 0.

if (argv.includes('--changed')) {
  const i = argv.indexOf('--changed');
  const ref = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : 'HEAD';
  const gitOut = execSync(`git diff --name-only ${ref} -- ${config.srcDir}`, { cwd: root, encoding: 'utf8' });
  const changedFiles = gitOut.split('\n').filter(Boolean);

  const touched = new Map(); // slice → [files]
  for (const f of changedFiles) {
    const rel = f.startsWith(`${config.srcDir}/`) ? f.slice(config.srcDir.length + 1) : f;
    const c = classify(rel, config);
    if (!c) continue;
    if (!touched.has(c.slice)) touched.set(c.slice, []);
    touched.get(c.slice).push(rel);
  }

  // Reverse edges: who depends on a touched slice (runtime edges only —
  // type-only edges are erased at build and cannot break behavior).
  const dependents = new Map(); // slice → Set(direct dependents)
  for (const e of out.edges) {
    if (e.typeOnly) continue;
    if (!dependents.has(e.to)) dependents.set(e.to, new Set());
    dependents.get(e.to).add(e.from);
  }
  const affected = new Map(); // slice → distance (0 = touched)
  const queue = [...touched.keys()].map((s) => [s, 0]);
  while (queue.length) {
    const [s, d] = queue.shift();
    if (affected.has(s) && affected.get(s) <= d) continue;
    affected.set(s, d);
    for (const dep of dependents.get(s) ?? []) queue.push([dep, d + 1]);
  }

  const sliceDirs = new Map(out.slices.map((s) => [s.id, s.dir ? `${config.srcDir}/${s.dir}` : config.srcDir]));

  const report = {
    ref,
    changedFiles,
    touched: Object.fromEntries([...touched.entries()]),
    affected: [...affected.entries()]
      .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
      .map(([slice, distance]) => ({ slice, distance, dir: sliceDirs.get(slice) ?? null })),
    suggestedTestScope: [...affected.keys()].map((s) => sliceDirs.get(s)).filter(Boolean).sort(),
  };
  process.stdout.write(JSON.stringify(report, null, 2));

  const lines = [`\nBlast radius vs ${ref} — ${changedFiles.length} changed file(s), ${touched.size} touched slice(s), ${affected.size} affected total`];
  for (const { slice, distance } of report.affected) {
    lines.push(`  ${distance === 0 ? 'touched   ' : `depends ×${distance}`}  ${slice}`);
  }
  if (affected.size) {
    lines.push(`\n  suggested test scope:`);
    for (const d of report.suggestedTestScope) lines.push(`    ${d}`);
  } else lines.push('  (no source slices touched)');
  process.stderr.write(`${lines.join('\n')}\n`);
  warnUnclassified();
  process.exit(0);
}

// ── --html [out]: self-contained interactive graph page ─────────────────────

if (argv.includes('--html')) {
  const i = argv.indexOf('--html');
  const target = resolve(argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : 'fsd-graph.html');
  const layers = Object.entries(config.layers)
    .sort((a, b) => a[1].rank - b[1].rank)
    .map(([name, def]) => ({ name, rank: def.rank, peersAllowed: !!def.peersAllowed }));
  writeFileSync(target, renderHtml(out, layers, { workbenchRoute: config.workbenchRoute ?? null }));
  process.stderr.write(`wrote ${target} — ${out.slices.length} slices, ${out.edges.length} edges\n`);
  process.exit(0);
}

// ── Default: JSON, plus a human table with --summary ────────────────────────

process.stdout.write(JSON.stringify(out, null, 2));

if (argv.includes('--summary')) {
  const rows = out.edges.map((e) => `  ${e.kind.padEnd(9)} ${e.typeOnly ? 'type ' : '     '} ${e.from} -> ${e.to}  (${e.count}: ${e.names.slice(0, 5).join(', ')}${e.names.length > 5 ? ', ...' : ''})`);
  process.stderr.write(`\n${out.slices.length} slices, ${out.edges.length} cross-slice edges\n${rows.join('\n')}\n`);
  warnUnclassified();
}
