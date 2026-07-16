#!/usr/bin/env node
// CHECK cycles — no slice-level circular runtime imports. The layer rank
// rules already forbid most cycles; this catches the remainder: loops through
// peersAllowed layers (shared/* composing shared/*) and through sanctioned @x
// edges. Two edge kinds are excluded: type-only (erased at build — no runtime
// cycle) and transport (the declared socket IS the deliberate composition-root
// loop: app imports every slice to compose the router, slices import the
// derived typed client back — sanctioning the socket sanctions that loop;
// any other cycle is real coupling and fails).
import { loadConfig, buildGraph } from '../lib/fsd-core.mjs';

const { config, root } = loadConfig();
const graph = buildGraph(config, root);

const adj = new Map();
for (const e of graph.edges) {
  if (e.typeOnly || e.kind === 'transport') continue;
  if (!adj.has(e.from)) adj.set(e.from, []);
  adj.get(e.from).push(e.to);
}

const WHITE = 0, GRAY = 1, BLACK = 2;
const color = new Map([...adj.keys()].map((k) => [k, WHITE]));
const stack = [];
const cycles = [];

function dfs(u) {
  color.set(u, GRAY);
  stack.push(u);
  for (const v of adj.get(u) ?? []) {
    if ((color.get(v) ?? WHITE) === GRAY) {
      cycles.push([...stack.slice(stack.indexOf(v)), v]);
    } else if ((color.get(v) ?? WHITE) === WHITE) {
      dfs(v);
    }
  }
  stack.pop();
  color.set(u, BLACK);
}
for (const u of adj.keys()) if (color.get(u) === WHITE) dfs(u);

if (cycles.length) {
  process.stderr.write(`✗ cycles — ${cycles.length} slice-level import cycle(s):\n`);
  for (const c of cycles) process.stderr.write(`    ${c.join(' → ')}\n`);
  process.stderr.write(`  Fix: extract the shared part downward, or invert the weaker dependency.\n`);
  process.exit(1);
}
process.stderr.write(`✓ cycles — ${graph.slices.length} slices, no runtime import cycle\n`);
