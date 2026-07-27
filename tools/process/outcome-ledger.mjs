#!/usr/bin/env node
// Evidence-first execution contract for Toolcase-managed work.
//
// The pure validator computes the highest state supported by declared,
// source-tagged evidence. The CLI reads one durable *.outcomes.json ledger;
// it never executes target code or infers runtime/deployment/live capability.
import { createHash } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

export const OUTCOME_LEDGER_CONTRACT = 'toolcase.outcome-ledger/v1';

export const OUTCOME_STATES = Object.freeze([
  'Specified',
  'Implemented',
  'Tested',
  'Runtime-Verified',
  'Deployed',
  'Live-Verified',
]);

export const OUTCOME_LEDGER_STRINGS = Object.freeze({
  OUTCOME_LEDGER_INVALID: 'Outcome ledger is invalid.',
  OUTCOME_STATE_UNSUPPORTED:
    'Outcome {id} asserted {asserted}; highest evidenced state is {actual}.',
  OUTCOME_COMPLETION_REJECTED:
    'Completion rejected: outcome {id} has not reached {target}.',
  OUTCOME_BLOCKED:
    'BLOCKED: outcome {id}; next authority: {authority}.',
  OUTCOME_QUEUE_IDLE:
    'Execution queue is idle while eligible work {id} remains.',
  OUTCOME_CAPABILITY_UNBOUND:
    'Capability matrix dimension {dimension} is not explicitly bound.',
});

const STATE_RANK = new Map(OUTCOME_STATES.map((state, index) => [state, index]));
const CAPABILITY_DIMENSIONS = Object.freeze([
  'uiInput',
  'uiOutput',
  'transport',
  'provider',
  'tools',
  'mutations',
  'persistence',
  'cost',
]);
const TASK_ASSERTIONS = new Set(['active', 'complete', 'blocked']);
const QUEUE_STATUSES = new Set(['eligible', 'active', 'blocked', 'done']);
const UPDATE_KINDS = new Set(['decision-required', 'terminal']);
const PIPELINE_ROLES = Object.freeze([
  'archaeologist-specifier',
  'coder',
  'cleaner',
  'architect',
  'hardener',
  'QA',
]);
const STAGE_STATUSES = new Set(['pending', 'active', 'passed', 'blocked']);
const ROLE_ADMISSION_KINDS = Object.freeze({
  'archaeologist-specifier': [
    'static-plane',
    'behavior-map',
    'gherkin',
    'ui-qa-procedure',
  ],
  coder: ['implementation', 'unit-tests', 'acceptance-tests'],
  cleaner: ['crap', 'dry', 'coverage', 'behavior-preserved'],
  architect: ['boundaries', 'property-tests'],
  hardener: ['language-mutation', 'acceptance-mutation'],
  QA: ['qa-ui-outcome'],
});
const PREVIEW_STATUSES = new Set(['verified', 'unavailable', 'failed', 'blocked']);
const STATIC_ARTIFACT_KINDS = Object.freeze([
  'inventory',
  'graph',
  'routes',
  'public-surfaces',
  'server-boundaries',
  'ui-surfaces',
  'tests',
  'evidence-index',
]);

const isRecord = (value) =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype ||
    Object.getPrototypeOf(value) === null);

const nonEmpty = (value) => typeof value === 'string' && value.trim().length > 0;

function fill(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? `{${key}}`));
}

function finding(code, message, extra = {}) {
  return { code, message, ...extra };
}

function validSource(value) {
  return isRecord(value) &&
    nonEmpty(value.kind) &&
    nonEmpty(value.ref) &&
    nonEmpty(value.revision) &&
    /^[0-9a-f]{64}$/.test(value.hash);
}

function sortedJson(value, seen = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'object') throw new TypeError('ledger must be JSON-serializable');
  if (seen.has(value)) throw new TypeError('ledger must not contain cycles');
  seen.add(value);
  let out;
  if (Array.isArray(value)) {
    out = value.map((entry) => sortedJson(entry, seen));
  } else if (isRecord(value)) {
    out = {};
    for (const key of Object.keys(value).sort()) out[key] = sortedJson(value[key], seen);
  } else {
    throw new TypeError('ledger must contain only JSON values');
  }
  seen.delete(value);
  return out;
}

function hashLedger(value) {
  return createHash('sha256').update(JSON.stringify(sortedJson(value))).digest('hex');
}

function sameStrings(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right)) return false;
  const a = [...left].sort();
  const b = [...right].sort();
  return a.length === b.length && a.every((entry, index) => entry === b[index]);
}

function validateCapabilityMatrix(matrix, findings) {
  if (!isRecord(matrix)) {
    findings.push(finding(
      'capability_matrix_invalid',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
    ));
    return;
  }

  for (const dimension of CAPABILITY_DIMENSIONS) {
    const binding = matrix[dimension];
    if (!isRecord(binding) ||
        !['bound', 'not-applicable'].includes(binding.mode) ||
        (binding.mode === 'bound' && !nonEmpty(binding.binding)) ||
        (binding.mode === 'not-applicable' && !nonEmpty(binding.reason))) {
      findings.push(finding(
        'capability_unbound',
        fill(OUTCOME_LEDGER_STRINGS.OUTCOME_CAPABILITY_UNBOUND, { dimension }),
        { dimension },
      ));
    }
  }

  const providerBinding = matrix.provider;
  const architecture = matrix.providerArchitecture;
  if (!isRecord(architecture) ||
      !['none', 'single', 'explicit-hybrid'].includes(architecture.mode) ||
      !Array.isArray(architecture.providers) ||
      architecture.providers.some((provider) => !nonEmpty(provider)) ||
      new Set(architecture.providers).size !== architecture.providers.length ||
      !Array.isArray(architecture.routes)) {
    findings.push(finding(
      'provider_architecture_invalid',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
    ));
    return;
  }

  const routesValid = architecture.routes.every((route) =>
    isRecord(route) &&
    nonEmpty(route.capability) &&
    nonEmpty(route.provider) &&
    architecture.providers.includes(route.provider));
  const routeKeys = architecture.routes.map((route) =>
    isRecord(route) ? `${route.capability}\u0000${route.provider}` : '');
  const routesUnique = new Set(routeKeys).size === routeKeys.length;
  const routedProviders = new Set(
    architecture.routes
      .filter(isRecord)
      .map((route) => route.provider),
  );

  let architectureValid = routesValid && routesUnique;
  if (architecture.mode === 'none') {
    architectureValid &&= providerBinding?.mode === 'not-applicable' &&
      architecture.providers.length === 0 &&
      architecture.routes.length === 0;
  } else if (architecture.mode === 'single') {
    architectureValid &&= providerBinding?.mode === 'bound' &&
      architecture.providers.length === 1 &&
      architecture.routes.every((route) => route.provider === architecture.providers[0]);
  } else {
    architectureValid &&= providerBinding?.mode === 'bound' &&
      architecture.providers.length >= 2 &&
      architecture.providers.every((provider) => routedProviders.has(provider));
  }

  if (!architectureValid) {
    findings.push(finding(
      'provider_architecture_invalid',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
      { mode: architecture.mode, providers: architecture.providers },
    ));
  }
}

