// Interactive FSD map page: layer bands, slice boxes with segment chips,
// colored cables (SVG beziers) by edge kind, click panels for slices and
// edges. Self-contained single file (data embedded, no external requests),
// theme-aware (prefers-color-scheme light/dark plus a manual toggle).

export function renderHtml(graph, layers, options = {}) {
  const data = JSON.stringify({ graph, layers, workbenchRoute: options.workbenchRoute ?? null }).replaceAll('</', '<\\/');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>FSD dependency map</title>
<style>
  :root {
    --bg: #f6f7f9; --band: #ffffff; --ink: #1c2330; --muted: #66707f;
    --box: #ffffff; --box-border: #d4d9e1; --box-hot: #0b62d6;
    --chip: #eef1f5; --panel: #ffffff; --panel-border: #d4d9e1;
    --down: #9aa5b1; --transport: #0b62d6; --sanctioned: #7a3fbf;
    --lateral: #c98a00; --up: #d1273f; --shadow: 0 8px 28px rgba(16,24,40,.12);
  }
  @media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {
    --bg: #101319; --band: #171b23; --ink: #e7ebf1; --muted: #8b95a5;
    --box: #1d222c; --box-border: #313947; --box-hot: #5aa2ff;
    --chip: #262c38; --panel: #171b23; --panel-border: #313947;
    --down: #4a5462; --transport: #5aa2ff; --sanctioned: #b07fe8;
    --lateral: #e0a92e; --up: #ff5d75; --shadow: 0 8px 28px rgba(0,0,0,.5);
  }}
  :root[data-theme="dark"] {
    --bg: #101319; --band: #171b23; --ink: #e7ebf1; --muted: #8b95a5;
    --box: #1d222c; --box-border: #313947; --box-hot: #5aa2ff;
    --chip: #262c38; --panel: #171b23; --panel-border: #313947;
    --down: #4a5462; --transport: #5aa2ff; --sanctioned: #b07fe8;
    --lateral: #e0a92e; --up: #ff5d75; --shadow: 0 8px 28px rgba(0,0,0,.5);
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink);
    font: 14px/1.45 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
  header { display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
    padding: 14px 20px; position: sticky; top: 0; background: var(--bg); z-index: 5;
    border-bottom: 1px solid var(--panel-border); }
  header h1 { font-size: 15px; margin: 0 8px 0 0; font-weight: 650; }
  .legend { display: flex; gap: 8px; flex-wrap: wrap; }
  .legend button { display: inline-flex; align-items: center; gap: 6px; cursor: pointer;
    border: 1px solid var(--box-border); background: var(--box); color: var(--ink);
    border-radius: 999px; padding: 3px 11px; font: inherit; font-size: 12.5px; }
  .legend button.off { opacity: .38; }
  .legend .swatch { width: 14px; height: 3px; border-radius: 2px; display: inline-block; }
  #theme { margin-left: auto; border: 1px solid var(--box-border); background: var(--box);
    color: var(--ink); border-radius: 8px; padding: 3px 10px; cursor: pointer; font: inherit; }
  #stage { position: relative; padding: 18px 20px 60vh; max-width: 1400px; margin: 0 auto; }
  svg#wires { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1; }
  svg#wires path { pointer-events: stroke; cursor: pointer; }
  .band { position: relative; z-index: 2; background: var(--band); border: 1px solid var(--panel-border);
    border-radius: 14px; margin: 0 0 26px; padding: 10px 14px 14px; }
  .band h2 { margin: 2px 0 10px; font-size: 11px; letter-spacing: .14em; text-transform: uppercase;
    color: var(--muted); font-weight: 650; }
  .band h2 small { letter-spacing: 0; text-transform: none; font-weight: 400; margin-left: 8px; }
  .boxes { display: flex; flex-wrap: wrap; gap: 12px; }
  .slice { background: var(--box); border: 1.5px solid var(--box-border); border-radius: 10px;
    padding: 8px 12px 9px; cursor: pointer; min-width: 130px; }
  .slice:hover, .slice.hot { border-color: var(--box-hot); }
  .slice .name { font-weight: 650; font-size: 13.5px; }
  .slice .meta { color: var(--muted); font-size: 11.5px; margin-top: 1px; }
  .chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 7px; }
  .chip { background: var(--chip); border-radius: 5px; padding: 1px 7px; font-size: 11px; color: var(--muted); }
  #panel { position: fixed; top: 64px; right: 16px; bottom: 16px; width: min(430px, 92vw);
    overflow: auto; background: var(--panel); border: 1px solid var(--panel-border);
    border-radius: 14px; box-shadow: var(--shadow); padding: 16px 18px; z-index: 10; display: none; }
  #panel.open { display: block; }
  #panel h3 { margin: 0 42px 2px 0; font-size: 15px; }
  #panel .sub { color: var(--muted); font-size: 12px; margin-bottom: 12px; }
  #panel h4 { margin: 14px 0 6px; font-size: 11px; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
  #panel ul { margin: 0; padding-left: 18px; }
  #panel li { margin: 2px 0; font-size: 12.5px; }
  #panel code { font: 12px ui-monospace, SFMono-Regular, Menlo, monospace; word-break: break-all; }
  #panel a { color: var(--box-hot); }
  #panel .edgerow { cursor: pointer; }
  #panel .edgerow:hover { color: var(--box-hot); }
  #close { position: absolute; top: 10px; right: 12px; border: none; background: var(--chip);
    color: var(--ink); border-radius: 7px; width: 26px; height: 26px; cursor: pointer; font-size: 14px; }
  .kind { display: inline-block; border-radius: 5px; padding: 1px 8px; font-size: 11px; font-weight: 650; color: #fff; }
</style>
</head>
<body>
<header>
  <h1>FSD dependency map</h1>
  <div class="legend" id="legend"></div>
  <button id="theme" title="toggle theme">◐ theme</button>
</header>
<div id="stage"><svg id="wires"></svg></div>
<aside id="panel"><button id="close">×</button><div id="panelBody"></div></aside>
<script>
const DATA = ${data};
const KINDS = ['down', 'transport', 'sanctioned', 'lateral', 'up'];
const kindColor = (k) => getComputedStyle(document.documentElement).getPropertyValue('--' + k).trim();
const state = { show: Object.fromEntries(KINDS.map((k) => [k, true])), sel: null };
const stage = document.getElementById('stage');
const wires = document.getElementById('wires');
const panel = document.getElementById('panel');
const panelBody = document.getElementById('panelBody');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ── Layer bands + slice boxes ────────────────────────────────────────────────
const byLayer = new Map(DATA.layers.map((l) => [l.name, []]));
for (const s of DATA.graph.slices) { if (!byLayer.has(s.layer)) byLayer.set(s.layer, []); byLayer.get(s.layer).push(s); }
for (const l of DATA.layers) {
  const slices = byLayer.get(l.name) ?? [];
  const band = document.createElement('section');
  band.className = 'band';
  band.innerHTML = '<h2>' + esc(l.name) + ' <small>rank ' + l.rank + (l.peersAllowed ? ' · peers lawful' : '') + '</small></h2>';
  const boxes = document.createElement('div');
  boxes.className = 'boxes';
  for (const s of slices) {
    const el = document.createElement('div');
    el.className = 'slice';
    el.dataset.slice = s.id;
    const segs = Object.entries(s.segments).map(([k, v]) => '<span class="chip">' + esc(k) + ' · ' + v.length + '</span>').join('');
    el.innerHTML = '<div class="name">' + esc(s.id.split('/').pop()) + '</div><div class="meta">' + s.files + ' file' + (s.files === 1 ? '' : 's') + '</div><div class="chips">' + segs + '</div>';
    el.addEventListener('click', () => openSlice(s.id));
    boxes.appendChild(el);
  }
  band.appendChild(boxes);
  stage.appendChild(band);
}

// ── Cables ───────────────────────────────────────────────────────────────────
function anchors() {
  const stageBox = stage.getBoundingClientRect();
  const m = new Map();
  for (const el of stage.querySelectorAll('.slice')) {
    const b = el.getBoundingClientRect();
    m.set(el.dataset.slice, {
      x: b.left - stageBox.left + b.width / 2,
      top: b.top - stageBox.top, bot: b.top - stageBox.top + b.height,
    });
  }
  return m;
}
function draw() {
  const a = anchors();
  wires.setAttribute('width', stage.scrollWidth);
  wires.setAttribute('height', stage.scrollHeight);
  wires.innerHTML = '';
  DATA.graph.edges.forEach((e, i) => {
    if (!state.show[e.kind]) return;
    const from = a.get(e.from), to = a.get(e.to);
    if (!from || !to) return;
    const downward = to.top > from.bot;
    const y1 = downward ? from.bot : from.top, y2 = downward ? to.top : to.bot;
    const wob = ((i * 37) % 40) - 20; // spread parallel cables
    const dy = Math.max(36, Math.abs(y2 - y1) / 2);
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', 'M ' + (from.x + wob / 3) + ' ' + y1 +
      ' C ' + (from.x + wob) + ' ' + (y1 + (downward ? dy : -dy)) +
      ', ' + (to.x + wob) + ' ' + (y2 - (downward ? dy : -dy)) +
      ', ' + to.x + ' ' + y2);
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', kindColor(e.kind));
    p.setAttribute('stroke-width', e.kind === 'down' ? 1.1 : 2.2);
    p.setAttribute('opacity', e.kind === 'down' ? 0.45 : 0.9);
    if (e.typeOnly) p.setAttribute('stroke-dasharray', '5 4');
    if (state.sel && state.sel.type === 'edge' && state.sel.i === i) { p.setAttribute('stroke-width', 3.5); p.setAttribute('opacity', 1); }
    if (state.sel && state.sel.type === 'slice' && (e.from === state.sel.id || e.to === state.sel.id)) { p.setAttribute('opacity', 1); p.setAttribute('stroke-width', e.kind === 'down' ? 2 : 3); }
    p.addEventListener('click', () => openEdge(i));
    p.append(Object.assign(document.createElementNS('http://www.w3.org/2000/svg', 'title'), { textContent: e.from + ' → ' + e.to + ' (' + e.kind + ')' }));
    wires.appendChild(p);
  });
}

