'use strict';
/*
 * Swarm for VS Code — the host side.
 *
 * The panel (media/swarm.js) is the dashboard. This file is everything it cannot do from inside a webview:
 *   1. read and watch the run file your runner writes            (.swarm/run.json by default)
 *   2. turn a prompt into a plan with the chat model you are signed in to (vscode.lm)
 *   3. ship, undo and retry, by running a command in a terminal  (only after you confirm the exact command)
 *   4. open the real diff of a result in the editor
 *
 * Nothing here runs a command on its own. Every command is shown in a confirmation first.
 */
const vscode = require('vscode');
const crypto = require('crypto');

const PANEL_ID = 'swarm.panel';
const TERMINAL = 'Swarm';
const MAX_RUN_BYTES = 8 * 1024 * 1024;
const SAFE_REF = /^[A-Za-z0-9][A-Za-z0-9._\/-]{0,79}$/;

let panel = null, statusItem = null, watcher = null, output = null;
let shipQueue = [], shipTimer = null;
let planCancel = null;
let plannedActive = false;        // true while the panel shows a plan that has not been run yet

/* ── small helpers ─────────────────────────────────────────────────────── */
function log(line) { if (!output) output = vscode.window.createOutputChannel('Swarm'); output.appendLine(new Date().toISOString().slice(11, 19) + '  ' + line); }
function cfg(key) { return vscode.workspace.getConfiguration('swarm').get(key); }
function root() { const f = vscode.workspace.workspaceFolders; return f && f.length ? f[0] : null; }
function post(message) { if (panel) panel.webview.postMessage(message); }

// Task ids and branch names come from a file in the workspace, and they end up inside a shell command.
// Anything that is not a plain ref is refused rather than quoted.
function safeRef(value) {
  const v = String(value == null ? '' : value);
  return SAFE_REF.test(v) && v.indexOf('..') < 0 && !v.endsWith('/') && !v.endsWith('.') ? v : '';
}
// A workspace-relative path from settings or from the run file. Must stay inside the workspace folder.
function safeRelative(value, fallback) {
  const v = String(value == null ? '' : value).replace(/\\/g, '/').trim();
  if (!v || v.startsWith('/') || /^[A-Za-z]:/.test(v) || v.split('/').some((part) => part === '..' || part === '')) return fallback;
  return /^[A-Za-z0-9._\/ @+()\[\]-]{1,200}$/.test(v) ? v : fallback;
}
function fill(template, values) { return String(template || '').replace(/\$\{(\w+)\}/g, (all, key) => (Object.prototype.hasOwnProperty.call(values, key) ? values[key] : all)); }
function runFileRel() { return safeRelative(cfg('runFile'), '.swarm/run.json'); }
function uriIn(folder, rel) { return vscode.Uri.joinPath(folder.uri, ...rel.split('/')); }
function trusted(what) {
  if (vscode.workspace.isTrusted) return true;
  vscode.window.showWarningMessage('Swarm does not ' + what + ' in a folder you have not trusted.');
  return false;
}

async function readJson(uri) {
  try {
    const stat = await vscode.workspace.fs.stat(uri);
    if (stat.size > MAX_RUN_BYTES) { log('run file is larger than 8 MB, ignored'); return null; }
    const run = JSON.parse(Buffer.from(await vscode.workspace.fs.readFile(uri)).toString('utf8'));
    return run && Array.isArray(run.results) ? run : null;
  } catch (err) { return null; }
}

/* ── the run file ──────────────────────────────────────────────────────── */
async function loadRun(why) {
  const folder = root();
  if (!folder) { post({ type: 'load', run: null, note: 'Open a folder to use Swarm on your own code. Until then this is a sample run.' }); setTitle('sample'); return; }
  const rel = runFileRel(), run = await readJson(uriIn(folder, rel));
  if (run) {
    delete run.planned;                                   // a file on disk is a result, never a plan
    plannedActive = false;
    post({ type: 'load', run: run, goto: { stage: 'run', at: why === 'changed' ? 'end' : 'start' }, note: '' });
    setTitle(String(run.project || folder.name));
    log('loaded ' + rel + ' (' + run.results.length + ' results)');
  } else if (why !== 'changed') {
    post({ type: 'load', run: null, note: 'No run yet in ' + rel + '. This is a sample run, so you can see how it works.' });
    setTitle('sample');
  }
}
function watchRun(context) {
  if (watcher) { watcher.dispose(); watcher = null; }
  const folder = root(); if (!folder) return;
  watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, runFileRel()));
  let timer = null;
  const changed = () => { clearTimeout(timer); timer = setTimeout(() => loadRun('changed'), 250); };   // runners write in bursts
  watcher.onDidCreate(changed); watcher.onDidChange(changed);
  context.subscriptions.push(watcher);
}
function setTitle(name) { if (panel) panel.title = name === 'sample' ? 'Swarm · sample' : 'Swarm · ' + name; }

