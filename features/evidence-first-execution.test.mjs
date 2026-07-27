import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import {
  OUTCOME_LEDGER_CONTRACT,
  validateOutcomeLedger,
} from '../tools/process/outcome-ledger.mjs';
import { collectDiff } from '../tools/process/review-level.mjs';
import { buildStaticArtifacts } from '../tools/process/static-plane.mjs';

const read = async (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const ROLES = [
  'archaeologist-specifier',
  'coder',
  'cleaner',
  'architect',
  'hardener',
  'QA',
];
const ROLE_KINDS = {
  'archaeologist-specifier': ['static-plane', 'behavior-map', 'gherkin', 'ui-qa-procedure'],
  coder: ['implementation', 'unit-tests', 'acceptance-tests'],
  cleaner: ['crap', 'dry', 'coverage', 'behavior-preserved'],
  architect: ['boundaries', 'property-tests'],
  hardener: ['language-mutation', 'acceptance-mutation'],
  QA: ['qa-ui-outcome'],
};
const ARTIFACT_KINDS = [
  'inventory',
  'graph',
  'routes',
  'public-surfaces',
  'server-boundaries',
  'ui-surfaces',
  'tests',
  'evidence-index',
];

function source(ref = 'acceptance:test', kind = 'test') {
  return {
    kind,
    ref,
    revision: 'fixture-v1',
    hash: 'c'.repeat(64),
  };
}

function staticPlane() {
  const candidate = {
    revision: { vcs: 'git', id: '1'.repeat(40) },
    analysisConfig: {
      ref: 'fsd.config.json',
      source: 'revision',
      hash: 'a'.repeat(64),
    },
    artifacts: ARTIFACT_KINDS.map((kind, index) => ({
      kind,
      ref: `.toolcase/static/${kind}.json`,
      hash: String(index + 1).repeat(64),
      generator: {
        command: `node tools/static/${kind}.mjs`,
        revision: 'toolcase-test',
      },
      proves: [`${kind} structure at selected revision`],
      doesNotProve: ['runtime behavior or developer intent'],
    })),
  };
  return candidate;
}

function feature(overrides = {}) {
  const candidate = {
    id: 'feature-ledger',
    target: {
      kind: 'slice',
      id: 'features/ledger',
      sourceRoots: ['tools/process', 'features'],
    },
    spec: {
      ref: 'features/evidence-first-execution.md',
      version: 1,
    },
    behaviorMap: {
      observations: [{
        id: 'current-cli',
        behavior: 'The public CLI validates one outcome ledger.',
        surface: 'node tools/process/outcome-ledger.mjs <file>',
        classification: 'proven',
        confidence: 'high',
        authority: {
          kind: 'test',
          ref: 'features/evidence-first-execution.test.mjs',
        },
        evidence: [source('static:evidence-index')],
        dataBoundaries: ['repository filesystem'],
      }],
    },
    ambiguity: {
      status: 'none',
      noAmbiguityEvidence: [source('request:explicit-contract', 'user-intent')],
      questions: [],
      decisions: [],
    },
    ...overrides,
  };
  return candidate;
}

function matrix(overrides = {}) {
  const notApplicable = (reason) => ({ mode: 'not-applicable', reason });
  return {
    uiInput: notApplicable('process-only feature'),
    uiOutput: notApplicable('process-only feature'),
    transport: notApplicable('pure local validator'),
    provider: notApplicable('no provider calls'),
    tools: { mode: 'bound', binding: 'tools/process/outcome-ledger.mjs' },
    mutations: notApplicable('validator is read-only'),
    persistence: { mode: 'bound', binding: 'durable *.outcomes.json ledger' },
    cost: notApplicable('zero-dependency local validation'),
    providerArchitecture: {
      mode: 'none',
      providers: [],
      routes: [],
    },
    ...overrides,
  };
}

function requirement(id, state, description = id) {
  return { id, state, description };
}

function evidence(
  requirementId,
  result = 'pass',
  ref = `acceptance:${requirementId}`,
  kind = 'test',
) {
  return { requirementId, result, source: source(ref, kind) };
}

function outcome(overrides = {}) {
  return {
    id: 'R1',
    featureId: 'feature-ledger',
    request: 'Validate an outcome ledger deterministically.',
    prohibitedBehaviors: [
      'Do not infer runtime, deployment, or live state from source or review status.',
    ],
    targetState: 'Tested',
    assertedState: 'Tested',
    acceptanceEvidence: [
      requirement('implementation', 'Implemented'),
      requirement('tests', 'Tested'),
    ],
    evidence: [
      evidence('implementation'),
      evidence('tests', 'pass', 'acceptance:tests', 'qa-public-surface'),
    ],
    ...overrides,
  };
}

function admissions(role, outcomes) {
  return outcomes.flatMap((candidate) =>
    ROLE_KINDS[role].map((kind) => ({
      kind,
      outcomeId: candidate.id,
      ...(role === 'QA'
        ? {
            requirementId: candidate.acceptanceEvidence
              .filter((entry) => entry.state === candidate.targetState)
              .at(-1)?.id,
          }
        : {}),
      source: source(
        `admission:${role}:${candidate.id}:${kind}`,
        role === 'QA' ? 'qa-public-surface' : 'admission',
      ),
    })));
}

function pipeline(outcomes, mode = 'complete', role = 'coder') {
  const roleIndex = ROLES.indexOf(role);
  const stages = ROLES.map((stageRole, index) => {
    let status = 'passed';
    if (mode !== 'complete') {
      status = index < roleIndex
        ? 'passed'
        : index === roleIndex
          ? mode === 'blocked' ? 'blocked' : 'active'
          : 'pending';
    }
    return {
      role: stageRole,
      status,
      admissionEvidence: status === 'passed' ? admissions(stageRole, outcomes) : [],
    };
  });
  const handoffCount = mode === 'complete' ? ROLES.length - 1 : roleIndex;
  return {
    sequence: ROLES,
    currentRole: mode === 'complete' ? null : role,
    parallelism: 1,
    isolation: { mode: 'single-worktree' },
    stages,
    handoffs: Array.from({ length: handoffCount }, (_, index) => ({
      from: ROLES[index],
      to: ROLES[index + 1],
      outcomes: outcomes.map((candidate) => candidate.id),
      source: source(`handoff:${ROLES[index]}:${ROLES[index + 1]}`, 'handoff'),
    })),
  };
}

function queue(items = [{
  id: 'validate-ledger',
  outcomeId: 'R1',
  owner: 'QA',
  priority: 1,
  status: 'done',
  dependsOn: [],
}]) {
  return {
    storage: 'features/task.outcomes.json',
    dispatch: 'immediate',
    items,
  };
}

function observatory(features, overrides = {}) {
  const graph = staticPlane().artifacts.find((artifact) => artifact.kind === 'graph');
  return {
    canonicalGraph: {
      ref: graph.ref,
      hash: graph.hash,
      revision: '1'.repeat(40),
    },
    previews: features.map((candidate) => ({
      featureId: candidate.id,
      status: 'unavailable',
      reason: 'No Target Preview Host is part of this process-only feature.',
      evidence: [],
    })),
    comparisons: features.map((candidate) => ({
      featureId: candidate.id,
      beforeRef: `${candidate.spec.ref}#behavior-map`,
      afterRef: candidate.spec.ref,
      status: 'unproved',
      evidence: [],
    })),
    ...overrides,
  };
}

function terminalUpdate(outcomes) {
  return {
    kind: 'terminal',
    source: source('handoff:final'),
    outcomes: outcomes.map((candidate) => ({
      id: candidate.id,
      state: candidate.assertedState,
      evidence: candidate.evidence
        .filter((entry) => entry.result === 'pass')
        .map((entry) => entry.requirementId),
    })),
  };
}

async function materializeLedgerArtifacts(root, candidateLedger) {
  for (const entry of candidateLedger.staticPlane.artifacts) {
    const absolute = join(root, entry.ref);
    await mkdir(dirname(absolute), { recursive: true });
    const content = `${JSON.stringify({
      contract: 'toolcase.static-artifact/v1',
      kind: entry.kind,
      revision: candidateLedger.staticPlane.revision.id,
      analysisConfig: candidateLedger.staticPlane.analysisConfig,
      generator: entry.generator,
      proves: entry.proves,
      doesNotProve: entry.doesNotProve,
      data: {},
    }, null, 2)}\n`;
    await writeFile(absolute, content);
    entry.hash = createHash('sha256').update(content).digest('hex');
    if (entry.kind === 'graph') {
      candidateLedger.observatory.canonicalGraph.hash = entry.hash;
    }
  }
  const sources = [];
  const collectSources = (value) => {
    if (value &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        typeof value.kind === 'string' &&
        typeof value.ref === 'string' &&
        typeof value.revision === 'string' &&
        typeof value.hash === 'string') {
      sources.push(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const entry of value) collectSources(entry);
    } else if (value && typeof value === 'object') {
      for (const entry of Object.values(value)) collectSources(entry);
    }
  };
  collectSources(candidateLedger);
  const contents = new Map();
  for (const sourceEntry of sources) {
    const ref = sourceEntry.ref.split('#', 1)[0];
    const content = contents.get(ref) ?? `${ref}\n`;
    contents.set(ref, content);
    sourceEntry.hash = createHash('sha256').update(content).digest('hex');
  }
  for (const [ref, content] of contents) {
    const absolute = join(root, ref);
    await mkdir(dirname(absolute), { recursive: true });
    await writeFile(absolute, content);
  }
}

function ledger(overrides = {}) {
  const candidateFeatures = overrides.features ?? [feature()];
  const candidateOutcomes = overrides.outcomes ?? [outcome()];
  const task = overrides.task ?? {
    id: 'evidence-first-test',
    request: 'Prove requested outcomes before completion.',
    assertion: 'complete',
  };
  const defaultPipeline = task.assertion === 'complete'
    ? pipeline(candidateOutcomes)
    : pipeline(candidateOutcomes, task.assertion === 'blocked' ? 'blocked' : 'active', 'coder');
  const defaultUpdate = task.assertion === 'complete'
    ? terminalUpdate(candidateOutcomes)
    : undefined;
  const builtLedger = {
    contract: OUTCOME_LEDGER_CONTRACT,
    task,
    staticPlane: staticPlane(),
    features: candidateFeatures,
    capabilityMatrix: matrix(),
    pipeline: defaultPipeline,
    outcomes: candidateOutcomes,
    queue: queue(candidateOutcomes.map((candidate) => ({
      id: `work-${candidate.id}`,
      outcomeId: candidate.id,
      owner: task.assertion === 'complete' ? 'QA' : 'coder',
      priority: 1,
      status: task.assertion === 'complete'
        ? 'done'
        : task.assertion === 'blocked' ? 'blocked' : 'active',
      dependsOn: [],
    }))),
    update: defaultUpdate,
    observatory: observatory(candidateFeatures),
    ...overrides,
  };
  if (builtLedger.update === undefined) delete builtLedger.update;
  return builtLedger;
}

function runtimeOutcome({ id, request, requirements, passed }) {
  return outcome({
    id,
    request,
    targetState: 'Runtime-Verified',
    assertedState: 'Runtime-Verified',
    acceptanceEvidence: [
      requirement(`${id}-implementation`, 'Implemented'),
      requirement(`${id}-tests`, 'Tested'),
      ...requirements.map((entry) => requirement(entry, 'Runtime-Verified')),
    ],
    evidence: [
      evidence(`${id}-implementation`),
      evidence(`${id}-tests`),
      ...passed.map((entry, index) => evidence(
        entry,
        'pass',
        `acceptance:${entry}`,
        index === passed.length - 1 ? 'qa-public-surface' : 'test',
      )),
    ],
  });
}

test('accepts completion only when every outcome and QA admission reach target evidence', () => {
  const result = validateOutcomeLedger(ledger());
  assert.equal(result.verdict, 'pass', JSON.stringify(result.findings));
  assert.equal(result.taskState, 'COMPLETE');
  assert.equal(result.outcomes[0].highestEvidencedState, 'Tested');
});

test('keeps exact-diff receipt identity stable when a new file is staged', async () => {
  const repository = await mkdtemp(join(tmpdir(), 'toolcase-diff-stage-'));
  const git = (args) => spawnSync('git', args, {
    cwd: repository,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Toolcase Test',
      GIT_AUTHOR_EMAIL: 'toolcase@example.invalid',
      GIT_COMMITTER_NAME: 'Toolcase Test',
      GIT_COMMITTER_EMAIL: 'toolcase@example.invalid',
    },
  });
  assert.equal(git(['init', '-q']).status, 0);
  await writeFile(join(repository, 'baseline.txt'), 'baseline\n');
  assert.equal(git(['add', 'baseline.txt']).status, 0);
  assert.equal(git(['commit', '-qm', 'baseline']).status, 0);
  await writeFile(join(repository, 'new.txt'), 'new evidence\n');
  const beforeStage = collectDiff('HEAD', repository);
  assert.equal(git(['add', 'new.txt']).status, 0);
  const afterStage = collectDiff('HEAD', repository);
  assert.deepEqual(afterStage, beforeStage);
});

