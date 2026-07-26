import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  CAPABILITY_SURFACE_CONTRACT,
  validateCapabilitySurface,
} from '../tools/process/capability-surface.mjs';

const DIFF_HASH = 'a'.repeat(64);

function repository(files) {
  return async (file) => {
    if (!Object.hasOwn(files, file)) return null;
    return files[file];
  };
}

function evidence(overrides = {}) {
  return {
    contract: CAPABILITY_SURFACE_CONTRACT,
    spec: 'features/run-agent.feature',
    frontend: 'interactive',
    scope: { sourceRoots: ['src/features/run-agent'] },
    controls: [{
      id: 'run-agent',
      surface: {
        file: 'src/features/run-agent/ui/run-agent.tsx',
        marker: 'data-toolcase-capability="run-agent"',
      },
      intent: { marker: 'Scenario: Run the configured agent' },
      entrypoint: {
        file: 'src/features/run-agent/api/run-agent.ts',
        marker: 'runAgent',
        authority: {
          file: 'src/features/run-agent/server/authorize-run.ts',
          marker: 'authorizeRun',
        },
      },
      outcome: {
        kind: 'effect',
        file: 'src/entities/run/server/save-run.ts',
        marker: 'saveRun',
      },
      acceptance: { scenario: 'Scenario: Run the configured agent' },
    }],
    negativeScopes: [],
    ...overrides,
  };
}

const files = {
  'features/run-agent.feature':
    'Feature: agent\nFrontend: interactive\nScenario: Run the configured agent\n',
  'src/features/run-agent/ui/run-agent.tsx':
    '<button data-toolcase-capability="run-agent">Run</button>',
  'src/features/run-agent/api/run-agent.ts': 'export function runAgent() {}',
  'src/features/run-agent/server/authorize-run.ts': 'export function authorizeRun() {}',
  'src/entities/run/server/save-run.ts': 'export function saveRun() {}',
};

async function validate(candidate, options = {}) {
  return validateCapabilitySurface({
    evidence: candidate,
    evidencePath: 'features/run-agent.capability.json',
    changedFiles: options.changedFiles ?? [
      'features/run-agent.feature',
      'features/run-agent.capability.json',
      'src/features/run-agent/ui/run-agent.tsx',
    ],
    diffHash: DIFF_HASH,
    readText: options.readText ?? repository(files),
  });
}

test('accepts complete capability evidence', async () => {
  const result = await validate(evidence());
  assert.equal(result.verdict, 'pass');
  assert.deepEqual(result.controls, ['run-agent']);
});

test('rejects a visual promise without entrypoint and effect evidence', async () => {
  const candidate = evidence();
  delete candidate.controls[0].entrypoint;
  delete candidate.controls[0].outcome;
  const result = await validate(candidate);
  assert.equal(result.verdict, 'fail');
  assert.ok(result.findings.some((finding) => finding.code === 'entrypoint_invalid'));
  assert.ok(result.findings.some((finding) => finding.code === 'outcome_invalid'));
});

test('rejects a missing authority marker', async () => {
  const result = await validate(evidence(), {
    readText: repository({
      ...files,
      'src/features/run-agent/server/authorize-run.ts': 'export function unrelated() {}',
    }),
  });
  assert.equal(result.verdict, 'fail');
  assert.ok(result.findings.some((finding) => finding.kind === 'authority'));
});

test('rejects authority evidence that aliases the entrypoint', async () => {
  const candidate = evidence();
  candidate.controls[0].entrypoint.authority = {
    file: candidate.controls[0].entrypoint.file,
    marker: candidate.controls[0].entrypoint.marker,
  };
  const result = await validate(candidate);
  assert.equal(result.verdict, 'fail');
  assert.ok(result.findings.some((finding) => finding.code === 'reference_alias'));
});