/* ── planning: your prompt becomes a backlog, written by the model you are signed in to ── */
const PLANNER = [
  'You split a coding request into a small backlog for parallel coding agents.',
  'Reply with JSON only, no prose and no code fence, in exactly this shape:',
  '{"tasks":[{"id":"kebab-case-id","title":"Short imperative title","agent":"Frontend","files":["path/one.tsx"]}]}',
  'Rules: 2 to 8 tasks. Each task is independent and touches different files from the others.',
  'id: lowercase letters, digits and dashes only. title: under 50 characters.',
  'agent: one or two words naming the specialist, reuse the same name for related tasks, at most 5 different agents.',
  'files: 1 to 3 paths the task will most likely change, chosen from the file list when one fits.'
].join('\n');

function slug(text, used) {
  let id = String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'task';
  let n = 2; const base = id; while (used[id]) id = base + '-' + (n++);
  used[id] = true; return id;
}
function parseBacklog(text) {
  const raw = String(text || ''), a = raw.indexOf('{'), b = raw.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  let data; try { data = JSON.parse(raw.slice(a, b + 1)); } catch (err) { return null; }
  if (!data || !Array.isArray(data.tasks)) return null;
  const used = {}, clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
  const tasks = data.tasks.filter((t) => t && typeof t === 'object').slice(0, 8).map((t) => ({
    id: slug(t.id || t.title, used),
    title: clean(t.title, 80) || 'Untitled task',
    agent: clean(t.agent, 24) || 'Agent',
    files: (Array.isArray(t.files) ? t.files : []).map((f) => safeRelative(f, '')).filter(Boolean).slice(0, 4)
  }));
  return tasks.length ? tasks : null;
}
function plannedRun(folder, prompt, tasks, modelName) {
  const names = [];
  tasks.forEach((t) => { if (names.indexOf(t.agent) < 0 && names.length < 5) names.push(t.agent); });
  return {
    project: folder.name, planned: true, prompt: prompt, lanes: names.length, passed: 0, failed: 0, elapsedMs: 1000,
    humanQueue: [], repo: { name: folder.name, branch: '', head: '' }, history: [],
    agents: names.map((name, lane) => ({ lane: lane, name: name, version: 1, skills: [], instructions: '' })),
    results: tasks.map((t) => ({
      id: t.id, title: t.title, lane: Math.max(0, names.indexOf(t.agent)) % names.length, ok: true, ms: 1000,
      worker: { cmd: '', model: modelName },
      diff: { files: (t.files.length ? t.files : ['files chosen by the agent']).map((file) => ({ file: file, added: 0, removed: 0 })) }
    }))
  };
}
async function plan(prompt) {
  const text = String(prompt || '').trim().slice(0, 4000);
  const folder = root();
  const fallback = (note) => { plannedActive = false; post({ type: 'load', run: null, goto: { stage: 'plan' }, note: note }); };
  if (!text) return fallback('');
  if (!folder) return fallback('Open a folder first. This is the sample plan.');
  if (!vscode.workspace.isTrusted) return fallback('This folder is not trusted, so Swarm did not plan against it. This is the sample plan.');
  // No built-in Language Model API (Cursor, Antigravity, or VS Code with no chat
  // sign-in)? Plan with the user's own agent CLI instead — model-agnostic, a swarm
  // of agents rather than one built-in model. Needs swarm.plannerCommand set.
  if (!vscode.lm || typeof vscode.lm.selectChatModels !== 'function') {
    const planner = String(cfg('plannerCommand') || '').trim();
    if (!planner) {
      const pick = await vscode.window.showInformationMessage(
        'This editor has no built-in chat model. Set swarm.plannerCommand to plan with your own agent CLI (e.g. claude, a script).',
        'Open settings');
      if (pick === 'Open settings') vscode.commands.executeCommand('workbench.action.openSettings', 'swarm.plannerCommand');
      return fallback('No planner. Set swarm.plannerCommand to use your agent CLI. This is the sample plan.');
    }
    const line = fill(planner, { prompt: JSON.stringify(text), backlog: '.swarm/backlog.json' });
    const ran = await confirmAndRun('Plan with your agent CLI?', [line], 'Plan it');
    post({ type: 'load', goto: { stage: 'plan' }, note: ran
      ? 'Your agent is writing the plan to .swarm/backlog.json in the Swarm terminal. Press Back then Plan again to read it in.'
      : 'Nothing was run. This is the sample plan.' });
    return;
  }

  if (planCancel) planCancel.cancel();
  const source = planCancel = new vscode.CancellationTokenSource();
  try {
    const family = String(cfg('plannerModel') || '').trim();
    const models = await vscode.lm.selectChatModels(family ? { family: family } : {});
    if (!models || !models.length) return fallback('No chat model is available. Sign in to one in VS Code, then press Back and plan again. This is the sample plan.');
    const model = models[0], modelName = String(model.name || model.family || model.id || 'model');
    post({ type: 'note', note: 'Writing the plan with ' + modelName + '.' });

    // The model sees your prompt and up to 200 file paths from this folder. It does not see file contents.
    const found = await vscode.workspace.findFiles(new vscode.RelativePattern(folder, '**/*'), '**/{node_modules,.git,dist,build,out,.next,.venv,target,vendor,.swarm}/**', 200);
    const paths = found.map((u) => vscode.workspace.asRelativePath(u, false)).sort();
    const message = PLANNER + '\n\nFiles in the project:\n' + (paths.join('\n') || '(empty project)') + '\n\nRequest:\n' + text;
    const response = await model.sendRequest([vscode.LanguageModelChatMessage.User(message)], {}, source.token);
    let reply = ''; for await (const part of response.text) { reply += part; if (reply.length > 60000) break; }
    const tasks = parseBacklog(reply);
    if (!tasks) return fallback(modelName + ' did not return a plan Swarm could read. Press Back and try again. This is the sample plan.');

    const dir = uriIn(folder, '.swarm');
    await vscode.workspace.fs.createDirectory(dir);
    await vscode.workspace.fs.writeFile(vscode.Uri.joinPath(dir, 'prompt.md'), Buffer.from(text + '\n', 'utf8'));
    await vscode.workspace.fs.writeFile(vscode.Uri.joinPath(dir, 'backlog.json'), Buffer.from(JSON.stringify({ prompt: text, plannedBy: modelName, tasks: tasks }, null, 2) + '\n', 'utf8'));
    plannedActive = true;
    post({ type: 'load', run: plannedRun(folder, text, tasks, modelName), goto: { stage: 'plan' }, note: 'Planned by ' + modelName + ' and saved to .swarm/backlog.json. Nothing has run yet.' });
    setTitle(folder.name);
    log('planned ' + tasks.length + ' tasks with ' + modelName);
  } catch (err) {
    if (source.token.isCancellationRequested) return;
    log('planning failed: ' + (err && err.message ? err.message : String(err)));
    fallback('The model could not write a plan (' + String(err && err.message ? err.message : err).slice(0, 120) + '). This is the sample plan.');
  } finally {
    if (planCancel === source) planCancel = null;
    source.dispose();
  }
}