test('rejects a spec or decision as proof of observed current behavior', () => {
  const candidateFeature = feature();
  candidateFeature.behaviorMap.observations[0].authority = {
    kind: 'spec',
    ref: candidateFeature.spec.ref,
  };
  const result = validateOutcomeLedger(ledger({ features: [candidateFeature] }));
  assert.equal(result.verdict, 'fail');
  assert(result.findings.some((entry) => entry.code === 'behavior_observation_invalid'));
});

test('generates the deterministic static plane from files without behavior claims', async () => {
  const archiveRoot = await mkdtemp(join(tmpdir(), 'toolcase-static-fixture-'));
  await mkdir(join(archiveRoot, 'src', 'routes'), { recursive: true });
  await mkdir(join(archiveRoot, 'src', 'features', 'events', 'ui'), { recursive: true });
  await writeFile(
    join(archiveRoot, 'src', 'routes', 'events.tsx'),
    "import { Events } from '@/features/events';\nexport const Route = Events;\n",
  );
  await writeFile(
    join(archiveRoot, 'src', 'features', 'events', 'index.ts'),
    "export { Events } from './ui/events';\n",
  );
  await writeFile(
    join(archiveRoot, 'src', 'features', 'events', 'ui', 'events.tsx'),
    'export function Events() { return null; }\n',
  );
  await writeFile(
    join(archiveRoot, 'src', 'features', 'events', 'events.test.ts'),
    "import { Events } from './index';\n",
  );
  const config = {
    srcDir: 'src',
    alias: '@/',
    extensions: ['.ts', '.tsx'],
    exclude: [],
    segments: ['ui', 'model', 'lib', 'api', 'server'],
    layers: {
      pages: { rank: 0, paths: ['routes'], slices: 'single' },
      features: { rank: 1, paths: ['features'], slices: 'subdir' },
    },
    sockets: [],
    serverSegments: ['server'],
    xConvention: 'server/@x',
  };
  const trackedFiles = [
    'src/features/events/events.test.ts',
    'src/features/events/index.ts',
    'src/features/events/ui/events.tsx',
    'src/routes/events.tsx',
  ];
  const args = {
    archiveRoot,
    config,
    revision: '2'.repeat(40),
    trackedFiles,
    analysisConfig: {
      ref: 'fsd.config.json',
      source: 'revision',
      hash: 'b'.repeat(64),
    },
  };
  const first = buildStaticArtifacts(args);
  const second = buildStaticArtifacts(args);
  assert.deepEqual(first, second);
  assert.deepEqual(Object.keys(first), ARTIFACT_KINDS);
  assert.equal(first.graph.revision, '2'.repeat(40));
  assert.match(first.graph.doesNotProve.join(' '), /runtime/i);
  assert.equal(first.routes.data.entries[0].file, 'src/routes/events.tsx');
  assert(first.tests.data.files.includes('src/features/events/events.test.ts'));
});

