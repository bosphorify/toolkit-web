#!/usr/bin/env node
// CHECK pii-guard — event payload field names, audited against the configured
// denylist (checks.analytics.piiDenylist). Registries (files matching
// checks.analytics.registryGlob) declare each event's payload fields in
// defineEvents(slice, { event: ['field', …] }); a field is flagged when any
// of its words (split on `_` and camelCase humps, lowercased) equals a
// denylist entry — UNLESS the field's last word is a metric (length, count,
// size, chars, total, num, hash): `prompt` fails, `prompt_length` passes —
// lengths/counts/enums are exactly what telemetry should carry. Heuristic by
// nature; an audit, honestly. Unconfigured → skipped (exit 0).
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { loadConfig, collectFiles, underAny } from '../lib/fsd-core.mjs';

const { config, root } = loadConfig();
const cfg = config.checks.analytics;
if (!cfg?.registryGlob || !cfg?.piiDenylist?.length) {
  process.stderr.write('· pii-guard — not configured (checks.analytics.registryGlob/piiDenylist), skipping\n');
  process.exit(0);
}

const { src, files } = collectFiles(config, root);
const posix = (p) => p.replaceAll('\\', '/');
const rel = (f) => posix(relative(src, f));

const registryGlob = new RegExp(cfg.registryGlob);
const emitterPrefixes = cfg.emitter ? (Array.isArray(cfg.emitter) ? cfg.emitter : [cfg.emitter]) : [];
const denylist = new Set(cfg.piiDenylist.map((w) => w.toLowerCase()));
const METRIC_TAILS = new Set(['length', 'count', 'size', 'chars', 'total', 'num', 'hash']);

const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');

function braceBody(text, openIndex) {
  let depth = 0;
  for (let i = openIndex; i < text.length; i++) {
    if (text[i] === '{') depth += 1;
    else if (text[i] === '}' && (depth -= 1) === 0) return text.slice(openIndex + 1, i);
  }
  return null;
}

const words = (field) =>
  field
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[_\s]+/)
    .filter(Boolean);

function flagged(field) {
  const parts = words(field);
  if (parts.length > 1 && METRIC_TAILS.has(parts.at(-1))) return false;
  return parts.some((w) => denylist.has(w));
}

const offenders = [];
let fieldsSeen = 0;
const registries = files.filter((f) => registryGlob.test(rel(f)) && !underAny(rel(f), emitterPrefixes));

for (const file of registries) {
  const r = rel(file);
  const text = stripComments(readFileSync(file, 'utf8'));
  const call = /defineEvents\s*(?:<[^(]*?>)?\s*\(\s*['"]([^'"]+)['"]\s*,\s*\{/g;
  for (const m of text.matchAll(call)) {
    const body = braceBody(text, m.index + m[0].length - 1);
    if (body === null) continue;
    for (const entry of body.matchAll(
      /(?:'([^']+)'|"([^"]+)"|([A-Za-z_$][\w$]*))\s*:\s*\[([^\]]*)\]/g,
    )) {
      const event = entry[1] ?? entry[2] ?? entry[3];
      for (const fieldMatch of entry[4].matchAll(/['"]([^'"]+)['"]/g)) {
        fieldsSeen += 1;
        if (flagged(fieldMatch[1])) {
          offenders.push(`${r} — ${m[1]}.${event} field '${fieldMatch[1]}' matches the PII denylist`);
        }
      }
    }
  }
}

if (offenders.length) {
  process.stderr.write(`✗ pii-guard — ${offenders.length} suspect payload field(s):\n`);
  for (const o of offenders) process.stderr.write(`    ${o}\n`);
  process.stderr.write(`  Send lengths/counts/enum names instead of the value (prompt → prompt_length);\n  extend the denylist as the domain teaches you.\n`);
  process.exit(1);
}
process.stderr.write(`✓ pii-guard — ${fieldsSeen} payload field(s) across ${registries.length} registry(ies), none PII-shaped\n`);