// ── Panels ───────────────────────────────────────────────────────────────────
function kindBadge(k) { return '<span class="kind" style="background:' + kindColor(k) + '">' + k + '</span>'; }
function openSlice(id) {
  state.sel = { type: 'slice', id };
  const s = DATA.graph.slices.find((x) => x.id === id);
  const inn = DATA.graph.edges.map((e, i) => [e, i]).filter(([e]) => e.to === id);
  const outt = DATA.graph.edges.map((e, i) => [e, i]).filter(([e]) => e.from === id);
  const edgeRow = ([e, i]) => '<li class="edgerow" data-edge="' + i + '">' + kindBadge(e.kind) + ' <code>' + esc(e.from) + ' → ' + esc(e.to) + '</code> (' + e.count + ')</li>';
  const seg = Object.entries(s.segments).map(([k, files]) =>
    '<h4>' + esc(k) + '</h4><ul>' + files.map((f) => '<li><code>' + esc(f) + '</code></li>').join('') + '</ul>').join('');
  const contract = ['root', 'server'].filter((k) => s.contract[k]).map((k) =>
    '<h4>contract · ' + k + ' barrel</h4><ul>' + s.contract[k].map((n) => '<li><code>' + esc(n) + '</code></li>').join('') + '</ul>').join('');
  const workbench = DATA.workbenchRoute
    ? '<div class="sub"><a href="' + esc(DATA.workbenchRoute) + '?slice=' + encodeURIComponent(s.id) + '">open workbench →</a></div>'
    : '';
  panelBody.innerHTML = '<h3>' + esc(s.id) + '</h3><div class="sub">' + esc(s.layer) + ' layer · ' + s.files + ' files</div>' + workbench
    + (outt.length ? '<h4>imports (out)</h4><ul>' + outt.map(edgeRow).join('') + '</ul>' : '')
    + (inn.length ? '<h4>imported by (in)</h4><ul>' + inn.map(edgeRow).join('') + '</ul>' : '')
    + contract
    + (s.externals.length ? '<h4>external packages</h4><ul>' + s.externals.map((x) => '<li><code>' + esc(x) + '</code></li>').join('') + '</ul>' : '')
    + seg;
  for (const el of panelBody.querySelectorAll('[data-edge]')) el.addEventListener('click', () => openEdge(+el.dataset.edge));
  panel.classList.add('open');
  highlight(id);
  draw();
}
function openEdge(i) {
  state.sel = { type: 'edge', i };
  const e = DATA.graph.edges[i];
  panelBody.innerHTML = '<h3><code>' + esc(e.from) + ' → ' + esc(e.to) + '</code></h3>'
    + '<div class="sub">' + kindBadge(e.kind) + (e.typeOnly ? ' · type-only' : '') + (e.toServer ? ' · reaches server code' : '') + ' · ' + e.count + ' import(s)</div>'
    + '<h4>imported names</h4><ul>' + e.names.map((n) => '<li><code>' + esc(n) + '</code></li>').join('') + '</ul>'
    + '<h4>samples</h4><ul>' + e.samples.map((s) => '<li><code>' + esc(s) + '</code></li>').join('') + '</ul>';
  panel.classList.add('open');
  highlight(null);
  draw();
}
function highlight(id) {
  for (const el of stage.querySelectorAll('.slice')) el.classList.toggle('hot', el.dataset.slice === id);
}
document.getElementById('close').addEventListener('click', () => {
  panel.classList.remove('open'); state.sel = null; highlight(null); draw();
});

// ── Legend / kind filters ────────────────────────────────────────────────────
const legend = document.getElementById('legend');
function renderLegend() {
  legend.innerHTML = '';
  for (const k of KINDS) {
    const n = DATA.graph.edges.filter((e) => e.kind === k).length;
    const b = document.createElement('button');
    b.classList.toggle('off', !state.show[k]);
    b.innerHTML = '<span class="swatch" style="background:' + kindColor(k) + '"></span>' + k + ' · ' + n;
    b.addEventListener('click', () => { state.show[k] = !state.show[k]; b.classList.toggle('off', !state.show[k]); draw(); });
    legend.appendChild(b);
  }
}

// ── Theme toggle (re-tints legend swatches and cables to the new palette) ───
document.getElementById('theme').addEventListener('click', () => {
  const cur = document.documentElement.dataset.theme
    ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = cur === 'dark' ? 'light' : 'dark';
  renderLegend(); draw();
});

addEventListener('resize', draw);
renderLegend();
draw();
</script>
</body>
</html>
`;
}
