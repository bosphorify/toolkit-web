#!/usr/bin/env node
// PROCESS receipt — the review receipt: proof that the diff about to ship was
// reviewed at (or above) the level it requires. A receipt binds to the diff
// by hash; touch the tree after review and the receipt is stale by
// construction. See docs/PROCESS.md.
//
//   node tools/process/receipt.mjs write --level L1|L2 --verdict pass|fail \
//        [--finding "…"]... [--decline "…"]... [gitref]
//   node tools/process/receipt.mjs verify [gitref]
//   all modes: --config <fsd.config.json> --root <project root>
//
// write  — records { diffHash, ref, level, verdict, findings[], declines[], at }
//          to `<process.receiptsDir>/<hash16>.json` (default .toolcase/reviews/).
//          `findings` are the review's one-line adversarial findings;
//          `declines` are findings deliberately NOT acted on, each with its
//          one-line why — the flywheel rule's documented-decline half.
// verify — recomputes the required level and current diffHash, then requires:
//          a receipt exists for THIS diff, its level >= required, and its
//          verdict is "pass". A required level of L0 passes with no receipt.
//          Any miss exits nonzero with the exact remedy.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, isAbsolute } from 'node:path';
import { loadConfig } from '../lib/fsd-core.mjs';
import { computeLevel } from './review-level.mjs';

const { config, root } = loadConfig();
const argv = process.argv.slice(2);
const RANK = { L0: 0, L1: 1, L2: 2 };

const dirCfg = config.process?.receiptsDir ?? '.toolcase/reviews';
const receiptsDir = isAbsolute(dirCfg) ? dirCfg : join(root, dirCfg);
const receiptPath = (hash) => join(receiptsDir, `${hash.slice(0, 16)}.json`);

const skipNext = new Set(['--config', '--root', '--level', '--verdict', '--finding', '--decline']);
const positional = argv.filter((a, i) => !a.startsWith('--') && !skipNext.has(argv[i - 1]));
const mode = positional[0];
const ref = positional[1] ?? 'HEAD';
const flagAll = (name) => argv.flatMap((a, i) => (a === name && argv[i + 1] ? [argv[i + 1]] : []));

if (mode === 'write') {
  const level = flagAll('--level')[0];
  const verdict = flagAll('--verdict')[0];
  if (!['L1', 'L2'].includes(level ?? '')) {
    process.stderr.write('✗ receipt write — --level must be L1 or L2 (L0 needs no receipt)\n');
    process.exit(2);
  }
  if (!['pass', 'fail'].includes(verdict ?? '')) {
    process.stderr.write('✗ receipt write — --verdict must be pass or fail\n');
    process.exit(2);
  }
  const { diffHash } = computeLevel(ref, config, root);
  const receipt = {
    diffHash,
    ref,
    level,
    verdict,
    findings: flagAll('--finding'),
    declines: flagAll('--decline'),
    at: new Date().toISOString(),
  };
  mkdirSync(receiptsDir, { recursive: true });
  writeFileSync(receiptPath(diffHash), `${JSON.stringify(receipt, null, 2)}\n`);
  process.stderr.write(`✓ receipt — wrote ${receiptPath(diffHash)} (${level}, ${verdict}, ${receipt.findings.length} finding(s), ${receipt.declines.length} decline(s))\n`);
  process.exit(0);
}

if (mode === 'verify') {
  const required = computeLevel(ref, config, root);
  if (required.level === 'L0') {
    process.stderr.write(`✓ receipt — required level is L0 (${required.reasons.join('; ')}); no review receipt needed\n`);
    process.exit(0);
  }
  const path = receiptPath(required.diffHash);
  if (!existsSync(path)) {
    const others = existsSync(receiptsDir) ? readdirSync(receiptsDir).filter((f) => f.endsWith('.json')) : [];
    process.stderr.write(
      others.length
        ? `✗ receipt — no receipt matches the CURRENT diff (hash ${required.diffHash.slice(0, 16)}); ${others.length} receipt(s) exist for other diffs — the tree changed since review (stale).\n  Remedy: re-run /toolcase:review (it recomputes the level and writes a fresh receipt).\n`
        : `✗ receipt — no review receipt for this diff (hash ${required.diffHash.slice(0, 16)}, required ${required.level}).\n  Remedy: run /toolcase:review, then ship.\n`,
    );
    process.exit(1);
  }
  const receipt = JSON.parse(readFileSync(path, 'utf8'));
  if (receipt.diffHash !== required.diffHash) {
    process.stderr.write(`✗ receipt — ${path} hash does not match the current diff (stale).\n  Remedy: re-run /toolcase:review.\n`);
    process.exit(1);
  }
  if ((RANK[receipt.level] ?? -1) < RANK[required.level]) {
    process.stderr.write(`✗ receipt — reviewed at ${receipt.level} but the diff requires ${required.level}:\n${required.reasons.filter((r) => r.startsWith('L2')).map((r) => `    ${r}\n`).join('')}  Remedy: re-run /toolcase:review (it will run the ${required.level} battery).\n`);
    process.exit(1);
  }
  if (receipt.verdict !== 'pass') {
    process.stderr.write(`✗ receipt — review verdict was "${receipt.verdict}".\n  Remedy: address the findings, then re-run /toolcase:review.\n`);
    process.exit(1);
  }
  process.stderr.write(`✓ receipt — ${receipt.level} review passed for this exact diff (${receipt.findings.length} finding(s), ${receipt.declines.length} documented decline(s); required ${required.level})\n`);
  process.exit(0);
}

process.stderr.write('usage: node tools/process/receipt.mjs write --level L1|L2 --verdict pass|fail [--finding "…"]... [--decline "…"]... [gitref]\n       node tools/process/receipt.mjs verify [gitref]\n');
process.exit(2);
