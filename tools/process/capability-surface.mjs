#!/usr/bin/env node
// Diff-bound review guardrail for user-invokable capability surfaces.
//
// The core is stack-neutral and receives file contents through `readText`.
// The CLI binds it to Git and the local repository. It never executes target
// code or interprets a frontend framework.
import { createHash } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { collectDiff } from './review-level.mjs';

export const CAPABILITY_SURFACE_CONTRACT = 'toolcase.capability-surface/v1';

export const CAPABILITY_SURFACE_STRINGS = Object.freeze({
  CAPABILITY_EVIDENCE_INVALID: 'Capability surface evidence is invalid.',
  CAPABILITY_FRONTEND_FORBIDDEN:
    'Capability surface blocked: the approved spec declares no frontend.',
  CAPABILITY_UI_UNBOUND:
    'Capability surface blocked: changed UI file {file} has no positive or negative binding.',
  CAPABILITY_REFERENCE_MISSING:
    'Capability surface blocked: {kind} reference {file} does not contain marker {marker}.',
  CAPABILITY_DEV_LABEL_MISSING:
    'Capability surface blocked: dev-only control {id} does not expose label {label}.',
});

const DEFAULT_UI_EXTENSIONS = Object.freeze(['.tsx', '.jsx', '.vue', '.svelte', '.html']);
const FRONTEND_MODES = new Set(['none', 'presentational', 'interactive']);

const isRecord = (value) =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

const nonEmpty = (value) => typeof value === 'string' && value.trim().length > 0;
const posix = (value) => value.replaceAll('\\', '/');

function fill(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? `{${key}}`));
}

function sortedJson(value, seen = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'object') throw new TypeError('evidence must be JSON-serializable');
  if (seen.has(value)) throw new TypeError('evidence must not contain cycles');
  seen.add(value);
  let out;
  if (Array.isArray(value)) {
    out = value.map((entry) => sortedJson(entry, seen));
  } else if (isRecord(value)) {
    out = {};
    for (const key of Object.keys(value).sort()) out[key] = sortedJson(value[key], seen);
  } else {
    throw new TypeError('evidence must contain only JSON values');
  }
  seen.delete(value);
  return out;
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function validRepoPath(value) {
  if (!nonEmpty(value) || isAbsolute(value)) return false;
  const normalized = posix(value);
  const parts = normalized.split('/');
  return !parts.includes('..') && !parts.includes('.') && !normalized.startsWith('/');
}

function underRoot(file, root) {
  const normalizedFile = posix(file);
  const normalizedRoot = posix(root).replace(/\/+$/, '');
  return normalizedFile === normalizedRoot || normalizedFile.startsWith(`${normalizedRoot}/`);
}

function sameReference(left, right) {
  return isRecord(left) &&
    isRecord(right) &&
    validRepoPath(left.file) &&
    validRepoPath(right.file) &&
    nonEmpty(left.marker) &&
    nonEmpty(right.marker) &&
    posix(left.file) === posix(right.file) &&
    left.marker === right.marker;
}

function finding(code, message, extra = {}) {
  return { code, message, ...extra };
}

