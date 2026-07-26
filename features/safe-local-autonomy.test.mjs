import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = async (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('declares safe-local exceptions-only autonomy in project config', async () => {
  const config = JSON.parse(await read('templates/fsd.config.json'));
  assert.deepEqual(config.process.autonomy, {
    mode: 'safe-local',
    notifications: 'exceptions-only',
  });
});

test('continues spec through local commit without routine approval gates', async () => {
  const [runtime, spec, build, review] = await Promise.all([
    read('skills/toolcase-runtime.md'),
    read('workflows/spec.md'),
    read('workflows/build.md'),
    read('workflows/review.md'),
  ]);
  assert.match(runtime, /safe-local/);
  assert.match(spec, /do not ask for routine[\s\S]*spec or build approval/i);
  assert.doesNotMatch(spec, /Ask for approval|explicitly approves/);
  assert.match(build, /select the next routine tranche/i);
  assert.match(review, /create[\s\S]*the scoped local\s+commit automatically/i);
  assert.match(review, /L0[\s\S]*continue to the safe-local close step/i);
  assert.match(review, /review-only[\s\S]*does not\s+authorize a commit/i);
  assert.match(review, /git status --short[\s\S]*Stage only the exact[\s\S]*reviewed paths/i);
});

test('remediates clear security findings before a passing review', async () => {
  const [build, review] = await Promise.all([
    read('workflows/build.md'),
    read('workflows/review.md'),
  ]);
  assert.match(build, /clear, reproducible security finding[\s\S]*remediate/i);
  assert.match(review, /clear security finding[\s\S]*must-fix/i);
  assert.match(review, /cannot be declined/i);
  assert.match(review, /must-fix[\s\S]*cannot be declined into a pass/i);
});

test('escalates only material authority, behavior, safety, or resource boundaries', async () => {
  const [process, law] = await Promise.all([
    read('docs/PROCESS.md'),
    read('templates/AGENTS.md.template'),
  ]);
  for (const marker of [
    'product-policy ambiguity',
    'credentials or spend',
    'production/shared migration',
    'push, deploy',
    'destructive or irreversible',
    'unresolved behavior change',
    'safety or resource limit',
  ]) {
    assert.match(process, new RegExp(marker.replace('/', '\\/'), 'i'), marker);
  }
  assert.match(law, /exceptions-only/);
  assert.match(law, /local\s+commit/i);
});

test('uses one adoption-scope grant instead of per-phase consent', async () => {
  const [workflow, skill, readme] = await Promise.all([
    read('workflows/adopt.md'),
    read('skills/toolcase-adopt/SKILL.md'),
    read('README.md'),
  ]);
  assert.match(workflow, /one scoped adoption request/i);
  assert.match(skill, /do not request separate approval[\s\S]*routine phase/i);
  assert.doesNotMatch(workflow, /Each later phase is separately consented/);
  assert.doesNotMatch(readme, /every action is consent-gated/);
});

test('keeps capability-surface evidence in the autonomy review', async () => {
  const review = await read('workflows/review.md');
  assert.match(review, /Capability surface/);
  assert.match(review, /safe-local autonomy/i);
});