test('public static-plane CLI pins artifacts to an immutable Git revision', async () => {
  const repository = await mkdtemp(join(tmpdir(), 'toolcase-static-cli-'));
  await mkdir(join(repository, 'src', 'features', 'events'), { recursive: true });
  await writeFile(
    join(repository, 'fsd.config.json'),
    `${JSON.stringify({
      srcDir: 'src',
      alias: '@/',
      extensions: ['.ts'],
      exclude: [],
      segments: ['ui', 'model', 'lib', 'api', 'server'],
      layers: {
        features: { rank: 0, paths: ['features'], slices: 'subdir' },
      },
      sockets: [],
      serverSegments: ['server'],
      xConvention: 'server/@x',
    }, null, 2)}\n`,
  );
  await writeFile(
    join(repository, 'src', 'features', 'events', 'index.ts'),
    'export const eventName = "event";\n',
  );
  const git = (args) => spawnSync('git', args, {
    cwd: repository,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Toolcase Test',
      GIT_AUTHOR_EMAIL: 'toolcase@example.invalid',
      GIT_COMMITTER_NAME: 'Toolcase Test',
      GIT_COMMITTER_EMAIL: 'toolcase@example.invalid',
    },
  });
  assert.equal(git(['init', '-q']).status, 0);
  assert.equal(git(['add', '.']).status, 0);
  assert.equal(git(['commit', '-qm', 'fixture']).status, 0);
  const revision = git(['rev-parse', 'HEAD']).stdout.trim();
  const cli = new URL('../tools/process/static-plane.mjs', import.meta.url);
  const generated = spawnSync(process.execPath, [
    cli.pathname,
    '--revision',
    revision,
    '--out',
    '.toolcase/static',
  ], {
    cwd: repository,
    encoding: 'utf8',
  });
  assert.equal(generated.status, 0, generated.stderr);
  const manifest = JSON.parse(await readFile(
    join(repository, '.toolcase', 'static', 'static-plane.json'),
    'utf8',
  ));
  assert.equal(manifest.revision.id, revision);
  assert.equal(manifest.analysisConfig.source, 'revision');
  assert.deepEqual(manifest.artifacts.map((entry) => entry.kind), ARTIFACT_KINDS);
  assert(manifest.artifacts.every((entry) => /^[0-9a-f]{64}$/.test(entry.hash)));
});

