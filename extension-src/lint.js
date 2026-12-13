// Static check: every {{ hole }} in the template resolves against renderVals(), with sc-for scopes.
const fs = require('fs');
const tpl = fs.readFileSync(__dirname + '/template.html', 'utf8');
const src = fs.readFileSync(__dirname + '/logic.js', 'utf8');
class DCLogic { constructor(props) { this.props = props || {}; this.state = {}; } setState(p) { this.state = Object.assign({}, this.state, p); } }
const C = new Function('DCLogic', src + '\nreturn Component;')(DCLogic);
const frames = [];
const add = (st) => { const c = new C({}); Object.assign(c.state, { mode: 'pro', stage: 'run', human: 'off', tour: 0 }, st); frames.push(c.renderVals()); if (st.accept) { const v = c.renderVals(); v.ins.sug[0].accept(); c.state.tab = 'edit'; frames.push(c.renderVals()); c.state.tab = 'improve'; frames.push(c.renderVals()); } };
add({ t: 8000 }); add({ mode: 'simple', stage: 'prompt', tour: 1, human: 'ship' }); add({ mode: 'simple', stage: 'plan', tour: 2, human: 'ship' }); add({ mode: 'simple', stage: 'run', t: 15300, human: 'ship', tour: 3, approvedAt: { nav: 9000 } }); add({ mode: 'simple', stage: 'run', t: 200, human: 'ship', decided: { 'launch-price': true } }); add({ t: 14000, sel: { kind: 'agent', id: 3 }, tab: 'improve', retries: 1, accept: true });
add({ t: 13000, sel: { kind: 'agent', id: 3 }, tab: 'edit', edits: { 3: { asserts: [{ kind: 'exists', target: '.x' }] } } });
add({ t: 9000, sel: { kind: 'human', id: 0 }, human: 'ship', view: 'process', retries: 2 }); add({ t: 9000, view: 'history', sel: { kind: 'file', id: 4 }, extra: 1, moves: { reviews: 5 }, held: { type: 'task', id: 'hero' } }); add({ t: 3000, view: 'settings', sel: { kind: 'agent', id: 5 }, tab: 'edit', extra: 1 }); add({ t: 0, view: 'history' }); add({ t: 12600, view: 'trace', sel: { kind: 'file', id: 8 } }); add({ t: 3000, view: 'trace', sel: { kind: 'agent', id: 0 }, tab: 'edit', slash: '/t', edits: { 0: { via: 'api', model: 'my-model', endpoint: 'http://localhost:11434/v1' } } }); add({ t: 3000, tab: 'edit', sel: { kind: 'agent', id: 0 }, slash: '/house-motion' }); add({ t: 200, view: 'trace', sel: null, retries: 1 }); add({ t: 13500, sel: { kind: 'gate', id: 0 } }); add({ t: 13500, sel: { kind: 'file', id: 7 } }); add({ t: 5000, sel: null });
const body = tpl.slice(tpl.indexOf('</helmet>') + 9, tpl.lastIndexOf('</x-dc>'));
const re = /<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|[^>"])*)>|\{\{\s*([^}]+?)\s*\}\}/g;
const VOID = new Set(['input', 'br', 'link', 'img', 'hr', 'meta']);
let errors = 0, holes = 0; const unchecked = new Set(), seen = new Set();
function get(scopes, path) { if (path === 'true') return true; if (path === 'false') return false; const parts = path.split('.'); let v; for (let i = scopes.length - 1; i >= 0; i--) { if (parts[0] in scopes[i]) { v = scopes[i][parts[0]]; break; } } if (v === undefined) return undefined; for (let i = 1; i < parts.length; i++) { if (v == null) return undefined; v = v[parts[i]]; } return v; }
frames.forEach((F, fi) => {
  const scopes = [F]; const stack = []; let dead = 0; let m; re.lastIndex = 0;
  const check = (path, where) => { holes++; if (dead) return; const v = get(scopes, path); seen.add(path + '@' + where); if (v === undefined) { errors++; console.log('UNRESOLVED frame', fi, path, 'in', where); } else if (typeof v === 'object' && !Array.isArray(v) && where === 'text') { errors++; console.log('OBJECT in text', path); } };
  while ((m = re.exec(body))) {
    if (m[4] !== undefined) { check(m[4], 'text'); continue; }
    const close = m[1] === '/', tag = m[2].toLowerCase(), attrs = m[3] || '';
    if (close) { const top = stack.pop(); if (!top || top.tag !== tag) { errors++; console.log('MISMATCH close', tag, 'expected', top && top.tag, 'at', m.index); } else { if (top.scope) scopes.pop(); if (top.dead) dead--; } continue; }
    const am = /([\w:-]+)="([^"]*)"/g; let a; const map = {};
    while ((a = am.exec(attrs))) { map[a[1]] = a[2]; }
    let scope = false, isDead = false;
    if (tag === 'sc-for') {
      const lp = /\{\{\s*([^}]+?)\s*\}\}/.exec(map.list)[1]; const id = lp + '>' + map.as;
      const list = dead ? null : get(scopes, lp);
      if (!dead && !Array.isArray(list)) { errors++; console.log('NOT A LIST', lp); }
      if (!dead && Array.isArray(list) && list.length) { scopes.push({ [map.as]: list[0] }); scope = true; unchecked.delete(id); seen.add('L' + id); }
      else { isDead = true; dead++; if (!seen.has('L' + id)) unchecked.add(id); }
    } else {
      Object.keys(map).forEach((k) => { const hr = /\{\{\s*([^}]+?)\s*\}\}/g; let h; while ((h = hr.exec(map[k]))) check(h[1], 'attr:' + k); });
    }
    if (!VOID.has(tag) && !/\/\s*$/.test(attrs)) stack.push({ tag, scope, dead: isDead }); else if (scope) scopes.pop();
  }
  if (stack.length) { errors++; console.log('UNCLOSED', stack.map((s) => s.tag).join(' > ')); }
});
[...unchecked].forEach((u) => { if (!seen.has('L' + u)) console.log('never checked list:', u); });
console.log('holes checked', holes, 'errors', errors);
process.exit(errors ? 1 : 0);