/* ── commands: shown first, run only when you say so ───────────────────── */
function terminal() {
  const folder = root();
  return vscode.window.terminals.find((t) => t.name === TERMINAL) || vscode.window.createTerminal({ name: TERMINAL, cwd: folder ? folder.uri : undefined });
}
async function confirmAndRun(title, commands, button) {
  const lines = commands.filter(Boolean); if (!lines.length) return false;
  const pick = await vscode.window.showWarningMessage(title, { modal: true, detail: 'Swarm will run this in the "' + TERMINAL + '" terminal:\n\n' + lines.join('\n') }, button, 'Copy instead');
  if (pick === 'Copy instead') { await vscode.env.clipboard.writeText(lines.join('\n')); vscode.window.showInformationMessage('Copied. Nothing was run.'); return false; }
  if (pick !== button) return false;
  const t = terminal(); t.show(true);
  lines.forEach((line) => t.sendText(line, true));
  log('ran: ' + lines.join(' ; '));
  return true;
}

async function startRun() {
  if (!plannedActive) return;                             // the panel is replaying a sample or a finished run: nothing to start
  const folder = root(); if (!folder) return;
  const command = String(cfg('runCommand') || '').trim();
  if (!command) {
    post({ type: 'load', goto: { stage: 'plan' }, note: 'The plan is saved in .swarm/backlog.json. Set swarm.runCommand to the command that starts your agents, then run the swarm.' });
    const pick = await vscode.window.showInformationMessage('Swarm needs to know how to start your agents.', 'Open the setting');
    if (pick) vscode.commands.executeCommand('workbench.action.openSettings', 'swarm.runCommand');
    return;
  }
  if (!trusted('run commands')) { post({ type: 'load', goto: { stage: 'plan' }, note: 'This folder is not trusted, so nothing was run.' }); return; }
  const line = fill(command, { backlog: '.swarm/backlog.json', runFile: '"' + runFileRel() + '"' });
  const ran = await confirmAndRun('Run the swarm?', [line], 'Run it');
  post(ran
    ? { type: 'note', note: 'Your agents are running in the Swarm terminal. Results appear here when ' + runFileRel() + ' is written.' }
    : { type: 'load', goto: { stage: 'plan' }, note: 'Nothing was run. The plan is still in .swarm/backlog.json.' });
}