test('public static-plane CLI hash-binds a pre-adoption working-tree config', async () => {
  const repository = await mkdtemp(join(tmpdir(), 'toolcase-static-brownfield-'));
  await mkdir(join(repository, 'src', 'features', 'events'), { recursive: true });
  await writeFile(
    join(repository, 'src', 'features', 'events', 'index.ts'),
    'export const eventName = "event";\n',
  );
  const git = (args) => spawnSync('git', args, {
    cwd: repository,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Toolcase Test',
      GIT_AUTHOR_EMAIL: 'toolcase@example.invalid',
      GIT_COMMITTER_NAME: 'Toolcase Test',
      GIT_COMMITTER_EMAIL: 'toolcase@example.invalid',
    },
  });
  assert.equal(git(['init', '-q']).status, 0);
  assert.equal(git(['add', '.']).status, 0);
  assert.equal(git(['commit', '-qm', 'brownfield fixture']).status, 0);
  const revision = git(['rev-parse', 'HEAD']).stdout.trim();
  const configText = `${JSON.stringify({
    srcDir: 'src',
    alias: '@/',
    extensions: ['.ts'],
    exclude: [],
    segments: ['ui', 'model', 'lib', 'api', 'server'],
    layers: {
      features: { rank: 0, paths: ['features'], slices: 'subdir' },
    },
    sockets: [],
    serverSegments: ['server'],
    xConvention: 'server/@x',
  }, null, 2)}\n`;
  await writeFile(join(repository, 'observation.config.json'), configText);
  const cli = new URL('../tools/process/static-plane.mjs', import.meta.url);
  const generated = spawnSync(process.execPath, [
    cli.pathname,
    '--revision',
    revision,
    '--config',
    'observation.config.json',
    '--config-source',
    'working-tree',
    '--out',
    '.toolcase/static',
  ], {
    cwd: repository,
    encoding: 'utf8',
  });
  assert.equal(generated.status, 0, generated.stderr);
  const manifest = JSON.parse(await readFile(
    join(repository, '.toolcase', 'static', 'static-plane.json'),
    'utf8',
  ));
  assert.deepEqual(manifest.analysisConfig, {
    ref: 'observation.config.json',
    source: 'working-tree',
    hash: createHash('sha256').update(configText).digest('hex'),
  });
  const graph = JSON.parse(await readFile(
    join(repository, '.toolcase', 'static', 'graph.json'),
    'utf8',
  ));
  assert.deepEqual(graph.analysisConfig, manifest.analysisConfig);
});

