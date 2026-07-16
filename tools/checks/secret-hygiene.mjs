#!/usr/bin/env node
// CHECK secret-hygiene — no key-shaped string is git-tracked, and .env is
// git-ignored. Scans every tracked text file for well-known credential shapes
// (PEM private keys, AWS/GitHub/Slack/Google/OpenAI-style tokens, JWTs,
// connection strings with real-looking passwords). Placeholders (password,
// example, xxx, ${…}, <…>) are tolerated. Config: checks.secretHygiene.allow
// (path substrings to skip), extraPatterns (regex strings).
import { execSync } from 'node:child_process';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { loadConfig } from '../lib/fsd-core.mjs';

const { config, root } = loadConfig();
const cfg = config.checks.secretHygiene ?? {};
const allow = cfg.allow ?? [];

const PATTERNS = [
  ['private key (PEM)', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['AWS access key id', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{60,}\b/],
  ['Slack token', /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['sk-style API key', /\bsk-(?:ant-)?[A-Za-z0-9_-]{24,}\b/],
  ['JWT', /\beyJ[A-Za-z0-9_-]{16,}\.eyJ[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/],
  ['connection string with password', /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^\s:'"]+:(?!(?:pass(?:word)?|example|changeme|secret|xxx+|\*+|\$\{|<)[^@]*@)[^@\s'"]{8,}@/i],
  ...(cfg.extraPatterns ?? []).map((p) => [`custom: ${p}`, new RegExp(p)]),
];

const tracked = execSync('git ls-files -z', { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
const findings = [];

for (const rel of tracked) {
  if (allow.some((a) => rel.includes(a))) continue;
  const p = join(root, rel);
  if (!existsSync(p) || statSync(p).size > 1_000_000) continue;
  const buf = readFileSync(p);
  if (buf.includes(0)) continue; // binary
  const text = buf.toString('utf8');
  for (const [label, re] of PATTERNS) {
    const m = text.match(re);
    if (m) findings.push(`${rel}: ${label} — ${m[0].slice(0, 24)}…`);
  }
}

// .env files must be ignored, never tracked (.env.example is fine).
const trackedEnv = tracked.filter((f) => /(^|\/)\.env(\.|$)/.test(f) && !/\.env\.(example|sample|template)$/.test(f));
for (const f of trackedEnv) findings.push(`${f}: .env file is git-tracked`);
let envIgnored = true;
try { execSync('git check-ignore -q .env', { cwd: root }); } catch { envIgnored = false; }
if (!envIgnored) findings.push('.gitignore: `.env` is not ignored — a future .env would be trackable');

if (findings.length) {
  process.stderr.write(`✗ secret-hygiene — ${findings.length} finding(s):\n`);
  for (const f of findings) process.stderr.write(`    ${f}\n`);
  process.stderr.write(`  Fix: remove the secret from history (rotate it — it is burned), ignore .env,\n  or add a reviewed path to checks.secretHygiene.allow for a known false positive.\n`);
  process.exit(1);
}
process.stderr.write(`✓ secret-hygiene — ${tracked.length} tracked files clean; .env ignored\n`);
