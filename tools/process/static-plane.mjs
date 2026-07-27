#!/usr/bin/env node
// Deterministic brownfield static plane for one immutable Git revision.
//
// This tool reads only the selected commit, runs Toolcase's existing graph
// classifier against an archived tree, and writes hash-bound JSON artifacts.
// It reports structure and provenance; it never claims intent or runtime
// behavior.
import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import {
  barrelExports,
  buildGraph,
  classify,
  inServerSegment,
  validateConfig,
} from '../lib/fsd-core.mjs';

export const STATIC_PLANE_CONTRACT = 'toolcase.static-plane/v1';
export const STATIC_ARTIFACT_CONTRACT = 'toolcase.static-artifact/v1';

const ARTIFACT_DEFINITIONS = Object.freeze({
  inventory: {
    proves: ['tracked file presence and Toolcase classification at the selected revision'],
    doesNotProve: ['developer intent', 'runtime behavior'],
  },
  graph: {
    proves: ['FSD slices and source import relationships at the selected revision'],
    doesNotProve: ['runtime call success', 'user-visible behavior'],
  },
  routes: {
    proves: ['route-like files and their static Toolcase classification'],
    doesNotProve: ['route reachability', 'authorization', 'render success'],
  },
  'public-surfaces': {
    proves: ['statically exported barrel symbols'],
    doesNotProve: ['consumer behavior', 'runtime compatibility'],
  },
  'server-boundaries': {
    proves: ['declared server-segment files and configured transport sockets'],
    doesNotProve: ['authentication', 'authorization', 'persistence success'],
  },
  'ui-surfaces': {
    proves: ['UI-segment and configured UI-extension files'],
    doesNotProve: ['rendered controls', 'interaction success', 'visual correctness'],
  },
  tests: {
    proves: ['tracked test/spec file presence'],
    doesNotProve: ['test execution', 'coverage', 'runtime behavior'],
  },
  'evidence-index': {
    proves: ['tracked specs, ledgers, capability sidecars, docs, and tests available as evidence'],
    doesNotProve: ['evidence truth', 'behavior preservation', 'completion'],
  },
});

const nonEmpty = (value) => typeof value === 'string' && value.trim().length > 0;
const posix = (value) => value.replaceAll('\\', '/');
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const safeRelativePath = (value) =>
  nonEmpty(value) &&
  !isAbsolute(value) &&
  !posix(value).split('/').some((part) => part === '..' || part === '.');

function runGit(root, args, options = {}) {
  const result = spawnSync('git', ['-C', root, ...args], {
    encoding: options.encoding ?? 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || `git ${args[0]} failed`).toString().trim());
  }
  return result.stdout;
}

function sortedObject(value) {
  if (Array.isArray(value)) return value.map(sortedObject);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value).sort().map((key) => [key, sortedObject(value[key])]),
    );
  }
  return value;
}

function rejectSourceSymlinks(sourceRoot) {
  const walk = (directory) => {
    for (const name of readdirSync(directory)) {
      const path = join(directory, name);
      const stat = lstatSync(path);
      if (stat.isSymbolicLink()) {
        throw new Error(`source symlink is not supported: ${posix(relative(sourceRoot, path))}`);
      }
      if (stat.isDirectory()) walk(path);
    }
  };
  walk(sourceRoot);
}

function rejectOutputSymlinks(repoRoot, outDir) {
  const relativeOutput = relative(repoRoot, outDir);
  let current = repoRoot;
  for (const part of relativeOutput.split(sep).filter(nonEmpty)) {
    current = join(current, part);
    if (existsSync(current) && lstatSync(current).isSymbolicLink()) {
      throw new Error(`output path contains a symlink: ${posix(relative(repoRoot, current))}`);
    }
  }
}

function artifact(kind, revision, analysisConfig, data) {
  const definition = ARTIFACT_DEFINITIONS[kind];
  return {
    contract: STATIC_ARTIFACT_CONTRACT,
    kind,
    revision,
    analysisConfig,
    generator: {
      command: 'node tools/process/static-plane.mjs',
      revision: STATIC_PLANE_CONTRACT,
    },
    proves: definition.proves,
    doesNotProve: definition.doesNotProve,
    data,
  };
}

