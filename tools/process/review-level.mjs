#!/usr/bin/env node
// PROCESS review-level — compute the review level a diff REQUIRES, entirely
// from the diff + fsd.config.json. Deterministic: the same tree and target
// ref always compute the same level; nobody "remembers" that a change is
// risky. See docs/PROCESS.md.
//
//   node tools/process/review-level.mjs [gitref]   # default HEAD
//   all modes: --config <fsd.config.json> --root <project root>
//
// Levels:
//   L0 — docs/comments only: every changed file is a docs-like file, or a
//        runtime source file whose change disappears when comments are
//        stripped (comment-equality also implies no new graph edges — import
//        statements are code). No review required.
//   L1 — any other change (runtime source, tests, configs, scripts):
//        targeted adversarial review.
//   L2 — the blast radius (reverse-edge dependents, the --changed logic)
//        reaches a `process.trustSlices` entry, OR the debt ledger gained a
//        line, OR the contract snapshot changed, OR a configured
//        migrations/schema path changed: full battery.
//
// Output: JSON { ref, level, reasons[], diffHash, changedFiles[] } on stdout,
// a human summary on stderr, exit 0 (a computation, not a gate). diffHash is
// a stable sha256 over the per-file patches concatenated in filename order —
// the receipt binds to it (tools/process/receipt.mjs).
//
// Known limit: the comment stripper understands strings and `//`/`/* */`
// comments but not regex literals — a `//` inside a regex reads as a comment.
// Misreads only ever collapse toward "unchanged", so pair rare regex-heavy
// edits with the L1 default for any non-comment byte elsewhere in the diff.
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { loadConfig, classify, buildGraph, underAny } from '../lib/fsd-core.mjs';

const posix = (p) => p.replaceAll('\\', '/');
const git = (root, args) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

const DOC_EXT = /\.(md|mdx|markdown|rst|txt|adoc|feature)$/i;
const isDocFile = (f) => DOC_EXT.test(f) || f.startsWith('docs/') || /^LICENSE/.test(f);

// ── Diff collection: changed files + the stable hash the receipt binds to ───

export function collectDiff(ref, root) {
  const tracked = git(root, ['diff', '--name-only', ref]).split('\n').filter(Boolean).map(posix);
  const untracked = git(root, ['ls-files', '--others', '--exclude-standard'])
    .split('\n').filter(Boolean).map(posix);
  const files = [...new Set([...tracked, ...untracked])].sort();
  const patches = files.map((f) => {
    // A newly added file must hash identically before and after `git add`.
    // Git emits a full patch once it is staged, while an untracked file has
    // no diff at all, so normalize both states to the same add-file record.
    if (atRef(root, ref, f) === null) {
      const p = join(root, f);
      return `--- /dev/null\n+++ b/${f}\n${existsSync(p) ? readFileSync(p, 'utf8') : ''}`;
    }
    return git(root, ['diff', ref, '--', f]);
  });
  const diffHash = createHash('sha256').update(patches.join('\n')).digest('hex');
  return { files, diffHash };
}

// ── Comment stripping (strings preserved, comments removed, blanks folded) ──

export function stripComments(text) {
  let out = '';
  for (let i = 0; i < text.length; ) {
    const c = text[i], d = text[i + 1];
    if (c === '/' && d === '/') { while (i < text.length && text[i] !== '\n') i += 1; continue; }
    if (c === '/' && d === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      out += c; i += 1;
      while (i < text.length) {
        if (text[i] === '\\') { out += text[i] + (text[i + 1] ?? ''); i += 2; continue; }
        out += text[i];
        if (text[i] === c) { i += 1; break; }
        i += 1;
      }
      continue;
    }
    out += c; i += 1;
  }
  return out.replace(/[ \t]+$/gm, '').replace(/\n{2,}/g, '\n').trim();
}

const atRef = (root, ref, file) => {
  try { return git(root, ['show', `${ref}:${file}`]); } catch { return null; }
};

// ── The level computation ───────────────────────────────────────────────────