test('rejects WebSocket connection as proof that audio played', () => {
  const candidate = runtimeOutcome({
    id: 'audio',
    request: 'Play streamed audio.',
    requirements: ['websocket-connected', 'audio-played'],
    passed: ['websocket-connected'],
  });
  const result = validateOutcomeLedger(ledger({ outcomes: [candidate] }));
  assert.equal(result.verdict, 'fail');
  assert.equal(result.outcomes[0].highestEvidencedState, 'Tested');
  assert(result.findings.some((entry) => entry.code === 'asserted_state_unsupported'));
  assert(result.findings.some((entry) => entry.code === 'completion_rejected'));
  assert(result.findings.some((entry) => entry.code === 'qa_outcome_admission_missing'));
});

test('rejects a Gemini audio request when microphone capture is absent', () => {
  const candidate = runtimeOutcome({
    id: 'gemini-audio',
    request: 'Send microphone audio to Gemini and play the response.',
    requirements: ['audio-request-accepted', 'microphone-captured', 'response-played'],
    passed: ['audio-request-accepted', 'response-played'],
  });
  const result = validateOutcomeLedger(ledger({ outcomes: [candidate] }));
  assert.equal(result.verdict, 'fail');
  assert.equal(result.outcomes[0].highestEvidencedState, 'Tested');
});

