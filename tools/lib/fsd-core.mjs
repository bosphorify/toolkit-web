// toolcase core: config-driven FSD graph extraction.
//
// Everything project-specific comes from fsd.config.json — source dir, alias,
// layer names/ranks/paths, sockets, the @x convention, server segments. No
// brand or repo name is ever hardcoded here; import analysis sees structure
// only. Shared by fsd-graph.mjs (the CLI) and the tools/checks/* scripts.
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative, isAbsolute } from 'node:path';

// ── Config loading ───────────────────────────────────────────────────────────
// Resolution: --config <path> names the file (root defaults to its directory);
// --root <path> overrides the project root; with neither, <cwd>/fsd.config.json.

export function loadConfig(argv = process.argv) {
  const flag = (name) => {
    const i = argv.indexOf(name);
    return i !== -1 && argv[i + 1] ? argv[i + 1] : null;
  };
  const configPath = resolve(flag('--config') ?? join(process.cwd(), 'fsd.config.json'));
  if (!existsSync(configPath)) {
    throw new Error(`fsd.config.json not found at ${configPath} — pass --config <path> or run /init`);
  }
  const root = resolve(flag('--root') ?? dirname(configPath));
  const config = validateConfig(JSON.parse(readFileSync(configPath, 'utf8')), configPath);
  return { config, root, configPath };
}

export function validateConfig(c, at = 'fsd.config.json') {
  const fail = (m) => { throw new Error(`${at}: ${m}`); };
  if (!c.srcDir || typeof c.srcDir !== 'string') fail('srcDir (string) is required');
  if (!c.layers || typeof c.layers !== 'object') fail('layers (object) is required');
  for (const [name, l] of Object.entries(c.layers)) {
    if (typeof l.rank !== 'number') fail(`layers.${name}.rank (number) is required`);
    if (!Array.isArray(l.paths) || !l.paths.length) fail(`layers.${name}.paths (non-empty array) is required`);
  }
  return {
    alias: '@/',
    extensions: ['.ts', '.tsx'],
    exclude: ['\\.(test|spec|prop|mut)\\.[jt]sx?$', '\\.d\\.ts$', '\\.gen\\.[jt]sx?$'],
    segments: ['ui', 'model', 'lib', 'api', 'server', 'config'],
    sockets: [],
    xConvention: 'server/@x',
    serverSegments: ['server'],
    debtLedger: 'fsd-debt.json',
    tiers: { gate: [], audit: [] },
    checks: {},
    ...c,
  };
}

// ── File collection ──────────────────────────────────────────────────────────

const posix = (p) => p.replaceAll('\\', '/');

export function collectFiles(config, root) {
  const src = join(root, config.srcDir);
  if (!existsSync(src)) throw new Error(`source dir not found: ${src}`);
  const skip = config.exclude.map((r) => new RegExp(r));
  const extOk = (name) => config.extensions.some((e) => name.endsWith(e));
  const out = [];
  (function walk(dir) {
    for (const name of readdirSync(dir).sort()) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (extOk(name) && !skip.some((r) => r.test(posix(p)))) out.push(p);
    }
  })(src);
  return { src, files: out };
}

// ── Classification: file → { layer, slice, segment, dir } ───────────────────
// A layer's `paths` entries are, relative to srcDir: directory names
// ("features"), exact file names ("router.tsx" — anything containing a dot),
// or "*" (any remaining root-level file). Exact entries win over "*".

export function classify(relPath, config) {
  const parts = posix(relPath).split('/');
  const [top] = parts;
  let starLayer = null;
  for (const [layer, def] of Object.entries(config.layers)) {
    for (const entry of def.paths) {
      if (entry === '*') {
        if (parts.length === 1) starLayer = starLayer ?? layer;
        continue;
      }
      const entryParts = posix(entry).split('/');
      const isFile = entryParts.at(-1).includes('.');
      if (isFile && parts.length === entryParts.length && posix(relPath) === posix(entry)) {
        return located(layer, def, entryParts, parts, config, true);
      }
      if (!isFile && top === entryParts[0] && entryParts.every((e, i) => parts[i] === e)) {
        return located(layer, def, entryParts, parts, config, false);
      }
    }
  }
  if (starLayer !== null) {
    const def = config.layers[starLayer];
    return { layer: starLayer, slice: sliceIdFor(starLayer, def, null), segment: 'root', dir: null };
  }
  return null; // unclassified — surfaced, never silently binned
}

function sliceIdFor(layer, def, sub) {
  return def.slices === 'subdir' && sub ? `${layer}/${sub}` : layer;
}

function located(layer, def, entryParts, parts, config, isFile) {
  const rest = parts.slice(entryParts.length);
  if (def.slices === 'subdir') {
    const sub = rest[0] ?? 'root';
    const seg = segOf(rest.slice(1), config);
    return { layer, slice: `${layer}/${sub}`, segment: seg, dir: isFile ? null : [...entryParts, sub].join('/') };
  }
  return { layer, slice: layer, segment: isFile ? 'root' : segOf(rest, config), dir: isFile ? null : entryParts.join('/') };
}