export function buildStaticArtifacts({
  archiveRoot,
  config,
  revision,
  trackedFiles,
  analysisConfig,
}) {
  const srcPrefix = `${posix(config.srcDir).replace(/\/+$/, '')}/`;
  const sourceFiles = trackedFiles
    .filter((file) => file.startsWith(srcPrefix))
    .map((file) => file.slice(srcPrefix.length));
  const classified = sourceFiles.map((file) => ({
    file: `${srcPrefix}${file}`,
    classification: classify(file, config),
  }));
  const graph = buildGraph(config, archiveRoot);
  const routeEntries = classified.filter(({ file, classification }) =>
    classification?.layer === 'pages' ||
    /(^|\/)(routes?|pages?)(\/|\.|$)/i.test(file));
  const publicSurfaces = sourceFiles
    .filter((file) => /(^|\/)index\.[cm]?[jt]sx?$/.test(file))
    .map((file) => ({
      file: `${srcPrefix}${file}`,
      exports: barrelExports(join(archiveRoot, config.srcDir, file)) ?? [],
    }));
  const serverFiles = sourceFiles
    .filter((file) => inServerSegment(file, config))
    .map((file) => `${srcPrefix}${file}`);
  const uiExtensions = ['.tsx', '.jsx', '.vue', '.svelte', '.html'];
  const uiFiles = classified
    .filter(({ file, classification }) =>
      classification?.segment === 'ui' ||
      uiExtensions.some((extension) => file.endsWith(extension)))
    .map(({ file, classification }) => ({ file, classification }));
  const testFiles = trackedFiles.filter((file) =>
    /\.(test|spec|prop|mut)\.[cm]?[jt]sx?$/.test(file) ||
    /\.(feature|gherkin)$/.test(file));
  const evidenceFiles = trackedFiles.filter((file) =>
    file.startsWith('features/') ||
    file.startsWith('docs/') ||
    /\.(capability|outcomes)\.json$/.test(file) ||
    /\.(test|spec|feature|gherkin)\b/.test(file));

  return {
    inventory: artifact('inventory', revision, analysisConfig, {
      files: trackedFiles.map((file) => ({
        file,
        classification: file.startsWith(srcPrefix)
          ? classify(file.slice(srcPrefix.length), config)
          : null,
      })),
    }),
    graph: artifact('graph', revision, analysisConfig, graph),
    routes: artifact('routes', revision, analysisConfig, { entries: routeEntries }),
    'public-surfaces': artifact(
      'public-surfaces',
      revision,
      analysisConfig,
      { entries: publicSurfaces },
    ),
    'server-boundaries': artifact('server-boundaries', revision, analysisConfig, {
      serverFiles,
      sockets: [...config.sockets].sort(),
    }),
    'ui-surfaces': artifact('ui-surfaces', revision, analysisConfig, { entries: uiFiles }),
    tests: artifact('tests', revision, analysisConfig, { files: testFiles }),
    'evidence-index': artifact(
      'evidence-index',
      revision,
      analysisConfig,
      { files: evidenceFiles },
    ),
  };
}

export function writeStaticPlane({ artifacts, outDir, repoRoot, revision, analysisConfig }) {
  mkdirSync(outDir, { recursive: true });
  const manifestArtifacts = [];
  for (const kind of Object.keys(ARTIFACT_DEFINITIONS)) {
    const file = join(outDir, `${kind}.json`);
    const text = `${JSON.stringify(sortedObject(artifacts[kind]), null, 2)}\n`;
    writeFileSync(file, text);
    manifestArtifacts.push({
      kind,
      ref: posix(relative(repoRoot, file)),
      hash: sha256(text),
      generator: artifacts[kind].generator,
      proves: artifacts[kind].proves,
      doesNotProve: artifacts[kind].doesNotProve,
    });
  }
  const manifest = {
    contract: STATIC_PLANE_CONTRACT,
    revision: { vcs: 'git', id: revision },
    analysisConfig,
    artifacts: manifestArtifacts,
  };
  const manifestText = `${JSON.stringify(sortedObject(manifest), null, 2)}\n`;
  writeFileSync(join(outDir, 'static-plane.json'), manifestText);
  return manifest;
}

function parseArgs(args) {
  const parsed = {
    revision: 'HEAD',
    config: 'fsd.config.json',
    configSource: 'revision',
    out: '.toolcase/static',
  };
  const fields = new Map([
    ['--revision', 'revision'],
    ['--config', 'config'],
    ['--config-source', 'configSource'],
    ['--out', 'out'],
  ]);
  for (let index = 0; index < args.length; index += 2) {
    const field = fields.get(args[index]);
    const value = args[index + 1];
    if (!field || !value || value.startsWith('--')) {
      throw new Error(
        'usage: node tools/process/static-plane.mjs [--revision <commit>] ' +
        '[--config <fsd.config.json>] [--config-source <revision|working-tree>] ' +
        '[--out <directory>]',
      );
    }
    parsed[field] = value;
  }
  if (!['revision', 'working-tree'].includes(parsed.configSource)) {
    throw new Error('config source must be revision or working-tree');
  }
  return parsed;
}

