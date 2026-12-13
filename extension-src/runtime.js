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