export async function validateCapabilitySurface({
  evidence,
  evidencePath,
  changedFiles,
  diffHash,
  readText,
}) {
  const findings = [];
  const controls = [];
  const negativeScopes = [];
  const coveredUi = new Set();
  const contentCache = new Map();

  let evidenceHash = null;
  try {
    evidenceHash = sha256(JSON.stringify(sortedJson(evidence)));
  } catch {
    findings.push(finding(
      'evidence_not_json',
      CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID,
    ));
  }

  if (!isRecord(evidence)) {
    return {
      contract: CAPABILITY_SURFACE_CONTRACT,
      verdict: 'fail',
      diffHash,
      evidenceHash,
      spec: null,
      frontend: null,
      changedUiFiles: [],
      controls,
      negativeScopes,
      findings: findings.length
        ? findings
        : [finding('evidence_invalid', CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID)],
    };
  }

  if (evidence.contract !== CAPABILITY_SURFACE_CONTRACT) {
    findings.push(finding(
      'contract_invalid',
      CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID,
      { expected: CAPABILITY_SURFACE_CONTRACT },
    ));
  }
  if (!validRepoPath(evidencePath)) {
    findings.push(finding('path_invalid', CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID, {
      kind: 'evidence',
      file: evidencePath,
    }));
  }
  if (!validRepoPath(evidence.spec)) {
    findings.push(finding('path_invalid', CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID, {
      kind: 'spec',
      file: evidence.spec,
    }));
  }
  if (!FRONTEND_MODES.has(evidence.frontend)) {
    findings.push(finding(
      'frontend_invalid',
      CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID,
    ));
  }

  const roots = evidence.scope?.sourceRoots;
  if (!Array.isArray(roots) || roots.length === 0 || roots.some((root) => !validRepoPath(root))) {
    findings.push(finding(
      'source_roots_invalid',
      CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID,
    ));
  }
  const sourceRoots = Array.isArray(roots) ? roots.filter(validRepoPath).map(posix) : [];

  const requestedExtensions = evidence.uiExtensions ?? DEFAULT_UI_EXTENSIONS;
  if (!Array.isArray(requestedExtensions) ||
      requestedExtensions.length === 0 ||
      requestedExtensions.some((extension) => !nonEmpty(extension) || !extension.startsWith('.'))) {
    findings.push(finding(
      'ui_extensions_invalid',
      CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID,
    ));
  }
  const uiExtensions = Array.isArray(requestedExtensions)
    ? [...new Set(requestedExtensions.filter((extension) => nonEmpty(extension) && extension.startsWith('.')))]
    : [...DEFAULT_UI_EXTENSIONS];

  if (!Array.isArray(changedFiles) || changedFiles.some((file) => !nonEmpty(file))) {
    findings.push(finding(
      'changed_files_invalid',
      CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID,
    ));
  }
  const changed = Array.isArray(changedFiles)
    ? changedFiles.filter(nonEmpty).map(posix)
    : [];
  const changedUiCandidates = changed
    .filter((file) =>
      sourceRoots.some((root) => underRoot(file, root)) &&
      uiExtensions.some((extension) => file.endsWith(extension)))
    .sort();

  const read = async (file) => {
    if (!validRepoPath(file)) return null;
    if (!contentCache.has(file)) {
      try {
        const content = await readText(file);
        contentCache.set(file, typeof content === 'string' ? content : null);
      } catch {
        contentCache.set(file, null);
      }
    }
    return contentCache.get(file);
  };

  if (validRepoPath(evidence.spec) && await read(evidence.spec) === null) {
    findings.push(finding('spec_missing', CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID, {
      kind: 'spec',
      file: evidence.spec,
    }));
  }

  const checkReference = async ({ file, marker }, kind, extra = {}) => {
    if (!validRepoPath(file)) {
      findings.push(finding('path_invalid', CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID, {
        kind,
        file,
        ...extra,
      }));
      return false;
    }
    if (!nonEmpty(marker)) {
      findings.push(finding('marker_invalid', CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID, {
        kind,
        file,
        ...extra,
      }));
      return false;
    }
    const content = await read(file);
    if (content === null || !content.includes(marker)) {
      findings.push(finding(
        'reference_missing',
        fill(CAPABILITY_SURFACE_STRINGS.CAPABILITY_REFERENCE_MISSING, {
          kind,
          file,
          marker,
        }),
        { kind, file, marker, ...extra },
      ));
      return false;
    }
    return true;
  };

  if (validRepoPath(evidence.spec) && FRONTEND_MODES.has(evidence.frontend)) {
    await checkReference({
      file: evidence.spec,
      marker: `Frontend: ${evidence.frontend}`,
    }, 'frontend');
  }

  const changedUiFiles = [];
  for (const file of changedUiCandidates) {
    if (await read(file) !== null) changedUiFiles.push(file);
  }

  const rawControls = evidence.controls;
  if (!Array.isArray(rawControls)) {
    findings.push(finding(
      'controls_invalid',
      CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID,
    ));
  }
  const ids = new Set();
  for (const [index, control] of (Array.isArray(rawControls) ? rawControls : []).entries()) {
    const at = `controls[${index}]`;
    if (!isRecord(control) || !nonEmpty(control.id)) {
      findings.push(finding('control_invalid', CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID, {
        at,
      }));
      continue;
    }
    if (ids.has(control.id)) {
      findings.push(finding('control_duplicate', CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID, {
        id: control.id,
      }));
      continue;
    }
    ids.add(control.id);
    controls.push(control.id);

    if (!isRecord(control.surface)) {
      findings.push(finding('surface_invalid', CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID, {
        id: control.id,
      }));
    } else {
      await checkReference(control.surface, 'surface', { id: control.id });
      const surfaceFile = validRepoPath(control.surface.file)
        ? posix(control.surface.file)
        : null;
      if (surfaceFile) coveredUi.add(surfaceFile);
      if (!surfaceFile || !changedUiFiles.includes(surfaceFile)) {
        findings.push(finding(
          'surface_not_changed',
          CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID,
          { id: control.id, file: control.surface.file },
        ));
      }
    }

    if (!isRecord(control.intent)) {
      findings.push(finding('intent_invalid', CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID, {
        id: control.id,
      }));
    } else {
      await checkReference({
        file: control.intent.file ?? evidence.spec,
        marker: control.intent.marker,
      }, 'intent', { id: control.id });
    }

    if (!isRecord(control.entrypoint)) {
      findings.push(finding('entrypoint_invalid', CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID, {
        id: control.id,
      }));
    } else {
      await checkReference(control.entrypoint, 'entrypoint', { id: control.id });
      if (sameReference(control.surface, control.entrypoint)) {
        findings.push(finding(
          'reference_alias',
          CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID,
          { id: control.id, kinds: ['surface', 'entrypoint'] },
        ));
      }
      if (!isRecord(control.entrypoint.authority)) {
        findings.push(finding('authority_invalid', CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID, {
          id: control.id,
        }));
      } else {
        await checkReference(control.entrypoint.authority, 'authority', { id: control.id });
        if (sameReference(control.entrypoint, control.entrypoint.authority)) {
          findings.push(finding(
            'reference_alias',
            CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID,
            { id: control.id, kinds: ['entrypoint', 'authority'] },
          ));
        }
      }
    }

    if (!isRecord(control.outcome) ||
        !['effect', 'dev-only'].includes(control.outcome.kind)) {
      findings.push(finding('outcome_invalid', CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID, {
        id: control.id,
      }));
    } else if (control.outcome.kind === 'effect') {
      await checkReference(control.outcome, 'outcome', { id: control.id });
      if (sameReference(control.surface, control.outcome) ||
          sameReference(control.entrypoint, control.outcome) ||
          sameReference(control.entrypoint?.authority, control.outcome)) {
        findings.push(finding(
          'reference_alias',
          CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID,
          { id: control.id, kinds: ['effect', 'capability-flow'] },
        ));
      }
    } else {
      const label = control.outcome.label;
      const file = control.outcome.file ?? control.surface?.file;
      const marker = control.outcome.marker ?? label;
      const visible = nonEmpty(label) &&
        validRepoPath(file) &&
        nonEmpty(marker) &&
        (await read(file))?.includes(marker);
      if (!visible) {
        findings.push(finding(
          'dev_label_missing',
          fill(CAPABILITY_SURFACE_STRINGS.CAPABILITY_DEV_LABEL_MISSING, {
            id: control.id,
            label,
          }),
          { id: control.id, label },
        ));
      }
    }

    if (!isRecord(control.acceptance)) {
      findings.push(finding('acceptance_invalid', CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID, {
        id: control.id,
      }));
    } else {
      await checkReference({
        file: control.acceptance.file ?? evidence.spec,
        marker: control.acceptance.scenario,
      }, 'acceptance', { id: control.id });
    }
  }

  const rawNegative = evidence.negativeScopes;
  if (!Array.isArray(rawNegative)) {
    findings.push(finding(
      'negative_scopes_invalid',
      CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID,
    ));
  }
  for (const [index, scope] of (Array.isArray(rawNegative) ? rawNegative : []).entries()) {
    if (!isRecord(scope) || !nonEmpty(scope.reason)) {
      findings.push(finding(
        'negative_scope_invalid',
        CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID,
        { index },
      ));
      continue;
    }
    const referenceValid = await checkReference(
      scope,
      'negative-scope',
      { reason: scope.reason },
    );
    if (referenceValid) {
      coveredUi.add(posix(scope.file));
      negativeScopes.push({ file: posix(scope.file), marker: scope.marker, reason: scope.reason });
    }
  }

  if (evidence.frontend === 'none') {
    if ((Array.isArray(rawControls) && rawControls.length) ||
        (Array.isArray(rawNegative) && rawNegative.length)) {
      findings.push(finding(
        'frontend_none_has_bindings',
        CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID,
      ));
    }
    for (const file of changedUiFiles) {
      findings.push(finding(
        'frontend_forbidden',
        CAPABILITY_SURFACE_STRINGS.CAPABILITY_FRONTEND_FORBIDDEN,
        { file },
      ));
    }
  } else {
    if (evidence.frontend === 'presentational' &&
        Array.isArray(rawControls) &&
        rawControls.length) {
      findings.push(finding(
        'presentational_has_controls',
        CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID,
      ));
    }
    if (evidence.frontend === 'interactive' &&
        (!Array.isArray(rawControls) || rawControls.length === 0)) {
      findings.push(finding(
        'interactive_controls_missing',
        CAPABILITY_SURFACE_STRINGS.CAPABILITY_EVIDENCE_INVALID,
      ));
    }
    for (const file of changedUiFiles) {
      if (!coveredUi.has(file)) {
        findings.push(finding(
          'ui_unbound',
          fill(CAPABILITY_SURFACE_STRINGS.CAPABILITY_UI_UNBOUND, { file }),
          { file },
        ));
      }
    }
  }

  return {
    contract: CAPABILITY_SURFACE_CONTRACT,
    verdict: findings.length ? 'fail' : 'pass',
    diffHash,
    evidenceHash,
    spec: validRepoPath(evidence.spec) ? posix(evidence.spec) : null,
    frontend: FRONTEND_MODES.has(evidence.frontend) ? evidence.frontend : null,
    changedUiFiles,
    controls: controls.sort(),
    negativeScopes: negativeScopes.sort((a, b) =>
      a.file.localeCompare(b.file) || a.marker.localeCompare(b.marker)),
    findings,
  };
}