test('rejects capability-flow markers that alias the UI surface', async () => {
  for (const kind of ['entrypoint', 'effect']) {
    const candidate = evidence();
    if (kind === 'entrypoint') {
      candidate.controls[0].entrypoint.file = candidate.controls[0].surface.file;
      candidate.controls[0].entrypoint.marker = candidate.controls[0].surface.marker;
    } else {
      candidate.controls[0].outcome.file = candidate.controls[0].surface.file;
      candidate.controls[0].outcome.marker = candidate.controls[0].surface.marker;
    }
    const result = await validate(candidate);
    assert.equal(result.verdict, 'fail', kind);
    assert.ok(result.findings.some((finding) => finding.code === 'reference_alias'), kind);
  }
});

test('accepts an explicitly labelled dev-only tool', async () => {
  const candidate = evidence();
  candidate.controls[0].outcome = { kind: 'dev-only', label: 'Dev only' };
  const result = await validate(candidate, {
    readText: repository({
      ...files,
      'src/features/run-agent/ui/run-agent.tsx':
        '<button data-toolcase-capability="run-agent">Run · Dev only</button>',
    }),
  });
  assert.equal(result.verdict, 'pass');
});

test('rejects a dev-only tool whose label is not visible', async () => {
  const candidate = evidence();
  candidate.controls[0].outcome = { kind: 'dev-only', label: 'Dev only' };
  const result = await validate(candidate);
  assert.equal(result.verdict, 'fail');
  assert.ok(result.findings.some((finding) => finding.code === 'dev_label_missing'));
});

test('accepts presentational UI through negative scope', async () => {
  const candidate = evidence({
    frontend: 'presentational',
    controls: [],
    negativeScopes: [{
      file: 'src/features/run-agent/ui/run-agent.tsx',
      marker: 'agent-status',
      reason: 'Displays status; it does not invoke work.',
    }],
  });
  const result = await validate(candidate, {
    readText: repository({
      ...files,
      'features/run-agent.feature':
        'Feature: agent\nFrontend: presentational\nScenario: Run the configured agent\n',
      'src/features/run-agent/ui/run-agent.tsx': '<div data-testid="agent-status">Idle</div>',
    }),
  });
  assert.equal(result.verdict, 'pass');
});

test('rejects changed scoped UI without positive or negative evidence', async () => {
  const result = await validate(evidence({
    controls: [],
    negativeScopes: [],
  }));
  assert.equal(result.verdict, 'fail');
  assert.ok(result.findings.some((finding) => finding.code === 'ui_unbound'));
});

test('rejects UI for a spec that declares no frontend', async () => {
  const result = await validate(evidence({
    frontend: 'none',
    controls: [],
    negativeScopes: [],
  }));
  assert.equal(result.verdict, 'fail');
  assert.ok(result.findings.some((finding) => finding.code === 'frontend_forbidden'));
});

test('ignores deleted UI when a spec declares no frontend', async () => {
  const result = await validate(evidence({
    frontend: 'none',
    controls: [],
    negativeScopes: [],
  }), {
    changedFiles: ['src/features/run-agent/ui/run-agent.tsx'],
    readText: repository({
      'features/run-agent.feature': 'Feature: agent\nFrontend: none\n',
    }),
  });
  assert.equal(result.verdict, 'pass');
  assert.deepEqual(result.changedUiFiles, []);
});

test('ignores UI changes outside the declared source roots', async () => {
  const result = await validate(evidence({
    frontend: 'none',
    controls: [],
    negativeScopes: [],
  }), {
    changedFiles: ['src/features/another/ui/another.tsx'],
    readText: repository({
      'features/run-agent.feature': 'Feature: agent\nFrontend: none\n',
    }),
  });
  assert.equal(result.verdict, 'pass');
});

test('supports configured non-React UI extensions', async () => {
  const candidate = evidence({
    frontend: 'presentational',
    uiExtensions: ['.swift'],
    scope: { sourceRoots: ['Sources/RunAgent'] },
    controls: [],
    negativeScopes: [{
      file: 'Sources/RunAgent/RunAgentView.swift',
      marker: 'AgentStatusView',
      reason: 'Read-only status presentation.',
    }],
  });
  const result = await validate(candidate, {
    changedFiles: ['Sources/RunAgent/RunAgentView.swift'],
    readText: repository({
      ...files,
      'features/run-agent.feature':
        'Feature: agent\nFrontend: presentational\nScenario: Run the configured agent\n',
      'Sources/RunAgent/RunAgentView.swift': 'struct AgentStatusView: View {}',
    }),
  });
  assert.equal(result.verdict, 'pass');
});

