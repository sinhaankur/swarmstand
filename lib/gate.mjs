/*
 * swarmstand — the gate engine.
 *
 * Runs a repo's .swarm/backlog.json through a fresh-browser verify gate and records,
 * per task: the checks (0 console errors + 0 failed requests + the task's own asserts,
 * in light and/or dark), a plain-English activity log, the git DIFF of what changed,
 * and screenshots. Writes .swarm/status.json — the board reads it.
 *
 * Reusable across any project: point it at a repo root with a .swarm/backlog.json.
 * The gate is plain code (not an LLM) on purpose — nothing should grade its own work.
 */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { extname, join } from 'node:path';
import { createRequire } from 'node:module';

// resolve Playwright from the project OR globally (so it works wherever it's installed)
function loadChromium(cwd) {
  const require = createRequire(join(cwd, 'noop.js'));
  const candidates = [
    () => require('playwright'),
    () => require('/opt/homebrew/lib/node_modules/playwright/index.js'),
    () => require('/usr/local/lib/node_modules/playwright/index.js'),
  ];
  for (const c of candidates) { try { return c().chromium; } catch {} }
  throw new Error('Playwright not found. Install it: npm i -D playwright  (or globally).');
}

// ── static server (serves the repo root) ──
const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.mjs':'text/javascript; charset=utf-8', '.css':'text/css', '.json':'application/json',
  '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg',
  '.ico':'image/x-icon', '.woff2':'font/woff2', '.csv':'text/csv', '.webmanifest':'application/manifest+json' };
export function serve(root, port) {
  return new Promise(res => {
    const srv = createServer(async (req, rq) => {
      try {
        let p = decodeURIComponent(req.url.split('?')[0]);
        if (p.endsWith('/')) p += 'index.html';
        const buf = await readFile(join(root, p));
        rq.writeHead(200, { 'Content-Type': MIME[extname(p)] || 'application/octet-stream' });
        rq.end(buf);
      } catch { rq.writeHead(404); rq.end('404'); }
    });
    srv.listen(port, () => res(srv));
  });
}

// ── capture what a task CHANGED (the anti-black-box bit) ──
export function captureDiff(root, touches) {
  const files = (touches || []).filter(Boolean);
  if (!files.length) return { files: [], patch: '', added: 0, removed: 0 };
  const git = args => { try { return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 4*1024*1024 }); } catch { return ''; } };
  let range = [];
  const dirty = git(['status', '--porcelain', '--', ...files]).trim();
  if (!dirty) { const last = git(['log', '-1', '--format=%H', '--', ...files]).trim(); if (last) range = [`${last}~1`, last]; }
  const numstat = git(['diff', ...range, '--numstat', '--', ...files]).trim();
  const perFile = numstat ? numstat.split('\n').map(l => { const [a,d,f] = l.split('\t'); return { file:f, added:a==='-'?0:+a, removed:d==='-'?0:+d }; }) : [];
  let patch = git(['diff', ...range, '--', ...files]);
  if (patch.length > 14000) patch = patch.slice(0, 14000) + '\n… (truncated)';
  return { files: perFile, added: perFile.reduce((s,f)=>s+f.added,0), removed: perFile.reduce((s,f)=>s+f.removed,0), patch };
}