function segOf(rest, config) {
  if (!rest.length || rest.length === 1) return 'root';
  return config.segments.includes(rest[0]) || rest.length > 2 ? rest[0] : 'root';
}

// ── Import statement parsing ─────────────────────────────────────────────────

const STMT = /(?:^|\n)[ \t]*(import|export)[ \t]+([\s\S]*?)[ \t]*from[ \t]*['"]([^'"]+)['"]/g;
const BARE = /(?:^|\n)[ \t]*import[ \t]*['"]([^'"]+)['"]/g;
const DYN = /import\(\s*['"]([^'"]+)['"]\s*\)/g;

export function importedNames(clause) {
  const names = [];
  const braces = clause.match(/\{([^}]*)\}/);
  if (braces) {
    for (const raw of braces[1].split(',')) {
      const n = raw.replace(/^\s*type\s+/, '').trim();
      if (!n) continue;
      const as = n.match(/\bas\s+(\w+)$/);
      names.push(as ? as[1] : n.split(/\s+/)[0]);
    }
  }
  const star = clause.match(/\*\s*as\s+(\w+)/);
  if (star) names.push(`* as ${star[1]}`);
  const dflt = clause.replace(/\{[^}]*\}/, '').match(/^\s*(?:type\s+)?(\w+)/);
  if (dflt && !['type'].includes(dflt[1])) names.push(dflt[1]);
  return names;
}

// All imports of a source text: static `import/export … from`, side-effect
// `import '…'`, and dynamic `import('…')` — each { spec, typeOnly, names, dynamic }.
export function parseImports(text) {
  const seen = [];
  for (const m of text.matchAll(STMT)) {
    seen.push({ spec: m[3], typeOnly: /^type\s/.test(m[2].trim()), names: importedNames(m[2]), dynamic: false });
  }
  for (const m of text.matchAll(BARE)) seen.push({ spec: m[1], typeOnly: false, names: ['(side-effect)'], dynamic: false });
  for (const m of text.matchAll(DYN)) seen.push({ spec: m[1], typeOnly: false, names: ['(dynamic)'], dynamic: true });
  return seen;
}

// Resolve a specifier to a source file (code files only — stylesheets and
// assets are not dependency edges), an external package, or unresolved.
export function resolveSpec(spec, fromFile, config, src, anyFile = false) {
  let base = null;
  if (config.alias && spec.startsWith(config.alias)) base = join(src, spec.slice(config.alias.length));
  else if (spec.startsWith('.')) base = resolve(dirname(fromFile), spec);
  else {
    const pkg = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
    return { external: pkg };
  }
  const candidates = config.extensions.flatMap((e) => [`${base}${e}`, join(base, `index${e}`)]);
  if (config.extensions.some((e) => base.endsWith(e)) || anyFile) candidates.unshift(base);
  for (const c of candidates) {
    if (existsSync(c) && statSync(c).isFile()) return { file: c };
  }
  return { unresolved: spec };
}

// ── Helpers shared with the checks ───────────────────────────────────────────

export const inServerSegment = (relPath, config) =>
  config.serverSegments.some((s) => posix(relPath).includes(`/${s}/`) || posix(relPath).startsWith(`${s}/`));

const onBoundary = (relPath, prefix) =>
  relPath === prefix || relPath.startsWith(`${prefix}/`) || relPath.startsWith(`${prefix}.`);

export const underAny = (relPath, prefixes) => prefixes.some((p) => onBoundary(posix(relPath), posix(p)));