async function main(args) {
  let parsed;
  try {
    parsed = parseArgs(args);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 2;
    return;
  }

  let repoRoot;
  let revision;
  let archiveRoot;
  try {
    repoRoot = runGit(process.cwd(), ['rev-parse', '--show-toplevel']).trim();
    revision = runGit(repoRoot, ['rev-parse', '--verify', `${parsed.revision}^{commit}`]).trim();
    if (!/^[0-9a-f]{40}$/.test(revision)) throw new Error('revision did not resolve to a commit');
    if (isAbsolute(parsed.config) || isAbsolute(parsed.out)) {
      throw new Error('config and output paths must be repository-relative');
    }
    const outDir = resolve(repoRoot, parsed.out);
    const rootPrefix = repoRoot.endsWith(sep) ? repoRoot : `${repoRoot}${sep}`;
    if (!outDir.startsWith(rootPrefix)) throw new Error('output path escapes repository');
    rejectOutputSymlinks(repoRoot, outDir);

    const configParts = posix(parsed.config).split('/');
    if (configParts.some((part) => part === '..' || part === '.')) {
      throw new Error('config path must not contain dot segments');
    }
    let configText;
    if (parsed.configSource === 'revision') {
      configText = runGit(repoRoot, ['show', `${revision}:${posix(parsed.config)}`]);
    } else {
      const rootPrefix = repoRoot.endsWith(sep) ? repoRoot : `${repoRoot}${sep}`;
      const configPath = realpathSync(resolve(repoRoot, parsed.config));
      if (configPath !== repoRoot && !configPath.startsWith(rootPrefix)) {
        throw new Error('config path resolves outside repository');
      }
      configText = readFileSync(configPath, 'utf8');
    }
    const analysisConfig = {
      ref: posix(parsed.config),
      source: parsed.configSource,
      hash: sha256(configText),
    };
    const config = validateConfig(JSON.parse(configText), parsed.config);
    if (!safeRelativePath(config.srcDir)) {
      throw new Error('configured srcDir must be a safe repository-relative path');
    }
    const trackedFiles = runGit(repoRoot, ['ls-tree', '-r', '--name-only', revision])
      .split('\n')
      .filter(nonEmpty)
      .map(posix)
      .sort();

    archiveRoot = mkdtempSync(join(tmpdir(), 'toolcase-static-plane-'));
    const archive = spawnSync('git', ['-C', repoRoot, 'archive', revision], {
      encoding: null,
      maxBuffer: 256 * 1024 * 1024,
    });
    if (archive.status !== 0) throw new Error(archive.stderr.toString().trim());
    const extracted = spawnSync('tar', ['-x', '-C', archiveRoot], {
      input: archive.stdout,
      encoding: null,
      maxBuffer: 256 * 1024 * 1024,
    });
    if (extracted.status !== 0) throw new Error(extracted.stderr.toString().trim());
    const archivedSourceRoot = resolve(archiveRoot, config.srcDir);
    if (!existsSync(archivedSourceRoot)) {
      throw new Error(`source dir not found in selected revision: ${config.srcDir}`);
    }
    rejectSourceSymlinks(archivedSourceRoot);

    const artifacts = buildStaticArtifacts({
      archiveRoot,
      config,
      revision,
      trackedFiles,
      analysisConfig,
    });
    const manifest = writeStaticPlane({
      artifacts,
      outDir,
      repoRoot,
      revision,
      analysisConfig,
    });
    process.stdout.write(`${JSON.stringify(manifest, null, 2)}\n`);
    process.stderr.write(
      `✓ static plane — ${manifest.artifacts.length} artifact(s) for ${revision.slice(0, 12)} ` +
      `in ${posix(relative(repoRoot, outDir))}\n`,
    );
  } catch (error) {
    process.stderr.write(`✗ static plane — ${error.message}\n`);
    process.exitCode = 1;
  } finally {
    if (archiveRoot) rmSync(archiveRoot, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main(process.argv.slice(2));
}