// ── the gate: run one task's asserts in a fresh browser, per theme ──
export async function runTask(root, task, base, browser, shotDir) {
  const started = Date.now();
  const steps = [];
  const themes = task.themes && task.themes.length ? task.themes : ['light'];
  const shot = n => join(shotDir, `shot-${task.id}-${n}.png`);

  for (const theme of themes) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
    const consoleErrors = [], badRequests = [];
    page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('requestfailed', r => badRequests.push(r.url()));
    page.on('response', r => { if (r.status() >= 400) badRequests.push(`${r.status()} ${r.url()}`); });

    await page.goto(base + (task.route || '/'), { waitUntil: 'networkidle' });
    if (theme === 'dark') await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await page.waitForTimeout(500);

    steps.push({ theme, name: '0 console errors', ok: consoleErrors.length === 0, detail: consoleErrors.slice(0,2).join(' | ') });
    steps.push({ theme, name: '0 failed requests', ok: badRequests.length === 0, detail: badRequests.slice(0,2).join(' | ') });

    for (const a of (task.asserts || [])) {
      let ok = false, detail = '';
      try {
        if (a.kind === 'count') { const n = await page.$$eval(a.selector, e => e.length); ok = n === a.equals; detail = `got ${n}, want ${a.equals}`; }
        else if (a.kind === 'exists') ok = (await page.$(a.selector)) !== null;
        else if (a.kind === 'textContains') ok = (await page.evaluate(() => document.body.innerText)).includes(a.text);
        else if (a.kind === 'textNotContains') ok = !(await page.evaluate(() => document.body.innerText)).includes(a.text);
        else if (a.kind === 'click') {
          await page.click(a.selector); await page.waitForTimeout(350);
          if (a.thenHasClass) { ok = await page.$eval(a.thenHasClass, (el,c)=>el.classList.contains(c), a.class); detail = `expects .${a.class}`; }
          else if (a.thenTextIs) { const t = (await page.$eval(a.thenTextIs, el=>el.textContent)).trim(); ok = t === a.text; detail = `got "${t}", want "${a.text}"`; }
          else ok = true;
        }
      } catch (e) { ok = false; detail = String(e.message || e).slice(0, 80); }
      steps.push({ theme, name: a.desc || a.kind, ok, detail });
    }

    await page.screenshot({ path: shot(theme), clip: { x: 0, y: 0, width: 1280, height: 820 } }).catch(() => {});
    await page.close();
  }

  const ok = steps.every(s => s.ok);
  const diff = captureDiff(root, task.touches);
  const activity = [
    { step: 'build', label: `Change on ${task.route || '/'}`, note: diff.files.length ? `${diff.files.length} file(s), +${diff.added} −${diff.removed}` : 'no diff captured' },
    { step: 'gate', label: 'Verified in a fresh browser', note: `${themes.join(' + ')} · ${steps.length} checks` },
    { step: 'result', label: ok ? 'All checks green' : 'Gate failed', note: `${Date.now() - started}ms` }
  ];
  return { id: task.id, title: task.title, class: task.class || 'safe', route: task.route, ok,
    ms: Date.now() - started, steps, activity, diff,
    screenshots: themes.map(t => `shot-${task.id}-${t}.png`) };
}

// ── run ONE task's gate against a given root (e.g. a worker's worktree) ──
// Used by the orchestrator so the gate verifies the WORKER'S output, in its own
// checkout, with the same fresh-browser rules. Serves `root`, runs the task, tears down.
export async function gateOne(root, task, shotDir) {
  if (!existsSync(shotDir)) mkdirSync(shotDir, { recursive: true });
  const chromium = loadChromium(root);
  const port = 8900 + Math.floor(Math.random() * 900);
  const base = `http://127.0.0.1:${port}`;
  const srv = await serve(root, port);
  const browser = await chromium.launch();
  try {
    return await runTask(root, task, base, browser, shotDir);
  } finally {
    await browser.close(); srv.close();
  }
}

// ── run a whole backlog (what the CLI calls) ──
export async function runBacklog(root, { only, safeOnly = false, log = () => {} } = {}) {
  const backlogPath = join(root, '.swarm', 'backlog.json');
  if (!existsSync(backlogPath)) throw new Error(`No .swarm/backlog.json in ${root}`);
  const backlog = JSON.parse(readFileSync(backlogPath, 'utf8'));
  let tasks = backlog.tasks || [];
  if (only) tasks = tasks.filter(t => t.id === only);
  if (safeOnly) tasks = tasks.filter(t => (t.class || 'safe') === 'safe');
  const human = (backlog.tasks || []).filter(t => (t.class || 'safe') !== 'safe');

  const shotDir = join(root, '.swarm');
  if (!existsSync(shotDir)) mkdirSync(shotDir, { recursive: true });

  const chromium = loadChromium(root);
  const port = 8900 + Math.floor(Math.random() * 90);
  const base = `http://127.0.0.1:${port}`;
  const srv = await serve(root, port);
  const browser = await chromium.launch();

  const results = [];
  for (const task of tasks) {
    log({ type: 'task-start', task });
    const r = await runTask(root, task, base, browser, shotDir);
    log({ type: 'task-done', result: r });
    results.push(r);
  }
  await browser.close(); srv.close();

  const passed = results.filter(r => r.ok).length;
  const failed = results.length - passed;
  const status = {
    ranAt: new Date().toISOString(),
    project: backlog.project || root.split('/').pop(),
    total: results.length, passed, failed,
    humanQueue: human.map(t => ({ id: t.id, title: t.title })),
    results
  };
  return { status, backlog };
}