export function computeLevel(ref, config, root) {
  const { files, diffHash } = collectDiff(ref, root);
  const reasons = [];
  const proc = config.process ?? {};

  const srcPrefix = `${config.srcDir}/`;
  const skip = (config.exclude ?? []).map((r) => new RegExp(r));
  const isRuntime = (f) =>
    f.startsWith(srcPrefix) &&
    config.extensions.some((e) => f.endsWith(e)) &&
    !skip.some((r) => r.test(f)) &&
    classify(f.slice(srcPrefix.length), config) !== null;

  // L1 evidence: any non-doc change that is not a comment-only runtime edit.
  let runtime = false;
  for (const f of files) {
    if (isDocFile(f)) continue;
    if (!isRuntime(f)) { reasons.push(`L1: non-doc change: ${f}`); runtime = true; continue; }
    const before = atRef(root, ref, f);
    const p = join(root, f);
    const after = existsSync(p) ? readFileSync(p, 'utf8') : null;
    if (before === null || after === null) {
      reasons.push(`L1: runtime source ${after === null ? 'deleted' : 'added'}: ${f}`);
      runtime = true;
      continue;
    }
    if (stripComments(before) !== stripComments(after)) {
      reasons.push(`L1: runtime code change: ${f}`);
      runtime = true;
    }
  }

  // L2 evidence — each condition independent of the others.
  let full = false;

  // (a) blast radius reaches a trust slice (reverse-edge dependents, as --changed).
  const trust = proc.trustSlices ?? [];
  const touched = new Set(
    files.filter(isRuntime).map((f) => classify(f.slice(srcPrefix.length), config)?.slice).filter(Boolean),
  );
  if (trust.length && touched.size) {
    const graph = buildGraph(config, root);
    const dependents = new Map();
    for (const e of graph.edges) {
      if (e.typeOnly) continue;
      if (!dependents.has(e.to)) dependents.set(e.to, new Set());
      dependents.get(e.to).add(e.from);
    }
    const affected = new Set();
    const queue = [...touched];
    while (queue.length) {
      const s = queue.shift();
      if (affected.has(s)) continue;
      affected.add(s);
      for (const dep of dependents.get(s) ?? []) queue.push(dep);
    }
    for (const t of trust) {
      if (affected.has(t)) { reasons.push(`L2: blast radius reaches trust slice ${t}`); full = true; }
    }
  }

  // (b) the debt ledger gained a line (paydown — a removed line — is not L2).
  const ledgerRel = posix(config.debtLedger);
  if (files.includes(ledgerRel)) {
    const parseAllow = (text) => {
      try { return (JSON.parse(text).allow ?? []).map((d) => `${d.from} -> ${d.to}`); } catch { return []; }
    };
    const beforeKeys = new Set(parseAllow(atRef(root, ref, ledgerRel) ?? '{"allow":[]}'));
    const p = join(root, ledgerRel);
    const afterKeys = existsSync(p) ? parseAllow(readFileSync(p, 'utf8')) : [];
    for (const k of afterKeys.filter((k) => !beforeKeys.has(k))) {
      reasons.push(`L2: new debt-ledger line: ${k}`);
      full = true;
    }
  }

  // (c) the committed contract snapshot changed.
  const snapshot = posix(config.checks?.contractSnapshot?.file ?? 'fsd-contracts.json');
  if (files.includes(snapshot)) { reasons.push(`L2: contract snapshot changed: ${snapshot}`); full = true; }

  // (d) a configured migrations/schema path changed.
  const migrations = proc.migrationPaths ?? [];
  for (const f of files.filter((f) => underAny(f, migrations))) {
    reasons.push(`L2: migrations/schema path changed: ${f}`);
    full = true;
  }

  const level = full ? 'L2' : runtime ? 'L1' : 'L0';
  if (level === 'L0') reasons.push(files.length ? 'L0: docs/comments only' : 'L0: no changes vs ref');
  return { ref, level, reasons, diffHash, changedFiles: files };
}

// ── CLI ─────────────────────────────────────────────────────────────────────

function main() {
  const { config, root } = loadConfig();
  const argv = process.argv.slice(2);
  const positional = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--config' && argv[i - 1] !== '--root');
  const ref = positional[0] ?? 'HEAD';
  const result = computeLevel(ref, config, root);
  process.stdout.write(JSON.stringify(result, null, 2));
  const lines = [
    `\nreview-level vs ${result.ref} — ${result.level} (${result.changedFiles.length} changed file(s), diff ${result.diffHash.slice(0, 12)})`,
    ...result.reasons.map((r) => `  ${r}`),
  ];
  process.stderr.write(`${lines.join('\n')}\n`);
  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