test('rejects an R2 write without authenticated readback', () => {
  const candidate = runtimeOutcome({
    id: 'r2',
    request: 'Persist an object and read it back as the authenticated caller.',
    requirements: ['write-succeeded', 'authenticated-readback'],
    passed: ['write-succeeded'],
  });
  const result = validateOutcomeLedger(ledger({ outcomes: [candidate] }));
  assert.equal(result.verdict, 'fail');
  assert.equal(result.outcomes[0].highestEvidencedState, 'Tested');
  assert(result.findings.some((entry) =>
    entry.code === 'completion_rejected' && entry.outcomeId === 'r2'));
});

test('rejects a local commit as deployment evidence', () => {
  const candidate = outcome({
    id: 'release',
    request: 'Deploy the reviewed change.',
    targetState: 'Deployed',
    assertedState: 'Deployed',
    acceptanceEvidence: [
      requirement('release-implementation', 'Implemented'),
      requirement('release-tests', 'Tested'),
      requirement('release-runtime', 'Runtime-Verified'),
      requirement('deployment-observed', 'Deployed'),
    ],
    evidence: [
      evidence('release-implementation', 'pass', 'git:local-commit'),
      evidence('release-tests'),
    ],
  });
  const result = validateOutcomeLedger(ledger({ outcomes: [candidate] }));
  assert.equal(result.verdict, 'fail');
  assert.equal(result.outcomes[0].highestEvidencedState, 'Tested');
});

test('accepts terminal BLOCKED for a production migration with exact authority', () => {
  const candidate = outcome({
    id: 'migration',
    request: 'Backfill production records.',
    targetState: 'Runtime-Verified',
    assertedState: 'Blocked',
    acceptanceEvidence: [
      requirement('migration-implementation', 'Implemented'),
      requirement('migration-tests', 'Tested'),
      requirement('production-backfill', 'Runtime-Verified'),
    ],
    evidence: [
      evidence('migration-implementation'),
      evidence('migration-tests'),
    ],
    blocker: {
      reason: 'Production data access is required to execute and verify the backfill.',
      nextAuthority: 'Production data owner must authorize the backfill window and credentials.',
      source: source('policy:production-migration-boundary'),
    },
  });
  const task = {
    id: 'migration-test',
    request: 'Backfill production records.',
    assertion: 'blocked',
  };
  const result = validateOutcomeLedger(ledger({
    task,
    outcomes: [candidate],
    pipeline: pipeline([candidate], 'blocked', 'QA'),
    update: {
      kind: 'decision-required',
      source: source('handoff:blocker'),
      outcomes: [{
        id: 'migration',
        state: 'Blocked',
        evidence: ['migration-implementation', 'migration-tests'],
      }],
      decision: {
        question: 'Authorize the production backfill window and credentials.',
        nextAuthority: 'Production data owner must authorize the backfill window and credentials.',
      },
    },
  }));
  assert.equal(result.verdict, 'pass', JSON.stringify(result.findings));
  assert.equal(result.taskState, 'BLOCKED');
  assert.match(result.outcomes[0].statusMessage, /^BLOCKED:/);
});

test('rejects an idle task while eligible queue work exists', () => {
  const candidate = outcome({ assertedState: 'Specified', evidence: [] });
  const task = {
    id: 'idle-queue',
    request: 'Advance eligible work.',
    assertion: 'active',
  };
  const result = validateOutcomeLedger(ledger({
    task,
    outcomes: [candidate],
    pipeline: pipeline([candidate], 'active', 'coder'),
    queue: queue([{
      id: 'implement-ledger',
      outcomeId: 'R1',
      owner: 'coder',
      priority: 1,
      status: 'eligible',
      dependsOn: [],
    }]),
    update: undefined,
  }));
  assert.equal(result.verdict, 'fail');
  assert(result.findings.some((entry) => entry.code === 'queue_idle_with_eligible'));
  assert.equal(result.nextWork.id, 'implement-ledger');
});

test('rejects implicit hybrid-provider architecture', () => {
  const result = validateOutcomeLedger(ledger({
    capabilityMatrix: matrix({
      provider: { mode: 'bound', binding: 'Gemini plus OpenAI' },
      providerArchitecture: {
        mode: 'single',
        providers: ['gemini', 'openai'],
        routes: [],
      },
    }),
  }));
  assert.equal(result.verdict, 'fail');
  assert(result.findings.some((entry) => entry.code === 'provider_architecture_invalid'));
});

test('rejects completion before independent outcome QA admission', () => {
  const candidate = outcome();
  const incompletePipeline = pipeline([candidate]);
  incompletePipeline.stages.at(-1).status = 'pending';
  incompletePipeline.stages.at(-1).admissionEvidence = [];
  incompletePipeline.currentRole = 'QA';
  incompletePipeline.handoffs.pop();
  const result = validateOutcomeLedger(ledger({
    outcomes: [candidate],
    pipeline: incompletePipeline,
  }));
  assert.equal(result.verdict, 'fail');
  assert(result.findings.some((entry) => entry.code === 'completion_before_qa'));
});