test('rejects paths that escape the repository', async () => {
  const candidate = evidence();
  candidate.controls[0].entrypoint.file = '../outside.ts';
  const result = await validate(candidate);
  assert.equal(result.verdict, 'fail');
  assert.ok(result.findings.some((finding) => finding.code === 'path_invalid'));
});

test('returns a failed verdict instead of throwing on malformed references', async () => {
  const candidate = evidence({
    frontend: 'presentational',
    controls: [{
      ...evidence().controls[0],
      surface: { file: 42, marker: 'run-agent' },
    }],
    negativeScopes: [{
      file: 'src/features/run-agent/ui/run-agent.tsx',
      marker: 42,
      reason: 'Malformed marker.',
    }],
  });
  const result = await validate(candidate, {
    changedFiles: [null, 'src/features/run-agent/ui/run-agent.tsx'],
    readText: repository({
      ...files,
      'features/run-agent.feature':
        'Feature: agent\nFrontend: presentational\nScenario: Run the configured agent\n',
    }),
  });
  assert.equal(result.verdict, 'fail');
  assert.ok(result.findings.some((finding) => finding.code === 'changed_files_invalid'));
  assert.ok(result.findings.some((finding) => finding.code === 'path_invalid'));
  assert.ok(result.findings.some((finding) => finding.code === 'marker_invalid'));
});

test('CLI rejects an evidence symlink that resolves outside the repository', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'toolcase-capability-'));
  const outside = `${directory}-outside.json`;
  try {
    await writeFile(outside, '{}');
    await symlink(outside, join(directory, 'escape.capability.json'));
    const script = fileURLToPath(
      new URL('../tools/process/capability-surface.mjs', import.meta.url),
    );
    const result = spawnSync(process.execPath, [script, 'escape.capability.json'], {
      cwd: directory,
      encoding: 'utf8',
    });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /must resolve inside the repository/);
  } finally {
    await rm(directory, { recursive: true, force: true });
    await rm(outside, { force: true });
  }
});

test('binds review output to diff and evidence hashes', async () => {
  const result = await validate(evidence());
  assert.equal(result.diffHash, DIFF_HASH);
  assert.match(result.evidenceHash, /^[0-9a-f]{64}$/);
});

test('requires the approved spec even for non-interactive evidence', async () => {
  const candidate = evidence({
    frontend: 'none',
    controls: [],
    negativeScopes: [],
  });
  const result = await validate(candidate, {
    changedFiles: [],
    readText: repository({}),
  });
  assert.equal(result.verdict, 'fail');
  assert.ok(result.findings.some((finding) => finding.code === 'spec_missing'));
});

test('requires the frontend mode to be declared in the approved spec', async () => {
  const result = await validate(evidence(), {
    readText: repository({
      ...files,
      'features/run-agent.feature': 'Feature: agent\nScenario: Run the configured agent\n',
    }),
  });
  assert.equal(result.verdict, 'fail');
  assert.ok(result.findings.some((finding) => finding.kind === 'frontend'));
});

test('binds the guardrail into spec, build, review, and repository law', async () => {
  const required = [
    '../workflows/spec.md',
    '../workflows/build.md',
    '../workflows/review.md',
    '../templates/AGENTS.md.template',
    '../docs/PROCESS.md',
  ];
  for (const file of required) {
    const content = await readFile(new URL(file, import.meta.url), 'utf8');
    assert.match(content, /capability surface/i, file);
  }
  const review = await readFile(new URL('../workflows/review.md', import.meta.url), 'utf8');
  assert.match(review, /capability-surface\.mjs/);
  const spec = await readFile(new URL('../workflows/spec.md', import.meta.url), 'utf8');
  assert.match(spec, /Frontend: <mode>/);
  assert.match(spec, /Every new feature spec gets/);
  assert.match(review, /every sidecar governing a[\s\S]*changed UI file/i);
});