// Ship and Undo arrive one message per result. "Ship all" sends several at once, so they are batched into one confirmation.
function queueShip(action, message) {
  const task = safeRef(message.task), branch = safeRef(message.branch);
  if (!task || !branch) { vscode.window.showErrorMessage('Swarm refused a task id it could not use safely in a command.'); post({ type: 'result', action: action, tasks: [String(message.task)], ok: false }); return; }
  shipQueue.push({ action: action, task: task, branch: branch });
  clearTimeout(shipTimer); shipTimer = setTimeout(flushShip, 200);
}
async function flushShip() {
  const batch = shipQueue; shipQueue = [];
  for (const action of ['ship', 'undo']) {
    const items = batch.filter((x) => x.action === action); if (!items.length) continue;
    const tasks = items.map((x) => x.task);
    let ran = false;
    if (trusted(action === 'ship' ? 'merge branches' : 'revert commits')) {
      const template = String(cfg(action === 'ship' ? 'shipCommand' : 'undoCommand') || '').trim();
      if (!template) vscode.window.showInformationMessage('Set swarm.' + action + 'Command to use this.');
      else ran = await confirmAndRun(action === 'ship' ? (tasks.length > 1 ? 'Ship ' + tasks.length + ' results?' : 'Ship ' + tasks[0] + '?') : 'Undo ' + tasks.join(', ') + '?', items.map((x) => fill(template, x)), action === 'ship' ? 'Ship' : 'Undo');
    }
    if (!ran) post({ type: 'result', action: action, tasks: tasks, ok: false });   // put the panel back the way the repo is
  }
}
async function retry(message) {
  const task = safeRef(message.task), template = String(cfg('retryCommand') || '').trim();
  if (!task) return;
  if (!template) { vscode.window.showInformationMessage('Set swarm.retryCommand to let Swarm re-run one task. Until then the panel only shows what a retry would do.'); return; }
  if (trusted('run commands')) await confirmAndRun('Try ' + task + ' again?', [fill(template, { task: task })], 'Retry');
}

// The real diff of one file, base branch against the result's branch, in the editor's own diff view.
async function openDiff(message) {
  try {
    const folder = root(), branch = safeRef(message.branch), file = safeRelative(message.file, '');
    if (!folder || !branch || !file) return;
    const git = vscode.extensions.getExtension('vscode.git');
    const api = git ? (git.isActive ? git.exports : await git.activate()).getAPI(1) : null;
    if (!api) { vscode.window.showInformationMessage('The built-in Git extension is off, so Swarm cannot open the diff.'); return; }
    const uri = uriIn(folder, file);
    await vscode.commands.executeCommand('vscode.diff', api.toGitUri(uri, 'HEAD'), api.toGitUri(uri, branch), file + ' (HEAD ↔ ' + branch + ')');
  } catch (err) {
    vscode.window.showErrorMessage('Swarm could not open that diff: ' + String(err && err.message ? err.message : err).slice(0, 160));
  }
}