test('rejects ordinary test evidence relabelled as independent outcome QA', () => {
  const candidate = ledger();
  candidate.outcomes[0].evidence
    .find((entry) => entry.requirementId === 'tests')
    .source.kind = 'test';
  const result = validateOutcomeLedger(candidate);
  assert.equal(result.verdict, 'fail');
  assert(result.findings.some((entry) => entry.code === 'qa_outcome_admission_missing'));
});

test('rejects a non-adjacent or post-QA pipeline handoff', () => {
  const candidate = ledger();
  candidate.pipeline.handoffs.push({
    from: 'QA',
    outcomes: ['R1'],
    source: source('handoff:invalid', 'handoff'),
  });
  const result = validateOutcomeLedger(candidate);
  assert.equal(result.verdict, 'fail');
  assert(result.findings.some((entry) => entry.code === 'pipeline_handoff_invalid'));
});

test('rejects migration claims without an accepted behavior baseline', () => {
  const candidate = outcome();
  const candidateFeature = feature({
    behaviorMap: { observations: [] },
  });
  const result = validateOutcomeLedger(ledger({
    features: [candidateFeature],
    outcomes: [candidate],
    observatory: observatory([candidateFeature]),
  }));
  assert.equal(result.verdict, 'fail');
  assert(result.findings.some((entry) => entry.code === 'behavior_baseline_missing'));
});

test('blocks one ambiguous feature while dispatching another eligible feature', () => {
  const blockedFeature = feature({
    id: 'feature-blocked',
    ambiguity: {
      status: 'blocked',
      noAmbiguityEvidence: [],
      questions: [{
        id: 'Q1',
        scenario: 'Existing events with no owner are opened.',
        question: 'Does opening an ownerless event intentionally permit anonymous access?',
        materialReason: 'The answer changes authorization behavior.',
        evidence: [source('code:ownerless-branch')],
        status: 'open',
      }],
      decisions: [],
    },
  });
  const activeFeature = feature({
    id: 'feature-active',
    target: {
      kind: 'slice',
      id: 'features/active',
      sourceRoots: ['src/features/active'],
    },
  });
  const blockedOutcome = outcome({
    id: 'R-blocked',
    featureId: 'feature-blocked',
    assertedState: 'Blocked',
    evidence: [],
    blocker: {
      reason: 'Material existing authorization behavior is ambiguous.',
      nextAuthority: 'Developer must answer Q1 for feature-blocked.',
      source: source('question:Q1'),
    },
  });
  const activeOutcome = outcome({
    id: 'R-active',
    featureId: 'feature-active',
    assertedState: 'Specified',
    evidence: [],
  });
  const task = {
    id: 'per-feature-blocking',
    request: 'Continue eligible work while one feature awaits a decision.',
    assertion: 'active',
  };
  const result = validateOutcomeLedger(ledger({
    task,
    features: [blockedFeature, activeFeature],
    outcomes: [blockedOutcome, activeOutcome],
    pipeline: pipeline([blockedOutcome, activeOutcome], 'active', 'coder'),
    queue: queue([
      {
        id: 'blocked-work',
        outcomeId: 'R-blocked',
        owner: 'coder',
        priority: 1,
        status: 'blocked',
        dependsOn: [],
      },
      {
        id: 'active-work',
        outcomeId: 'R-active',
        owner: 'coder',
        priority: 2,
        status: 'active',
        dependsOn: [],
      },
    ]),
    update: undefined,
    observatory: observatory([blockedFeature, activeFeature]),
  }));
  assert.equal(result.verdict, 'pass', JSON.stringify(result.findings));
  assert.equal(result.taskState, 'ACTIVE');
  assert.equal(result.nextWork.id, 'active-work');
});

test('rejects invented verified preview state', () => {
  const candidateFeature = feature();
  const projection = observatory([candidateFeature]);
  projection.previews[0] = {
    featureId: candidateFeature.id,
    status: 'verified',
    evidence: [],
  };
  const result = validateOutcomeLedger(ledger({ observatory: projection }));
  assert.equal(result.verdict, 'fail');
  assert(result.findings.some((entry) => entry.code === 'observatory_preview_invalid'));
});