function validateStaticPlane(staticPlane, findings) {
  if (!isRecord(staticPlane) ||
      !isRecord(staticPlane.revision) ||
      staticPlane.revision.vcs !== 'git' ||
      !/^[0-9a-f]{40}$/.test(staticPlane.revision.id) ||
      !isRecord(staticPlane.analysisConfig) ||
      !nonEmpty(staticPlane.analysisConfig.ref) ||
      !['revision', 'working-tree'].includes(staticPlane.analysisConfig.source) ||
      !/^[0-9a-f]{64}$/.test(staticPlane.analysisConfig.hash) ||
      !Array.isArray(staticPlane.artifacts)) {
    findings.push(finding('static_plane_invalid', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
    return { revision: null, artifactByKind: new Map() };
  }
  const artifactByKind = new Map();
  for (const artifact of staticPlane.artifacts) {
    const valid = isRecord(artifact) &&
      STATIC_ARTIFACT_KINDS.includes(artifact.kind) &&
      !artifactByKind.has(artifact.kind) &&
      nonEmpty(artifact.ref) &&
      /^[0-9a-f]{64}$/.test(artifact.hash) &&
      isRecord(artifact.generator) &&
      nonEmpty(artifact.generator.command) &&
      nonEmpty(artifact.generator.revision) &&
      Array.isArray(artifact.proves) &&
      artifact.proves.length > 0 &&
      artifact.proves.every(nonEmpty) &&
      Array.isArray(artifact.doesNotProve) &&
      artifact.doesNotProve.length > 0 &&
      artifact.doesNotProve.every(nonEmpty);
    if (!valid) {
      findings.push(finding(
        'static_artifact_invalid',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { kind: isRecord(artifact) ? artifact.kind : null },
      ));
      continue;
    }
    artifactByKind.set(artifact.kind, artifact);
  }
  for (const kind of STATIC_ARTIFACT_KINDS) {
    if (!artifactByKind.has(kind)) {
      findings.push(finding(
        'static_artifact_missing',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { kind },
      ));
    }
  }
  return { revision: staticPlane.revision.id, artifactByKind };
}

function validateFeatures(rawFeatures, findings) {
  const featureById = new Map();
  if (!Array.isArray(rawFeatures) || rawFeatures.length === 0) {
    findings.push(finding('features_invalid', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
    return featureById;
  }

  for (const feature of rawFeatures) {
    if (!isRecord(feature) ||
        !nonEmpty(feature.id) ||
        featureById.has(feature.id) ||
        !isRecord(feature.target) ||
        !['route', 'slice'].includes(feature.target.kind) ||
        !nonEmpty(feature.target.id) ||
        !Array.isArray(feature.target.sourceRoots) ||
        feature.target.sourceRoots.length === 0 ||
        feature.target.sourceRoots.some((root) => !nonEmpty(root)) ||
        !isRecord(feature.spec) ||
        !nonEmpty(feature.spec.ref) ||
        !Number.isInteger(feature.spec.version) ||
        feature.spec.version < 1) {
      findings.push(finding(
        'feature_invalid',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { featureId: isRecord(feature) ? feature.id : null },
      ));
      continue;
    }

    const observations = feature.behaviorMap?.observations;
    let mapValid = Array.isArray(observations) && observations.length > 0;
    const observationIds = new Set();
    if (Array.isArray(observations)) {
      for (const observation of observations) {
        const valid = isRecord(observation) &&
          nonEmpty(observation.id) &&
          !observationIds.has(observation.id) &&
          nonEmpty(observation.behavior) &&
          nonEmpty(observation.surface) &&
          ['proven', 'inferred', 'hypothesis'].includes(observation.classification) &&
          ['high', 'medium', 'low'].includes(observation.confidence) &&
          isRecord(observation.authority) &&
          ['test', 'spec', 'decision', 'runtime', 'none'].includes(observation.authority.kind) &&
          (observation.authority.kind === 'none'
            ? observation.authority.ref === undefined
            : nonEmpty(observation.authority.ref)) &&
          (observation.classification !== 'hypothesis' ||
            observation.authority.kind === 'none') &&
          (observation.classification !== 'proven' ||
            ['test', 'runtime'].includes(observation.authority.kind)) &&
          Array.isArray(observation.evidence) &&
          observation.evidence.length > 0 &&
          observation.evidence.every(validSource) &&
          Array.isArray(observation.dataBoundaries) &&
          observation.dataBoundaries.every(nonEmpty);
        if (!valid) {
          mapValid = false;
          findings.push(finding(
            'behavior_observation_invalid',
            OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
            { featureId: feature.id, observationId: isRecord(observation) ? observation.id : null },
          ));
        } else {
          observationIds.add(observation.id);
        }
      }
    }
    if (!mapValid) {
      findings.push(finding(
        'behavior_map_invalid',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { featureId: feature.id },
      ));
    }

    const ambiguity = feature.ambiguity;
    let ambiguityValid = isRecord(ambiguity) &&
      ['none', 'resolved', 'blocked'].includes(ambiguity.status) &&
      Array.isArray(ambiguity.noAmbiguityEvidence) &&
      Array.isArray(ambiguity.questions) &&
      Array.isArray(ambiguity.decisions);
    const questions = ambiguityValid ? ambiguity.questions : [];
    const decisions = ambiguityValid ? ambiguity.decisions : [];
    const questionById = new Map();
    const decisionById = new Map();

    for (const question of questions) {
      const valid = isRecord(question) &&
        nonEmpty(question.id) &&
        !questionById.has(question.id) &&
        nonEmpty(question.scenario) &&
        nonEmpty(question.question) &&
        question.question.length <= 240 &&
        nonEmpty(question.materialReason) &&
        Array.isArray(question.evidence) &&
        question.evidence.length > 0 &&
        question.evidence.every(validSource) &&
        ['open', 'answered'].includes(question.status) &&
        (question.status === 'open'
          ? question.decisionId === undefined
          : nonEmpty(question.decisionId));
      if (!valid) {
        ambiguityValid = false;
        findings.push(finding(
          'decision_question_invalid',
          OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
          { featureId: feature.id, questionId: isRecord(question) ? question.id : null },
        ));
      } else {
        questionById.set(question.id, question);
      }
    }
    for (const decision of decisions) {
      const valid = isRecord(decision) &&
        nonEmpty(decision.id) &&
        !decisionById.has(decision.id) &&
        Number.isInteger(decision.version) &&
        decision.version > 0 &&
        nonEmpty(decision.questionId) &&
        questionById.has(decision.questionId) &&
        nonEmpty(decision.answer) &&
        decision.specRef === feature.spec.ref &&
        validSource(decision.source);
      if (!valid) {
        ambiguityValid = false;
        findings.push(finding(
          'decision_invalid',
          OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
          { featureId: feature.id, decisionId: isRecord(decision) ? decision.id : null },
        ));
      } else {
        decisionById.set(decision.id, decision);
      }
    }

    const openQuestions = [...questionById.values()]
      .filter((question) => question.status === 'open');
    const answeredQuestionsValid = [...questionById.values()]
      .filter((question) => question.status === 'answered')
      .every((question) =>
        decisionById.get(question.decisionId)?.questionId === question.id);
    if (!answeredQuestionsValid) ambiguityValid = false;
    for (const observation of Array.isArray(observations) ? observations : []) {
      if (!isRecord(observation) || !isRecord(observation.authority)) continue;
      const authorityValid =
        observation.authority.kind !== 'spec' &&
        observation.authority.kind !== 'decision'
          ? true
          : observation.authority.kind === 'spec'
            ? observation.authority.ref === feature.spec.ref
            : decisionById.has(observation.authority.ref);
      if (!authorityValid) {
        mapValid = false;
        findings.push(finding(
          'behavior_authority_invalid',
          OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
          { featureId: feature.id, observationId: observation.id },
        ));
      }
    }
    if (ambiguityValid && ambiguity.status === 'none') {
      ambiguityValid = questions.length === 0 &&
        ambiguity.noAmbiguityEvidence.length > 0 &&
        ambiguity.noAmbiguityEvidence.every(validSource) &&
        decisions.length === 0;
    } else if (ambiguityValid && ambiguity.status === 'resolved') {
      ambiguityValid = questions.length > 0 &&
        openQuestions.length === 0 &&
        answeredQuestionsValid &&
        ambiguity.noAmbiguityEvidence.length === 0;
    } else if (ambiguityValid && ambiguity.status === 'blocked') {
      ambiguityValid = openQuestions.length > 0 &&
        ambiguity.noAmbiguityEvidence.length === 0;
    }
    if (!ambiguityValid) {
      findings.push(finding(
        'ambiguity_record_invalid',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { featureId: feature.id },
      ));
    }

    featureById.set(feature.id, {
      id: feature.id,
      specRef: feature.spec.ref,
      baselineAccepted: mapValid &&
        ambiguityValid &&
        ['none', 'resolved'].includes(ambiguity.status),
      blocked: ambiguity?.status === 'blocked',
    });
  }

  return featureById;
}

function validateObservatory(observatory, featureById, staticPlaneResult, findings) {
  if (!isRecord(observatory) ||
      !isRecord(observatory.canonicalGraph) ||
      !nonEmpty(observatory.canonicalGraph.ref) ||
      !/^[0-9a-f]{64}$/.test(observatory.canonicalGraph.hash) ||
      observatory.canonicalGraph.revision !== staticPlaneResult.revision ||
      observatory.canonicalGraph.ref !== staticPlaneResult.artifactByKind.get('graph')?.ref ||
      observatory.canonicalGraph.hash !== staticPlaneResult.artifactByKind.get('graph')?.hash ||
      !Array.isArray(observatory.previews) ||
      !Array.isArray(observatory.comparisons)) {
    findings.push(finding('observatory_invalid', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
    return;
  }
  const previewByFeature = new Map();
  for (const preview of observatory.previews) {
    let valid = isRecord(preview) &&
      nonEmpty(preview.featureId) &&
      featureById.has(preview.featureId) &&
      !previewByFeature.has(preview.featureId) &&
      PREVIEW_STATUSES.has(preview.status) &&
      Array.isArray(preview.evidence) &&
      preview.evidence.every(validSource);
    if (valid && preview.status === 'verified') {
      valid = nonEmpty(preview.manifestRef) &&
        nonEmpty(preview.hostRef) &&
        preview.evidence.length > 0;
    }
    if (valid && preview.status !== 'verified') {
      valid = nonEmpty(preview.reason);
    }
    if (!valid) {
      findings.push(finding(
        'observatory_preview_invalid',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { featureId: isRecord(preview) ? preview.featureId : null },
      ));
      continue;
    }
    previewByFeature.set(preview.featureId, preview);
  }
  for (const featureId of featureById.keys()) {
    if (!previewByFeature.has(featureId)) {
      findings.push(finding(
        'observatory_preview_missing',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { featureId },
      ));
    }
  }

  const comparisonByFeature = new Map();
  for (const comparison of observatory.comparisons) {
    const valid = isRecord(comparison) &&
      nonEmpty(comparison.featureId) &&
      featureById.has(comparison.featureId) &&
      !comparisonByFeature.has(comparison.featureId) &&
      nonEmpty(comparison.beforeRef) &&
      nonEmpty(comparison.afterRef) &&
      ['unchanged', 'changed-authorized', 'unproved'].includes(comparison.status) &&
      Array.isArray(comparison.evidence) &&
      comparison.evidence.every(validSource) &&
      (comparison.status === 'unproved' || comparison.evidence.length > 0);
    if (!valid) {
      findings.push(finding(
        'observatory_comparison_invalid',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { featureId: isRecord(comparison) ? comparison.featureId : null },
      ));
      continue;
    }
    comparisonByFeature.set(comparison.featureId, comparison);
  }
  for (const featureId of featureById.keys()) {
    if (!comparisonByFeature.has(featureId)) {
      findings.push(finding(
        'observatory_comparison_missing',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { featureId },
      ));
    }
  }
}

function validateOutcome(raw, findings, seenOutcomeIds, featureById) {
  const result = {
    id: isRecord(raw) && nonEmpty(raw.id) ? raw.id : null,
    featureId: isRecord(raw) && nonEmpty(raw.featureId) ? raw.featureId : null,
    targetState: isRecord(raw) && STATE_RANK.has(raw.targetState) ? raw.targetState : null,
    assertedState: isRecord(raw) && nonEmpty(raw.assertedState) ? raw.assertedState : null,
    evidencedProgressState: null,
    highestEvidencedState: null,
    passingEvidence: [],
    passingTargetEvidence: [],
    statusMessage: null,
  };

  if (!isRecord(raw)) {
    findings.push(finding('outcome_invalid', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
    return result;
  }

  let declarationValid = true;
  if (!nonEmpty(raw.id) || seenOutcomeIds.has(raw.id)) {
    declarationValid = false;
    findings.push(finding(
      seenOutcomeIds.has(raw.id) ? 'outcome_duplicate' : 'outcome_id_invalid',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
      { outcomeId: nonEmpty(raw.id) ? raw.id : null },
    ));
  } else {
    seenOutcomeIds.add(raw.id);
  }
  if (!nonEmpty(raw.request)) {
    declarationValid = false;
    findings.push(finding(
      'outcome_request_invalid',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
      { outcomeId: result.id },
    ));
  }
  if (!nonEmpty(raw.featureId) || !featureById.has(raw.featureId)) {
    declarationValid = false;
    findings.push(finding(
      'outcome_feature_invalid',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
      { outcomeId: result.id, featureId: result.featureId },
    ));
  }
  if (!Array.isArray(raw.prohibitedBehaviors) ||
      raw.prohibitedBehaviors.length === 0 ||
      raw.prohibitedBehaviors.some((behavior) => !nonEmpty(behavior))) {
    declarationValid = false;
    findings.push(finding(
      'prohibited_behaviors_invalid',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
      { outcomeId: result.id },
    ));
  }
  if (!STATE_RANK.has(raw.targetState)) {
    declarationValid = false;
    findings.push(finding(
      'target_state_invalid',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
      { outcomeId: result.id },
    ));
  }
  if (!STATE_RANK.has(raw.assertedState) && raw.assertedState !== 'Blocked') {
    findings.push(finding(
      'asserted_state_invalid',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
      { outcomeId: result.id },
    ));
  }

  const requirements = Array.isArray(raw.acceptanceEvidence)
    ? raw.acceptanceEvidence
    : [];
  if (!Array.isArray(raw.acceptanceEvidence)) {
    findings.push(finding(
      'acceptance_evidence_invalid',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
      { outcomeId: result.id },
    ));
  }
  const requirementById = new Map();
  for (const requirement of requirements) {
    if (!isRecord(requirement) ||
        !nonEmpty(requirement.id) ||
        requirementById.has(requirement.id) ||
        !STATE_RANK.has(requirement.state) ||
        requirement.state === 'Specified' ||
        !nonEmpty(requirement.description) ||
        (STATE_RANK.has(raw.targetState) &&
          STATE_RANK.get(requirement.state) > STATE_RANK.get(raw.targetState))) {
      findings.push(finding(
        'evidence_requirement_invalid',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { outcomeId: result.id, requirementId: isRecord(requirement) ? requirement.id : null },
      ));
      continue;
    }
    requirementById.set(requirement.id, requirement);
  }

  if (STATE_RANK.has(raw.targetState)) {
    for (let rank = 1; rank <= STATE_RANK.get(raw.targetState); rank += 1) {
      const state = OUTCOME_STATES[rank];
      if (![...requirementById.values()].some((requirement) => requirement.state === state)) {
        findings.push(finding(
          'state_requirement_missing',
          OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
          { outcomeId: result.id, state },
        ));
      }
    }
  }

  const records = Array.isArray(raw.evidence) ? raw.evidence : [];
  if (!Array.isArray(raw.evidence)) {
    findings.push(finding(
      'evidence_records_invalid',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
      { outcomeId: result.id },
    ));
  }
  const recordByRequirement = new Map();
  for (const record of records) {
    const requirementId = isRecord(record) ? record.requirementId : null;
    if (!isRecord(record) ||
        !nonEmpty(requirementId) ||
        !requirementById.has(requirementId) ||
        recordByRequirement.has(requirementId) ||
        !['pass', 'fail'].includes(record.result) ||
        !validSource(record.source)) {
      const code = nonEmpty(requirementId) && !requirementById.has(requirementId)
        ? 'evidence_undeclared'
        : recordByRequirement.has(requirementId)
          ? 'evidence_duplicate'
          : 'evidence_record_invalid';
      findings.push(finding(
        code,
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { outcomeId: result.id, requirementId },
      ));
      continue;
    }
    recordByRequirement.set(requirementId, record);
  }

  if (declarationValid) {
    result.evidencedProgressState = 'Specified';
    result.highestEvidencedState = 'Specified';
    for (let rank = 1; rank <= STATE_RANK.get(raw.targetState); rank += 1) {
      const state = OUTCOME_STATES[rank];
      const stateRequirements = [...requirementById.values()]
        .filter((requirement) => requirement.state === state);
      if (stateRequirements.length === 0 ||
          !stateRequirements.every((requirement) =>
            recordByRequirement.get(requirement.id)?.result === 'pass')) {
        break;
      }
      result.evidencedProgressState = state;
      result.highestEvidencedState = state;
    }
  }
  result.passingEvidence = [...recordByRequirement.entries()]
    .filter(([, record]) => record.result === 'pass')
    .map(([requirementId]) => requirementId)
    .sort();
  result.passingTargetEvidence = [...requirementById.values()]
    .filter((requirement) =>
      requirement.state === raw.targetState &&
      recordByRequirement.get(requirement.id)?.result === 'pass')
    .map((requirement) => requirement.id)
    .sort();

  const hasBlocker = raw.blocker !== undefined;
  const blockerValid = hasBlocker &&
    isRecord(raw.blocker) &&
    nonEmpty(raw.blocker.reason) &&
    nonEmpty(raw.blocker.nextAuthority) &&
    validSource(raw.blocker.source);
  if (hasBlocker && !blockerValid) {
    findings.push(finding(
      'blocker_invalid',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
      { outcomeId: result.id },
    ));
  }
  if (blockerValid) {
    result.highestEvidencedState = 'Blocked';
    result.statusMessage = fill(OUTCOME_LEDGER_STRINGS.OUTCOME_BLOCKED, {
      id: result.id,
      authority: raw.blocker.nextAuthority,
    });
  }

  if (STATE_RANK.has(result.evidencedProgressState) &&
      STATE_RANK.get(result.evidencedProgressState) >= STATE_RANK.get('Implemented') &&
      !featureById.get(raw.featureId)?.baselineAccepted) {
    findings.push(finding(
      'behavior_baseline_missing',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
      { outcomeId: result.id, featureId: result.featureId },
    ));
  }

  const expectedAssertion = blockerValid ? 'Blocked' : result.evidencedProgressState;
  if (raw.assertedState !== expectedAssertion) {
    findings.push(finding(
      'asserted_state_unsupported',
      fill(OUTCOME_LEDGER_STRINGS.OUTCOME_STATE_UNSUPPORTED, {
        id: result.id,
        asserted: raw.assertedState,
        actual: expectedAssertion ?? 'invalid',
      }),
      {
        outcomeId: result.id,
        assertedState: raw.assertedState,
        highestEvidencedState: expectedAssertion,
      },
    ));
  }

  return result;
}

function validatePipeline(pipeline, rawOutcomes, outcomeResults, taskAssertion, findings) {
  const outcomeIds = outcomeResults.map((outcome) => outcome.id).filter(nonEmpty);
  const rawOutcomeById = new Map(
    rawOutcomes
      .filter((outcome) => isRecord(outcome) && nonEmpty(outcome.id))
      .map((outcome) => [outcome.id, outcome]),
  );
  if (!isRecord(pipeline) ||
      !Array.isArray(pipeline.sequence) ||
      !sameStrings(pipeline.sequence, PIPELINE_ROLES) ||
      pipeline.sequence.some((role, index) => role !== PIPELINE_ROLES[index]) ||
      pipeline.parallelism !== 1 ||
      !isRecord(pipeline.isolation) ||
      !['single-worktree', 'isolated-active-role'].includes(pipeline.isolation.mode) ||
      (pipeline.isolation.mode === 'isolated-active-role' &&
        !nonEmpty(pipeline.isolation.rationale)) ||
      !Array.isArray(pipeline.stages) ||
      !Array.isArray(pipeline.handoffs)) {
    findings.push(finding('pipeline_invalid', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
    return { currentRole: null };
  }

  const currentRole = pipeline.currentRole;
  const stages = pipeline.stages;
  let stageShapeValid = stages.length === PIPELINE_ROLES.length;
  const stageByRole = new Map();
  for (let index = 0; index < stages.length; index += 1) {
    const stage = stages[index];
    const valid = isRecord(stage) &&
      stage.role === PIPELINE_ROLES[index] &&
      STAGE_STATUSES.has(stage.status) &&
      Array.isArray(stage.admissionEvidence);
    if (!valid) {
      stageShapeValid = false;
      findings.push(finding(
        'pipeline_stage_invalid',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { role: isRecord(stage) ? stage.role : null },
      ));
      continue;
    }
    stageByRole.set(stage.role, stage);

    const admissionsByOutcome = new Map(outcomeIds.map((id) => [id, new Map()]));
    for (const admission of stage.admissionEvidence) {
      const admissionValid = isRecord(admission) &&
        ROLE_ADMISSION_KINDS[stage.role].includes(admission.kind) &&
        nonEmpty(admission.outcomeId) &&
        admissionsByOutcome.has(admission.outcomeId) &&
        !admissionsByOutcome.get(admission.outcomeId).has(admission.kind) &&
        validSource(admission.source) &&
        (stage.role !== 'QA' ||
          (nonEmpty(admission.requirementId) &&
            admission.source.kind === 'qa-public-surface'));
      if (!admissionValid) {
        findings.push(finding(
          'stage_admission_invalid',
          OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
          { role: stage.role, outcomeId: isRecord(admission) ? admission.outcomeId : null },
        ));
        continue;
      }
      admissionsByOutcome.get(admission.outcomeId).set(admission.kind, admission);
    }

    if (stage.status === 'passed') {
      for (const outcomeId of outcomeIds) {
        const admissions = admissionsByOutcome.get(outcomeId);
        for (const kind of ROLE_ADMISSION_KINDS[stage.role]) {
          if (!admissions.has(kind)) {
            findings.push(finding(
              'stage_admission_missing',
              OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
              { role: stage.role, outcomeId, kind },
            ));
          }
        }
        if (stage.role === 'QA') {
          const admission = admissions.get('qa-ui-outcome');
          const outcome = outcomeResults.find((entry) => entry.id === outcomeId);
          const targetRecord = rawOutcomeById.get(outcomeId)?.evidence
            ?.find((record) => record?.requirementId === admission?.requirementId);
          if (admission &&
              (!outcome?.passingTargetEvidence.includes(admission.requirementId) ||
                targetRecord?.source?.kind !== 'qa-public-surface')) {
            findings.push(finding(
              'qa_outcome_admission_missing',
              OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
              { outcomeId, requirementId: admission.requirementId },
            ));
          }
        }
      }
    }
  }

  if (stageShapeValid) {
    const statuses = stages.map((stage) => stage.status);
    const activeIndexes = statuses
      .map((status, index) => status === 'active' ? index : -1)
      .filter((index) => index >= 0);
    const blockedIndexes = statuses
      .map((status, index) => status === 'blocked' ? index : -1)
      .filter((index) => index >= 0);
    const firstNonPassed = statuses.findIndex((status) => status !== 'passed');
    const prefixValid = statuses.every((status, index) => {
      if (firstNonPassed === -1) return status === 'passed';
      if (index < firstNonPassed) return status === 'passed';
      if (index === firstNonPassed) return ['active', 'blocked', 'pending'].includes(status);
      return status === 'pending';
    });
    if (!prefixValid || activeIndexes.length > 1 || blockedIndexes.length > 1) {
      findings.push(finding(
        'pipeline_sequence_invalid',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
      ));
    }

    if (taskAssertion === 'complete' &&
        (statuses.some((status) => status !== 'passed') || currentRole !== null)) {
      findings.push(finding(
        'completion_before_qa',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
      ));
    }
    if (taskAssertion === 'active') {
      const activeRole = activeIndexes.length === 1
        ? stages[activeIndexes[0]].role
        : null;
      if (activeRole === null || currentRole !== activeRole) {
        findings.push(finding(
          'pipeline_current_role_invalid',
          OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        ));
      }
    }
    if (taskAssertion === 'blocked') {
      const blockedRole = blockedIndexes.length === 1
        ? stages[blockedIndexes[0]].role
        : null;
      if (blockedRole === null || currentRole !== blockedRole) {
        findings.push(finding(
          'pipeline_current_role_invalid',
          OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        ));
      }
    }

    const handoffByTransition = new Map();
    for (const handoff of pipeline.handoffs) {
      const fromIndex = isRecord(handoff) ? PIPELINE_ROLES.indexOf(handoff.from) : -1;
      const key = isRecord(handoff) ? `${handoff.from}->${handoff.to}` : '';
      const valid = isRecord(handoff) &&
        fromIndex >= 0 &&
        fromIndex < PIPELINE_ROLES.length - 1 &&
        handoff.to === PIPELINE_ROLES[fromIndex + 1] &&
        !handoffByTransition.has(key) &&
        Array.isArray(handoff.outcomes) &&
        sameStrings(handoff.outcomes, outcomeIds) &&
        validSource(handoff.source);
      if (!valid) {
        findings.push(finding(
          'pipeline_handoff_invalid',
          OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
          { from: isRecord(handoff) ? handoff.from : null, to: isRecord(handoff) ? handoff.to : null },
        ));
        continue;
      }
      handoffByTransition.set(key, handoff);
    }

    for (let index = 0; index < PIPELINE_ROLES.length - 1; index += 1) {
      const nextStatus = stages[index + 1].status;
      if (['active', 'passed', 'blocked'].includes(nextStatus)) {
        const key = `${PIPELINE_ROLES[index]}->${PIPELINE_ROLES[index + 1]}`;
        if (!handoffByTransition.has(key)) {
          findings.push(finding(
            'pipeline_handoff_missing',
            OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
            { from: PIPELINE_ROLES[index], to: PIPELINE_ROLES[index + 1] },
          ));
        }
      }
    }
  }

  return { currentRole: nonEmpty(currentRole) ? currentRole : null };
}

function validateQueue(queue, outcomesById, featureById, currentRole, taskAssertion, findings) {
  const result = { nextWork: null, items: [] };
  if (!isRecord(queue) ||
      !nonEmpty(queue.storage) ||
      queue.dispatch !== 'immediate' ||
      !Array.isArray(queue.items)) {
    findings.push(finding('queue_invalid', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
    return result;
  }

  const itemById = new Map();
  for (const item of queue.items) {
    const valid = isRecord(item) &&
      nonEmpty(item.id) &&
      !itemById.has(item.id) &&
      nonEmpty(item.outcomeId) &&
      outcomesById.has(item.outcomeId) &&
      PIPELINE_ROLES.includes(item.owner) &&
      Number.isInteger(item.priority) &&
      item.priority > 0 &&
      QUEUE_STATUSES.has(item.status) &&
      Array.isArray(item.dependsOn) &&
      item.dependsOn.every(nonEmpty);
    if (!valid) {
      findings.push(finding(
        'queue_item_invalid',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { itemId: isRecord(item) ? item.id : null },
      ));
      continue;
    }
    itemById.set(item.id, item);
    result.items.push(item);
  }

  for (const item of result.items) {
    const dependenciesValid = item.dependsOn.every((dependencyId) =>
      dependencyId !== item.id && itemById.has(dependencyId));
    if (!dependenciesValid) {
      findings.push(finding(
        'queue_dependency_invalid',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { itemId: item.id },
      ));
    }
    const dependenciesDone = item.dependsOn.every((dependencyId) =>
      itemById.get(dependencyId)?.status === 'done');
    if (['eligible', 'active'].includes(item.status) && !dependenciesDone) {
      findings.push(finding(
        'queue_dependency_incomplete',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { itemId: item.id },
      ));
    }
    if (outcomesById.get(item.outcomeId)?.highestEvidencedState === 'Blocked' &&
        ['eligible', 'active'].includes(item.status)) {
      findings.push(finding(
        'blocked_outcome_has_runnable_work',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { itemId: item.id, outcomeId: item.outcomeId },
      ));
    }
    if (featureById.get(outcomesById.get(item.outcomeId)?.featureId)?.blocked &&
        ['eligible', 'active'].includes(item.status)) {
      findings.push(finding(
        'ambiguous_feature_has_runnable_work',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { itemId: item.id, featureId: outcomesById.get(item.outcomeId)?.featureId },
      ));
    }
    if (item.status === 'active' && item.owner !== currentRole) {
      findings.push(finding(
        'queue_owner_mismatch',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { itemId: item.id, owner: item.owner, currentRole },
      ));
    }
  }

  const visiting = new Set();
  const visited = new Set();
  const visit = (itemId) => {
    if (visiting.has(itemId)) return true;
    if (visited.has(itemId)) return false;
    visiting.add(itemId);
    const cyclic = (itemById.get(itemId)?.dependsOn ?? []).some((dependencyId) =>
      itemById.has(dependencyId) && visit(dependencyId));
    visiting.delete(itemId);
    visited.add(itemId);
    return cyclic;
  };
  for (const item of result.items) {
    if (visit(item.id)) {
      findings.push(finding(
        'queue_dependency_cycle',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { itemId: item.id },
      ));
      break;
    }
  }

  const candidates = result.items
    .filter((item) => ['eligible', 'active'].includes(item.status))
    .sort((left, right) => left.priority - right.priority || left.id.localeCompare(right.id));
  const active = result.items.filter((item) => item.status === 'active');
  const eligible = result.items.filter((item) => item.status === 'eligible');
  result.nextWork = active[0] ?? eligible
    .sort((left, right) => left.priority - right.priority || left.id.localeCompare(right.id))[0] ??
    null;

  if (active.length > 1) {
    findings.push(finding('queue_multiple_active', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
  }
  if (active.length === 1 && candidates[0]?.id !== active[0].id) {
    findings.push(finding(
      'queue_priority_violation',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
      { activeId: active[0].id, expectedId: candidates[0]?.id ?? null },
    ));
  }
  if (taskAssertion === 'active' && eligible.length > 0 && active.length === 0) {
    const next = eligible
      .sort((left, right) => left.priority - right.priority || left.id.localeCompare(right.id))[0];
    findings.push(finding(
      'queue_idle_with_eligible',
      fill(OUTCOME_LEDGER_STRINGS.OUTCOME_QUEUE_IDLE, { id: next.id }),
      { itemId: next.id },
    ));
  }
  if (taskAssertion === 'active' && candidates.length === 0) {
    findings.push(finding(
      'active_without_runnable_work',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
    ));
  }
  if (taskAssertion === 'blocked' && candidates.length > 0) {
    findings.push(finding(
      'blocked_with_runnable_work',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
      { itemId: candidates[0].id },
    ));
  }
  if (taskAssertion === 'complete' && result.items.some((item) => item.status !== 'done')) {
    findings.push(finding(
      'complete_with_unfinished_queue',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
    ));
  }

  return result;
}

function validateUpdate(update, taskAssertion, rawOutcomes, outcomeResults, findings) {
  if (update === undefined) {
    if (taskAssertion !== 'active') {
      findings.push(finding('terminal_update_missing', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
    }
    return;
  }
  if (!isRecord(update) ||
      !UPDATE_KINDS.has(update.kind) ||
      !validSource(update.source) ||
      !Array.isArray(update.outcomes)) {
    findings.push(finding(
      !isRecord(update) || !UPDATE_KINDS.has(update?.kind)
        ? 'update_kind_invalid'
        : 'update_invalid',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
    ));
    return;
  }
  if (taskAssertion === 'active') {
    findings.push(finding('active_update_forbidden', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
  }
  if (taskAssertion === 'complete' && update.kind !== 'terminal') {
    findings.push(finding('update_kind_invalid', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
  }
  if (taskAssertion === 'blocked' && update.kind !== 'decision-required') {
    findings.push(finding('update_kind_invalid', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
  }

  const resultById = new Map(outcomeResults.map((outcome) => [outcome.id, outcome]));
  const updateById = new Map();
  for (const entry of update.outcomes) {
    if (!isRecord(entry) ||
        !nonEmpty(entry.id) ||
        updateById.has(entry.id) ||
        !resultById.has(entry.id) ||
        !nonEmpty(entry.state) ||
        !Array.isArray(entry.evidence) ||
        entry.evidence.some((id) => !nonEmpty(id)) ||
        new Set(entry.evidence).size !== entry.evidence.length) {
      findings.push(finding(
        'update_outcome_invalid',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { outcomeId: isRecord(entry) ? entry.id : null },
      ));
      continue;
    }
    updateById.set(entry.id, entry);
    const result = resultById.get(entry.id);
    if (entry.state !== result.highestEvidencedState ||
        !sameStrings(entry.evidence, result.passingEvidence)) {
      findings.push(finding(
        'update_evidence_mismatch',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { outcomeId: entry.id },
      ));
    }
  }
  if (outcomeResults.some((outcome) => !updateById.has(outcome.id)) ||
      updateById.size !== outcomeResults.length) {
    findings.push(finding('update_outcomes_incomplete', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
  }

  if (taskAssertion === 'blocked') {
    const authorities = rawOutcomes
      .map((outcome) => outcome?.blocker?.nextAuthority)
      .filter(nonEmpty);
    if (!isRecord(update.decision) ||
        !nonEmpty(update.decision.question) ||
        !nonEmpty(update.decision.nextAuthority) ||
        !authorities.includes(update.decision.nextAuthority)) {
      findings.push(finding(
        'update_authority_mismatch',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
      ));
    }
  } else if (update.decision !== undefined) {
    findings.push(finding('unexpected_decision', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
  }
}

export function validateOutcomeLedger(ledger) {
  const findings = [];
  let ledgerHash = null;
  try {
    ledgerHash = hashLedger(ledger);
  } catch {
    findings.push(finding('ledger_not_json', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
  }

  if (!isRecord(ledger)) {
    return {
      contract: OUTCOME_LEDGER_CONTRACT,
      verdict: 'fail',
      taskState: 'INVALID',
      ledgerHash,
      nextWork: null,
      outcomes: [],
      findings: findings.length
        ? findings
        : [finding('ledger_invalid', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID)],
    };
  }
  if (ledger.contract !== OUTCOME_LEDGER_CONTRACT) {
    findings.push(finding(
      'contract_invalid',
      OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
      { expected: OUTCOME_LEDGER_CONTRACT },
    ));
  }

  const task = ledger.task;
  if (!isRecord(task) ||
      !nonEmpty(task.id) ||
      !nonEmpty(task.request) ||
      !TASK_ASSERTIONS.has(task.assertion)) {
    findings.push(finding('task_invalid', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
  }
  const taskAssertion = TASK_ASSERTIONS.has(task?.assertion) ? task.assertion : null;

  const staticPlaneResult = validateStaticPlane(ledger.staticPlane, findings);
  const featureById = validateFeatures(ledger.features, findings);
  validateCapabilityMatrix(ledger.capabilityMatrix, findings);

  const rawOutcomes = Array.isArray(ledger.outcomes) ? ledger.outcomes : [];
  if (!Array.isArray(ledger.outcomes) || ledger.outcomes.length === 0) {
    findings.push(finding('outcomes_invalid', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
  }
  const seenOutcomeIds = new Set();
  const outcomeResults = rawOutcomes.map((outcome) =>
    validateOutcome(outcome, findings, seenOutcomeIds, featureById));
  const outcomesById = new Map(
    outcomeResults.filter((outcome) => nonEmpty(outcome.id)).map((outcome) => [outcome.id, outcome]),
  );

  for (const outcome of outcomeResults) {
    if (taskAssertion === 'complete' &&
        (outcome.highestEvidencedState === 'Blocked' ||
          !STATE_RANK.has(outcome.evidencedProgressState) ||
          !STATE_RANK.has(outcome.targetState) ||
          STATE_RANK.get(outcome.evidencedProgressState) < STATE_RANK.get(outcome.targetState))) {
      findings.push(finding(
        'completion_rejected',
        fill(OUTCOME_LEDGER_STRINGS.OUTCOME_COMPLETION_REJECTED, {
          id: outcome.id ?? 'invalid',
          target: outcome.targetState ?? 'invalid',
        }),
        { outcomeId: outcome.id, targetState: outcome.targetState },
      ));
    }
  }
  const blockedOutcomes = outcomeResults.filter((outcome) =>
    outcome.highestEvidencedState === 'Blocked');
  if (taskAssertion === 'blocked' && blockedOutcomes.length === 0) {
    findings.push(finding('blocked_without_blocker', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
  }
  if (taskAssertion === 'complete' && blockedOutcomes.length > 0) {
    findings.push(finding('blocker_not_terminal', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID));
  }

  const pipelineResult = validatePipeline(
    ledger.pipeline,
    rawOutcomes,
    outcomeResults,
    taskAssertion,
    findings,
  );
  const queueResult = validateQueue(
    ledger.queue,
    outcomesById,
    featureById,
    pipelineResult.currentRole,
    taskAssertion,
    findings,
  );
  validateObservatory(ledger.observatory, featureById, staticPlaneResult, findings);
  validateUpdate(
    ledger.update,
    taskAssertion,
    rawOutcomes,
    outcomeResults,
    findings,
  );

  const verdict = findings.length === 0 ? 'pass' : 'fail';
  const taskState = verdict === 'fail'
    ? 'INVALID'
    : taskAssertion === 'complete'
      ? 'COMPLETE'
      : taskAssertion === 'blocked'
        ? 'BLOCKED'
        : 'ACTIVE';

  return {
    contract: OUTCOME_LEDGER_CONTRACT,
    verdict,
    taskState,
    ledgerHash,
    nextWork: queueResult.nextWork
      ? {
          id: queueResult.nextWork.id,
          outcomeId: queueResult.nextWork.outcomeId,
          priority: queueResult.nextWork.priority,
          status: queueResult.nextWork.status,
        }
      : null,
    outcomes: outcomeResults,
    findings,
  };
}

export async function verifyOutcomeLedgerArtifacts({ ledger, root }) {
  const findings = [];
  if (!isRecord(ledger?.staticPlane) || !Array.isArray(ledger.staticPlane.artifacts)) {
    return findings;
  }
  let realRoot;
  try {
    realRoot = await realpath(root);
  } catch {
    return [finding('artifact_root_invalid', OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID)];
  }
  const realRootPrefix = realRoot.endsWith(sep) ? realRoot : `${realRoot}${sep}`;
  for (const manifestEntry of ledger.staticPlane.artifacts) {
    const ref = manifestEntry?.ref;
    if (!nonEmpty(ref) ||
        isAbsolute(ref) ||
        ref.replaceAll('\\', '/').split('/').some((part) => part === '..' || part === '.')) {
      findings.push(finding(
        'static_artifact_ref_invalid',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { kind: manifestEntry?.kind ?? null, ref: ref ?? null },
      ));
      continue;
    }
    try {
      const absolute = resolve(root, ref);
      const realArtifact = await realpath(absolute);
      if (realArtifact !== realRoot && !realArtifact.startsWith(realRootPrefix)) {
        throw new Error('artifact resolves outside repository');
      }
      const content = await readFile(realArtifact);
      const actualHash = createHash('sha256').update(content).digest('hex');
      const parsed = JSON.parse(content.toString('utf8'));
      if (actualHash !== manifestEntry.hash ||
          parsed.contract !== 'toolcase.static-artifact/v1' ||
          parsed.kind !== manifestEntry.kind ||
          parsed.revision !== ledger.staticPlane.revision?.id ||
          parsed.analysisConfig?.ref !== ledger.staticPlane.analysisConfig?.ref ||
          parsed.analysisConfig?.source !== ledger.staticPlane.analysisConfig?.source ||
          parsed.analysisConfig?.hash !== ledger.staticPlane.analysisConfig?.hash) {
        findings.push(finding(
          'static_artifact_mismatch',
          OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
          { kind: manifestEntry.kind, ref, expectedHash: manifestEntry.hash, actualHash },
        ));
      }
    } catch {
      findings.push(finding(
        'static_artifact_unreadable',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { kind: manifestEntry?.kind ?? null, ref },
      ));
    }
  }
  const sources = [];
  const collectSources = (value) => {
    if (validSource(value)) {
      sources.push(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const entry of value) collectSources(entry);
    } else if (isRecord(value)) {
      for (const entry of Object.values(value)) collectSources(entry);
    }
  };
  collectSources(ledger);
  const verified = new Set();
  for (const source of sources) {
    const ref = source.ref.split('#', 1)[0];
    const key = `${ref}\u0000${source.hash}`;
    if (verified.has(key)) continue;
    verified.add(key);
    if (!nonEmpty(ref) ||
        isAbsolute(ref) ||
        ref.replaceAll('\\', '/').split('/').some((part) => part === '..' || part === '.')) {
      findings.push(finding(
        'evidence_source_ref_invalid',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { kind: source.kind, ref: source.ref },
      ));
      continue;
    }
    try {
      const absolute = resolve(root, ref);
      const realEvidence = await realpath(absolute);
      if (realEvidence !== realRoot && !realEvidence.startsWith(realRootPrefix)) {
        throw new Error('evidence resolves outside repository');
      }
      const content = await readFile(realEvidence);
      const actualHash = createHash('sha256').update(content).digest('hex');
      if (actualHash !== source.hash) {
        findings.push(finding(
          'evidence_source_mismatch',
          OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
          { kind: source.kind, ref: source.ref, expectedHash: source.hash, actualHash },
        ));
      }
    } catch {
      findings.push(finding(
        'evidence_source_unreadable',
        OUTCOME_LEDGER_STRINGS.OUTCOME_LEDGER_INVALID,
        { kind: source.kind, ref: source.ref },
      ));
    }
  }
  return findings;
}

async function main(args) {
  if (args.length !== 1 || args[0].startsWith('-')) {
    process.stderr.write(
      'usage: node tools/process/outcome-ledger.mjs <task.outcomes.json>\n',
    );
    process.exitCode = 2;
    return;
  }

  const root = process.cwd();
  const ledgerArg = args[0];
  const absoluteLedger = resolve(root, ledgerArg);
  const rootPrefix = root.endsWith(sep) ? root : `${root}${sep}`;
  if (isAbsolute(ledgerArg) ||
      (absoluteLedger !== root && !absoluteLedger.startsWith(rootPrefix))) {
    process.stderr.write(`✗ outcome ledger — file must be inside the repository: ${ledgerArg}\n`);
    process.exitCode = 2;
    return;
  }

  let realRoot;
  let realLedger;
  let ledger;
  try {
    [realRoot, realLedger] = await Promise.all([realpath(root), realpath(absoluteLedger)]);
    const realRootPrefix = realRoot.endsWith(sep) ? realRoot : `${realRoot}${sep}`;
    if (realLedger !== realRoot && !realLedger.startsWith(realRootPrefix)) {
      throw new Error('ledger resolves outside repository');
    }
    ledger = JSON.parse(await readFile(realLedger, 'utf8'));
  } catch {
    process.stderr.write(`✗ outcome ledger — cannot read JSON inside repository: ${ledgerArg}\n`);
    process.exitCode = 2;
    return;
  }

  const result = validateOutcomeLedger(ledger);
  const artifactFindings = await verifyOutcomeLedgerArtifacts({ ledger, root: realRoot });
  if (artifactFindings.length > 0) {
    result.findings.push(...artifactFindings);
    result.verdict = 'fail';
    result.taskState = 'INVALID';
  }
  process.stdout.write(`${JSON.stringify({
    ...result,
    file: relative(realRoot, realLedger).replaceAll('\\', '/'),
  }, null, 2)}\n`);
  process.stderr.write(
    `${result.verdict === 'pass' ? '✓' : '✗'} outcome ledger — ${result.taskState}; ` +
    `${result.outcomes.length} outcome(s), ${result.findings.length} finding(s), ` +
    `hash ${result.ledgerHash?.slice(0, 12) ?? 'invalid'}\n`,
  );
  process.exitCode = result.verdict === 'pass' ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main(process.argv.slice(2));
}
