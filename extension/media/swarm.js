/* Swarm panel. Generated from src/runtime.js and src/logic.js, do not edit by hand. */
(function () {
'use strict';

/* ── tiny runtime: renders the template below from renderVals(), and patches the DOM in place ──
   Template syntax: {{ path }} holes, <sc-for list as>, <sc-if value>, onClick-style handlers. */
var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
var HTMLNS = 'http://www.w3.org/1999/xhtml';
function parts(str) {
  var whole = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/.exec(str);
  if (whole) return { path: whole[1] };
  if (str.indexOf('{{') < 0) return { text: str };
  var out = [], last = 0, m; HOLE.lastIndex = 0;
  while ((m = HOLE.exec(str))) { if (m.index > last) out.push(str.slice(last, m.index)); out.push({ path: m[1] }); last = m.index + m[0].length; }
  if (last < str.length) out.push(str.slice(last));
  return { parts: out };
}
function compile(node) {
  if (node.nodeType === 3) { var t = node.nodeValue; if (!t.trim() && t.indexOf('\n') >= 0) return null; return { text: parts(t) }; }
  if (node.nodeType !== 1) return null;
  var attrs = [], kids = [], i;
  for (i = 0; i < node.attributes.length; i++) { var a = node.attributes[i]; if (a.name.indexOf('hint-') !== 0) attrs.push({ name: a.name, v: parts(a.value) }); }
  for (i = 0; i < node.childNodes.length; i++) { var c = compile(node.childNodes[i]); if (c) kids.push(c); }
  return { tag: node.localName, ns: node.namespaceURI, attrs: attrs, kids: kids };
}
function look(scopes, path) {
  if (path === 'true') return true; if (path === 'false') return false;
  var keys = path.split('.'), v, i, found = false;
  for (i = scopes.length - 1; i >= 0; i--) { if (scopes[i] != null && keys[0] in scopes[i]) { v = scopes[i][keys[0]]; found = true; break; } }
  if (!found) return undefined;
  for (i = 1; i < keys.length; i++) { if (v == null) return undefined; v = v[keys[i]]; }
  return v;
}
function value(p, scopes) {
  if (p.text != null) return p.text;
  if (p.path) return look(scopes, p.path);
  var s = '';
  for (var i = 0; i < p.parts.length; i++) { var x = p.parts[i]; if (typeof x === 'string') s += x; else { var v = look(scopes, x.path); s += v == null ? '' : v; } }
  return s;
}
function attrOf(ast, name) { for (var i = 0; i < ast.attrs.length; i++) if (ast.attrs[i].name === name) return ast.attrs[i].v; return { text: '' }; }
function build(ast, scopes, out) {
  var i;
  if (ast.text) { var tv = value(ast.text, scopes); out.push({ t: tv == null || tv === false ? '' : String(tv) }); return; }
  if (ast.tag === 'sc-for') {
    var list = value(attrOf(ast, 'list'), scopes), as = String(value(attrOf(ast, 'as'), scopes));
    if (Array.isArray(list)) list.forEach(function (item, idx) { var sc = { $index: idx }; sc[as] = item; scopes.push(sc); for (var j = 0; j < ast.kids.length; j++) build(ast.kids[j], scopes, out); scopes.pop(); });
    return;
  }
  if (ast.tag === 'sc-if') { if (value(attrOf(ast, 'value'), scopes)) for (i = 0; i < ast.kids.length; i++) build(ast.kids[i], scopes, out); return; }
  var vn = { tag: ast.tag, ns: ast.ns, a: {}, on: {}, k: [] };
  for (i = 0; i < ast.attrs.length; i++) {
    var name = ast.attrs[i].name, v = value(ast.attrs[i].v, scopes);
    var ev = name.indexOf('data-on') === 0 ? name.slice(5) : name;   // data-onclick is the same handler, spelled so a strict CSP has nothing to block
    if (ev.indexOf('on') === 0 && ev.length > 2 && ast.attrs[i].v.path) { if (typeof v === 'function') vn.on[ev === 'onchange' ? 'input' : ev.slice(2)] = v; }
    else vn.a[name] = v;
  }
  for (i = 0; i < ast.kids.length; i++) build(ast.kids[i], scopes, vn.k);
  out.push(vn);
}
function setAttrs(el, oa, na) {
  var k;
  for (k in oa) if (!(k in na)) el.removeAttribute(k);
  for (k in na) {
    var v = na[k];
    if (k === 'value') { var want = v == null ? '' : String(v); if (el.value !== want) el.value = want; continue; }
    if (k === 'checked') { el.checked = !!v; continue; }
    if (k === 'disabled') { el.disabled = !!v; continue; }
    if (oa[k] === v) continue;
    if (k === 'style') { el.style.cssText = v || ''; continue; }
    var aria = k.indexOf('aria-') === 0;
    if (v == null || (v === false && !aria)) { el.removeAttribute(k); continue; }
    el.setAttribute(k, v === true && !aria ? '' : String(v));
  }
}
function setEvents(el, on) {
  var k;
  if (!el.__on) el.__on = {};
  for (k in on) { if (!(k in el.__on)) el.addEventListener(k, function (e) { var f = el.__on[e.type]; if (f) f(e); }); el.__on[k] = on[k]; }
  for (k in el.__on) if (!(k in on)) el.__on[k] = null;
}
function create(vn) {
  if (vn.t != null) return document.createTextNode(vn.t);
  var el = vn.ns && vn.ns !== HTMLNS ? document.createElementNS(vn.ns, vn.tag) : document.createElement(vn.tag);
  setAttrs(el, {}, vn.a); setEvents(el, vn.on);
  for (var i = 0; i < vn.k.length; i++) el.appendChild(create(vn.k[i]));
  return el;
}
function patch(el, oldK, newK) {
  for (var i = 0; i < newK.length; i++) {
    var o = oldK[i], v = newK[i], d = el.childNodes[i];
    if (!o || !d) el.appendChild(create(v));
    else if ((o.t != null) !== (v.t != null) || o.tag !== v.tag) el.replaceChild(create(v), d);
    else if (v.t != null) { if (o.t !== v.t) d.nodeValue = v.t; }
    else { setAttrs(d, o.a, v.a); setEvents(d, v.on); patch(d, o.k, v.k); }
  }
  while (el.childNodes.length > newK.length) el.removeChild(el.lastChild);
}
var schedule = function () {};
class DCLogic {
  constructor(props) { this.props = props || {}; this.state = {}; }
  setState(p) { this.state = Object.assign({}, this.state, typeof p === 'function' ? p(this.state) : p); schedule(); }
  forceUpdate() { schedule(); }
}
function mount(Component, props, template, host) {
  var ast = [], old = [], pending = false, mounted = false, inst, i;
  for (i = 0; i < template.childNodes.length; i++) { var c = compile(template.childNodes[i]); if (c) ast.push(c); }
  function render() {
    pending = false;
    var out = [], scopes = [inst.renderVals()];
    for (var j = 0; j < ast.length; j++) build(ast[j], scopes, out);
    patch(host, old, out); old = out;
    if (!mounted) { mounted = true; if (inst.componentDidMount) inst.componentDidMount(); }
    else if (inst.componentDidUpdate) inst.componentDidUpdate();
  }
  schedule = function () { if (!pending) { pending = true; Promise.resolve().then(render); } };
  inst = new Component(props);
  render();
  return { instance: inst, setProps: function (next) { inst.props = Object.assign({}, inst.props, next); schedule(); } };
}

class Component extends DCLogic {

  /* ══════════════════════════════════════════════════════════════════════
     1 · DATA  — swap this object for a real run file.
     Required shape: project, lanes, passed, failed, elapsedMs, humanQueue[],
     results[] { id, lane, ok, ms, worker{cmd,model}, diff{files[]} }.
     Optional extras read when present: results[].title / .steps / .learn,
     diff.files[].status ('added' = a new file) and .hunks (the patch lines), agents[], skills[],
     repo { name, branch, head } and history[] (commits read from the repo).
     You can also paste a run JSON into the "Run JSON" tweak.
     ══════════════════════════════════════════════════════════════════════ */
  sampleRun() {
    return {
      project: 'storefront', lanes: 5, passed: 6, failed: 1, elapsedMs: 14200,
      humanQueue: [{ id: 'launch-price', title: 'Set the launch price' }],
      repo: { name: 'storefront', branch: 'main', head: 'e03b6c7' },
      history: [
        { sha: '9f2c1ab', when: '3 days ago', author: 'you', message: 'Scaffold storefront routes', files: ['app/checkout/page.tsx', 'components/nav.tsx'] },
        { sha: '41d07e3', when: '2 days ago', author: 'you', message: 'Add cart drawer and reducer', files: ['components/cart-drawer.tsx', 'lib/cart.ts'] },
        { sha: 'c8a55f0', when: 'yesterday', author: 'swarm', message: 'Merge swarm/footer, verified', files: ['components/footer.tsx'] },
        { sha: '7be9d14', when: 'yesterday', author: 'you', message: 'Search index and product cards', files: ['lib/search-index.ts', 'components/product-card.tsx', 'components/search.tsx'] },
        { sha: 'e03b6c7', when: '2 hours ago', author: 'you', message: 'Write .swarm/backlog.json for this run', files: ['.swarm/backlog.json'] }
      ],
      results: [
        { id: 'nav', title: 'Rebuild the nav bar', lane: 0, ok: true, ms: 2100,
          worker: { cmd: 'claude -p ...', model: 'claude' },
          diff: { files: [{ file: 'components/nav.tsx', added: 14, removed: 3, hunks: [{ at: '@@ -18,6 +18,10 @@ export function Nav()', lines: [
              '   const [open, setOpen] = useState(false);',
              '-  return <nav className="nav">',
              '+  const reduce = useReducedMotion();',
              '+  return (',
              '+    <motion.nav className="nav motion-ready"',
              '+      initial={reduce ? false : enter} animate={rest} transition={house}>',
              '       <Logo />'] }] }] } },
        { id: 'hero', title: 'Animate the hero', lane: 0, ok: true, ms: 6200,
          worker: { cmd: 'claude -p ...', model: 'claude' },
          diff: { files: [{ file: 'components/hero.tsx', added: 48, removed: 12, hunks: [{ at: '@@ -6,5 +6,9 @@ export function Hero()', lines: [
              '-  return <section className="hero">',
              '+  const reduce = useReducedMotion();',
              '+  return (',
              '+    <motion.section className="hero motion-ready"',
              '+      variants={reduce ? still : stagger} initial="from" animate="to">',
              '       <h1>{title}</h1>'] }] }, { file: 'styles/motion.css', added: 22, removed: 4, hunks: [{ at: '@@ -1,4 +1,9 @@', lines: [
              '-:root { --ease: ease-out; }',
              '+:root { --ease: cubic-bezier(0.16, 1, 0.3, 1); }',
              '+@media (prefers-reduced-motion: reduce) {',
              '+  .motion-ready { animation: none; transition: none; }',
              '+}'] }] }] } },
        { id: 'cart', title: 'Test the cart drawer', lane: 1, ok: true, ms: 7400,
          worker: { cmd: 'codex exec ...', model: 'gpt' },
          diff: { files: [{ file: 'tests/cart-drawer.test.ts', added: 61, removed: 0, status: 'added', hunks: [{ at: '@@ -0,0 +1,61 @@', lines: [
              "+import { render, screen } from '@testing-library/react';",
              "+import { CartDrawer } from '../components/cart-drawer';",
              '+',
              "+test('opens with the items already in the cart', async () => {",
              "+  render(<CartDrawer items={[tee]} />);",
              "+  expect(await screen.findByText('2 x tee')).toBeVisible();",
              '+});'] }] }, { file: 'components/cart-drawer.tsx', added: 9, removed: 2, hunks: [{ at: '@@ -22,4 +22,6 @@ export function CartDrawer({ items })', lines: [
              '-    <aside className="drawer">',
              '+    <aside className="drawer" role="dialog" aria-label="Cart"',
              '+      data-testid="cart-drawer">',
              '       <CartList items={items} />'] }] }] } },
        { id: 'search', title: 'Make search keyboard-first', lane: 2, ok: true, ms: 9100,
          worker: { cmd: 'gemini -p ...', model: 'gemini' },
          diff: { files: [{ file: 'components/search.tsx', added: 73, removed: 21, hunks: [{ at: '@@ -40,5 +40,8 @@ function SearchBox()', lines: [
              '     <input',
              '-      placeholder="Search"',
              '+      role="combobox" aria-expanded={open} aria-controls="results"',
              '+      aria-label="Search products"',
              '+      onKeyDown={moveActive}',
              '       value={q} onChange={onType} />'] }] }, { file: 'lib/search-index.ts', added: 38, removed: 6, hunks: [{ at: '@@ -12,4 +12,7 @@ export function search(q: string)', lines: [
              '-  return items.filter((i) => i.name.includes(q));',
              '+  const needle = q.trim().toLowerCase();',
              '+  if (!needle) return [];',
              '+  return index.get(needle.slice(0, 2))?.filter((i) => i.key.includes(needle)) ?? [];'] }] }] } },
        { id: 'checkout', title: 'Fix checkout contrast', lane: 3, ok: false, ms: 11800,
          worker: { cmd: 'claude -p ...', model: 'claude' },
          diff: { files: [{ file: 'app/checkout/page.tsx', added: 52, removed: 16, hunks: [{ at: '@@ -31,5 +31,7 @@ export default function Checkout()', lines: [
              '-      <div className="total">Total {total}</div>',
              '+      <p className="total" aria-live="polite">',
              '+        Total <strong>{total}</strong>',
              '+      </p>',
              '       <PayButton disabled={!ready} />'] }] }, { file: 'components/pay-button.tsx', added: 19, removed: 7, hunks: [{ at: '@@ -9,4 +9,6 @@ export function PayButton({ disabled })', lines: [
              '-    <div className="pay" onClick={pay}>Pay now</div>',
              '+    <button type="submit" className="pay" disabled={disabled}>',
              '+      Pay now',
              '+    </button>'] }, { at: '@@ -30,2 +32,3 @@ .pay', lines: [
              ' .pay { background: var(--accent); color: #fff; }',
              '+.pay:disabled { background: #333a48; color: #7c8698; }'] }] }] },
          steps: [
            { name: '0 console errors', ok: true },
            { name: '0 failed requests', ok: true },
            { name: 'task asserts', ok: true, note: '4 of 4' },
            { name: 'light + dark', ok: false, note: 'Pay button contrast 3.1:1 in dark, disabled state' }
          ],
          learn: [
            { kind: 'rule', text: 'Check contrast in every state (hover, focus, disabled), in both themes.' },
            { kind: 'assert', text: 'contrast at least 4.5:1 on .pay-button:disabled' }
          ] },
        { id: 'product-card', title: 'Add hover motion to product cards', lane: 4, ok: true, ms: 4300,
          worker: { cmd: 'codex exec ...', model: 'gpt' },
          diff: { files: [{ file: 'components/product-card.tsx', added: 33, removed: 11, hunks: [{ at: '@@ -14,4 +14,6 @@ export function ProductCard({ item })', lines: [
              '-    <article className="card">',
              '+    <motion.article className="card motion-ready"',
              '+      whileHover={reduce ? null : lift} transition={house}>',
              '       <img src={item.image} alt={item.name} />'] }] }] } },
        { id: 'reviews', title: 'Stagger the reviews list', lane: 4, ok: true, ms: 8900,
          worker: { cmd: 'codex exec ...', model: 'gpt' },
          diff: { files: [{ file: 'components/reviews.tsx', added: 57, removed: 5, hunks: [{ at: '@@ -8,4 +8,7 @@ export function Reviews({ list })', lines: [
              '-    <ul className="reviews">',
              '+    <motion.ul className="reviews motion-ready"',
              '+      variants={reduce ? still : stagger} initial="from" animate="to">',
              '       {list.map(renderReview)}'] }] }, { file: 'lib/reviews.ts', added: 24, removed: 2, hunks: [{ at: '@@ -3,3 +3,6 @@', lines: [
              '-export const byDate = (a, b) => b.at - a.at;',
              '+export const byDate = (a: Review, b: Review) => b.at - a.at;',
              '+export const firstPage = (list: Review[], size = 6) =>',
              '+  [...list].sort(byDate).slice(0, size);'] }] }] } }
      ],
      agents: [
        { lane: 0, name: 'Frontend', version: 2, skills: ['house-motion'], instructions: 'You are a frontend agent. Match the house motion style. Prefer small, GPU-cheap changes.' },
        { lane: 1, name: 'Tests', version: 1, skills: ['test-writer'], instructions: 'You write the test first. One behaviour per test, no network.' },
        { lane: 2, name: 'Search', version: 3, skills: ['a11y-pass'], instructions: 'You own search. Keyboard first, then pointer. Keep the index small.' },
        { lane: 3, name: 'A11y', version: 3, skills: ['a11y-pass'], instructions: 'You fix accessibility. Real buttons and labels, text contrast at least 4.5:1.' },
        { lane: 4, name: 'Catalog', version: 2, skills: ['house-motion'], instructions: 'You polish catalog components. Motion is quiet and never blocks input.' }
      ],
      skills: [
        { id: 'house-motion', preset: 'Apply the Framer Motion house style.', tools: ['Read', 'Edit', 'Write'], asserts: ['exists .motion-ready', 'reduced motion renders a still frame'] },
        { id: 'a11y-pass', preset: 'Fix contrast and roles until axe is clean.', tools: ['Read', 'Edit'], asserts: ['0 axe violations', 'light + dark'] },
        { id: 'test-writer', preset: 'Add a test and prove it runs green.', tools: ['Read', 'Write', 'Bash'], asserts: ['new test runs green', '0 failed requests'] },
        { id: 'blender-glb', preset: 'Export a model to glTF per the pipeline.', tools: ['Read', 'Bash'], asserts: ['exists model.glb'] }
      ]
    };
  }

  /* ══════════════════════════════════════════════════════════════════════
     2 · STATE + ONE SHARED CLOCK  (state.t drives the rail AND the graph)
     ══════════════════════════════════════════════════════════════════════ */
  constructor(...args) {
    super(...args);
    const p = this.props || {};
    let reduced = false;
    try { reduced = !!(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { reduced = false; }
    this._reduced = reduced;      // prefers-reduced-motion: render one full still frame
    this._still = reduced;
    this._t = 0; this._raf = 0; this._last = 0; this._acc = 0; this._tEnd = 0;
    this._memo = {}; this._fn = {}; this._flip = 0; this._selKey = '';
    this._themeProp = p.theme; this._modeProp = p.mode; this._startProp = p.start;
    this.state = Object.assign({}, this.state, {
      t: 0, playing: false, loop: false, dark: p.theme !== 'light',
      mode: p.mode === 'pro' ? 'pro' : 'simple', stage: p.start === 'plan' || p.start === 'run' ? p.start : 'prompt', prompt: null, approvedAt: {}, tour: p.tour === false ? 0 : 1,
      sel: { kind: 'agent', id: 0 }, tab: 'live', view: 'flow', railOpen: false,
      retries: 0, human: 'ship', goal: 'ship',
      edits: {}, accepted: {}, decided: {}, globDraft: '',
      extra: 0, moves: {}, held: null, speedMul: 1, checks: { requests: true, themes: true },
      trace: null, slash: '', customSkills: [], vscode: true, asked: false, waiting: false
    });
    this._viewKey = ''; this._vflip = 0;
    if (this.state.stage === 'run') this.state.playing = !reduced;
    ['togglePlay', 'replay', 'toggleLoop', 'toggleTheme', 'toggleRail', 'clearSel', 'onScrub', 'onKey', 'onGlobDraft', 'addGlob', 'onGlobKey', 'addAgent', 'removeAgent', 'resetWhatIf', 'dragEnd', 'allowDrop', 'dropProc', 'dropPalette', 'startRun', 'toPlan', 'toPrompt', 'onPrompt', 'shipAll', 'tourNext', 'tourSkip', 'tourReplay'].forEach((k) => { this[k] = this[k].bind(this); });
  }

  componentDidMount() { this._mounted = true; this._sync(); }
  componentDidUpdate() { this._sync(); }
  componentWillUnmount() { this._mounted = false; this._stop(); }

  _sync() {
    const p = this.props || {};
    if (p.theme !== this._themeProp) { this._themeProp = p.theme; this.setState({ dark: p.theme !== 'light' }); }
    if (p.mode !== this._modeProp) { this._modeProp = p.mode; if (p.mode === 'pro' || p.mode === 'simple') this.setState({ mode: p.mode }); }
    if (p.start !== this._startProp) { this._startProp = p.start; if (p.start === 'prompt' || p.start === 'plan') this.setState({ stage: p.start, playing: false }); else if (p.start === 'run' && this.state.stage !== 'run') this.startRun(); }
    const g = p.goto;                                           // the VS Code host loaded a plan or a run and says where to land
    if (g && g.seq !== this._gotoSeq) {
      this._gotoSeq = g.seq;
      const stage = g.stage === 'run' || g.stage === 'plan' ? g.stage : 'prompt', end = stage === 'run' && g.at === 'end';
      this._still = this._reduced && !end; this._t = end ? 1e9 : 0;
      this.setState({ stage: stage, t: this._t, playing: stage === 'run' && !end && !this._reduced, asked: false, waiting: false, retries: 0, human: 'ship', extra: 0, moves: {}, accepted: {}, decided: {}, approvedAt: {}, edits: {}, held: null, trace: null, sel: { kind: 'agent', id: 0 } });
    }
    if (this._status !== this._statusSent) { this._statusSent = this._status; this._host('status', { text: this._status }); }   // the editor's status bar mirrors the panel
    if (this.state.playing && this.state.stage === 'run') this._start(); else this._stop();
    const acc = p.accent ? String(p.accent) : '';              // the one accent, a Tweaks lever
    if (acc && typeof document !== 'undefined' && document.querySelector) {
      const el = document.querySelector('[data-swarm-root]');
      if (el && el.style && el.style.getPropertyValue('--accent') !== acc) el.style.setProperty('--accent', acc);
    }
  }

  _start() {
    if (this._raf || typeof requestAnimationFrame !== 'function') return;
    this._last = 0; this._acc = 0;
    const HOLD = 3200;
    const step = (now) => {
      this._raf = 0;
      if (!this._mounted || !this.state.playing) return;
      if (!this._last) this._last = now;
      let dt = now - this._last; this._last = now;
      if (dt > 120) dt = 120;
      const speed = Math.min(4, Math.max(0.25, (Number((this.props || {}).speed) || 1) * (this.state.speedMul || 1)));
      this._t += dt * speed; this._acc += dt;
      const end = this._tEnd || 1;
      if (this._t >= end + HOLD) {
        if (this.state.loop) { this._t = 0; }
        else { this._t = end; this.setState({ t: end, playing: false }); return; }
      }
      if (this._acc >= 30) {
        this._acc = 0;
        const shown = Math.min(this._t, end);
        if (shown !== this.state.t) this.setState({ t: shown });
      }
      this._raf = requestAnimationFrame(step);
    };
    this._raf = requestAnimationFrame(step);
  }

  _stop() {
    if (this._raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  /* ── handlers ─────────────────────────────────────────────────────── */
  _on(key, fn) { return this._fn[key] || (this._fn[key] = fn); }
  _pick(kind, id) {
    return this._on('sel:' + kind + ':' + id, () => {
      const cur = this.state.sel;
      const same = cur && cur.kind === kind && cur.id === id;
      this.setState({ sel: { kind: kind, id: id }, tab: same ? this.state.tab : 'live', trace: null });
    });
  }
  togglePlay() {
    const end = this._tEnd || 0;
    this._still = false;
    if (!this.state.playing && this._t >= end) this._t = 0;
    this.setState({ playing: !this.state.playing, t: Math.min(this._t, end) });
  }
  replay() { this._still = false; this._t = 0; this.setState({ t: 0, playing: true }); }
  toggleLoop() { this.setState({ loop: !this.state.loop }); }
  toggleTheme() { this.setState({ dark: !this.state.dark }); }
  toggleRail() { this.setState({ railOpen: !this.state.railOpen }); }
  clearSel() { this.setState({ sel: null }); }
  onScrub(e) {
    const v = Number(e && e.target ? e.target.value : 0) || 0;
    this._still = false;
    this._t = (v / 1000) * (this._tEnd || 0);
    this.setState({ t: this._t });
  }
  onKey(e) {
    if (!e || e.metaKey || e.ctrlKey || e.altKey) return;
    const el = e.target;
    const tag = el && el.tagName ? String(el.tagName).toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (el && el.isContentEditable)) return;
    const k = String(e.key || '').toLowerCase();
    if (k === 'p') this.togglePlay();
    else if (k === 'r') this.replay();
    else if (k === 't') this.toggleTheme();
    else if (k === 'escape') { if (this.state.held) this.setState({ held: null }); else this.clearSel(); }
    else if (k === '/') {            // slash: jump to the selected agent's skill picker
      const cur = this.state.sel; if (!cur || cur.kind !== 'agent') return;
      this.setState({ tab: 'edit', slash: '/' });
      if (typeof setTimeout === 'function') setTimeout(() => { try { const box = document.getElementById('sw-slash'); if (box) { box.focus(); if (box.setSelectionRange) box.setSelectionRange(1, 1); } } catch (err) { /* no document */ } }, 80);
    }
    else return;
    if (e.preventDefault) e.preventDefault();
  }
  _setProc(patch) {
    const next = Object.assign({ retries: this.state.retries, human: this.state.human }, patch);
    this._restart(Object.assign(next, { held: null }));
  }
  _restart(patch) {                 // any change to the swarm replays the run from zero
    this._t = 0; this._still = this._reduced;
    this.setState(Object.assign({}, patch, { t: 0, playing: !this._reduced && this.state.stage === 'run' }));
  }

  /* ── the flow a vibe coder follows: describe, plan, build, ship ─────── */
  _hosted() { const h = (this.props || {}).host; return !!(h && typeof h.post === 'function'); }
  _planned() { return this._hosted() && !!this._run().planned; }   // a plan the host wrote, not yet run
  hostResult(m) {                   // the host reports a ship or undo you cancelled, so the panel matches the repo
    const ids = m && Array.isArray(m.tasks) ? m.tasks.map(String) : []; if (!ids.length || m.ok !== false) return;
    const ap = Object.assign({}, this.state.approvedAt);
    ids.forEach((id) => { if (m.action === 'ship') delete ap[id]; else if (m.action === 'undo' && ap[id] == null) ap[id] = Math.min(this._t, this._tEnd || this._t); });
    this.setState({ approvedAt: ap });
  }
  _host(type, payload) {            // inside VS Code the extension host listens; elsewhere this is a no-op
    const h = (this.props || {}).host;
    if (h && typeof h.post === 'function') { try { h.post(Object.assign({ type: type }, payload || {})); } catch (err) { /* host gone */ } }
  }
  _promptText() { const run = this._run(); return this.state.prompt != null ? this.state.prompt : String(run.prompt || (this._memo.custom ? '' : 'Make the storefront feel finished: animate the nav and hero, test the cart drawer, make search keyboard-first, fix checkout contrast, and add motion to the product cards and reviews.')); }
  onPrompt(e) { this.setState({ prompt: e && e.target ? String(e.target.value) : '' }); }
  toPrompt() { this.setState({ stage: 'prompt', playing: false }); }
  toPlan() {
    const text = this._promptText().trim(); if (!text) return;
    this._host('plan', { prompt: text });
    const tour = this.state.tour === 1 ? 2 : this.state.tour;
    if (this._hosted()) { this.setState({ asked: true, tour: tour }); return; }   // the host writes the plan, then sends us to it
    this.setState({ stage: 'plan', playing: false, tour: tour });
  }
  startRun() {
    this._host('run', { prompt: this._promptText().trim() });
    if (this._planned()) { this.setState({ waiting: true, tour: this.state.tour === 2 ? 3 : this.state.tour }); return; }   // a real plan has no results yet: wait for the runner
    this._t = 0; this._still = this._reduced;
    this.setState({ stage: 'run', t: 0, playing: !this._reduced, tour: this.state.tour === 2 ? 3 : this.state.tour });
  }
  _approve(id) {                    // one click ships a verified result
    return this._on('approve:' + id, () => {
      const ap = Object.assign({}, this.state.approvedAt); ap[id] = Math.min(this._t, this._tEnd || this._t);
      this._host('ship', { task: id, branch: 'swarm/' + id });
      this.setState({ approvedAt: ap, playing: this.state.stage === 'run' && !this._reduced });
    });
  }
  _unapprove(id) {                  // and one click takes it back
    return this._on('unapprove:' + id, () => {
      const ap = Object.assign({}, this.state.approvedAt); delete ap[id];
      this._host('undo', { task: id, branch: 'swarm/' + id });
      this.setState({ approvedAt: ap });
    });
  }
  shipAll() {
    const M = this._model(), S = this._sched(M, { retries: this.state.retries, human: this.state.human }, true);
    const ap = Object.assign({}, this.state.approvedAt), now = Math.min(this._t, this._tEnd || this._t); let n = 0;
    M.tasks.forEach((T) => { const P = S.plan[T.i]; if (P.fate === 'approve' && now >= P.humanAt && ap[T.id] == null) { ap[T.id] = now; n++; this._host('ship', { task: T.id, branch: 'swarm/' + T.id }); } });
    if (n) this.setState({ approvedAt: ap, playing: this.state.stage === 'run' && !this._reduced });
  }
  _fix(lane, id) {                  // accept what the gate learned, then let the agent try again
    return this._on('fix:' + id, () => {
      const M = this._model(), accepted = Object.assign({}, this.state.accepted), mine = Object.assign({}, accepted[lane] || {});
      this._suggestions(M, lane).forEach((x) => { mine[x.id] = 'yes'; });
      accepted[lane] = mine;
      const decided = Object.assign({}, this.state.decided); delete decided['esc:' + id];
      this._host('fix', { task: id });
      this.setState({ accepted: accepted, decided: decided, retries: Math.max(1, this.state.retries), playing: this.state.stage === 'run' && !this._reduced, held: null });
    });
  }
  _drop(id) { return this._on('drop:' + id, () => { const decided = Object.assign({}, this.state.decided); decided['esc:' + id] = true; this._host('drop', { task: id }); this.setState({ decided: decided }); }); }
  tourNext() { const n = this.state.tour; if (n >= 4) this._host('tour', { done: true }); this.setState({ tour: n >= 4 ? 0 : n + 1 }); }
  tourSkip() { this._host('tour', { done: true }); this.setState({ tour: 0 }); }
  tourReplay() { this.setState({ tour: 1, mode: 'simple' }); }

  /* ── swarm edits: add an agent, move a task, drag and drop ─────────── */
  _taskId(r, i) { return String(r && r.id != null ? r.id : 'task-' + (i + 1)); }
  addAgent() {
    const B = this._base(); if (B.lanes >= 8) return;
    const run = this._run(), results = Array.isArray(run.results) ? run.results : [], lane = B.lanes;
    const cur = []; for (let l = 0; l < B.lanes; l++) cur.push({ t: l * B.STAGGER, list: [] });
    results.forEach((r, i) => { if (!r) return; const c = cur[B.laneOf[i]]; c.t += (c.list.length ? B.GAP : 0) + Math.max(300, Number(r.ms) || 1000); c.list.push(i); });
    let pick = -1, worst = -1;       // the new agent takes the queued task that would finish last
    cur.forEach((c) => { if (c.list.length > 1 && c.t > worst) { worst = c.t; pick = c.list[c.list.length - 1]; } });
    const moves = Object.assign({}, this.state.moves);
    if (pick >= 0) moves[this._taskId(results[pick], pick)] = lane;
    this._restart({ extra: B.extra + 1, moves: moves, sel: { kind: 'agent', id: lane }, tab: 'edit', railOpen: true, held: null });
  }
  removeAgent() {
    const B = this._base(), lane = B.lanes - 1; if (lane < B.lanes0) return;
    const moves = {}, old = this.state.moves || {};
    Object.keys(old).forEach((k) => { if (old[k] !== lane) moves[k] = old[k]; });
    const edits = Object.assign({}, this.state.edits); delete edits[lane];
    const accepted = Object.assign({}, this.state.accepted); delete accepted[lane];
    this._restart({ extra: B.extra - 1, moves: moves, edits: edits, accepted: accepted, sel: { kind: 'agent', id: lane - 1 }, tab: 'live', held: null });
  }
  resetWhatIf() {
    const B = this._base(), edits = {}, old = this.state.edits || {};
    Object.keys(old).forEach((k) => { if (Number(k) < B.lanes0) edits[k] = old[k]; });
    const sel = this.state.sel;
    this._restart({ retries: 0, human: 'ship', extra: 0, moves: {}, accepted: {}, decided: {}, approvedAt: {}, edits: edits, held: null, sel: sel && sel.kind === 'agent' && sel.id >= B.lanes0 ? { kind: 'agent', id: 0 } : sel });
  }
  _moveTask(id, lane) {
    const B = this._base(), moves = Object.assign({}, this.state.moves);
    if (B.recOf[id] === lane) delete moves[id]; else moves[id] = lane;
    this._restart({ moves: moves, held: null });
  }
  _hold(type, id) {                 // click to pick something up, click a target to drop it (the keyboard and touch path)
    return this._on('hold:' + type + ':' + id, (e) => {
      if (e && e.stopPropagation) e.stopPropagation();
      const h = this.state.held;
      this.setState({ held: h && h.type === type && h.id === id ? null : { type: type, id: id } });
    });
  }
  _dragStart(type, id) {
    return this._on('drag:' + type + ':' + id, (e) => {
      try { if (e && e.dataTransfer) { e.dataTransfer.setData('text/plain', type + ':' + id); e.dataTransfer.effectAllowed = 'move'; } } catch (err) { /* older browsers */ }
      this.setState({ held: { type: type, id: id } });
    });
  }
  dragEnd() { if (this.state.held) this.setState({ held: null }); }
  allowDrop(e) { if (this.state.held && e && e.preventDefault) e.preventDefault(); }
  _dropOnAgent(lane) {
    return this._on('drop:agent:' + lane, (e) => {
      if (e && e.preventDefault) e.preventDefault();
      const h = this.state.held; if (!h) return;
      if (h.type === 'task') this._moveTask(h.id, lane);
      else if (h.type === 'skill') {
        const cur = this._cfg(this._model(), lane).skills;
        const edits = Object.assign({}, this.state.edits);
        if (cur.indexOf(h.id) < 0) edits[lane] = Object.assign({}, edits[lane] || {}, { skills: cur.concat([h.id]) });
        this.setState({ edits: edits, held: null, sel: { kind: 'agent', id: lane }, tab: 'edit' });
      } else this.setState({ held: null });
    });
  }
  _place(id) {
    if (id === 'loop') this._setProc({ retries: this.state.retries || 1 });
    else if (id === 'ask') this._setProc({ human: 'fail' });
    else if (id === 'approve') this._setProc({ human: 'ship' });
  }
  _unplace(id) { if (id === 'loop') this._setProc({ retries: 0 }); else this._setProc({ human: 'off' }); }
  dropProc(e) {
    if (e && e.preventDefault) e.preventDefault();
    const h = this.state.held;
    if (h && h.type === 'block') this._place(h.id); else if (h) this.setState({ held: null });
  }
  dropPalette(e) {
    if (e && e.preventDefault) e.preventDefault();
    const h = this.state.held;
    if (h && h.type === 'placed') this._unplace(h.id); else if (h) this.setState({ held: null });
  }
  _edit(lane, patch) {
    const edits = Object.assign({}, this.state.edits);
    edits[lane] = Object.assign({}, edits[lane] || {}, patch);
    this.setState({ edits: edits });
  }
  _judge(lane, id, verdict) {
    const accepted = Object.assign({}, this.state.accepted);
    const mine = Object.assign({}, accepted[lane] || {});
    if (verdict) mine[id] = verdict; else delete mine[id];
    accepted[lane] = mine;
    this.setState({ accepted: accepted });
  }
  onGlobDraft(e) { this.setState({ globDraft: e && e.target ? String(e.target.value) : '' }); }
  onGlobKey(e) { if (e && e.key === 'Enter') { if (e.preventDefault) e.preventDefault(); this.addGlob(); } }
  addGlob() {
    const sel = this.state.sel; const v = String(this.state.globDraft || '').trim();
    if (!sel || sel.kind !== 'agent' || !v) return;
    const cfg = this._cfg(this._model(), sel.id);
    if (cfg.globs.indexOf(v) >= 0) { this.setState({ globDraft: '' }); return; }
    const edits = Object.assign({}, this.state.edits);
    edits[sel.id] = Object.assign({}, edits[sel.id] || {}, { globs: cfg.globs.concat([v]) });
    this.setState({ edits: edits, globDraft: '' });
  }

  /* ── small helpers ────────────────────────────────────────────────── */
  _icons() {
    if (this._ic) return this._ic;
    this._ic = {
      glyphs: [
        'M12 4.5a7.5 7.5 0 1 0 0 15a7.5 7.5 0 0 0 0-15z',
        'M12 3.5l8.5 8.5-8.5 8.5L3.5 12z',
        'M5 5h14v14H5z',
        'M12 4l8.5 15h-17z',
        'M12 3.2l7.6 4.4v8.8L12 20.8l-7.6-4.4V7.6z',
        'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z',
        'M4 12a8 8 0 0 1 16 0z M4 14h16v2H4z',
        'M12 3.5l2.6 5.9 6.4.6-4.8 4.3 1.4 6.2L12 17.3l-5.6 3.2 1.4-6.2L3 10l6.4-.6z'
      ],
      model: 'M12 4l8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4',
      file: 'M7 3.5h7l4 4v13H7zM14 3.5v4h4M9.5 12.5h6M9.5 16h4',
      gate: 'M5 20.5v-10a7 7 0 0 1 14 0v10M3.5 20.5h17M9.5 20.5v-7M14.5 20.5v-7',
      ship: 'M4.5 14v5.5h15V14M12 15.5V4M7.5 8.5L12 4l4.5 4.5',
      human: 'M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0',
      run: 'M4 19.5h16M6.5 16V9.5M12 16V4.5M17.5 16v-4',
      check: 'M5 12.5l4.5 4.5L19 7.5',
      cross: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
      pencil: 'M4.5 19.5l1-4.2L16.2 4.6l3.2 3.2L8.7 18.5zM14 6.8l3.2 3.2',
      ring: 'M12 7a5 5 0 1 0 0 10a5 5 0 0 0 0-10z',
      lock: 'M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9.5h-13z',
      plus: 'M12 5.5v13M5.5 12h13',
      minus: 'M5.5 12h13',
      branch: 'M7 4.5v15M7 13c6 0 10-1.5 10-5.5v-3',
      commit: 'M12 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 0 0 0-7zM3.5 12h5M15.5 12h5',
      loop: 'M17 3.5l3 3-3 3M20 6.5H8.5A4.5 4.5 0 0 0 4 11v.5M7 20.5l-3-3 3-3M4 17.5h11.5A4.5 4.5 0 0 0 20 13v-.5',
      play: 'M8.5 5.5v13l10.5-6.5z',
      pause: 'M8.5 5v14M15.5 5v14',
      sun: 'M12 7.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 0 0 0-9zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
      moon: 'M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z'
    };
    return this._ic;
  }
  _cmds() { return { claude: 'claude -p ...', gpt: 'codex exec ...', gemini: 'gemini -p ...', local: 'ollama run qwen2.5-coder' }; }
  _sec(ms) { return (Math.max(0, ms) / 1000).toFixed(1) + 's'; }
  _clock(ms) { const s = (Math.max(0, ms) / 1000).toFixed(1); return (s.length < 4 ? '0' + s : s) + 's'; }
  _n(v) { return String(Math.round(v * 100) / 100); }
  _plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  _ease(x) {                       // the house ease, cubic-bezier(0.16, 1, 0.3, 1)
    if (x <= 0) return 0; if (x >= 1) return 1;
    const x1 = 0.16, y1 = 1, x2 = 0.3, y2 = 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const u = 1 - t;
      const fx = 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t - x;
      const dx = 3 * u * u * x1 + 6 * u * t * (x2 - x1) + 3 * t * t * (1 - x2);
      if (Math.abs(dx) < 1e-6) break;
      t -= fx / dx; if (t < 0) t = 0; if (t > 1) t = 1;
    }
    const u = 1 - t;
    return 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t;
  }

  /* ══════════════════════════════════════════════════════════════════════
     3 · MODEL — normalise the run file, lay the graph out, build the edges
     ══════════════════════════════════════════════════════════════════════ */
  _run() {
    const raw = this.props && typeof this.props.runJson === 'string' ? this.props.runJson.trim() : '';
    if (this._memo.run && this._memo.raw === raw) return this._memo.run;
    let run = null, custom = false;
    if (raw) {
      try { const j = JSON.parse(raw); if (j && Array.isArray(j.results)) { run = j; custom = true; } } catch (e) { run = null; }
    }
    if (!run) run = this.sampleRun();
    this._memo = { raw: raw, run: run, custom: custom };
    return run;
  }

  _base() {                         // lanes (recorded + added), who owns which task, the skill library
    const run = this._run(), st = this.state;
    const results = Array.isArray(run.results) ? run.results : [];
    let lanes0 = Math.max(1, Math.floor(Number(run.lanes) || 0));
    results.forEach((r) => { lanes0 = Math.max(lanes0, (Math.floor(Number(r && r.lane)) || 0) + 1); });
    lanes0 = Math.min(lanes0, 8);
    const extra = Math.max(0, Math.min(8 - lanes0, Math.floor(st.extra || 0)));
    const lanes = lanes0 + extra, moves = st.moves || {};
    const custom = Array.isArray(st.customSkills) ? st.customSkills : [];
    const key = extra + '|' + JSON.stringify(moves) + '|' + custom.map((x) => x.id).join(',');
    if (this._memo.base && this._memo.baseKey === key) return this._memo.base;
    const STAGGER = 180, GAP = 280;
    const rec = results.map((r) => Math.min(lanes0 - 1, Math.max(0, Math.floor(Number(r && r.lane)) || 0)));
    const recOf = {}; results.forEach((r, i) => { recOf[this._taskId(r, i)] = rec[i]; });
    const laneOf = rec.map((l, i) => { const mv = moves[this._taskId(results[i], i)]; return mv != null && mv >= 0 && mv < lanes ? mv : l; });
    const ends = []; for (let l = 0; l < lanes0; l++) ends.push({ t: l * STAGGER, n: 0 });
    results.forEach((r, i) => { if (!r) return; const c = ends[rec[i]]; c.t += (c.n ? GAP : 0) + Math.max(300, Number(r.ms) || 1000); c.n++; });
    let rawEnd0 = 0; ends.forEach((c) => { if (c.n) rawEnd0 = Math.max(rawEnd0, c.t); });
    const lib = {}, libIds = [];
    const src = Array.isArray(run.skills) && run.skills.length ? run.skills : this.sampleRun().skills;
    src.forEach((s) => {
      if (!s || !s.id) return;
      const id = String(s.id);
      lib[id] = { id: id, preset: String(s.preset || ''), tools: Array.isArray(s.tools) ? s.tools.map(String) : [], asserts: Array.isArray(s.asserts) ? s.asserts.map(String) : [] };
      libIds.push(id);
    });
    custom.forEach((x) => { if (x && x.id && !lib[x.id]) { lib[x.id] = { id: x.id, preset: String(x.preset || ''), tools: [], asserts: [] }; libIds.push(x.id); } });
    const meta = {};
    (Array.isArray(run.agents) ? run.agents : []).forEach((x) => { if (x && x.lane != null) meta[Math.floor(Number(x.lane)) || 0] = x; });
    const agents = [];
    for (let l = 0; l < lanes; l++) {
      const m = meta[l] || {};
      const mine = results.filter((r, i) => r && laneOf[i] === l);
      const dirs = [];
      mine.forEach((r) => { ((r.diff && r.diff.files) || []).forEach((f) => { const p = String(f.file || ''); const cut = p.indexOf('/'); const g = cut > 0 ? p.slice(0, cut) + '/**' : p; if (g && dirs.indexOf(g) < 0) dirs.push(g); }); });
      agents.push({
        lane: l, added: l >= lanes0,
        name: m.name ? String(m.name) : 'Agent ' + (l < 9 ? '0' : '') + (l + 1),
        glyph: l % 8,
        model: mine.length && mine[0].worker && mine[0].worker.model ? String(mine[0].worker.model) : 'claude',
        cmd: mine.length && mine[0].worker && mine[0].worker.cmd ? String(mine[0].worker.cmd) : (this._cmds()[mine.length && mine[0].worker && mine[0].worker.model ? String(mine[0].worker.model) : 'claude'] || ''),
        instructions: m.instructions ? String(m.instructions) : 'You are a coding agent. Make the smallest change that passes the gate.',
        skills: (Array.isArray(m.skills) ? m.skills.map(String) : []).filter((id) => !!lib[id]),
        tools: { Read: true, Edit: true, Write: true, Bash: false, Network: false },
        globs: Array.isArray(m.globs) ? m.globs.map(String) : dirs,
        asserts: [],
        version: Math.max(1, Math.floor(Number(m.version) || 1))
      });
    }
    this._memo.base = { lanes: lanes, lanes0: lanes0, extra: extra, lib: lib, libIds: libIds, agents: agents, laneOf: laneOf, recOf: recOf, rawEnd0: rawEnd0, key: key, STAGGER: STAGGER, GAP: GAP };
    this._memo.baseKey = key; this._memo.model = null;
    return this._memo.base;
  }

  _cfg(M, lane) {                   // an agent as the editor sees it: file defaults + your edits
    const B = this._base();
    const d = B.agents[lane] || B.agents[0];
    const e = (this.state.edits || {})[lane] || {};
    return {
      lane: d.lane,
      name: e.name != null ? e.name : d.name,
      glyph: e.glyph != null ? e.glyph : d.glyph,
      model: e.model != null ? e.model : d.model,
      cmd: e.cmd != null ? e.cmd : (e.model != null ? (this._cmds()[e.model] || '') : d.cmd),
      via: e.via || 'cli', endpoint: e.endpoint != null ? e.endpoint : '',
      instructions: e.instructions != null ? e.instructions : d.instructions,
      skills: e.skills || d.skills,
      tools: Object.assign({}, d.tools, e.tools || {}),
      globs: e.globs || d.globs,
      asserts: e.asserts || d.asserts,
      version: d.version
    };
  }

  _model() {
    const run = this._run(); const B = this._base(); const IC = this._icons();
    const edits = this.state.edits || {};
    let key = B.key + '#';
    for (let l = 0; l < B.lanes; l++) { const e = edits[l] || {}; key += (e.name != null ? e.name : '') + '\u0001' + (e.glyph != null ? e.glyph : '') + '\u0001' + (e.model != null ? e.model : '') + '\u0001' + (e.cmd != null ? e.cmd : '') + '\u0001' + (e.via || '') + '\u0001' + (e.endpoint || '') + '\u0002'; }
    if (this._memo.model && this._memo.modelKey === key) return this._memo.model;

    const results = Array.isArray(run.results) ? run.results : [];
    const agents = B.agents.map((d) => {
      const e = edits[d.lane] || {};
      const gi = e.glyph != null ? e.glyph : d.glyph;
      return { lane: d.lane, name: String(e.name != null && String(e.name).trim() ? e.name : d.name), glyphIndex: gi, glyph: IC.glyphs[gi % IC.glyphs.length], modelOverride: e.model != null && String(e.model).trim() ? String(e.model).trim() : null, cmdOverride: e.via === 'vscode' ? 'VS Code sign-in' : (e.via === 'api' ? (e.endpoint ? String(e.endpoint) : 'custom endpoint') : (e.cmd != null || e.model != null ? (e.cmd != null ? String(e.cmd) : (this._cmds()[e.model] || '')) : null)), via: e.via || 'cli', tasks: [], models: [], y: null };
    });
    const tasks = [], files = [], models = [], modelBy = {};
    results.forEach((r, i) => {
      if (!r) return;
      const lane = B.laneOf[i];
      const A = agents[lane];
      const model = A.modelOverride || (r.worker && r.worker.model ? String(r.worker.model) : 'llm');
      const T = { i: tasks.length, id: String(r.id != null ? r.id : 'task-' + (i + 1)), title: r.title ? String(r.title) : '', lane: lane, ok: !!r.ok, ms: Math.max(300, Number(r.ms) || 1000), model: model, cmd: A.cmdOverride != null ? A.cmdOverride : (r.worker && r.worker.cmd ? String(r.worker.cmd) : ''), files: [], steps: Array.isArray(r.steps) && r.steps.length ? r.steps : null, learn: Array.isArray(r.learn) ? r.learn : null };
      const list = r.diff && Array.isArray(r.diff.files) && r.diff.files.length ? r.diff.files : [{ file: T.id + ' (no diff)', added: 0, removed: 0 }];
      list.forEach((f) => {
        const path = String((f && f.file) || 'file'); const cut = path.lastIndexOf('/');
        files.push({ i: files.length, path: path, base: path.slice(cut + 1), dir: cut >= 0 ? path.slice(0, cut + 1) : '', added: Math.max(0, Number(f && f.added) || 0), removed: Math.max(0, Number(f && f.removed) || 0), hunks: f && Array.isArray(f.hunks) ? f.hunks : [], isNew: !!f && (f.status === 'added' || ((Number(f.removed) || 0) === 0 && (Number(f.added) || 0) > 0 && f.status == null)), task: T.i, lane: lane, y: 0 });
        T.files.push(files.length - 1);
      });
      tasks.push(T); A.tasks.push(T.i);
      if (!modelBy[model]) { modelBy[model] = { id: model, lanes: [], tasks: [], y: 0 }; models.push(modelBy[model]); }
      modelBy[model].tasks.push(T.i);
      if (modelBy[model].lanes.indexOf(lane) < 0) modelBy[model].lanes.push(lane);
      if (A.models.indexOf(model) < 0) A.models.push(model);
    });

    /* layout — logical space is 1000 wide, g.h tall; nodes are placed in % */
    const AX = 105, MX = 310, FX = 545, GX = 765, SX = 915, Y0 = 96, PITCH = 50;
    const AW = 82.5, MW = 62.5, FW = 92.5, GR = 44, SR = 40, HW = 70;   // half widths, in the same 0-1000 units
    const order = files.slice().sort((a, b) => (a.lane - b.lane) || (a.task - b.task) || (a.i - b.i));
    order.forEach((f, k) => { f.y = Y0 + k * PITCH; });
    let yMax = Y0 + Math.max(0, order.length - 1) * PITCH;
    let prev = Y0 - 64;
    agents.forEach((a) => {
      const ys = files.filter((f) => f.lane === a.lane).map((f) => f.y);
      let y = ys.length ? ys.reduce((s, v) => s + v, 0) / ys.length : prev + 64;
      if (y < prev + 64) y = prev + 64;
      a.y = Math.round(y); prev = a.y;
    });
    yMax = Math.max(yMax, prev, Y0 + 300);
    models.forEach((m) => { m.mean = m.lanes.reduce((s, l) => s + agents[l].y, 0) / Math.max(1, m.lanes.length); });
    models.sort((a, b) => a.mean - b.mean);
    const band = yMax - Y0, nm = Math.max(1, models.length);
    models.forEach((m, k) => { m.y = Math.round(Y0 + band * (k + 0.5) / nm); m.i = k; });
    const gy = Math.round((Y0 + yMax) / 2), sy = gy - 96, hy = gy + 104;
    const h = yMax + 118, rail = h - 34;
    const r1 = (v) => Math.round(v * 10) / 10;
    const bez = (x1, y1, x2, y2) => {
      const xm = (x1 + x2) / 2;
      return {
        d: 'M' + x1 + ' ' + r1(y1) + 'C' + xm + ' ' + r1(y1) + ' ' + xm + ' ' + r1(y2) + ' ' + x2 + ' ' + r1(y2),
        at: (u) => { const v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u; return [a * x1 + (b + c) * xm + d * x2, (a + b) * y1 + (c + d) * y2]; }
      };
    };
    const poly = (pts, d) => {
      const seg = []; let total = 0;
      for (let i = 1; i < pts.length; i++) { const dx = (pts[i][0] - pts[i - 1][0]) * 0.75, dy = pts[i][1] - pts[i - 1][1]; const len = Math.sqrt(dx * dx + dy * dy) || 0.001; seg.push(len); total += len; }
      return {
        d: d,
        at: (u) => { let want = Math.min(1, Math.max(0, u)) * total; for (let i = 0; i < seg.length; i++) { if (want <= seg[i] || i === seg.length - 1) { const k = Math.min(1, want / seg[i]); return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k]; } want -= seg[i]; } return pts[pts.length - 1]; }
      };
    };
    const E = {};
    agents.forEach((a) => {
      a.models.forEach((id) => { E['am:' + a.lane + ':' + id] = bez(AX + AW, a.y, MX - MW, modelBy[id].y); });
      const c = 16;
      E['loop:' + a.lane] = poly([[GX, gy], [GX, rail], [AX, rail], [AX, a.y]],
        'M' + GX + ' ' + gy + 'L' + GX + ' ' + (rail - c) + 'Q' + GX + ' ' + rail + ' ' + (GX - c) + ' ' + rail + 'L' + (AX + c) + ' ' + rail + 'Q' + AX + ' ' + rail + ' ' + AX + ' ' + (rail - c) + 'L' + AX + ' ' + a.y);
    });
    files.forEach((f) => { E['mf:' + f.i] = bez(MX + MW, modelBy[tasks[f.task].model].y, FX - FW, f.y); E['fg:' + f.i] = bez(FX + FW, f.y, GX - GR, gy); });
    E.gs = bez(GX + GR, gy, SX - SR, sy);
    E.gh = poly([[GX, gy], [GX, hy], [SX - HW, hy]], 'M' + GX + ' ' + gy + 'L' + GX + ' ' + (hy - 16) + 'Q' + GX + ' ' + hy + ' ' + (GX + 16) + ' ' + hy + 'L' + (SX - HW) + ' ' + hy);
    E.hs = poly([[SX, hy], [SX, sy]], 'M' + SX + ' ' + hy + 'L' + SX + ' ' + sy);
    const idle = []; Object.keys(E).forEach((k) => { if (k.indexOf('loop:') !== 0 && k !== 'gh' && k !== 'hs') idle.push(E[k].d); });

    /* straight-through timing, scaled so the replay ends exactly on elapsedMs */
    const STAGGER = 180, GAP = 280;
    const rawEnd = B.rawEnd0;
    const el = Number(run.elapsedMs) || 0;
    const scale = el > 0 && rawEnd > 0 ? el / rawEnd : 1;

    let added = 0, removed = 0; files.forEach((f) => { added += f.added; removed += f.removed; });
    const human = (Array.isArray(run.humanQueue) ? run.humanQueue : []).filter((q) => !!q).map((q, i) => ({ id: String(q.id != null ? q.id : 'decision-' + (i + 1)), title: String(q.title || q.id || 'Decision') }));
    const M = {
      project: String(run.project || 'untitled'), custom: !!this._memo.custom, B: B,
      recElapsed: el > 0 ? el : rawEnd,
      repo: { name: String((run.repo && run.repo.name) || run.project || 'repo'), branch: String((run.repo && run.repo.branch) || 'main'), head: String((run.repo && run.repo.head) || '') },
      commits: (Array.isArray(run.history) ? run.history : []).filter((c) => !!c).map((c) => ({ sha: String(c.sha || '').slice(0, 7), when: String(c.when || ''), author: String(c.author || ''), message: String(c.message || ''), files: Array.isArray(c.files) ? c.files.map(String) : [] })),
      agents: agents, tasks: tasks, files: files, order: order, models: models, modelBy: modelBy, human: human, E: E,
      added: added, removed: removed, scale: scale, STAGGER: STAGGER, GAP: GAP,
      g: { h: h, AX: AX, MX: MX, FX: FX, GX: GX, SX: SX, gy: gy, sy: sy, hy: hy, rail: rail, idle: idle.join(' '), branch: E.gh.d + ' ' + E.hs.d, top: agents.length ? agents[0].lane : 0 }
    };
    this._memo.model = M; this._memo.modelKey = key; this._memo.sched = {};
    return M;
  }

  /* suggestions the gate taught us, per agent (human-approved, never auto-applied) */
  _suggestions(M, lane) {
    const out = [];
    M.agents[lane].tasks.forEach((ti) => {
      const T = M.tasks[ti]; if (T.ok) return;
      const bad = (T.steps || []).filter((s) => s && s.ok === false)[0];
      const why = bad ? '“' + bad.name + '”' + (bad.note ? ': ' + bad.note : '') : 'the gate';
      const list = T.learn && T.learn.length ? T.learn : [{ kind: 'rule', text: 'Before handing off, re-check ' + (bad ? '“' + bad.name + '”' : 'every gate assert') + '.' }];
      list.forEach((s, i) => { out.push({ id: T.id + ':' + i, task: T.i, kind: s && s.kind === 'assert' ? 'assert' : (s && s.kind === 'glob' ? 'glob' : 'rule'), text: String((s && s.text) || ''), from: T.id + ' failed ' + why }); });
    });
    return out;
  }
  _improved(M, lane) {
    const acc = (this.state.accepted || {})[lane] || {};
    return this._suggestions(M, lane).some((s) => acc[s.id] === 'yes');
  }

  /* ══════════════════════════════════════════════════════════════════════
     4 · PROCESS — schedule the run under a process (retry loop, human gate)
     ══════════════════════════════════════════════════════════════════════ */
  _sched(M, proc, live) {
    let imp = '';
    M.agents.forEach((a) => { imp += this._improved(M, a.lane) ? '1' : '0'; });
    const key = proc.retries + '|' + proc.human + '|' + imp + (live ? '|live|' + JSON.stringify(this.state.approvedAt || {}) : '');
    if (this._memo.sched[key]) return this._memo.sched[key];
    const k = M.scale, LOOP = 1100, SHIP = 900, HUM = 850, HS = 700, REVIEW = 1500;
    const plan = [], lanes = [];
    M.agents.forEach((a) => {
      let cur = a.lane * M.STAGGER; const start = cur;
      a.tasks.forEach((ti, n) => {
        const T = M.tasks[ti];
        if (n) cur += M.GAP;
        const atts = [{ s: cur, e: cur + T.ms, ok: T.ok, n: 1 }];
        cur += T.ms;
        let ok = T.ok, tries = 0;
        while (!ok && tries < proc.retries) {
          tries++;
          const s = cur + LOOP, d = Math.round(T.ms * 0.6);
          ok = imp.charAt(a.lane) === '1';
          atts.push({ s: s, e: s + d, ok: ok, n: tries + 1 });
          cur = s + d;
        }
        plan[ti] = { id: T.id, atts: atts, ok: ok, gateEnd: cur };
      });
      lanes[a.lane] = { start: start, end: cur };
    });
    plan.forEach((P) => { P.atts.forEach((A) => { A.s *= k; A.e *= k; }); P.gateEnd *= k; });
    lanes.forEach((L) => { L.start *= k; L.end *= k; });
    let elapsed = 0; lanes.forEach((L, i) => { if (M.agents[i].tasks.length) elapsed = Math.max(elapsed, L.end); });
    let tail = elapsed, shipped = 0, failed = 0, touches = M.human.length;
    const queue = [];
    plan.forEach((P) => {
      if (P.ok) {
        shipped++;
        if (proc.human === 'ship') { P.fate = 'approve'; P.humanAt = P.gateEnd + HUM; queue.push(P); touches++; }
        else { P.fate = 'ship'; P.shippedAt = P.gateEnd + SHIP; tail = Math.max(tail, P.shippedAt); }
      } else if (proc.human !== 'off') { P.fate = 'escalate'; P.humanAt = P.gateEnd + HUM; touches++; tail = Math.max(tail, P.humanAt); }
      else { P.fate = 'fail'; failed++; }
    });
    queue.sort((a, b) => a.humanAt - b.humanAt);
    let free = 0;
    if (live) {                     // approvals happen when the person clicks Ship, not on a timer
      const ap = this.state.approvedAt || {};
      queue.forEach((P) => {
        tail = Math.max(tail, P.humanAt);
        if (ap[P.id] != null) { P.apStart = P.humanAt; P.apEnd = Math.max(P.humanAt, ap[P.id]); P.shippedAt = P.apEnd + HS; tail = Math.max(tail, P.shippedAt); }
        else { P.apStart = Infinity; P.apEnd = Infinity; P.shippedAt = Infinity; }
      });
    } else queue.forEach((P) => { P.apStart = Math.max(P.humanAt, free); P.apEnd = P.apStart + REVIEW; free = P.apEnd; P.shippedAt = P.apEnd + HS; elapsed = Math.max(elapsed, P.apEnd); tail = Math.max(tail, P.shippedAt); });
    const S = { plan: plan, lanes: lanes, elapsed: elapsed, end: tail + 500, shipped: shipped, failed: failed, touches: touches, total: plan.length, LOOP: LOOP, SHIP: SHIP, HUM: HUM, HS: HS };
    this._memo.sched[key] = S;
    return S;
  }

  /* ══════════════════════════════════════════════════════════════════════
     5 · FRAME — everything the template shows, derived from the one clock
     ══════════════════════════════════════════════════════════════════════ */
  renderVals() {
    const st = this.state, IC = this._icons();
    const M = this._model();
    const proc = { retries: st.retries, human: st.human };
    const S = this._sched(M, proc, true);
    this._tEnd = S.end;
    if (this._still) this._t = Math.round(S.elapsed * 0.5634);
    const t = this._still ? this._t : Math.min(st.t, S.end);
    const TH = 0.34, WK = 0.78;
    const decided = st.decided || {};
    const PILL = { idle: 'QUEUED', think: 'THINKING', work: 'WORK', gate: 'GATING', done: 'DONE', human: 'HUMAN', fail: 'FAILED' };
    const ck = st.checks || {};
    const CHECKS = ['0 console errors'].concat(ck.requests ? ['0 failed requests'] : []).concat(['task asserts']).concat(ck.themes ? ['light + dark'] : []);

    /* 5a · tasks, files, packets, live edges */
    const taskSt = [], fileSt = [], pk = [];
    const act = { think: [], work: [], gate: [], done: [], fail: [], human: [] };
    const push = (id, launch, tau, cls) => {
      const u = (t - launch) / tau; if (u < 0 || u > 1) return;
      const e = M.E[id]; if (!e) return;
      for (let g = 0; g < 3; g++) {
        const uu = u - g * 0.045; if (uu < 0) break;
        const s = uu * uu * (3 - 2 * uu), p = e.at(s);
        pk.push({ cls: 'is-' + cls + (g ? ' is-ghost' + g : ''), x: this._n(p[0] / 10), y: this._n(p[1] / M.g.h * 100) });
      }
    };
    const stream = (id, a, b, tau, period, cls, off) => {
      let L = a + (off || 0); const last = Math.max(L, b - tau * 0.5); let n = 0;
      while (L <= last && n < 60) { push(id, L, tau, cls); L += period; n++; }
    };
    M.tasks.forEach((T) => {
      const P = S.plan[T.i], m = T.files.length;
      let cur = { phase: 'queued', frac: 0, q: 0, j: 0, n: 1, s: P.atts[0].s, e: P.atts[0].e, att: 0 };
      T.files.forEach((fi) => { fileSt[fi] = { state: 'queued', pct: 0, added: 0, removed: 0 }; });
      P.atts.forEach((A, ai) => {
        const d = A.e - A.s, tB = A.s + d * TH, tC = A.s + d * WK, am = 'am:' + T.lane + ':' + T.model;
        stream(am, A.s, tB, 900, 520, 'think', 40);
        T.files.forEach((fi, j) => {
          stream('mf:' + fi, tB + (tC - tB) * j / m, tB + (tC - tB) * (j + 1) / m, 900, 560, 'work', 0);
          stream('fg:' + fi, tC, A.e, 850, 640, 'gate', j * 150);
        });
        if (t < A.s) return;
        const full = (fi, state) => { const f = M.files[fi]; fileSt[fi] = { state: state, pct: 100, added: f.added, removed: f.removed }; };
        if (t < A.e) {
          cur = { phase: 'think', frac: (t - A.s) / d, q: 0, j: 0, n: A.n, s: A.s, e: A.e, att: ai };
          if (t < tB) {
            cur.q = (t - A.s) / (tB - A.s); act.think.push(am);
            if (ai) T.files.forEach((fi) => full(fi, 'fail'));
          } else if (t < tC) {
            const q = (t - tB) / (tC - tB), j = Math.min(m - 1, Math.floor(q * m)), local = q * m - j;
            cur.phase = 'work'; cur.q = q; cur.j = j;
            T.files.forEach((fi, idx) => {
              const f = M.files[fi];
              if (idx < j) full(fi, 'written');
              else if (idx === j) { const g = ai ? 1 : this._ease(local); fileSt[fi] = { state: 'editing', pct: Math.round(local * 100), added: Math.round(f.added * g), removed: Math.round(f.removed * g) }; act.work.push('mf:' + fi); }
              else if (ai) full(fi, 'fail');
            });
          } else {
            cur.phase = 'gate'; cur.q = (t - tC) / (A.e - tC);
            T.files.forEach((fi) => { full(fi, 'gating'); act.gate.push('fg:' + fi); });
          }
        } else {
          const more = ai < P.atts.length - 1;
          T.files.forEach((fi) => full(fi, A.ok ? 'pass' : 'fail'));
          cur = { phase: A.ok ? 'passed' : (more ? 'loop' : 'failed'), frac: 1, q: 1, j: m - 1, n: A.n, s: A.s, e: A.e, att: ai };
          if (!A.ok && more) { push('loop:' + T.lane, A.e, S.LOOP, 'fail'); if (t < A.e + S.LOOP) act.fail.push('loop:' + T.lane); }
        }
      });
      if (t >= P.gateEnd) {
        if (P.fate === 'ship') { push('gs', P.gateEnd, S.SHIP, 'done'); if (t < P.shippedAt) act.done.push('gs'); cur.phase = t >= P.shippedAt ? 'shipped' : 'passed'; }
        else if (P.fate === 'approve') {
          push('gh', P.gateEnd, S.HUM, 'human'); if (t < P.humanAt) act.human.push('gh');
          push('hs', P.apEnd, S.HS, 'done'); if (t >= P.apEnd && t < P.shippedAt) act.done.push('hs');
          cur.phase = t >= P.shippedAt ? 'shipped' : (t >= P.apEnd ? 'passed' : 'human');
        } else if (P.fate === 'escalate') {
          push('gh', P.gateEnd, S.HUM, 'human'); if (t < P.humanAt) act.human.push('gh');
          cur.phase = decided['esc:' + T.id] ? 'failed' : 'human';
        } else cur.phase = 'failed';
      }
      taskSt[T.i] = cur;
    });

    /* 5b · human queue */
    const dec = [];
    M.human.forEach((q) => { dec.push({ key: q.id, title: q.title, sub: 'from the backlog, waiting since the start', can: true, open: !decided[q.id] }); });
    M.tasks.forEach((T) => {
      const P = S.plan[T.i];
      if (P.fate === 'escalate' && t >= P.humanAt) dec.push({ key: 'esc:' + T.id, title: 'Fix or drop ' + T.id, sub: 'failed the gate' + (P.atts.length > 1 ? ' ' + P.atts.length + ' times' : '') + ', waiting ' + this._sec(t - P.humanAt), can: true, open: !decided['esc:' + T.id] });
      if (P.fate === 'approve' && t >= P.humanAt) { const okd = t >= P.apEnd; dec.push({ key: 'ap:' + T.id, title: okd ? T.id + ' shipped' : 'Ship ' + T.id + '?', sub: okd ? 'you shipped it at ' + this._clock(P.apEnd) : 'passed every check, waiting for your OK', can: true, open: !okd, ship: true, task: T.id }); }
    });
    const waiting = dec.filter((d) => d.open).length;

    /* 5c · counters */
    let doneN = 0, passN = 0, failN = 0, shipN = 0, shipAdd = 0, shipRem = 0, gPass = 0, gFail = 0, inGate = 0;
    M.tasks.forEach((T) => {
      const P = S.plan[T.i], ph = taskSt[T.i].phase;
      if (t >= P.gateEnd) { doneN++; if (P.ok) passN++; else if (ph === 'failed') failN++; }
      if (ph === 'shipped') { shipN++; T.files.forEach((fi) => { shipAdd += M.files[fi].added; shipRem += M.files[fi].removed; }); }
      if (ph === 'gate') inGate++;
      P.atts.forEach((A) => { if (t >= A.e) { if (A.ok) gPass++; else gFail++; } });
    });

    /* 5d · agents (rail cards + graph nodes share this) */
    const sel = st.sel;
    const isSel = (kind, id) => !!sel && sel.kind === kind && sel.id === id;
    const agentView = M.agents.map((a) => {
      const cfg = this._cfg(M, a.lane), L = S.lanes[a.lane];
      let T = null, ts = null, idx = -1;
      a.tasks.forEach((ti, n) => { if (t >= S.plan[ti].atts[0].s) { T = M.tasks[ti]; ts = taskSt[ti]; idx = n; } });
      let status = 'idle', prevLine = '', nowLine = 'waiting for a lane', pct = 0, time = a.tasks.length ? 'starts in ' + this._sec(L.start - t) : 'no task';
      const next = idx + 1 < a.tasks.length ? M.tasks[a.tasks[idx + 1]] : null;
      if (!a.tasks.length) { nowLine = 'no task on this lane'; }
      else if (!T) { T = M.tasks[a.tasks[0]]; ts = taskSt[T.i]; idx = 0; prevLine = 'worktree swarm/' + T.id; nowLine = 'spinning up'; }
      else {
        const P = S.plan[T.i], m = T.files.length;
        const checks = T.steps ? T.steps.map((s) => String(s.name)) : CHECKS;
        const bad = (T.steps || []).filter((s) => s && s.ok === false)[0];
        if (ts.phase === 'think') {
          status = 'think';
          const lines = [ts.n > 1 ? 'retry ' + (ts.n - 1) + ' with the gate log' : 'claimed ' + T.id, 'calling ' + T.model, T.model + ' is drafting the diff'];
          const i = Math.min(2, Math.floor(ts.q * 3)); nowLine = lines[i]; prevLine = i ? lines[i - 1] : 'worktree swarm/' + T.id;
        } else if (ts.phase === 'work') {
          status = 'work';
          const f = M.files[T.files[ts.j]], fs = fileSt[f.i];
          nowLine = 'editing ' + f.base + '  +' + fs.added + ' −' + fs.removed;
          prevLine = ts.j ? 'wrote ' + M.files[T.files[ts.j - 1]].base : T.model + ' returned the diff';
        } else if (ts.phase === 'gate') {
          status = 'gate';
          const i = Math.min(checks.length - 1, Math.floor(ts.q * checks.length));
          nowLine = 'gate: ' + checks[i]; prevLine = i ? 'passed ' + checks[i - 1] : 'wrote ' + this._plural(m, 'file', 'files');
        } else if (ts.phase === 'loop') {
          status = 'fail'; prevLine = 'gate failed' + (bad ? ': ' + bad.name : ''); nowLine = 'looping back with the log';
        } else if (ts.phase === 'human') {
          status = 'human'; prevLine = P.ok ? 'gate passed' : 'gate failed' + (bad ? ': ' + bad.name : ''); nowLine = P.ok ? 'waiting for your approval' : 'escalated to a human';
        } else if (ts.phase === 'failed') {
          status = 'fail'; prevLine = 'gate failed' + (bad ? ': ' + bad.name : ''); nowLine = bad && bad.note ? bad.note : 'needs a fix';
        } else {
          status = 'done'; prevLine = 'gate passed'; nowLine = next ? 'claiming ' + next.id : (ts.phase === 'shipped' ? 'shipped ' + T.id : 'verified, shipping');
        }
        if (!next && (status === 'done' || status === 'human')) {            // lane finished: surface the worst outcome
          const phases = a.tasks.map((ti) => taskSt[ti].phase);
          if (phases.indexOf('human') >= 0) status = 'human'; else if (phases.indexOf('failed') >= 0) status = 'fail';
        }
        const running = status === 'think' || status === 'work' || status === 'gate';
        pct = running ? Math.round(ts.frac * 100) : 100;
        time = running ? this._sec(t - ts.s) + ' / ' + this._sec(ts.e - ts.s) : this._sec(Math.min(t, L.end) - L.start) + ' on lane';
      }
      const live = status === 'think' || status === 'work' || status === 'gate';
      const sug = this._suggestions(M, a.lane).filter((s) => t >= S.plan[s.task].atts[0].e);
      const acc = (st.accepted || {})[a.lane] || {};
      const pending = sug.filter((s) => !acc[s.id]).length;
      const version = cfg.version + sug.filter((s) => acc[s.id] === 'yes').length;
      const selected = isSel('agent', a.lane);
      return {
        lane: a.lane, name: a.name, glyph: a.glyph, model: T ? T.model : cfg.model, status: status, live: live, T: T, ts: ts, idx: idx, cfg: cfg, sug: sug, pending: pending, version: version,
        cls: 'is-' + status + (live ? ' is-live' : '') + (selected ? ' is-selected' : ''),
        selected: selected, select: this._pick('agent', a.lane),
        ver: 'v' + version,
        meta: (T ? T.model : cfg.model) + ' · ' + (cfg.skills.length ? cfg.skills[0] + (cfg.skills.length > 1 ? ' +' + (cfg.skills.length - 1) : '') : 'no skill'),
        pillCls: 'is-' + status + (live ? ' is-live' : ''), pill: PILL[status], dotCls: 'is-' + status + (live ? ' is-live' : ''),
        taskId: T ? T.id : 'idle', taskTitle: T && T.title ? T.title : (T ? 'swarm/' + T.id : 'nothing queued'),
        prev: prevLine, now: nowLine, nowCls: status === 'fail' ? 'is-fail' : '', caretCls: live ? 'is-on' : '',
        barCls: 'is-' + status, pct: String(pct),
        of: a.tasks.length ? 'task ' + (idx + 1) + ' of ' + a.tasks.length + (ts && ts.n > 1 ? ' · try ' + ts.n : '') : 'idle', time: time,
        hasHint: pending > 0, hint: this._plural(pending, 'suggestion', 'suggestions') + ' from the gate',
        delay: (a.lane * 70) + 'ms'
      };
    });

    /* 5d2 · rail interactions: task chips, drop targets (drag, or click to pick up and click to drop) */
    const held = st.held, B = M.B;
    const TASKDOT = { queued: 'idle', think: 'think', work: 'work', gate: 'gate', loop: 'fail', passed: 'done', shipped: 'done', human: 'human', failed: 'fail' };
    const heldTask = held && held.type === 'task' ? M.tasks.filter((T) => T.id === held.id)[0] : null;
    agentView.forEach((a) => {
      const A = M.agents[a.lane], drop = this._dropOnAgent(a.lane), pick = a.select;
      const target = !!((heldTask && heldTask.lane !== a.lane) || (held && held.type === 'skill' && a.cfg.skills.indexOf(held.id) < 0));
      a.cls += target ? ' is-target' : '';
      a.drop = drop;
      a.select = this._on('agentclick:' + a.lane, () => { const h = this.state.held; if (h && (h.type === 'task' || h.type === 'skill')) drop(); else pick(); });
      a.aria = a.name + ', ' + a.pill.toLowerCase() + ', ' + a.now;
      a.chips = A.tasks.map((ti) => {
        const T = M.tasks[ti], ph = taskSt[ti].phase, live = ph === 'think' || ph === 'work' || ph === 'gate', on = !!held && held.type === 'task' && held.id === T.id;
        return { id: T.id, dot: 'is-' + TASKDOT[ph] + (live ? ' is-live' : ''), cls: on ? 'is-held' : '', held: on, pick: this._hold('task', T.id), dragStart: this._dragStart('task', T.id), aria: 'Task ' + T.id + '. Drag it to another agent, or press to pick it up.' };
      });
      a.noTasks = !A.tasks.length; a.emptyText = target ? 'drop it here' : 'no task yet, drag one here';
    });

    /* 5e · graph nodes */
    const g = M.g, px = (v) => this._n(v / 10), py = (v) => this._n(v / g.h * 100);
    const tip = (y, kind) => (y < 330 ? 'is-below ' : '') + (kind === 'agent' ? 'is-start' : (kind === 'file' || kind === 'model' ? '' : 'is-end'));
    const nodes = [];
    const blank = { isFile: false, notFile: true, isNew: false, sub: '', added: '0', removed: '0', who: IC.ring, hasBadge: false, badge: '', hasBar: false, pct: '0', icCls: '' };
    agentView.forEach((a) => {
      const A = M.agents[a.lane];
      nodes.push(Object.assign({}, blank, {
        key: 'agent:' + a.lane, cls: 'g-agent is-' + a.status + (a.live ? ' is-live' : '') + (a.status === 'idle' ? ' is-dim' : ''),
        x: px(g.AX), y: py(A.y), select: a.select, selected: a.selected, aria: a.name + ', ' + a.pill.toLowerCase() + ', ' + a.taskId,
        icon: a.glyph, icCls: 'is-solid', title: a.name, sub: a.taskId, dot: a.dotCls, hasBar: true, pct: a.pct,
        tipCls: tip(A.y, 'agent'), kindLabel: 'Agent · lane ' + a.lane, tipTitle: a.name, pillCls: a.pillCls, pill: a.pill,
        facts: [{ k: 'model', v: a.model }, { k: 'task', v: a.taskId }, { k: 'step', v: a.now }, { k: 'time', v: a.time }]
      }));
    });
    let callsStarted = 0;
    M.models.forEach((m) => {
      let flying = 0, answered = 0, total = 0, started = 0; const who = [];
      m.tasks.forEach((ti) => {
        const T = M.tasks[ti], P = S.plan[ti];
        P.atts.forEach((A) => { total++; const tB = A.s + (A.e - A.s) * TH; if (t >= A.s) started++; if (t >= tB) answered++; else if (t >= A.s) { flying++; who.push(M.agents[T.lane].name); } });
      });
      callsStarted += started;
      const status = flying ? 'think' : 'idle', selected = isSel('model', m.id);
      nodes.push(Object.assign({}, blank, {
        key: 'model:' + m.id, cls: 'g-model is-' + status + (flying ? ' is-live' : '') + (started ? '' : ' is-dim') + (started % 2 ? ' is-bump-a' : ' is-bump-b'),
        x: px(g.MX), y: py(m.y), select: this._pick('model', m.id), selected: selected, aria: m.id + ', ' + (flying ? flying + ' calls in flight' : 'idle'),
        icon: IC.model, title: m.id, sub: flying ? flying + ' live' : answered + '/' + total + ' done', dot: 'is-' + status + (flying ? ' is-live' : ''),
        tipCls: tip(m.y, 'model'), kindLabel: 'LLM', tipTitle: m.id, pillCls: 'is-' + status + (flying ? ' is-live' : ''), pill: flying ? 'THINKING' : 'IDLE',
        facts: [{ k: 'in flight', v: flying ? who.join(', ') : 'none' }, { k: 'answered', v: answered + ' of ' + total + ' calls' }, { k: 'agents', v: m.lanes.map((l) => M.agents[l].name).join(', ') }],
        _m: { flying: flying, answered: answered, total: total, who: who }
      }));
    });
    const FILE = {
      queued: { st: 'idle', pill: 'QUEUED', word: 'queued', mark: IC.ring }, editing: { st: 'work', pill: 'WORK', word: 'editing', mark: IC.pencil },
      written: { st: 'work', pill: 'WRITTEN', word: 'written', mark: IC.pencil }, gating: { st: 'gate', pill: 'GATING', word: 'in gate', mark: IC.gate },
      pass: { st: 'done', pill: 'DONE', word: 'pass', mark: IC.check }, fail: { st: 'fail', pill: 'FAILED', word: 'fail', mark: IC.cross }
    };
    const fileRow = (f) => {
      const fs = fileSt[f.i], F = FILE[fs.state], A = M.agents[f.lane], live = fs.state === 'editing' || fs.state === 'gating';
      return { f: f, fs: fs, F: F, live: live, cls: 'is-' + F.st + (live ? ' is-live' : ''), select: this._pick('file', f.i), mark: F.mark, base: f.base, glyph: A.glyph, by: A.name + ' · ' + (f.dir || './'), added: String(fs.added), removed: String(fs.removed), state: F.word, isNew: f.isNew };
    };
    M.order.forEach((f) => {
      const r = fileRow(f), T = M.tasks[f.task], A = M.agents[f.lane];
      nodes.push(Object.assign({}, blank, {
        key: 'file:' + f.i, cls: 'g-file is-' + r.F.st + (r.live ? ' is-live' : '') + (r.fs.state === 'queued' ? ' is-dim' : ''),
        x: px(g.FX), y: py(f.y), select: r.select, selected: isSel('file', f.i), aria: f.path + ', ' + r.F.word + ', plus ' + r.fs.added + ' minus ' + r.fs.removed + ', ' + A.name,
        icon: r.mark, title: f.base, isFile: true, notFile: false, isNew: f.isNew, added: r.added, removed: r.removed, who: A.glyph, dot: 'is-' + r.F.st + (r.live ? ' is-live' : ''),
        hasBar: r.fs.state === 'editing', pct: String(r.fs.pct),
        tipCls: tip(f.y, 'file'), kindLabel: 'File', tipTitle: f.base, pillCls: 'is-' + r.F.st + (r.live ? ' is-live' : ''), pill: r.F.pill,
        facts: [{ k: 'path', v: f.path }, { k: 'editor', v: A.name + ' via ' + T.model }, { k: 'diff', v: '+' + r.fs.added + ' −' + r.fs.removed }, { k: 'gate', v: r.fs.state === 'pass' ? 'pass' : (r.fs.state === 'fail' ? 'fail' : 'not yet') }]
      }));
    });
    const gateSt = inGate ? 'gate' : (doneN === M.tasks.length && M.tasks.length ? 'done' : 'idle');
    nodes.push(Object.assign({}, blank, {
      key: 'gate', cls: 'g-gate is-' + gateSt + (inGate ? ' is-live' : ''), x: px(g.GX), y: py(g.gy), select: this._pick('gate', 0), selected: isSel('gate', 0),
      aria: 'Verify gate, ' + inGate + ' in gate, ' + gPass + ' passed, ' + gFail + ' failed', icon: IC.gate, title: 'Gate', sub: gPass + ' pass', dot: 'is-' + gateSt,
      hasBadge: gFail > 0, badge: String(gFail), tipCls: tip(g.gy, 'gate'), kindLabel: 'Verify gate', tipTitle: 'Headless browser', pillCls: 'is-' + gateSt + (inGate ? ' is-live' : ''), pill: inGate ? 'GATING' : (gateSt === 'done' ? 'DONE' : 'IDLE'),
      facts: [{ k: 'in gate', v: String(inGate) }, { k: 'passed', v: String(gPass) }, { k: 'failed', v: String(gFail) }]
    }));
    const shipping = act.done.length > 0;
    nodes.push(Object.assign({}, blank, {
      key: 'ship', cls: 'g-ship is-' + (shipN || shipping ? 'done' : 'idle') + (shipping ? ' is-live' : '') + (shipN % 2 ? ' is-bump-a' : ' is-bump-b'), x: px(g.SX), y: py(g.sy), select: this._pick('ship', 0), selected: isSel('ship', 0),
      aria: 'Ship, ' + shipN + ' of ' + M.tasks.length + ' shipped', icon: IC.ship, title: 'Ship', sub: shipN + ' of ' + M.tasks.length, dot: 'is-done',
      tipCls: tip(g.sy, 'ship'), kindLabel: 'Ship', tipTitle: 'Merge the branch', pillCls: shipN ? 'is-done' : 'is-idle', pill: shipN ? 'DONE' : 'IDLE',
      facts: [{ k: 'shipped', v: shipN + ' of ' + M.tasks.length + ' tasks' }, { k: 'lines', v: '+' + shipAdd + ' −' + shipRem }]
    }));
    nodes.push(Object.assign({}, blank, {
      key: 'human', cls: 'g-human is-' + (waiting ? 'human is-live' : 'idle'), x: px(g.SX), y: py(g.hy), select: this._pick('human', 0), selected: isSel('human', 0),
      aria: 'Human, ' + waiting + ' waiting', icon: IC.human, title: 'Human', sub: waiting ? waiting + ' waiting' : 'all clear', dot: waiting ? 'is-human is-live' : 'is-idle',
      hasBadge: waiting > 0, badge: String(waiting), tipCls: tip(g.hy, 'human'), kindLabel: 'Human in the loop', tipTitle: 'Decisions for you', pillCls: waiting ? 'is-human is-live' : 'is-idle', pill: waiting ? 'HUMAN' : 'CLEAR',
      facts: [{ k: 'waiting', v: String(waiting) }, { k: 'next', v: waiting ? dec.filter((d) => d.open)[0].title : 'nothing' }]
    }));

    /* 5f · edges: idle, live (by phase) and the selected node's trace */
    const join = (ids) => { const out = []; ids.forEach((id) => { if (M.E[id]) out.push(M.E[id].d); }); return out.length ? out.join(' ') : 'M0 0'; };
    const trace = [];
    if (sel) {
      const filesOf = (pred) => { M.files.forEach((f) => { if (pred(f)) { trace.push('mf:' + f.i); trace.push('fg:' + f.i); } }); };
      if (sel.kind === 'agent' && M.agents[sel.id]) { M.agents[sel.id].models.forEach((id) => trace.push('am:' + sel.id + ':' + id)); filesOf((f) => f.lane === sel.id); }
      else if (sel.kind === 'model' && M.modelBy[sel.id]) { M.modelBy[sel.id].lanes.forEach((l) => trace.push('am:' + l + ':' + sel.id)); filesOf((f) => M.tasks[f.task].model === sel.id); }
      else if (sel.kind === 'file' && M.files[sel.id]) { const f = M.files[sel.id]; trace.push('am:' + f.lane + ':' + M.tasks[f.task].model); filesOf((x) => x.i === f.i); }
      else if (sel.kind === 'gate') { M.files.forEach((f) => trace.push('fg:' + f.i)); trace.push('gs'); trace.push('gh'); }
      else if (sel.kind === 'ship') { trace.push('gs'); trace.push('hs'); }
      else if (sel.kind === 'human') { trace.push('gh'); trace.push('hs'); }
    }
    const procName = this._procName(proc);
    const graph = {
      h: String(g.h), minH: String(Math.max(440, M.order.length * 38 + 140)), viewBox: '0 0 1000 ' + g.h, nodes: nodes, packets: pk,
      cols: [{ x: px(g.AX), n: '01', label: 'Agents' }, { x: px(g.MX), n: '02', label: 'LLM' }, { x: px(g.FX), n: '03', label: 'Files' }, { x: px(g.GX), n: '04', label: 'Gate' }, { x: px(g.SX), n: '05', label: 'Ship' }],
      eIdle: g.idle || 'M0 0', eBranch: g.branch + (st.retries > 0 ? ' ' + M.E['loop:' + g.top].d : ''), eSel: join(trace),
      eThink: join(act.think), eWork: join(act.work), eGate: join(act.gate), eDone: join(act.done), eFail: join(act.fail), eHuman: join(act.human),
      loopOn: st.retries > 0, loopX: px((g.AX + g.GX) / 2), loopY: py(g.rail), loopText: 'retry loop · up to ' + this._plural(st.retries, 'retry', 'retries'),
      caption: 'agent → LLM → file → gate → ship' + (st.retries ? ' · a failed gate loops back to its agent' : '') + (st.human === 'ship' ? ' · every ship waits for a person' : (st.human === 'fail' ? ' · failures go to a person' : ' · backlog decisions branch to a person'))
    };

    /* 5g · run header */
    const stats = [
      { cls: '', num: String(doneN), of: '/' + M.tasks.length, label: 'Tasks', dot: 'is-work' },
      { cls: '', num: String(passN), of: '', label: 'Passed', dot: 'is-done' },
      { cls: failN ? 'is-alert' : '', num: String(failN), of: '', label: 'Failed', dot: 'is-fail' },
      { cls: '', num: String(waiting), of: '', label: 'Human', dot: 'is-human' },
      { cls: 'is-clock', num: this._clock(Math.min(t, S.elapsed)), of: '', label: 'Elapsed', dot: 'is-idle' }
    ];
    const segs = [], lanesN = M.agents.length, pitch = Math.max(3, Math.min(7, Math.floor(36 / Math.max(1, lanesN)))), top0 = Math.round((40 - pitch * lanesN) / 2) + 1;
    const pc = (v) => this._n(v / S.end * 100);
    M.tasks.forEach((T) => {
      S.plan[T.i].atts.forEach((A) => {
        const d = A.e - A.s, y = String(top0 + T.lane * pitch), hh = String(pitch - 2);
        segs.push({ cls: 'is-think', l: pc(A.s), w: pc(d * TH), y: y, h: hh });
        segs.push({ cls: 'is-work', l: pc(A.s + d * TH), w: pc(d * (WK - TH)), y: y, h: hh });
        segs.push({ cls: A.ok ? 'is-gate' : 'is-fail', l: pc(A.s + d * WK), w: pc(d * (1 - WK)), y: y, h: hh });
      });
    });
    const playing = st.playing && !this._still;
    const atEnd = t >= S.elapsed;

    /* 5h · process editor + comparison */
    const PRESETS = [
      { id: 'straight', name: 'Straight through', recipe: 'agent → LLM → file → gate → ship', retries: 0, human: 'off' },
      { id: 'loop', name: 'Self-healing loop', recipe: 'a failed gate loops back to the agent, once', retries: 1, human: 'off' },
      { id: 'human', name: 'Human in the loop', recipe: 'a person approves every ship', retries: 0, human: 'ship' },
      { id: 'both', name: 'Loop, then ask', recipe: 'retry once, then a person decides', retries: 1, human: 'fail' }
    ];
    const rows = PRESETS.map((p) => {
      const R = this._sched(M, p), on = p.retries === st.retries && p.human === st.human;
      return { p: p, R: R, on: on };
    });
    const goal = st.goal;
    const better = (a, b) => {
      const A = a.R, B2 = b.R;
      const keys = goal === 'speed' ? [A.elapsed - B2.elapsed, B2.shipped - A.shipped, A.touches - B2.touches]
        : (goal === 'calm' ? [A.touches - B2.touches, B2.shipped - A.shipped, A.elapsed - B2.elapsed] : [B2.shipped - A.shipped, A.touches - B2.touches, A.elapsed - B2.elapsed]);
      for (let i = 0; i < keys.length; i++) { if (keys[i] < 0) return true; if (keys[i] > 0) return false; }
      return false;
    };
    let best = rows[0]; rows.forEach((r) => { if (better(r, best)) best = r; });
    const cmp = {};
    rows.forEach((r, i) => {
      cmp['r' + i] = {
        name: r.p.name, recipe: r.p.recipe, shipped: String(r.R.shipped), total: '/' + r.R.total, failed: String(r.R.failed), human: String(r.R.touches), elapsed: this._sec(r.R.elapsed),
        best: r === best, on: r.on, use: this._on('preset:' + r.p.id, () => this._setProc({ retries: r.p.retries, human: r.p.human })), useLabel: r.on ? 'In use' : 'Use'
      };
    });
    const GOALS = [{ id: 'ship', label: 'Ship rate', word: 'ship rate' }, { id: 'speed', label: 'Speed', word: 'speed' }, { id: 'calm', label: 'Fewest interruptions', word: 'the fewest interruptions' }];
    const hasFail = M.tasks.some((T) => !T.ok);
    const anyImproved = M.agents.some((a) => this._improved(M, a.lane));
    const failLane = hasFail ? M.tasks.filter((T) => !T.ok)[0].lane : -1;
    cmp.verdict = 'For ' + GOALS.filter((x) => x.id === goal)[0].word + ', ' + best.p.name + ' fits this run best: ' + best.R.shipped + ' of ' + best.R.total + ' shipped, ' + this._plural(best.R.touches, 'human decision', 'human decisions') + ', ' + this._sec(best.R.elapsed) + '.';
    cmp.note = !hasFail ? 'Nothing failed in this run, so a retry loop has nothing to do.'
      : (anyImproved ? 'The retry now passes because ' + M.agents[failLane].name + ' accepted a suggestion from the gate.' : 'A retry only helps once the agent changes. Open ' + M.agents[failLane].name + ', then Improve, and accept a suggestion to see the loop pay off.');
    cmp.goals = GOALS.map((x) => ({ label: x.label, on: x.id === goal, pick: this._on('goal:' + x.id, () => this.setState({ goal: x.id })) }));
    const procView = {
      name: procName,
      presets: PRESETS.map((p) => ({ name: p.name, on: p.retries === st.retries && p.human === st.human, pick: this._on('preset:' + p.id, () => this._setProc({ retries: p.retries, human: p.human })) })),
      steps: [
        { cls: '', icon: M.agents.length ? M.agents[0].glyph : IC.ring, icCls: 'is-solid', name: 'Agent', note: this._plural(M.agents.length, 'lane', 'lanes') },
        { cls: '', icon: IC.model, icCls: '', name: 'LLM', note: this._plural(M.models.length, 'model', 'models') },
        { cls: '', icon: IC.file, icCls: '', name: 'File', note: this._plural(M.files.length, 'file', 'files') },
        { cls: st.retries ? 'is-loop' : '', icon: IC.gate, icCls: '', name: 'Gate', note: st.retries ? 'fail loops back ×' + st.retries : 'fail stops here' },
        { cls: st.human === 'off' ? 'is-off' : 'is-human', icon: IC.human, icCls: '', name: 'Human', note: st.human === 'ship' ? 'approves every ship' : (st.human === 'fail' ? 'decides failures' : 'backlog decisions only') },
        { cls: '', icon: IC.ship, icCls: '', name: 'Ship', note: 'merge the branch' }
      ],
      retry: [0, 1, 2].map((n) => ({ label: n ? this._plural(n, 'retry', 'retries') : 'Off', on: st.retries === n, pick: this._on('retry:' + n, () => this._setProc({ retries: n })) })),
      human: [{ id: 'off', label: 'Off' }, { id: 'fail', label: 'On failure' }, { id: 'ship', label: 'Every ship' }].map((o) => ({ label: o.label, on: st.human === o.id, pick: this._on('human:' + o.id, () => this._setProc({ human: o.id })) })),
      retryHint: st.retries ? 'A failed gate sends its log back to the same agent, up to ' + this._plural(st.retries, 'more time', 'more times') + '.' : 'Off: a failed gate ends the task.',
      humanHint: st.human === 'ship' ? 'Nothing merges without a click. One person reviews in turn, so the queue can back up.' : (st.human === 'fail' ? 'A task that still fails goes to a person instead of dead-ending.' : 'Off: only backlog decisions wait on a person.')
    };

    /* 5h2 · process builder: drag blocks onto the track (or click them) */
    const hb = (id) => !!held && ((held.type === 'block' && held.id === id) || (held.type === 'placed' && held.id === id));
    const BLOCKS = [
      { id: 'loop', name: 'Retry loop', note: 'a failed gate goes back to its agent', icon: IC.loop, on: st.retries > 0, st: 'fail' },
      { id: 'ask', name: 'Ask on failure', note: 'a person decides failed tasks', icon: IC.human, on: st.human === 'fail', st: 'human' },
      { id: 'approve', name: 'Approve every ship', note: 'nothing merges without a click', icon: IC.human, on: st.human === 'ship', st: 'human' }
    ];
    Object.assign(procView, {
      blocks: BLOCKS.map((b) => ({ name: b.name, note: b.note, icon: b.icon, on: b.on, cls: 'is-' + b.st + (b.on ? ' is-on' : '') + (hb(b.id) ? ' is-held' : ''), toggle: this._on('blk:' + b.id, () => { if ((b.id === 'loop' && this.state.retries > 0) || (b.id === 'ask' && this.state.human === 'fail') || (b.id === 'approve' && this.state.human === 'ship')) this._unplace(b.id); else this._place(b.id); }), dragStart: this._dragStart('block', b.id) })),
      drop: this.dropProc, dropBack: this.dropPalette, trackCls: held && held.type === 'block' ? 'is-armed' : '',
      steps: procView.steps.filter((x) => x.name !== 'Human' && x.name !== 'Ship'),
      hasHuman: st.human !== 'off', noHuman: st.human === 'off', humanName: st.human === 'ship' ? 'Approve every ship' : 'Ask on failure', humanNote: st.human === 'ship' ? 'you click, then it merges' : 'failures wait for you',
      humanRemove: this._on('unplace:human', () => this._unplace('human')), humanDrag: this._dragStart('placed', 'human'),
      hasLoop: st.retries > 0, noLoop: !st.retries, loopCount: '\u00d7' + st.retries, loopNote: 'fail \u2192 back to agent, up to ' + this._plural(st.retries, 'retry', 'retries'),
      loopLess: this._on('loop:less', () => this._setProc({ retries: Math.max(1, this.state.retries - 1) })), loopMore: this._on('loop:more', () => this._setProc({ retries: Math.min(2, this.state.retries + 1) })),
      noLess: st.retries <= 1, noMore: st.retries >= 2, loopRemove: this._on('unplace:loop', () => this._unplace('loop')), loopDrag: this._dragStart('placed', 'loop'),
      slotCls: held && held.type === 'block' && held.id !== 'loop' ? 'is-armed' : '', loopSlotCls: held && held.type === 'block' && held.id === 'loop' ? 'is-armed' : ''
    });

    /* 5h3 · history: this run's events (on the shared clock) + commits read from the repo */
    const ev = [];
    const EV = { branch: IC.branch, file: IC.file, gate: IC.gate, human: IC.human, ship: IC.ship };
    const evPush = (at, kind, tone, text, pick, more) => { if (at <= t) ev.push(Object.assign({ at: at, time: this._clock(at), cls: 'is-' + tone, icon: EV[kind], text: text, pick: pick, hasDiff: false, added: '0', removed: '0', isNew: false, file: -1 }, more || {})); };
    M.tasks.forEach((T) => {
      const P = S.plan[T.i], A = M.agents[T.lane], m = T.files.length;
      const bad = (T.steps || []).filter((x) => x && x.ok === false)[0];
      P.atts.forEach((At, ai) => {
        const d = At.e - At.s, tB = At.s + d * TH, tC = At.s + d * WK;
        evPush(At.s, 'branch', 'think', ai ? A.name + ' retries ' + T.id + ' with the gate log' : A.name + ' opened worktree swarm/' + T.id, this._pick('agent', T.lane));
        T.files.forEach((fi, j) => { const f = M.files[fi], fresh = f.isNew && !ai; evPush(tB + (tC - tB) * (j + 1) / m, 'file', 'work', A.name + (fresh ? ' created ' : ' wrote ') + f.path, this._pick('file', fi), { hasDiff: true, added: String(f.added), removed: String(f.removed), isNew: fresh, file: fi }); });
        evPush(At.e, 'gate', At.ok ? 'done' : 'fail', At.ok ? 'Gate passed ' + T.id : 'Gate failed ' + T.id + (bad ? ', ' + bad.name : ''), this._pick('gate', 0), { task: T.i });
      });
      if (P.fate === 'approve') { evPush(P.humanAt, 'human', 'human', T.id + ' is waiting for your approval', this._pick('human', 0)); evPush(P.apEnd, 'human', 'done', 'Approved ' + T.id, this._pick('human', 0)); }
      if (P.fate === 'escalate') evPush(P.humanAt, 'human', 'human', T.id + ' escalated to a person', this._pick('human', 0));
      if (P.fate === 'ship' || P.fate === 'approve') evPush(P.shippedAt, 'ship', 'done', 'Merged swarm/' + T.id + ' into ' + M.repo.branch, this._pick('ship', 0), { task: T.i });
    });
    ev.sort((a, b) => b.at - a.at);
    if (ev.length) ev[0].cls += ev.length % 2 ? ' is-pop-a' : ' is-pop-b';
    const commits = M.commits.slice().reverse().map((c) => ({ sha: c.sha, when: c.when, by: c.author, message: c.message, count: this._plural(c.files.length, 'file', 'files'), files: c.files }));
    const hist = {
      events: ev, hasEvents: ev.length > 0, noEvents: !ev.length, count: this._plural(ev.length, 'event', 'events'),
      commits: commits, hasCommits: commits.length > 0, noCommits: !commits.length,
      repo: M.repo.name + ' \u00b7 ' + M.repo.branch + (M.repo.head ? ' @ ' + M.repo.head : '')
    };

    /* 5h4 · recorded run vs what-if, stage tabs, settings, rail extras */
    const edited = st.retries > 0 || st.human !== 'ship' || B.extra > 0 || Object.keys(st.moves || {}).length > 0 || anyImproved;
    const recShip = M.tasks.filter((T) => T.ok).length, dE = S.elapsed - M.recElapsed, dS = S.shipped - recShip, bits = [];
    if (dE < -50) bits.push(this._sec(-dE) + ' faster'); else if (dE > 50) bits.push(this._sec(dE) + ' slower');
    if (dS) bits.push((dS > 0 ? '+' : '') + dS + ' shipped');
    const delta = edited ? (bits.length ? bits.join(', ') + ' than recorded' : 'same outcome as recorded') : 'exactly as recorded';
    const VIEWS = [{ id: 'flow', label: 'Flow', hint: 'Hover a node, click to open it' }, { id: 'trace', label: 'Trace', hint: 'Everything one task did, in order' }, { id: 'process', label: 'Process', hint: 'Drag a block onto the track, or click it' }, { id: 'history', label: 'History', hint: hist.count + ' so far' }, { id: 'settings', label: 'Settings', hint: 'Applies to this session' }];
    let vi = 0; VIEWS.forEach((x, i) => { if (x.id === st.view) vi = i; });
    if (VIEWS[vi].id !== this._viewKey) { this._viewKey = VIEWS[vi].id; this._vflip = 1 - this._vflip; }
    const stage = {
      tabs: VIEWS.map((x, i) => ({ label: x.label, on: i === vi, pick: this._on('view:' + x.id, () => this.setState({ view: x.id })) })),
      inkW: this._n(100 / VIEWS.length), inkX: String(vi * 100), hint: VIEWS[vi].hint, animCls: this._vflip ? 'is-in-a' : 'is-in-b',
      showFlow: VIEWS[vi].id === 'flow', showTrace: VIEWS[vi].id === 'trace', showProcess: VIEWS[vi].id === 'process', showHistory: VIEWS[vi].id === 'history', showSettings: VIEWS[vi].id === 'settings'
    };

    /* 5h5 · trace: everything one task did, in order. Nothing is a black box. */
    let TT = null;
    if (st.trace != null) TT = M.tasks.filter((T) => T.id === st.trace)[0] || null;
    if (!TT && sel && sel.kind === 'agent' && agentView[sel.id]) TT = agentView[sel.id].T;
    if (!TT && sel && sel.kind === 'file' && M.files[sel.id]) TT = M.tasks[M.files[sel.id].task];
    if (!TT) { let latest = -1; M.tasks.forEach((T) => { const s0 = S.plan[T.i].atts[0].s; if (s0 <= t && s0 > latest) { latest = s0; TT = T; } }); }
    if (!TT) TT = M.tasks[0] || null;
    const tr = {
      has: !!TT, none: !TT, title: '', sub: '', steps: [], prompt: [], files: [], checks: [],
      tasks: M.tasks.map((T) => { const ph = taskSt[T.i].phase, live = ph === 'think' || ph === 'work' || ph === 'gate'; return { id: T.id, dot: 'is-' + TASKDOT[ph] + (live ? ' is-live' : ''), on: !!TT && TT.i === T.i, pick: this._on('trace:' + T.id, () => this.setState({ trace: T.id })) }; }),
      patch: { path: '', added: '0', removed: '0', isNew: false, lines: [], hasLines: false, note: '' }
    };
    if (TT) {
      const P = S.plan[TT.i], A = M.agents[TT.lane], av = agentView[TT.lane], cfg = av.cfg, ph = taskSt[TT.i].phase;
      let ai = 0; P.atts.forEach((x, i) => { if (t >= x.s) ai = i; });
      const At = P.atts[ai], d = At.e - At.s, tB = At.s + d * TH, tC = At.s + d * WK;
      const acc = (st.accepted || {})[TT.lane] || {}, learned = av.sug.filter((x) => acc[x.id] === 'yes');
      const tools = ['Read', 'Edit', 'Write', 'Bash', 'Network'].filter((n) => cfg.tools[n] || cfg.skills.some((id) => B.lib[id] && B.lib[id].tools.indexOf(n) >= 0));
      const doneWhen = ['0 console errors'];
      cfg.skills.forEach((id) => { (B.lib[id] ? B.lib[id].asserts : []).forEach((x) => doneWhen.push(x)); });
      learned.forEach((x) => { if (x.kind === 'assert') doneWhen.push(x.text); });
      cfg.asserts.forEach((x) => doneWhen.push(x.kind + ' ' + x.target));
      tr.prompt = [{ k: 'system', v: cfg.instructions }]
        .concat(learned.filter((x) => x.kind !== 'assert').map((x) => ({ k: 'learned', v: x.text })))
        .concat(cfg.skills.map((id) => ({ k: 'skill', v: id + (B.lib[id] && B.lib[id].preset ? ': ' + B.lib[id].preset : '') })))
        .concat([{ k: 'task', v: TT.id + (TT.title ? ': ' + TT.title : '') }, { k: 'may edit', v: cfg.globs.length ? cfg.globs.join(', ') : 'any file' }, { k: 'tools', v: tools.length ? tools.join(', ') : 'none' }, { k: 'done when', v: doneWhen.join(' \u00b7 ') }]);
      const bad = (TT.steps || []).filter((x) => x && x.ok === false)[0];
      const names = TT.steps ? TT.steps.map((x) => String(x.name)) : CHECKS;
      tr.checks = names.map((name, i) => {
        const reached = t >= tC + (At.e - tC) * (i + 1) / names.length, step = TT.steps ? TT.steps[i] : null;
        if (!reached) return { cls: 'is-wait', icon: IC.ring, text: name };
        if (At.ok) return { cls: 'is-ok', icon: IC.check, text: name + (step && step.ok !== false && step.note ? ', ' + step.note : '') };
        if (!step) return { cls: 'is-wait', icon: IC.ring, text: name + ', not reported in the run file' };
        return step.ok === false ? { cls: 'is-no', icon: IC.cross, text: name + (step.note ? ', ' + step.note : '') } : { cls: 'is-ok', icon: IC.check, text: name + (step.note ? ', ' + step.note : '') };
      });
      let sumA = 0, sumR = 0; TT.files.forEach((fi) => { sumA += M.files[fi].added; sumR += M.files[fi].removed; });
      const stp = (n, tone, title, a, b, detail, more) => Object.assign({ n: n, title: title, time: t >= a ? this._clock(a) : 'pending', cls: 'is-' + tone + (t >= b ? ' is-past' : (t >= a ? ' is-now' : ' is-next')), detail: detail, hasPrompt: false, hasFiles: false, hasChecks: false }, more || {});
      const via = A.via === 'vscode' ? 'through your VS Code sign-in' : (A.via === 'api' ? 'through ' + TT.cmd : (TT.cmd ? 'with ' + TT.cmd : 'through its CLI'));
      let oTitle = 'Outcome', oDetail = 'Not yet.', oTone = 'idle', oAt = At.e, oEnd = At.e;
      if (t >= At.e) {
        if (ph === 'shipped') { oTitle = 'Shipped'; oDetail = 'Merged swarm/' + TT.id + ' into ' + M.repo.branch + ' at ' + this._clock(P.shippedAt) + '.'; oTone = 'done'; }
        else if (ph === 'passed') { oTitle = 'Verified'; oDetail = 'Every check passed. On its way to ship.'; oTone = 'done'; oEnd = P.shippedAt || At.e; }
        else if (ph === 'human') { oTitle = 'Waiting on a person'; oDetail = P.ok ? 'It passed the gate and needs your approval before it merges.' : 'It failed, so it was escalated instead of dead-ending.'; oTone = 'human'; oEnd = Infinity; }
        else if (ph === 'loop' || (ai < P.atts.length - 1)) { oTitle = 'Looping back'; oDetail = 'The gate log goes back to ' + A.name + ' for another try.'; oTone = 'fail'; }
        else { oTitle = 'Failed'; oDetail = 'Nothing merges. Open ' + A.name + ', then Improve, to learn from this.'; oTone = 'fail'; }
      }
      tr.steps = [
        stp('01', 'idle', ai ? 'Retry ' + ai + ', with the gate log' : 'Claimed ' + TT.id, At.s, At.s, 'Worktree swarm/' + TT.id + ', branched from ' + M.repo.branch + (M.repo.head ? ' @ ' + M.repo.head : '') + '.'),
        stp('02', 'think', 'Prompt assembled', At.s, At.s, 'Exactly what ' + A.name + ' was told:', { hasPrompt: true }),
        stp('03', 'think', 'Called ' + TT.model, At.s, tB, t >= tB ? 'Answered in ' + this._sec(tB - At.s) + ', ' + via + '.' : (t >= At.s ? 'Waiting on the model, ' + via + '.' : 'Not yet.')),
        stp('04', 'work', 'Wrote ' + this._plural(TT.files.length, 'file', 'files'), tB, tC, t >= tC ? '+' + sumA + ' \u2212' + sumR + ' in total. Click a file to read its patch.' : (t >= tB ? 'Editing now.' : 'Not yet.'), { hasFiles: true }),
        stp('05', t >= At.e && !At.ok ? 'fail' : 'gate', 'Gate checked the result', tC, At.e, t >= At.e ? (At.ok ? 'Every check passed.' : 'Failed' + (bad ? ' on ' + bad.name + '.' : '.')) : (t >= tC ? 'Checking in a headless browser.' : 'Not yet.'), { hasChecks: true }),
        stp('06', oTone, oTitle, oAt, oEnd, oDetail)
      ];
      tr.title = TT.id + (TT.title ? ', ' + TT.title : '');
      tr.sub = A.name + ' \u00b7 ' + TT.model + (P.atts.length > 1 ? ' \u00b7 attempt ' + (ai + 1) + ' of ' + P.atts.length : '');
      const pf = sel && sel.kind === 'file' && M.files[sel.id] && M.files[sel.id].task === TT.i ? M.files[sel.id] : M.files[TT.files[0]];
      tr.files = TT.files.map((fi) => { const row = fileRow(M.files[fi]); return Object.assign({}, row, { cls: row.cls + (fi === pf.i ? ' is-on' : '') }); });
      const pst = fileSt[pf.i], lines = [];
      if (pst.state !== 'queued') pf.hunks.forEach((h) => {
        lines.push({ cls: 'is-at', sign: '', text: String((h && h.at) || '@@') });
        ((h && h.lines) || []).forEach((raw) => { const x = String(raw), c = x.charAt(0); lines.push({ cls: c === '+' ? 'is-add' : (c === '-' ? 'is-rem' : ''), sign: c === '+' ? '+' : (c === '-' ? '\u2212' : ''), text: x.slice(1) || ' ' }); });
      });
      tr.patch = { path: pf.path, added: String(pst.added), removed: String(pst.removed), isNew: pf.isNew, lines: lines, hasLines: lines.length > 0,
        note: pst.state === 'queued' ? 'Not written yet at ' + this._clock(t) + '. Scrub forward to see the patch.' : (pf.hunks.length ? (this._hosted() ? 'An excerpt of the patch.' : 'An excerpt of the patch. Inside VS Code the full diff opens in the diff viewer.') : 'This run file carries line counts for this file, not the patch. Add diff.files[].hunks to show it.'),
        canDiff: this._hosted() && !!M.custom && pst.state !== 'queued', openDiff: this._on('diff:' + pf.i, () => this._host('diff', { task: TT.id, branch: 'swarm/' + TT.id, file: pf.path })) };
    }
    const settings = {
      speeds: [0.5, 1, 2].map((x) => ({ label: x + '\u00d7', on: (st.speedMul || 1) === x, pick: this._on('speed:' + x, () => this.setState({ speedMul: x })) })),
      themes: [{ label: 'Dark', on: st.dark, pick: this._on('theme:dark', () => this.setState({ dark: true })) }, { label: 'Light', on: !st.dark, pick: this._on('theme:light', () => this.setState({ dark: false })) }],
      checks: [
        { id: 'sw-ck-console', name: '0 console errors', on: true, locked: true, toggle: this._on('noop', () => {}) },
        { id: 'sw-ck-requests', name: '0 failed requests', on: !!ck.requests, locked: false, toggle: this._on('ck:requests', () => this.setState({ checks: Object.assign({}, this.state.checks, { requests: !this.state.checks.requests }) })) },
        { id: 'sw-ck-asserts', name: 'task asserts', on: true, locked: true, toggle: this._on('noop', () => {}) },
        { id: 'sw-ck-themes', name: 'light + dark', on: !!ck.themes, locked: false, toggle: this._on('ck:themes', () => this.setState({ checks: Object.assign({}, this.state.checks, { themes: !this.state.checks.themes }) })) }
      ],
      vscode: !!st.vscode, vsLabel: st.vscode ? 'Signed in to VS Code' : 'Signed out of VS Code', toggleVs: this._on('vs', () => this.setState({ vscode: !this.state.vscode })),
      viaLine: (() => { let c = 0, v = 0, a = 0; M.agents.forEach((x) => { if (x.via === 'vscode') v++; else if (x.via === 'api') a++; else c++; }); return c + ' on a CLI \u00b7 ' + v + ' on VS Code \u00b7 ' + a + ' on a custom endpoint'; })(),
      lookLine: (this.props || {}).standalone ? 'Set the accent and starting theme in OPTIONS at the top of the script, or in the URL.' : 'The accent colour and starting theme are in the Tweaks panel.',
      dataLine: M.custom ? 'Reading your own run file.' : ((this.props || {}).standalone ? 'Reading the built-in sample run. Open the page with ?run=your-run.json, or call swarm.load(run), to replace it.' : 'Reading the built-in sample run. Paste a run JSON into the Run JSON tweak to replace it.'),
      whatIfLine: edited ? 'You changed the recorded run: ' + delta + '.' : 'Nothing changed yet. Add an agent, move a task or edit the process to try a what-if.'
    };
    const queued = M.agents.some((a) => a.tasks.length > 1);
    const rail = {
      dek: held ? (held.type === 'task' ? 'Holding ' + held.id + '. Drop it on an agent, or press Esc.' : (held.type === 'skill' ? 'Holding ' + held.id + '. Drop it on an agent to attach it.' : 'Drop the block on the process track.')) : 'Click an agent to open it. Drag tasks and skills onto agents.',
      addOff: B.lanes >= 8, addHint: B.lanes >= 8 ? 'eight lanes is the limit' : (queued ? 'it takes the next queued task' : 'it starts idle, drag a task onto it'),
      lib: B.libIds.map((id) => { const on = !!held && held.type === 'skill' && held.id === id; return { id: id, cls: on ? 'is-held' : '', held: on, pick: this._hold('skill', id), dragStart: this._dragStart('skill', id), aria: 'Skill ' + id + '. Drag it onto an agent, or press to pick it up.' }; })
    };

    /* 5h6 · simple mode: the same run in plain words, with one-click ship, undo and fix */
    const flow = st.stage, isRun = flow === 'run';
    const allFinal = M.tasks.length > 0 && M.tasks.every((T) => t >= S.plan[T.i].gateEnd);
    const WORD = { queued: 'Waiting its turn', think: 'Thinking', work: 'Writing code', gate: 'Checking it works', loop: 'Trying again', passed: 'Shipping', shipped: 'Shipped' };
    let readyN = 0, shippedN = 0, fixN = 0, pctSum = 0;
    const needs = [], doneRows = [];
    const srows = M.tasks.map((T) => {
      const P = S.plan[T.i], ts = taskSt[T.i], ph = ts.phase, A = M.agents[T.lane], lv = ph === 'think' || ph === 'work' || ph === 'gate';
      const ready = ph === 'human' && P.ok, dropped = !!decided['esc:' + T.id] && !P.ok && t >= P.gateEnd, failed = !ready && !dropped && (ph === 'human' || ph === 'failed');
      const bad = (T.steps || []).filter((x) => x && x.ok === false)[0];
      let add = 0, rem = 0; T.files.forEach((fi) => { add += M.files[fi].added; rem += M.files[fi].removed; });
      const details = this._on('details:' + T.id, () => this.setState({ mode: 'pro', view: 'trace', trace: T.id, sel: { kind: 'agent', id: T.lane }, tab: 'live' }));
      const tone = lv ? TASKDOT[ph] : (ready ? 'done' : (failed || ph === 'loop' ? 'fail' : (dropped || ph === 'queued' ? 'idle' : 'done')));
      const word = ready ? 'Ready to ship' : (dropped ? 'Dropped' : (failed ? 'Did not pass' : WORD[ph]));
      const cur = M.files[T.files[Math.min(T.files.length - 1, ts.j || 0)]];
      const line = ph === 'queued' ? A.name + ' will pick this up next.'
        : ph === 'think' ? A.name + ' is asking ' + T.model + ' how to do it.'
        : ph === 'work' ? A.name + ' is writing ' + cur.base + '.'
        : ph === 'gate' ? 'Checking it in a real browser, not asking an AI to grade it.'
        : ph === 'loop' ? 'It did not pass. ' + A.name + ' is trying again with what the check found.'
        : ready ? 'Passed every check. ' + this._plural(T.files.length, 'file', 'files') + ' changed.'
        : dropped ? 'You dropped this one. Nothing was merged.'
        : failed ? (bad && bad.note ? bad.note + '.' : 'The check found a problem.')
        : ph === 'shipped' ? 'Merged into ' + M.repo.branch + '.' : 'Passed. Shipping now.';
      const pct = lv ? Math.round(ts.frac * 100) : (ph === 'queued' ? 0 : 100);
      pctSum += pct;
      const byYou = P.fate === 'approve' && ph === 'shipped';
      const row = {
        id: T.id, title: T.title || T.id, who: A.name, glyph: A.glyph, cls: 'is-' + tone + (lv ? ' is-live' : '') + (failed ? ' is-failed' : ''), pillCls: 'is-' + tone + (lv ? ' is-live' : ''), word: word, line: line, pct: String(pct),
        hasDiff: ph !== 'queued' && ph !== 'think', added: String(add), removed: String(rem),
        hasPrimary: ready || failed, primaryLabel: ready ? 'Ship' : 'Fix it for me', primary: ready ? this._approve(T.id) : this._fix(T.lane, T.id),
        hasSecondary: true, secondaryLabel: byYou ? 'Undo' : (failed ? 'Drop it' : (ready ? 'What changed' : 'Details')), secondary: byYou ? this._unapprove(T.id) : (failed ? this._drop(T.id) : details)
      };
      if (ready) { readyN++; needs.push({ at: P.humanAt, cls: 'is-done', title: (T.title || T.id) + ' is ready', sub: 'It passed every check. +' + add + ' \u2212' + rem + ' in ' + this._plural(T.files.length, 'file', 'files') + '.', primaryLabel: 'Ship', primary: row.primary, hasSecondary: true, secondaryLabel: 'What changed', secondary: details }); }
      else if (failed) { fixN++; needs.push({ at: P.gateEnd, cls: 'is-fail', title: (T.title || T.id) + ' did not pass', sub: bad ? String(bad.name) + (bad.note ? ': ' + bad.note + '.' : '.') : 'The check found a problem.', primaryLabel: 'Fix it for me', primary: row.primary, hasSecondary: true, secondaryLabel: 'Drop it', secondary: row.secondary }); }
      else if (byYou) { shippedN++; doneRows.push({ title: T.title || T.id, sub: 'shipped at ' + this._clock(P.apEnd), undo: this._unapprove(T.id) }); }
      else if (ph === 'shipped') shippedN++;
      return row;
    });
    needs.sort((a, b) => a.at - b.at);
    M.human.forEach((q) => { if (!decided[q.id]) needs.push({ at: 0, cls: 'is-human', title: q.title, sub: 'A decision from your backlog. The swarm waits, it does not guess.', primaryLabel: 'Done', primary: this._on('decide:' + q.id, () => { const o = Object.assign({}, this.state.decided); o[q.id] = true; this.setState({ decided: o }); }), hasSecondary: false, secondaryLabel: '', secondary: this._on('noop', () => {}) }); });
    const liveNames = agentView.filter((a) => a.live).map((a) => a.name);
    const headline = !isRun ? '' : (allFinal
      ? (readyN || fixN ? 'The swarm is finished. ' + (readyN ? this._plural(readyN, 'result is', 'results are') + ' ready to ship' : '') + (readyN && fixN ? ', ' : '') + (fixN ? fixN + ' did not pass' : '') + '.' : 'All done. ' + shippedN + ' of ' + M.tasks.length + ' shipped.')
      : (liveNames.length ? (liveNames.length > 2 ? liveNames.slice(0, 2).join(', ') + ' and ' + (liveNames.length - 2) + ' more are' : liveNames.join(' and ') + (liveNames.length > 1 ? ' are' : ' is')) + ' working.' : 'Starting up.'));
    const stepNow = flow === 'prompt' ? 0 : (flow === 'plan' ? 1 : (allFinal ? 3 : 2));
    const promptText = this._promptText();
    const hostNote = String((this.props || {}).note || ''), planned = this._planned();
    const sv = {
      showPrompt: flow === 'prompt', showPlan: flow === 'plan', showRun: isRun,
      steps: ['Describe', 'Plan', 'Build', 'Ship'].map((label, i) => ({ n: String(i + 1), label: label, cls: i < stepNow ? 'is-past' : (i === stepNow ? 'is-now' : 'is-next') })),
      prompt: promptText, onPrompt: this.onPrompt, toPlan: this.toPlan, toPrompt: this.toPrompt, startRun: this.startRun, noPrompt: !promptText.trim() || !!st.asked,
      planLabel: st.asked ? 'Writing the plan' : 'Plan it', runLabel: st.waiting ? 'Waiting for the run' : 'Run the swarm', runOff: !!st.waiting,
      examples: M.custom ? [] : ['Make checkout accessible in light and dark', 'Cover the cart drawer with tests', 'Add house motion to the product pages'].map((x) => ({ text: x, pick: this._on('ex:' + x, () => this.setState({ prompt: x })) })),
      planSub: this._plural(M.tasks.length, 'task', 'tasks') + ' for ' + this._plural(M.agents.filter((a) => a.tasks.length).length, 'agent', 'agents') + '. Nothing runs until you say so.',
      planNote: hostNote ? hostNote : this._hosted() ? 'Each agent works in its own copy of your code. Nothing merges until it passes the check and you press Ship.' : 'This is the sample plan. In VS Code your own model writes the plan from your prompt. Each agent works in its own copy of your code.',
      plan: M.tasks.map((T) => { const A = M.agents[T.lane], c = this._cfg(M, T.lane), names = T.files.map((fi) => M.files[fi].base); return { title: T.title || T.id, id: T.id, who: A.name + ' \u00b7 ' + T.model + (c.skills.length ? ' \u00b7 ' + c.skills[0] : ''), glyph: A.glyph, files: names.slice(0, 2).join(', ') + (names.length > 2 ? ' +' + (names.length - 2) : ''), skill: c.skills.length ? c.skills[0] : 'no skill', delay: (T.i * 45) + 'ms' }; }),
      headline: headline, sub: isRun ? doneN + ' of ' + M.tasks.length + ' through the check \u00b7 ' + this._sec(Math.min(t, S.elapsed)) : '', pct: String(M.tasks.length ? Math.round(pctSum / M.tasks.length) : 0),
      rows: srows, needs: needs, hasNeeds: needs.length > 0, noNeeds: !needs.length, needsCount: String(needs.length),
      needsEmpty: allFinal ? 'All clear. Nothing is waiting on you.' : 'Nothing needs you yet. Results land here once they pass the check.',
      shipAllShow: readyN > 1, shipAllLabel: 'Ship all ' + readyN, shipAll: this.shipAll,
      done: doneRows, hasDone: doneRows.length > 0
    };
    const TOUR = [
      ['Say what you want', 'Describe the result in plain words. No tickets and no setup.'],
      ['Check the plan', 'The swarm splits it into small tasks, one agent each. Nothing runs until you press Run.'],
      ['Watch it build', 'Every result is checked in a real browser before it reaches you.'],
      ['Ship or undo', 'One click ships a result and one click takes it back. Switch to Pro to read every prompt and patch.']
    ];
    const tn = Math.max(0, Math.min(4, st.tour || 0));
    const tour = { on: tn > 0, n: 'Step ' + tn + ' of 4', title: tn ? TOUR[tn - 1][0] : '', text: tn ? TOUR[tn - 1][1] : '', nextLabel: tn >= 4 ? 'Got it' : 'Next', next: this.tourNext, skip: this.tourSkip, dots: TOUR.map((x, i) => ({ cls: i + 1 === tn ? 'is-on' : '' })) };
    const building = agentView.filter((a) => a.live).length;

    /* 5i · inspect panel (and the agent editor) */
    const ins = this._inspect(M, S, t, { agentView: agentView, nodes: nodes, fileRow: fileRow, CHECKS: CHECKS, ev: ev, taskSt: taskSt, fileSt: fileSt, dec: dec, waiting: waiting, doneN: doneN, passN: passN, failN: failN, shipN: shipN, shipAdd: shipAdd, shipRem: shipRem, gPass: gPass, gFail: gFail, inGate: inGate, procName: procName, PILL: PILL });

    const selKey = sel ? sel.kind + ':' + sel.id + ':' + st.tab : 'run';
    if (selKey !== this._selKey) { this._selKey = selKey; this._flip = 1 - this._flip; }

    return {
      themeClass: (st.dark ? 'is-dark' : 'is-light') + (this._still ? ' is-still' : ''), dark: st.dark,
      themeIcon: st.dark ? IC.sun : IC.moon, themeLabel: st.dark ? 'Light' : 'Dark',
      project: M.project, runState: this._still ? 'still frame, motion reduced' : (atEnd ? 'complete' : (playing ? 'live replay' : 'paused')),
      dek: this._plural(M.agents.length, 'agent', 'agents') + ', ' + this._plural(M.tasks.length, 'task', 'tasks') + ', one gate. ' + procName + '.',
      stats: stats, totals: this._plural(M.agents.length, 'lane', 'lanes') + ' · ' + this._plural(M.files.length, 'file', 'files'), totalAdd: String(M.added), totalRem: String(M.removed),
      dataLabel: M.custom ? 'your run file' : 'sample run',
      togglePlay: this.togglePlay, replay: this.replay, toggleLoop: this.toggleLoop, toggleTheme: this.toggleTheme, toggleRail: this.toggleRail, clearSel: this.clearSel, onScrub: this.onScrub, onKey: this.onKey,
      playIcon: playing ? IC.pause : IC.play, playLabel: playing ? 'Pause' : 'Play', loop: st.loop,
      score: { segs: segs, at: pc(t), val: String(Math.round(t / S.end * 1000)) }, clock: this._clock(Math.min(t, S.elapsed)), clockTotal: this._sec(S.elapsed), clockText: this._sec(t) + ' of ' + this._sec(S.elapsed),
      agents: agentView, agentCount: this._plural(M.agents.length, 'lane', 'lanes'), railCls: st.railOpen ? 'is-open' : '', railOpen: st.railOpen, railToggle: st.railOpen ? 'Hide agents' : 'Show agents',
      g: graph, ins: ins, proc: procView, cmp: cmp,
      stage: stage, hist: hist, settings: settings, rail: rail, tr: tr,
      sv: sv, tour: tour, tourReplay: this.tourReplay,
      showPro: st.mode === 'pro' && !planned, showSimple: st.mode !== 'pro' || planned, mainCls: st.mode === 'pro' && !planned ? 'is-pro' : 'is-simple', showTransport: isRun, noTransport: !isRun,
      modeTabs: [{ label: 'Simple', off: false, on: st.mode !== 'pro' || planned, pick: this._on('mode:simple', () => this.setState({ mode: 'simple' })) }, { label: 'Pro', off: planned, on: st.mode === 'pro' && !planned, pick: this._on('mode:pro', () => this.setState({ mode: 'pro' })) }], modeInkX: st.mode === 'pro' && !planned ? '100' : '0',
      frame: (this.props || {}).frame !== false, statusItem: (this._status = isRun ? 'swarm \u00b7 ' + building + ' building \u00b7 ' + waiting + (waiting === 1 ? ' needs you' : ' need you') : 'swarm \u00b7 ready'),
      idleLine: hostNote && flow === 'prompt' ? hostNote : (flow === 'prompt' ? 'Nothing is running. Describe what you want, then check the plan.' : 'The plan is ready. Nothing has run yet.'),
      mode: planned ? 'Plan' : (edited ? 'What-if' : (M.custom || !this._hosted() ? 'Recorded' : 'Sample')), modeCls: edited ? 'is-think' : 'is-idle', delta: delta, canReset: edited, resetWhatIf: this.resetWhatIf,
      repoLine: hist.repo, addAgent: this.addAgent, allowDrop: this.allowDrop, dragEnd: this.dragEnd
    };
  }

  _procName(p) {
    if (!p.retries && p.human === 'off') return 'Straight through';
    if (p.retries === 1 && p.human === 'off') return 'Self-healing loop';
    if (!p.retries && p.human === 'ship') return 'Human in the loop';
    if (p.retries === 1 && p.human === 'fail') return 'Loop, then ask';
    if (p.retries && p.human === 'ship') return 'Loop, then you ship';
    return 'Custom process';
  }

  _inspect(M, S, t, F) {
    const st = this.state, IC = this._icons(), sel = st.sel, PILL = F.PILL;
    const taskRow = (T) => {
      const ph = F.taskSt[T.i].phase, P = S.plan[T.i];
      const map = { queued: 'idle', think: 'think', work: 'work', gate: 'gate', loop: 'fail', passed: 'done', shipped: 'done', human: 'human', failed: 'fail' };
      const word = { queued: 'queued', think: 'thinking', work: 'editing', gate: 'in gate', loop: 'retrying', passed: 'verified', shipped: 'shipped', human: 'needs you', failed: 'failed' };
      const live = ph === 'think' || ph === 'work' || ph === 'gate';
      return { dot: 'is-' + map[ph] + (live ? ' is-live' : ''), id: T.id, note: (T.title ? T.title + ' · ' : '') + word[ph] + (P.atts.length > 1 ? ' · ' + P.atts.length + ' tries' : ''), ms: this._sec(T.ms) };
    };
    const noAgent = { name: '', model: '', instructions: '', onName: this._on('noop', () => {}), onInstr: this._on('noop', () => {}), vias: [], isCli: false, isApi: false, viaNote: '', isCustom: false, onModelName: this._on('noop', () => {}), cmd: '', onCmd: this._on('noop', () => {}), endpoint: '', onEndpoint: this._on('noop', () => {}), slash: '', slashOpen: false, slashList: [], slashNone: false, onSlash: this._on('noop', () => {}), onSlashKey: this._on('noop', () => {}), models: [], glyphs: [], skills: [], skillAdd: [], hasSkillAdd: false, tools: [], globs: [], asserts: [], kinds: [], canRemove: false, remove: this.removeAgent, globDraft: '', onGlobDraft: this.onGlobDraft, onGlobKey: this.onGlobKey, addGlob: this.addGlob, learned: [], hasLearned: false };
    const out = {
      animCls: this._flip ? 'is-in-a' : 'is-in-b',
      kind: 'Run', title: M.project, sub: 'nothing selected · click any node', icon: IC.run, icCls: '', canClose: false, version: '', hasVersion: false,
      pillCls: 'is-idle', pill: 'OVERVIEW', lead: 'Hover a node for a summary. Click one to open it here. Select an agent to edit and improve it.',
      hasBar: false, barCls: 'is-idle', pct: '0', facts: [], hasFacts: true,
      isAgent: false, tabs: [], showLive: true, showEdit: false, showImprove: false,
      hasTasks: false, tasks: [], hasFiles: false, files: [], hasChecks: false, checks: [], checksTitle: 'Gate log', hasDecisions: false, decisions: [],
      ed: noAgent, doing: '', hasSug: false, noSug: true, sug: [], sugEmpty: '', hasHistory: false, history: [],
      inkW: '33.33', inkX: '0', hasTrail: false, trail: []
    };
    const stillOk = sel && ((sel.kind === 'agent' && M.agents[sel.id]) || (sel.kind === 'model' && M.modelBy[sel.id]) || (sel.kind === 'file' && M.files[sel.id]) || sel.kind === 'gate' || sel.kind === 'ship' || sel.kind === 'human');
    if (!stillOk) {
      out.facts = [{ k: 'project', v: M.project }, { k: 'process', v: F.procName }, { k: 'lanes', v: String(M.agents.length) }, { k: 'tasks', v: F.doneN + ' of ' + M.tasks.length + ' through the gate' }, { k: 'files', v: M.files.length + ' touched, +' + M.added + ' −' + M.removed }, { k: 'elapsed', v: this._sec(Math.min(t, S.elapsed)) + ' of ' + this._sec(S.elapsed) }];
      out.hasTasks = M.tasks.length > 0; out.tasks = M.tasks.map(taskRow);
      return out;
    }
    out.canClose = true;

    if (sel.kind === 'agent') {
      const a = F.agentView[sel.id], A = M.agents[sel.id], cfg = a.cfg, lane = sel.id, B = M.B;
      const tab = st.tab === 'edit' || st.tab === 'improve' ? st.tab : 'live';
      out.kind = 'Agent · lane ' + lane; out.title = a.name; out.sub = a.model + ' · ' + (cfg.skills.length ? cfg.skills.join(' + ') : 'no skill'); out.icon = a.glyph; out.icCls = 'is-solid';
      out.version = 'v' + a.version; out.hasVersion = true;
      out.pillCls = a.pillCls; out.pill = a.pill; out.lead = a.now.charAt(0).toUpperCase() + a.now.slice(1) + '.';
      out.hasBar = true; out.barCls = a.barCls; out.pct = a.pct;
      out.isAgent = true; out.showLive = tab === 'live'; out.showEdit = tab === 'edit'; out.showImprove = tab === 'improve';
      out.inkX = tab === 'edit' ? '100' : (tab === 'improve' ? '200' : '0');
      out.tabs = [{ id: 'live', label: 'Live' }, { id: 'edit', label: 'Edit' }, { id: 'improve', label: 'Improve' }].map((x) => ({ label: x.label, on: tab === x.id, pick: this._on('tab:' + x.id, () => this.setState({ tab: x.id })), hasBadge: x.id === 'improve' && a.pending > 0, badge: String(a.pending) }));
      out.hasFacts = tab === 'live';
      const T = a.T;
      out.facts = [{ k: 'task', v: T ? T.id + (T.title ? ', ' + T.title : '') : 'none' }, { k: 'worktree', v: T ? 'swarm/' + T.id : 'none' }, { k: 'connector', v: (cfg.via === 'vscode' ? 'VS Code sign-in' : (cfg.via === 'api' ? 'custom endpoint' : 'CLI')) + (T && T.cmd && cfg.via !== 'vscode' ? ', ' + T.cmd : '') }, { k: 'timing', v: a.time }];
      out.hasTasks = tab === 'live' && A.tasks.length > 0; out.tasks = A.tasks.map((ti) => taskRow(M.tasks[ti]));
      const rows = M.order.filter((f) => f.lane === lane).map(F.fileRow);
      out.hasFiles = tab === 'live' && rows.length > 0; out.files = rows;

      /* editor — identity, instructions, skills + guardrails, definition of done */
      const patch = (key) => this._on('ed:' + lane + ':' + key, (e) => { const o = {}; o[key] = e && e.target ? String(e.target.value) : ''; this._edit(lane, o); });
      const PRESET = cfg.via === 'vscode' ? ['claude', 'gpt', 'gemini'] : ['claude', 'gpt', 'gemini', 'local'];
      const isCustom = PRESET.indexOf(cfg.model) < 0;
      const q = String(st.slash || ''), term = q.replace(/^\//, '').trim().toLowerCase();
      const slug = term.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      const attach = (id) => () => { const cur = this._cfg(this._model(), lane).skills, edits = Object.assign({}, this.state.edits); if (cur.indexOf(id) < 0) edits[lane] = Object.assign({}, edits[lane] || {}, { skills: cur.concat([id]) }); this.setState({ edits: edits, slash: '' }); };
      const create = (id) => () => { const cur = this._cfg(this._model(), lane).skills, edits = Object.assign({}, this.state.edits); edits[lane] = Object.assign({}, edits[lane] || {}, { skills: cur.concat([id]) }); this.setState({ customSkills: (this.state.customSkills || []).concat([{ id: id, preset: 'New skill. Say what it does, then add asserts for done.' }]), edits: edits, slash: '' }); };
      const opts = B.libIds.filter((id) => cfg.skills.indexOf(id) < 0 && (!term || id.toLowerCase().indexOf(term) >= 0)).map((id) => ({ id: '/' + id, preset: B.lib[id].preset, pick: attach(id) }));
      if (slug && !B.lib[slug]) opts.push({ id: '/' + slug, preset: 'Create this skill and attach it', pick: create(slug) });
      const acc = (st.accepted || {})[lane] || {};
      const learned = a.sug.filter((s) => acc[s.id] === 'yes');
      const fromSkills = []; cfg.skills.forEach((id) => { (B.lib[id] ? B.lib[id].asserts : []).forEach((x) => fromSkills.push({ text: x, tag: id })); });
      const asserts = [{ text: '0 console errors', tag: 'built-in', icon: IC.lock, cls: 'is-lock', can: false, edit: false, value: '', onText: this._on('noop', () => {}), remove: this._on('noop', () => {}) }]
        .concat(fromSkills.map((x) => ({ text: x.text, tag: x.tag, icon: IC.check, cls: '', can: false, edit: false, value: '', onText: this._on('noop', () => {}), remove: this._on('noop', () => {}) })))
        .concat(learned.filter((s) => s.kind === 'assert').map((s) => ({ text: s.text, tag: 'learned', icon: IC.check, cls: 'is-new', can: false, edit: false, value: '', onText: this._on('noop', () => {}), remove: this._on('noop', () => {}) })))
        .concat(cfg.asserts.map((x, i) => ({
          text: x.kind, tag: 'custom', icon: IC.check, cls: '', can: true, edit: true, value: x.target,
          onText: this._on('as:' + lane + ':' + i, (e) => { const list = this._cfg(M, lane).asserts.slice(); if (!list[i]) return; list[i] = { kind: list[i].kind, target: e && e.target ? String(e.target.value) : '' }; this._edit(lane, { asserts: list }); }),
          remove: this._on('asx:' + lane + ':' + i, () => { const list = this._cfg(M, lane).asserts.slice(); list.splice(i, 1); this._edit(lane, { asserts: list }); })
        })));
      const DEF = { count: '.card = 12', exists: '.motion-ready', textContains: 'h1 ~ "Checkout"', click: 'button[type=submit]' };
      out.ed = {
        name: cfg.name, onName: patch('name'), model: cfg.model, instructions: cfg.instructions, onInstr: patch('instructions'),
        vias: [{ id: 'vscode', label: 'VS Code' }, { id: 'cli', label: 'CLI' }, { id: 'api', label: 'Custom' }].map((x) => ({ label: x.label, on: cfg.via === x.id, pick: this._on('via:' + lane + ':' + x.id, () => this._edit(lane, { via: x.id })) })),
        isCli: cfg.via === 'cli', isApi: cfg.via === 'api',
        viaNote: cfg.via === 'vscode' ? (st.vscode ? 'Uses the models your VS Code sign-in provides. No key and no CLI.' : 'VS Code is signed out. Sign in under Settings, Connectors.') : (cfg.via === 'api' ? 'Your own endpoint, or a model on this machine. Keys stay in VS Code secret storage.' : 'Runs this command in the agent worktree. Any agent CLI works.'),
        models: PRESET.map((id) => ({ label: id, on: cfg.model === id, pick: this._on('md:' + lane + ':' + id, () => this._edit(lane, { model: id, cmd: null })) })).concat([{ label: 'other', on: isCustom, pick: this._on('md:' + lane + ':other', () => { if (!isCustom || PRESET.indexOf(this._cfg(M, lane).model) >= 0) this._edit(lane, { model: 'my-model', cmd: '' }); }) }]),
        isCustom: isCustom, onModelName: patch('model'), cmd: cfg.cmd, onCmd: patch('cmd'), endpoint: cfg.endpoint, onEndpoint: patch('endpoint'),
        slash: q, slashOpen: q.length > 0, slashList: opts, slashNone: q.length > 0 && !opts.length,
        onSlash: this._on('slash', (e) => this.setState({ slash: e && e.target ? String(e.target.value) : '' })),
        onSlashKey: (e) => { if (!e) return; if (e.key === 'Enter') { if (e.preventDefault) e.preventDefault(); if (opts.length) opts[0].pick(); } else if (e.key === 'Escape') { if (e.stopPropagation) e.stopPropagation(); this.setState({ slash: '' }); } },
        glyphs: IC.glyphs.slice(0, 6).map((d, i) => ({ d: d, on: cfg.glyph === i, label: 'Icon ' + (i + 1), pick: this._on('gl:' + lane + ':' + i, () => this._edit(lane, { glyph: i })) })),
        skills: cfg.skills.map((id) => ({ id: id, remove: this._on('skx:' + lane + ':' + id, () => this._edit(lane, { skills: this._cfg(M, lane).skills.filter((x) => x !== id) })), label: 'Remove ' + id })),
        skillAdd: B.libIds.filter((id) => cfg.skills.indexOf(id) < 0).map((id) => ({ id: id, preset: B.lib[id].preset, pick: this._on('ska:' + lane + ':' + id, () => { const cur = this._cfg(M, lane).skills; if (cur.indexOf(id) < 0) this._edit(lane, { skills: cur.concat([id]) }); }) })),
        hasSkillAdd: B.libIds.some((id) => cfg.skills.indexOf(id) < 0),
        tools: ['Read', 'Edit', 'Write', 'Bash', 'Network'].map((name) => {
          const bySkill = cfg.skills.some((id) => B.lib[id] && B.lib[id].tools.indexOf(name) >= 0);
          return { name: name, id: 'sw-tool-' + name, on: !!cfg.tools[name] || bySkill, locked: bySkill && !cfg.tools[name], toggle: this._on('tool:' + lane + ':' + name, () => { const o = {}; o[name] = !this._cfg(M, lane).tools[name]; this._edit(lane, { tools: Object.assign({}, (this.state.edits[lane] || {}).tools || {}, o) }); }) };
        }),
        globs: cfg.globs.map((gl) => ({ text: gl, label: 'Remove ' + gl, remove: this._on('glx:' + lane + ':' + gl, () => this._edit(lane, { globs: this._cfg(M, lane).globs.filter((x) => x !== gl) })) })),
        globDraft: st.globDraft || '', onGlobDraft: this.onGlobDraft, onGlobKey: this.onGlobKey, addGlob: this.addGlob,
        asserts: asserts,
        kinds: ['count', 'exists', 'textContains', 'click'].map((k) => ({ label: k, hint: DEF[k], pick: this._on('asa:' + lane + ':' + k, () => this._edit(lane, { asserts: this._cfg(M, lane).asserts.concat([{ kind: k, target: DEF[k] || '' }]) })) })),
        learned: learned.filter((s) => s.kind !== 'assert').map((s) => ({ text: s.text })), hasLearned: learned.some((s) => s.kind !== 'assert'),
        canRemove: M.B.agents[lane].added && lane === M.B.lanes - 1, remove: this.removeAgent
      };

      /* improve — the gate is the teacher, you approve the change */
      let shipped = 0, failed = 0; A.tasks.forEach((ti) => { const ph = F.taskSt[ti].phase; if (ph === 'shipped') shipped++; if (ph === 'failed' || ph === 'loop') failed++; });
      out.doing = 'This run: ' + this._plural(A.tasks.length, 'task', 'tasks') + ', ' + shipped + ' shipped, ' + failed + ' failed.';
      const KIND = { rule: 'Add to instructions', assert: 'Add to definition of done', glob: 'Tighten allowed files' };
      out.sug = a.sug.map((s) => {
        const v = acc[s.id];
        return {
          kind: KIND[s.kind], text: s.text, from: s.from, cls: v === 'yes' ? 'is-yes' : (v === 'no' ? 'is-no' : ''), open: !v, closed: !!v,
          verdict: v === 'yes' ? 'Accepted' : 'Rejected',
          accept: this._on('sy:' + lane + ':' + s.id, () => this._judge(lane, s.id, 'yes')), reject: this._on('sn:' + lane + ':' + s.id, () => this._judge(lane, s.id, 'no')), undo: this._on('su:' + lane + ':' + s.id, () => this._judge(lane, s.id, null)),
          undoLabel: v === 'yes' ? 'Roll back' : 'Reconsider'
        };
      });
      out.hasSug = out.sug.length > 0;
      out.noSug = !out.hasSug;
      out.sugEmpty = this._suggestions(M, lane).length ? 'The gate has not ruled on this agent yet. Suggestions appear when a task fails.' : 'No gate failures to learn from. Every suggestion here comes from a real failure.';
      const hist = []; let v = cfg.version;
      hist.push({ ver: 'v' + v, text: 'as loaded from the run file' });
      a.sug.forEach((s) => { if (acc[s.id] === 'yes') { v++; hist.push({ ver: 'v' + v, text: KIND[s.kind].toLowerCase() + ', from ' + M.tasks[s.task].id }); } });
      out.history = hist.reverse(); out.hasHistory = hist.length > 1;
      return out;
    }

    if (sel.kind === 'model') {
      const m = M.modelBy[sel.id], n = F.nodes.filter((x) => x.key === 'model:' + sel.id)[0], d = n._m;
      out.kind = 'LLM'; out.title = m.id; out.sub = this._plural(m.lanes.length, 'agent', 'agents') + ' · ' + this._plural(m.tasks.length, 'task', 'tasks'); out.icon = IC.model;
      out.pillCls = n.pillCls; out.pill = n.pill;
      out.lead = d.flying ? 'Answering ' + d.who.join(' and ') + '.' : (d.answered ? 'Idle. ' + d.answered + ' of ' + d.total + ' calls answered.' : 'No calls yet.');
      out.facts = [{ k: 'in flight', v: String(d.flying) }, { k: 'answered', v: d.answered + ' of ' + d.total }, { k: 'agents', v: m.lanes.map((l) => M.agents[l].name).join(', ') }];
      out.hasTasks = true; out.tasks = m.tasks.map((ti) => taskRow(M.tasks[ti]));
      return out;
    }

    if (sel.kind === 'file') {
      const f = M.files[sel.id], r = F.fileRow(f), T = M.tasks[f.task], A = M.agents[f.lane];
      out.kind = 'File'; out.title = f.base; out.sub = f.path; out.icon = IC.file;
      out.pillCls = 'is-' + r.F.st + (r.live ? ' is-live' : ''); out.pill = r.F.pill;
      out.lead = r.fs.state === 'editing' ? A.name + ' is editing, +' + r.fs.added + ' −' + r.fs.removed + ' so far.' : (r.fs.state === 'gating' ? 'In the gate with ' + T.id + '.' : (r.fs.state === 'pass' ? 'Verified with ' + T.id + '.' : (r.fs.state === 'fail' ? 'Failed the gate with ' + T.id + '.' : (r.fs.state === 'written' ? 'Written. Waiting for the gate.' : 'Not touched yet.'))));
      out.hasBar = r.fs.state === 'editing'; out.barCls = 'is-work'; out.pct = String(r.fs.pct);
      out.facts = [{ k: 'path', v: f.path }, { k: 'editor', v: A.name + ' via ' + T.model }, { k: 'task', v: T.id + (T.title ? ', ' + T.title : '') }, { k: 'worktree', v: 'swarm/' + T.id }, { k: 'diff', v: '+' + r.fs.added + ' −' + r.fs.removed + ' of +' + f.added + ' −' + f.removed }];
      const trail = [];                 // the file's timeline: commits read from the repo, then this run
      M.commits.forEach((c) => { if (c.files.indexOf(f.path) >= 0) trail.push({ cls: 'is-idle', when: c.when, text: c.sha + ' \u00b7 ' + c.message + (c.author ? ' \u00b7 ' + c.author : '') }); });
      if (f.isNew && !trail.length) trail.push({ cls: 'is-idle', when: 'before', text: 'not in the repo, this run creates it' });
      F.ev.slice().reverse().forEach((x) => { if (x.file === f.i || (x.task === T.i && x.file < 0)) trail.push({ cls: x.cls.split(' ')[0], when: x.time, text: x.text }); });
      out.hasTrail = trail.length > 0; out.trail = trail;
      const sib = T.files.map((fi) => F.fileRow(M.files[fi]));
      out.hasFiles = sib.length > 1; out.files = sib;
      if (T.steps && (r.fs.state === 'fail' || r.fs.state === 'pass')) { out.hasChecks = true; out.checksTitle = 'Gate log · ' + T.id; out.checks = T.steps.map((s) => ({ cls: s.ok === false ? 'is-no' : 'is-ok', icon: s.ok === false ? IC.cross : IC.check, text: String(s.name) + (s.note ? ', ' + s.note : '') })); }
      return out;
    }

    if (sel.kind === 'gate') {
      out.kind = 'Verify gate'; out.title = 'Headless browser'; out.sub = 'plain code, never an LLM grading itself'; out.icon = IC.gate;
      out.pillCls = F.inGate ? 'is-gate is-live' : 'is-idle'; out.pill = F.inGate ? 'GATING' : 'IDLE';
      const now = M.tasks.filter((T) => F.taskSt[T.i].phase === 'gate').map((T) => T.id);
      out.lead = now.length ? 'Checking ' + now.join(' and ') + '.' : (F.gPass + F.gFail ? F.gPass + ' passed, ' + F.gFail + ' failed so far.' : 'Nothing has reached the gate yet.');
      out.facts = [{ k: 'in gate', v: String(F.inGate) }, { k: 'passed', v: String(F.gPass) }, { k: 'failed', v: String(F.gFail) }];
      const failT = M.tasks.filter((T) => !T.ok && T.steps && t >= S.plan[T.i].atts[0].e)[0];
      out.hasChecks = true;
      if (failT) { out.checksTitle = 'Gate log · ' + failT.id; out.checks = failT.steps.map((s) => ({ cls: s.ok === false ? 'is-no' : 'is-ok', icon: s.ok === false ? IC.cross : IC.check, text: String(s.name) + (s.note ? ', ' + s.note : '') })); }
      else { out.checksTitle = 'Every result must pass'; out.checks = F.CHECKS.map((x) => ({ cls: 'is-ok', icon: IC.check, text: x })); }
      out.hasTasks = M.tasks.length > 0; out.tasks = M.tasks.map(taskRow);
      return out;
    }

    if (sel.kind === 'ship') {
      out.kind = 'Ship'; out.title = 'Merge the branch'; out.sub = 'nothing merges unverified'; out.icon = IC.ship;
      out.pillCls = F.shipN ? 'is-done' : 'is-idle'; out.pill = F.shipN ? 'DONE' : 'IDLE';
      out.lead = F.shipN + ' of ' + M.tasks.length + ' tasks shipped.';
      out.facts = [{ k: 'shipped', v: F.shipN + ' of ' + M.tasks.length }, { k: 'lines', v: '+' + F.shipAdd + ' −' + F.shipRem }, { k: 'process', v: F.procName }];
      const done = M.tasks.filter((T) => F.taskSt[T.i].phase === 'shipped');
      out.hasTasks = done.length > 0; out.tasks = done.map(taskRow);
      return out;
    }

    out.kind = 'Human in the loop'; out.title = 'Decisions for you'; out.sub = 'the swarm waits here, it does not guess'; out.icon = IC.human;
    out.pillCls = F.waiting ? 'is-human is-live' : 'is-idle'; out.pill = F.waiting ? 'HUMAN' : 'CLEAR';
    out.lead = F.waiting ? this._plural(F.waiting, 'decision is', 'decisions are') + ' waiting on you.' : 'Nothing is waiting on you.';
    out.facts = [{ k: 'waiting', v: String(F.waiting) }, { k: 'process', v: F.procName }];
    out.hasDecisions = F.dec.length > 0;
    out.decisions = F.dec.map((d) => ({
      cls: d.open ? 'is-open' : (d.ship ? 'is-shipped' : 'is-closed'), title: d.title, sub: d.sub, can: d.can, done: !d.open, label: d.ship ? (d.open ? 'Ship' : 'Undo') : (d.open ? 'Mark decided' : 'Reopen'),
      toggle: d.ship ? (d.open ? this._approve(d.task) : this._unapprove(d.task)) : this._on('dec:' + d.key, () => { const o = Object.assign({}, this.state.decided); if (o[d.key]) delete o[d.key]; else o[d.key] = true; this.setState({ decided: o }); })
    }));
    return out;
  }
}

/* ── boot inside a VS Code webview ── */
var api = acquireVsCodeApi();
var body = document.body;
function isDark() { return !(body.classList.contains('vscode-light') || body.classList.contains('vscode-high-contrast-light')); }
var OPTIONS = {
  accent: '#5B7CFA', theme: isDark() ? 'dark' : 'light', speed: 1, runJson: '', note: '',
  mode: 'simple', start: 'prompt', tour: body.getAttribute('data-tour') !== '0', frame: false, standalone: false,
  host: { post: function (message) { api.postMessage(message); } }
};
var app = mount(Component, OPTIONS, document.getElementById('swarm-template').content, document.getElementById('swarm'));
var seq = 0;
window.addEventListener('message', function (event) {
  var m = event.data || {};
  if (m.type === 'load') {
    var next = { note: String(m.note || '') };
    if (m.run !== undefined) next.runJson = m.run ? JSON.stringify(m.run) : '';
    if (m.goto) next.goto = { seq: ++seq, stage: String(m.goto.stage || 'prompt'), at: String(m.goto.at || 'start') };
    app.setProps(next);
  } else if (m.type === 'note') {
    app.setProps({ note: String(m.note || '') });
  } else if (m.type === 'result') {
    app.instance.hostResult(m);
  }
});
new MutationObserver(function () { app.setProps({ theme: isDark() ? 'dark' : 'light' }); }).observe(body, { attributes: true, attributeFilter: ['class'] });
api.postMessage({ type: 'ready' });
})();