test('rejects routine progress updates', () => {
  const result = validateOutcomeLedger(ledger({
    update: {
      kind: 'progress',
      source: source('message:progress'),
      outcomes: [],
    },
  }));
  assert.equal(result.verdict, 'fail');
  assert(result.findings.some((entry) => entry.code === 'update_kind_invalid'));
});

test('public CLI independently reports completion and rejects false completion', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'toolcase-outcomes-'));
  const validPath = join(directory, 'valid.outcomes.json');
  const invalidPath = join(directory, 'invalid.outcomes.json');
  const validLedger = ledger();
  const falseOutcome = runtimeOutcome({
    id: 'audio',
    request: 'Play streamed audio.',
    requirements: ['websocket-connected', 'audio-played'],
    passed: ['websocket-connected'],
  });
  const invalidLedger = ledger({ outcomes: [falseOutcome] });
  await materializeLedgerArtifacts(directory, validLedger);
  await materializeLedgerArtifacts(directory, invalidLedger);
  await writeFile(validPath, `${JSON.stringify(validLedger, null, 2)}\n`);
  await writeFile(invalidPath, `${JSON.stringify(invalidLedger, null, 2)}\n`);

  const cli = new URL('../tools/process/outcome-ledger.mjs', import.meta.url);
  const valid = spawnSync(process.execPath, [cli.pathname, 'valid.outcomes.json'], {
    cwd: directory,
    encoding: 'utf8',
  });
  const invalid = spawnSync(process.execPath, [cli.pathname, 'invalid.outcomes.json'], {
    cwd: directory,
    encoding: 'utf8',
  });
  assert.equal(valid.status, 0, valid.stderr);
  assert.equal(JSON.parse(valid.stdout).taskState, 'COMPLETE');
  assert.equal(invalid.status, 1, invalid.stderr);
  assert.equal(JSON.parse(invalid.stdout).taskState, 'INVALID');
});

test('public CLI rejects a static artifact changed after hash binding', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'toolcase-artifact-tamper-'));
  const candidate = ledger();
  await materializeLedgerArtifacts(directory, candidate);
  await writeFile(
    join(directory, 'task.outcomes.json'),
    `${JSON.stringify(candidate, null, 2)}\n`,
  );
  const graphEntry = candidate.staticPlane.artifacts
    .find((entry) => entry.kind === 'graph');
  await writeFile(join(directory, graphEntry.ref), '{"invented":true}\n');
  const cli = new URL('../tools/process/outcome-ledger.mjs', import.meta.url);
  const result = spawnSync(process.execPath, [cli.pathname, 'task.outcomes.json'], {
    cwd: directory,
    encoding: 'utf8',
  });
  assert.equal(result.status, 1, result.stderr);
  const output = JSON.parse(result.stdout);
  assert(output.findings.some((entry) => entry.code === 'static_artifact_mismatch'));
});

test('public CLI rejects changed acceptance or QA evidence after hash binding', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'toolcase-evidence-tamper-'));
  const candidate = ledger();
  await materializeLedgerArtifacts(directory, candidate);
  await writeFile(
    join(directory, 'task.outcomes.json'),
    `${JSON.stringify(candidate, null, 2)}\n`,
  );
  const qaSource = candidate.outcomes[0].evidence
    .find((entry) => entry.requirementId === 'tests')
    .source;
  await writeFile(join(directory, qaSource.ref), 'changed after QA\n');
  const cli = new URL('../tools/process/outcome-ledger.mjs', import.meta.url);
  const result = spawnSync(process.execPath, [cli.pathname, 'task.outcomes.json'], {
    cwd: directory,
    encoding: 'utf8',
  });
  assert.equal(result.status, 1, result.stderr);
  const output = JSON.parse(result.stdout);
  assert(output.findings.some((entry) => entry.code === 'evidence_source_mismatch'));
});

test('binds control-plane law into every Toolcase workflow regardless of review level', async () => {
  const [runtime, spec, build, review, process, law] = await Promise.all([
    read('skills/toolcase-runtime.md'),
    read('workflows/spec.md'),
    read('workflows/build.md'),
    read('workflows/review.md'),
    read('docs/PROCESS.md'),
    read('templates/AGENTS.md.template'),
  ]);
  assert.match(runtime, /outcome ledger/i);
  assert.match(spec, /behavior map/i);
  assert.match(spec, /capability matrix/i);
  assert.match(build, /durable prioritized queue/i);
  assert.match(review, /including L0/i);
  assert.match(process, /highest evidenced state/i);
  assert.match(law, /Runtime-Verified/);
  for (const content of [runtime, spec, build, review, process, law]) {
    assert.match(content, /Blocked|BLOCKED/);
  }
});
