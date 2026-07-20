#!/usr/bin/env node
// CHECK analytics-purity — a tracking call is a side effect, and a pure view
// takes everything through the props seam. No file matching the configured
// viewGlob (default *-view.tsx) may import the analytics emitter
// (checks.analytics.emitter — string or array of srcDir-relative prefixes) or
// a `use-analytics*` hook module. Emission belongs in the wrapper (on
// callbacks it owns) or the service; the view just invokes the callback prop.
// `import type` is always allowed. Unconfigured (no checks.analytics.emitter)
// → skipped (exit 0).
import { readFileSync } from 'node:fs';
import { relative, basename } from 'node:path';
import { loadConfig, collectFiles, parseImports, resolveSpec, underAny } from '../lib/fsd-core.mjs';

const { config, root } = loadConfig();
const cfg = config.checks.analytics;
if (!cfg?.emitter) {
  process.stderr.write('· analytics-purity — not configured (checks.analytics.emitter), skipping\n');
  process.exit(0);
}

const { src, files } = collectFiles(config, root);
const posix = (p) => p.replaceAll('\\', '/');
const rel = (f) => posix(relative(src, f));

const viewGlob = new RegExp(config.viewGlob ?? '-view\\.[jt]sx$');
const emitterPrefixes = Array.isArray(cfg.emitter) ? cfg.emitter : [cfg.emitter];
const isHook = (f) => /^use-analytics([-.]|$)/.test(basename(f));

const views = files.filter((f) => viewGlob.test(rel(f)));
const offenders = [];

for (const file of views) {
  const r = rel(file);
  for (const imp of parseImports(readFileSync(file, 'utf8'))) {
    if (imp.typeOnly) continue;
    const resolved = resolveSpec(imp.spec, file, config, src);
    if (!resolved.file) continue;
    const dst = rel(resolved.file);
    if (underAny(dst, emitterPrefixes)) {
      offenders.push(`${r} → '${imp.spec}' — a pure view imports the analytics emitter`);
    } else if (isHook(resolved.file)) {
      offenders.push(`${r} → '${imp.spec}' — a pure view imports a use-analytics hook`);
    }
  }
}

if (offenders.length) {
  process.stderr.write(`✗ analytics-purity — ${offenders.length} impure view(s):\n`);
  for (const o of offenders) process.stderr.write(`    ${o}\n`);
  process.stderr.write(`  Move the track() call to the wrapper callback (or the service); the view\n  just invokes the callback prop it is handed.\n`);
  process.exit(1);
}
process.stderr.write(`✓ analytics-purity — ${views.length} pure view(s) free of analytics side effects\n`);
