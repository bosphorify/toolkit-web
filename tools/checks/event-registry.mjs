#!/usr/bin/env node
// CHECK event-registry — telemetry stays on contract (the stable-error-strings
// doctrine applied to events). Two laws, read straight from the source:
//
// 1. REGISTRIES. Every file matching checks.analytics.registryGlob (outside
//    the emitter itself) declares its slice's vocabulary via
//    defineEvents('<namespace>', { <event>: [fields], … }): the namespace must
//    equal the owning slice's name (events are slice-namespaced), and every
//    full name `<namespace>.<event>` must be unique repo-wide.
// 2. EMIT SITES. A call to an emit function — an import from the emitter
//    module(s) (checks.analytics.emitter, string or array of srcDir-relative
//    prefixes) whose local name starts with `track` or `emit` (override:
//    checks.analytics.emitNames) — takes an event CONSTANT as its first
//    argument: a string literal there is a violation, and the constant's root
//    identifier must be imported from a registry file.
//
// Unconfigured (no checks.analytics.emitter/registryGlob) → skipped (exit 0).
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { loadConfig, collectFiles, classify, parseImports, resolveSpec, underAny } from '../lib/fsd-core.mjs';

const { config, root } = loadConfig();
const cfg = config.checks.analytics;
if (!cfg?.emitter || !cfg?.registryGlob) {
  process.stderr.write('· event-registry — not configured (checks.analytics.emitter/registryGlob), skipping\n');
  process.exit(0);
}

const { src, files } = collectFiles(config, root);
const posix = (p) => p.replaceAll('\\', '/');
const rel = (f) => posix(relative(src, f));

const emitterPrefixes = Array.isArray(cfg.emitter) ? cfg.emitter : [cfg.emitter];
const registryGlob = new RegExp(cfg.registryGlob);
const emitNames = cfg.emitNames ?? ['track', 'emit'];
const isEmitName = (name) => emitNames.some((p) => name.toLowerCase().startsWith(p.toLowerCase()));

const underEmitter = (f) => underAny(rel(f), emitterPrefixes);
const isRegistry = (f) => registryGlob.test(rel(f)) && !underEmitter(f);

// Strip comments only — string literals stay, they are what rule 2 hunts.
const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');

// Walk from an opening brace to its match; returns the body between them.
function braceBody(text, openIndex) {
  let depth = 0;
  for (let i = openIndex; i < text.length; i++) {
    if (text[i] === '{') depth += 1;
    else if (text[i] === '}' && (depth -= 1) === 0) return text.slice(openIndex + 1, i);
  }
  return null;
}

// Every defineEvents(...) declaration in a registry: { namespace, events: [names] }.
function parseRegistry(text) {
  const out = [];
  const call = /defineEvents\s*(?:<[^(]*?>)?\s*\(\s*['"]([^'"]+)['"]\s*,\s*\{/g;
  for (const m of text.matchAll(call)) {
    const body = braceBody(text, m.index + m[0].length - 1);
    if (body === null) continue;
    const events = [...body.matchAll(/(?:^|[,{\n])\s*(?:'([^']+)'|"([^"]+)"|([A-Za-z_$][\w$]*))\s*:/g)]
      .map((k) => k[1] ?? k[2] ?? k[3]);
    out.push({ namespace: m[1], events });
  }
  return out;
}

const sliceShortName = (relPath) => {
  const c = classify(relPath, config);
  return c ? c.slice.split('/').pop() : null;
};

const offenders = [];
const declared = new Map(); // full name → registry rel path
const registries = files.filter(isRegistry);

for (const file of registries) {
  const r = rel(file);
  const parsed = parseRegistry(stripComments(readFileSync(file, 'utf8')));
  if (!parsed.length) {
    offenders.push(`${r} — registry declares no defineEvents(...) vocabulary`);
    continue;
  }
  const slice = sliceShortName(r);
  for (const { namespace, events } of parsed) {
    if (slice && namespace !== slice) {
      offenders.push(`${r} — namespace '${namespace}' is not the owning slice '${slice}'`);
    }
    for (const event of events) {
      const full = `${namespace}.${event}`;
      const prior = declared.get(full);
      if (prior && prior !== r) offenders.push(`${r} — event '${full}' collides with ${prior}`);
      else declared.set(full, r);
    }
  }
}

// Emit call sites: files importing an emit-named function from the emitter.
for (const file of files) {
  if (underEmitter(file)) continue; // the emitter defines the pipe; it does not emit
  const r = rel(file);
  const text = stripComments(readFileSync(file, 'utf8'));
  const imports = parseImports(text);
  const emitFns = [];
  const importedFrom = new Map(); // local binding → resolved file
  for (const imp of imports) {
    const resolved = resolveSpec(imp.spec, file, config, src);
    if (!resolved.file) continue;
    for (const name of imp.names) {
      if (name.startsWith('* as ') || name === '(side-effect)' || name === '(dynamic)') continue;
      importedFrom.set(name, resolved.file);
      if (!imp.typeOnly && underAny(rel(resolved.file), emitterPrefixes) && isEmitName(name)) {
        emitFns.push(name);
      }
    }
  }
  for (const fn of emitFns) {
    for (const call of text.matchAll(new RegExp(`\\b${fn}\\s*\\(`, 'g'))) {
      const after = text.slice(call.index + call[0].length).replace(/^\s+/, '');
      if (after.startsWith(')')) continue; // no-arg call — not an emission
      if (/^['"`]/.test(after)) {
        offenders.push(`${r} — ${fn}(${after.slice(0, 24)}…) emits a string-literal event name`);
        continue;
      }
      const id = after.match(/^[A-Za-z_$][\w$]*/)?.[0];
      const source = id ? importedFrom.get(id) : undefined;
      if (!source) {
        offenders.push(`${r} — ${fn}(${(id ?? after.slice(0, 16)).trim()}…) first argument is not an imported registry constant`);
      } else if (!registryGlob.test(rel(source))) {
        offenders.push(`${r} — ${fn}(${id}…) constant comes from ${rel(source)}, not a registry (${cfg.registryGlob})`);
      }
    }
  }
}

if (offenders.length) {
  process.stderr.write(`✗ event-registry — ${offenders.length} violation(s):\n`);
  for (const o of offenders) process.stderr.write(`    ${o}\n`);
  process.stderr.write(`  Declare each event once in its slice's registry (defineEvents('<slice>', {…})),\n  keep names unique repo-wide, and emit only the imported constant — never a literal.\n`);
  process.exit(1);
}
process.stderr.write(`✓ event-registry — ${declared.size} event(s) across ${registries.length} registry(ies), emit sites on contract\n`);