async function main() {
  const args = process.argv.slice(2);
  let evidenceArg = null;
  let ref = 'HEAD';
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--ref') {
      ref = args[index + 1] ?? '';
      index += 1;
    } else if (!args[index].startsWith('--') && evidenceArg === null) {
      evidenceArg = args[index];
    } else {
      evidenceArg = null;
      break;
    }
  }
  if (!evidenceArg || !ref) {
    process.stderr.write(
      'usage: node tools/process/capability-surface.mjs <evidence.capability.json> [--ref <gitref>]\n',
    );
    process.exit(2);
  }

  const root = process.cwd();
  const absoluteEvidence = resolve(root, evidenceArg);
  const evidencePath = posix(relative(root, absoluteEvidence));
  const rootPrefix = root.endsWith(sep) ? root : `${root}${sep}`;
  if ((absoluteEvidence !== root && !absoluteEvidence.startsWith(rootPrefix)) ||
      !validRepoPath(evidencePath)) {
    process.stderr.write(`✗ capability surface — evidence must be inside the repository: ${evidenceArg}\n`);
    process.exit(2);
  }
  let realRoot;
  let realEvidence;
  try {
    [realRoot, realEvidence] = await Promise.all([realpath(root), realpath(absoluteEvidence)]);
  } catch {
    process.stderr.write(`✗ capability surface — cannot read JSON evidence ${evidenceArg}\n`);
    process.exit(2);
  }
  const realRootPrefix = realRoot.endsWith(sep) ? realRoot : `${realRoot}${sep}`;
  if (realEvidence !== realRoot && !realEvidence.startsWith(realRootPrefix)) {
    process.stderr.write(`✗ capability surface — evidence must resolve inside the repository: ${evidenceArg}\n`);
    process.exit(2);
  }
  let evidence;
  try {
    evidence = JSON.parse(await readFile(absoluteEvidence, 'utf8'));
  } catch {
    process.stderr.write(`✗ capability surface — cannot read JSON evidence ${evidenceArg}\n`);
    process.exit(2);
  }
  const { files, diffHash } = collectDiff(ref, root);
  const readText = async (file) => {
    const absolute = resolve(root, file);
    if (absolute !== root && !absolute.startsWith(rootPrefix)) return null;
    try {
      const actual = await realpath(absolute);
      if (actual !== realRoot && !actual.startsWith(realRootPrefix)) return null;
      return await readFile(actual, 'utf8');
    } catch {
      return null;
    }
  };
  const result = await validateCapabilitySurface({
    evidence,
    evidencePath,
    changedFiles: files,
    diffHash,
    readText,
  });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  process.stderr.write(
    `${result.verdict === 'pass' ? '✓' : '✗'} capability surface — ${result.verdict}; ` +
    `${result.controls.length} control(s), ${result.negativeScopes.length} negative scope(s), ` +
    `${result.findings.length} finding(s), diff ${result.diffHash.slice(0, 12)}, ` +
    `evidence ${result.evidenceHash?.slice(0, 12) ?? 'invalid'}\n`,
  );
  process.exit(result.verdict === 'pass' ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
