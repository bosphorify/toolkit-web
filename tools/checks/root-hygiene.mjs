#!/usr/bin/env node
// CHECK root-hygiene — the repo root is a curated surface, not a junk drawer.
// Every repo-root entry (files AND directories) must appear in
// checks.rootHygiene.allow, and the list is an exact ledger: an unlisted
// entry fails (clutter drifted in) AND a stale allow entry fails (the ledger
// overstates the root). Excluded from the scan: dotfiles/dotdirs when
// `ignoreDotfiles` is true (default), and git-ignored entries when
// `ignoreGitIgnored` is true (default) — build output (dist, node_modules)
// is declared transient by .gitignore, not part of the repo's surface.
// Unconfigured (no checks.rootHygiene) → skip.
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { loadConfig } from '../lib/fsd-core.mjs';

const { config, root } = loadConfig();
const cfg = config.checks.rootHygiene;
if (!cfg) {
  process.stderr.write('· root-hygiene — skipped (no checks.rootHygiene in fsd.config.json)\n');
  process.exit(0);
}
const allow = cfg.allow ?? [];
const ignoreDotfiles = cfg.ignoreDotfiles ?? true;
const ignoreGitIgnored = cfg.ignoreGitIgnored ?? true;

let entries = readdirSync(root).sort().filter((e) => e !== '.git');
if (ignoreDotfiles) entries = entries.filter((e) => !e.startsWith('.'));
if (ignoreGitIgnored && entries.length) {
  try {
    const out = execFileSync('git', ['check-ignore', '--stdin'], {
      cwd: root,
      input: entries.join('\n'),
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const ignored = new Set(out.split('\n').filter(Boolean));
    entries = entries.filter((e) => !ignored.has(e));
  } catch {
    // git check-ignore exits 1 when NOTHING matches (status is the answer,
    // not an error); other codes mean "not a git repo". Either way there is
    // nothing to filter — keep all entries.
  }
}

const present = new Set(entries);
const unlisted = entries.filter((e) => !allow.includes(e));
const stale = allow.filter((a) => !present.has(a));

if (unlisted.length || stale.length) {
  process.stderr.write(`✗ root-hygiene — root inventory drifted from checks.rootHygiene.allow:\n`);
  for (const e of unlisted) process.stderr.write(`    unlisted root entry: ${e}\n`);
  for (const s of stale) process.stderr.write(`    stale allow entry (not at root): ${s}\n`);
  process.stderr.write(`  Fix: move/delete the stray entry (root is a curated surface), or add it to\n  checks.rootHygiene.allow deliberately; remove allow entries that no longer exist.\n`);
  process.exit(1);
}
process.stderr.write(`✓ root-hygiene — ${entries.length} root entr(y/ies), all declared; ledger exact\n`);