/* ── the panel ─────────────────────────────────────────────────────────── */
async function html(context, webview) {
  const media = vscode.Uri.joinPath(context.extensionUri, 'media');
  const markup = Buffer.from(await vscode.workspace.fs.readFile(vscode.Uri.joinPath(media, 'template.html'))).toString('utf8');
  const nonce = crypto.randomBytes(16).toString('hex');
  const csp = [
    "default-src 'none'",
    'img-src ' + webview.cspSource + ' data:',
    'style-src ' + webview.cspSource + " 'unsafe-inline'",     // the dashboard positions nodes with inline styles
    "script-src 'nonce-" + nonce + "'"
  ].join('; ');
  const tour = context.globalState.get('swarm.tourDone') ? '0' : '1';
  return '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
    '<meta http-equiv="Content-Security-Policy" content="' + csp + '">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Swarm</title>\n' +
    '<link rel="stylesheet" href="' + webview.asWebviewUri(vscode.Uri.joinPath(media, 'swarm.css')) + '">\n</head>\n' +
    '<body data-tour="' + tour + '">\n<div id="swarm"></div>\n<template id="swarm-template">\n' + markup + '\n</template>\n' +
    '<script nonce="' + nonce + '" src="' + webview.asWebviewUri(vscode.Uri.joinPath(media, 'swarm.js')) + '"></script>\n</body>\n</html>\n';
}

function onMessage(context, message) {
  const m = message && typeof message === 'object' ? message : {};
  switch (m.type) {
    case 'ready': return loadRun('opened');
    case 'plan': return plan(m.prompt);
    case 'run': return startRun();
    case 'ship': return queueShip('ship', m);
    case 'undo': return queueShip('undo', m);
    case 'fix': return retry(m);
    case 'diff': return openDiff(m);
    case 'status': if (statusItem) statusItem.text = '$(circuit-board) ' + String(m.text || 'swarm').slice(0, 60); return undefined;
    case 'tour': return context.globalState.update('swarm.tourDone', true);
    default: return undefined;                            // 'drop' and anything unknown need nothing from the host
  }
}

async function open(context) {
  if (panel) { panel.reveal(); return; }
  panel = vscode.window.createWebviewPanel(PANEL_ID, 'Swarm', vscode.ViewColumn.Active, {
    enableScripts: true, retainContextWhenHidden: true,
    localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'media')]
  });
  panel.iconPath = vscode.Uri.joinPath(context.extensionUri, 'media', 'icon.png');
  panel.onDidDispose(() => { panel = null; if (planCancel) planCancel.cancel(); if (statusItem) statusItem.text = '$(circuit-board) Swarm'; }, null, context.subscriptions);
  panel.webview.onDidReceiveMessage((message) => {
    Promise.resolve().then(() => onMessage(context, message)).catch((err) => log('message failed: ' + (err && err.message ? err.message : String(err))));
  }, null, context.subscriptions);
  panel.webview.html = await html(context, panel.webview);
  watchRun(context);
}

async function writeSample(context) {
  const folder = root(); if (!folder) { vscode.window.showInformationMessage('Open a folder first.'); return; }
  const target = uriIn(folder, '.swarm/run.sample.json');
  await vscode.workspace.fs.createDirectory(uriIn(folder, '.swarm'));
  await vscode.workspace.fs.copy(vscode.Uri.joinPath(context.extensionUri, 'media', 'sample-run.json'), target, { overwrite: true });
  await vscode.window.showTextDocument(target);
  vscode.window.showInformationMessage('This is the shape Swarm reads. Have your runner write the same shape to ' + runFileRel() + '.');
}

function activate(context) {
  statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 10);
  statusItem.text = '$(circuit-board) Swarm'; statusItem.tooltip = 'Open Swarm'; statusItem.command = 'swarm.open'; statusItem.show();
  context.subscriptions.push(
    statusItem,
    vscode.commands.registerCommand('swarm.open', () => open(context)),
    vscode.commands.registerCommand('swarm.reload', async () => { await open(context); return loadRun('opened'); }),
    vscode.commands.registerCommand('swarm.writeSample', () => writeSample(context)),
    vscode.commands.registerCommand('swarm.showWalkthrough', async () => {
      await context.globalState.update('swarm.tourDone', false);
      if (panel) { panel.dispose(); }
      return open(context);
    }),
    vscode.workspace.onDidChangeConfiguration((e) => { if (e.affectsConfiguration('swarm.runFile') && panel) { watchRun(context); loadRun('opened'); } })
  );
}
function deactivate() { if (planCancel) planCancel.cancel(); }

module.exports = { activate, deactivate, _test: { safeRef, safeRelative, fill, parseBacklog, plannedRun } };
