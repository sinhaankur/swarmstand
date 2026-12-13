// Builds one self-contained HTML file (inline CSS + JS) from the same template and logic as the canvas artboard.
const fs = require('fs'), path = require('path');
const tpl = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8');
const logic = fs.readFileSync(path.join(__dirname, 'logic.js'), 'utf8').trim();
const runtime = fs.readFileSync(path.join(__dirname, 'runtime.js'), 'utf8').trim();
const link = /<link rel="stylesheet" href="([^"]+)">/.exec(tpl)[1];
const css = /<style>([\s\S]*?)<\/style>/.exec(tpl)[1].trim();
const body = tpl.slice(tpl.indexOf('</helmet>') + 9, tpl.lastIndexOf('</x-dc>')).trim();
if (logic.indexOf('</script') >= 0 || runtime.indexOf('</script') >= 0) throw new Error('script close');
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI Swarm · live run</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${link}">
<style>
${css}
</style>
</head>
<body>
<div id="swarm"></div>
<template id="swarm-template">
${body}
</template>
<script>
(function () {
'use strict';

/* ══ OPTIONS — change these, or pass ?theme=light&mode=pro&start=run&speed=2&accent=0FA3B1&run=my-run.json in the URL ══ */
var OPTIONS = { accent: '#5B7CFA', theme: 'dark', speed: 1, runJson: '', mode: 'simple', start: 'prompt', tour: true, frame: false, standalone: true };

${runtime}

${logic}

/* ── boot ── */
var query = new URLSearchParams(location.search);
if (query.get('theme')) OPTIONS.theme = query.get('theme');
if (query.get('speed')) OPTIONS.speed = Number(query.get('speed')) || 1;
if (query.get('accent')) OPTIONS.accent = '#' + query.get('accent').replace(/^#/, '');
if (query.get('mode')) OPTIONS.mode = query.get('mode');
if (query.get('start')) OPTIONS.start = query.get('start');
if (query.get('tour') === '0') OPTIONS.tour = false;
if (query.get('frame') === '1') OPTIONS.frame = true;
var app = mount(Component, OPTIONS, document.getElementById('swarm-template').content, document.getElementById('swarm'));
/* swap the sample for a real run: swarm.load(object or JSON string), or ?run=url-to-json */
window.swarm = { load: function (run) { app.setProps({ runJson: typeof run === 'string' ? run : JSON.stringify(run) }); } };
if (query.get('run')) fetch(query.get('run')).then(function (r) { return r.text(); }).then(window.swarm.load).catch(function () { /* keep the sample run */ });
})();
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(__dirname, '..', 'dist', 'ai-swarm-dashboard.html'), html);
console.log('standalone', html.length);
