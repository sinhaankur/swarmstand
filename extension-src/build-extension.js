// Builds the webview assets for the VS Code extension from the same template and logic as the canvas artboard.
// Output: ext/media/swarm.css, swarm.js, template.html, sample-run.json
const fs = require('fs'), path = require('path');
const tpl = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8');
const logic = fs.readFileSync(path.join(__dirname, 'logic.js'), 'utf8').trim();
const runtime = fs.readFileSync(path.join(__dirname, 'runtime.js'), 'utf8').trim();
const css = /<style>([\s\S]*?)<\/style>/.exec(tpl)[1].trim();
const body = tpl.slice(tpl.indexOf('</helmet>') + 9, tpl.lastIndexOf('</x-dc>')).trim();
const out = path.join(__dirname, '..', 'extension', 'media');
fs.mkdirSync(out, { recursive: true });

// The webview has no network, so no web fonts: the stack falls through to the system UI font and the editor's own mono.
fs.writeFileSync(path.join(out, 'swarm.css'), `/* Swarm panel styles. Generated from src/template.html, do not edit by hand. */
html,body{margin:0!important;padding:0!important;height:100%;background:transparent}
#swarm{min-height:100vh;display:flex;flex-direction:column}
${css}
.sw{--mono:var(--vscode-editor-font-family,'JetBrains Mono'),ui-monospace,'SF Mono',Menlo,Consolas,monospace}
`);

// A webview's CSP checks every on* attribute it parses, even inside <template>. Handlers are attached by the runtime,
// so the attributes are renamed to data-on* and nothing inline is ever offered to the browser.
const markup = body.replace(/ on([A-Z][A-Za-z]*)="\{\{/g, ' data-on$1="{{');
if (/ on[A-Za-z]+=/.test(markup)) throw new Error('an inline handler survived');
fs.writeFileSync(path.join(out, 'template.html'), markup + '\n');

fs.writeFileSync(path.join(out, 'swarm.js'), `/* Swarm panel. Generated from src/runtime.js and src/logic.js, do not edit by hand. */
(function () {
'use strict';

${runtime}

${logic}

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
`);

// The sample run as a file, so "Swarm: Write a sample run file" can show the format.
global.DCLogic = class { constructor(props) { this.props = props || {}; this.state = {}; } setState() {} forceUpdate() {} };
const Component = new Function(logic + '\nreturn Component;')();
const sample = new Component({}).sampleRun();
fs.writeFileSync(path.join(out, 'sample-run.json'), JSON.stringify(sample, null, 2) + '\n');
console.log('extension media', fs.readdirSync(out).map((f) => f + ' ' + fs.statSync(path.join(out, f)).size).join(' · '));