// Strip comments and string/template literals so their contents are never
// miscounted (a `process.env` inside a template, a `?` inside a string).
export function stripNonCode(srcText) {
  return srcText
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/`(?:\\.|[^`\\])*`/g, '""')
    .replace(/'(?:\\.|[^'\\])*'/g, '""')
    .replace(/"(?:\\.|[^"\\])*"/g, '""');
}

// ── Barrel export extraction (public contract of a slice) ───────────────────

export function barrelExports(p) {
  if (!existsSync(p)) return null;
  const text = readFileSync(p, 'utf8');
  const names = new Set();
  for (const m of text.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g)) {
    for (const raw of m[1].split(',')) {
      const n = raw.replace(/^\s*type\s+/, '').trim();
      if (!n) continue;
      const as = n.match(/\bas\s+(\w+)$/);
      names.add(as ? as[1] : n.split(/\s+/)[0]);
    }
  }
  for (const m of text.matchAll(/export\s+(?:const|function|class|type|interface|enum)\s+(\w+)/g)) names.add(m[1]);
  if (/export\s+\*\s+from/.test(text)) names.add('*');
  return [...names];
}

// ── Graph building ───────────────────────────────────────────────────────────

export function buildGraph(config, root) {
  const { src, files } = collectFiles(config, root);
  const slices = new Map(); // id → { id, layer, dir, segments: Map, externals: Set }
  const edges = new Map(); // "a→b" → edge record
  const unclassified = [];

  const sliceEntry = (c) => {
    let s = slices.get(c.slice);
    if (!s) {
      s = { id: c.slice, layer: c.layer, dir: c.dir, segments: new Map(), externals: new Set() };
      slices.set(c.slice, s);
    }
    if (!s.dir && c.dir) s.dir = c.dir;
    return s;
  };

  for (const file of files) {
    const rel = posix(relative(src, file));
    const srcClass = classify(rel, config);
    if (!srcClass) { unclassified.push(rel); continue; }
    const entry = sliceEntry(srcClass);
    if (!entry.segments.has(srcClass.segment)) entry.segments.set(srcClass.segment, []);
    entry.segments.get(srcClass.segment).push(rel);

    const text = readFileSync(file, 'utf8');
    for (const imp of parseImports(text)) {
      const r = resolveSpec(imp.spec, file, config, src);
      if (r.external) { entry.externals.add(r.external); continue; }
      if (r.unresolved || !r.file) continue;
      const dstRel = posix(relative(src, r.file));
      const dst = classify(dstRel, config);
      if (!dst || dst.slice === srcClass.slice) continue;
      const key = `${srcClass.slice}→${dst.slice}`;
      let e = edges.get(key);
      if (!e) {
        e = {
          from: srcClass.slice, to: dst.slice, count: 0, typeOnly: true,
          throughX: true, throughSocket: true, names: new Set(), samples: [], toServer: false,
        };
        edges.set(key, e);
      }
      e.count += 1;
      e.typeOnly = e.typeOnly && imp.typeOnly;
      // Sanctioned iff EVERY import composing the edge lands in the target's
      // `<xConvention>/<consumer>.<ext>` surface — the @x file named for THIS
      // importing slice. One raw import and the edge is back to debt.
      const consumer = srcClass.slice.split('/').pop();
      e.throughX = e.throughX && dstRel.includes(`/${posix(config.xConvention)}/${consumer}.`);
      // Transport iff EVERY import lands under a declared socket path prefix.
      e.throughSocket = e.throughSocket && underAny(dstRel, config.sockets);
      for (const n of imp.names) e.names.add(n);
      if (e.samples.length < 4) e.samples.push(`${rel} → ${dstRel}`);
      if (inServerSegment(dstRel, config)) e.toServer = true;
    }
  }

  // Edge kind: down (lawful) / transport (a declared socket) / sanctioned (@x)
  // / lateral / up. Direction is checked first — @x never sanctions an upward
  // edge; a socket sanctions the specific upward reach the config declares.
  const rank = (layer) => config.layers[layer].rank;
  const kindOf = (e) => {
    const a = slices.get(e.from), b = slices.get(e.to);
    const ra = rank(a.layer), rb = rank(b.layer);
    if (rb > ra) return 'down';
    // A peersAllowed layer is a layer of segments, not slices — cross-slice
    // imports inside it are lawful infra composition, not a peer edge.
    if (a.layer === b.layer && config.layers[a.layer].peersAllowed) return 'down';
    if (e.throughSocket && config.sockets.length) return 'transport';
    if (rb === ra && e.throughX) return 'sanctioned';
    return rb === ra ? 'lateral' : 'up';
  };

  const sliceDir = (s) => (s.dir ? join(src, s.dir) : null);
  const out = {
    generatedBy: 'toolcase/tools/fsd-graph.mjs',
    slices: [...slices.values()]
      .sort((x, y) => rank(x.layer) - rank(y.layer) || x.id.localeCompare(y.id))
      .map((s) => {
        const dir = sliceDir(s);
        const serverBarrel = dir
          ? config.serverSegments.map((seg) => config.extensions.map((e) => join(dir, seg, `index${e}`))).flat().find(existsSync)
          : null;
        const rootBarrel = dir ? config.extensions.map((e) => join(dir, `index${e}`)).find(existsSync) : null;
        return {
          id: s.id,
          layer: s.layer,
          dir: s.dir ?? null,
          files: [...s.segments.values()].reduce((n, a) => n + a.length, 0),
          segments: Object.fromEntries([...s.segments.entries()].sort().map(([k, v]) => [k, v.sort()])),
          contract: {
            root: rootBarrel ? barrelExports(rootBarrel) : null,
            server: serverBarrel ? barrelExports(serverBarrel) : null,
          },
          externals: [...s.externals].sort(),
        };
      }),
    edges: [...edges.values()].map((e) => ({
      from: e.from,
      to: e.to,
      kind: kindOf(e),
      typeOnly: e.typeOnly,
      toServer: e.toServer,
      count: e.count,
      names: [...e.names].sort(),
      samples: e.samples,
    })).sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to)),
    unclassified: unclassified.sort(),
  };
  return out;
}
