#!/usr/bin/env node
/*
 * swarmstand — a local, no-black-box view of what your build agent did.
 *
 * In any repo that has a .swarm/backlog.json:
 *   npx swarmstand            run the gate over the backlog, then open the board
 *   npx swarmstand --swarm    run the full swarm: a worker per task in its own git
 *                             worktree (in parallel), each verified by the gate
 *   npx swarmstand --workers N  parallelism for --swarm (default 2)
 *   npx swarmstand --dry      with --swarm: no-op workers, prove the loop only
 *   npx swarmstand --board    just open the board for the last run
 *   npx swarmstand --run      run the gate, don't open a browser
 *   npx swarmstand --list     list the backlog
 *   npx swarmstand --plan     show safe vs human-gated, run nothing
 *
 * The gate is a fresh headless browser (not an LLM) that checks the live result —
 * 0 console errors, 0 failed requests, your asserts, light/dark — and records the
 * git DIFF of what changed. The board shows all of it.
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { exec } from 'node:child_process';
import { runBacklog } from '../lib/gate.mjs';
import { runSwarm } from '../lib/orchestrator.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = resolve(HERE, '..');
const CWD = process.cwd();
const args = process.argv.slice(2);
const has = f => args.includes(f);
function flagVal(f, dflt){ const i = args.indexOf(f); return i >= 0 && args[i+1] ? args[i+1] : dflt; }

const C = { g:s=>`\x1b[32m${s}\x1b[0m`, r:s=>`\x1b[31m${s}\x1b[0m`, y:s=>`\x1b[33m${s}\x1b[0m`,
  c:s=>`\x1b[36m${s}\x1b[0m`, b:s=>`\x1b[1m${s}\x1b[0m`, d:s=>`\x1b[2m${s}\x1b[0m`, gray:s=>`\x1b[90m${s}\x1b[0m` };

function backlogPath(){ return join(CWD, '.swarm', 'backlog.json'); }
function needBacklog(){
  if (!existsSync(backlogPath())) {
    console.log(C.r('\n  No .swarm/backlog.json here.') + C.gray('\n  swarmstand runs against a repo that has one. See the example in the swarmstand repo.\n'));
    process.exit(2);
  }
}

// shared task-event logger for both the gate and the swarm
function logEvent(ev){
  if (ev.type === 'task-start') process.stdout.write('  ' + C.c('•') + ' ' + C.b(ev.task.id) + C.gray(' — ' + ev.task.title) + '\n');
  else if (ev.type === 'worktree') console.log('      ' + C.gray('worktree ' + ev.branch));
  else if (ev.type === 'worker-start') console.log('      ' + C.gray('worker: ' + ev.cmd));
  else if (ev.type === 'task-done') {
    const r = ev.result;
    if (r.worker && r.worker.cmd) console.log('      ' + (r.worker.code===0?C.g('✔'):C.r('✗')) + ' ' + C.gray('[build] '.padEnd(9)) + 'worker exit ' + r.worker.code);
    for (const s of r.steps) console.log('      ' + (s.ok?C.g('✔'):C.r('✗')) + ' ' + C.gray(('['+s.theme+']').padEnd(9)) + s.name + (!s.ok&&s.detail?C.r('  → '+s.detail):''));
    const d = r.diff || {};
    console.log('      ' + (r.ok?C.g(C.b('PASS')):C.r(C.b('FAIL'))) + C.gray('  · '+r.ms+'ms · ' + (d.files&&d.files.length?('+'+d.added+' −'+d.removed+' in '+d.files.length+' file(s)'):'no diff')) + '\n');
  }
}

// write status + publish screenshots to the board's data dir and the repo
function publish(status){
  const dataDir = join(PKG_ROOT, 'board', 'data');
  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
  writeFileSync(join(dataDir, 'status.json'), JSON.stringify(status, null, 2));
  const shotSrc = join(CWD, '.swarm');
  for (const f of readdirSync(shotSrc)) if (f.startsWith('shot-') && f.endsWith('.png')) copyFileSync(join(shotSrc, f), join(dataDir, f));
  // also leave a copy in the repo for CI / the project's own /swarm page
  writeFileSync(join(shotSrc, 'status.json'), JSON.stringify(status, null, 2));
}

// burndown bar + one-line result summary
function summarize(status){
  const pct = status.total ? Math.round((status.passed/status.total)*100) : 0;
  const w = 22, fill = Math.round(pct/100*w);
  console.log('  ' + C.b('Burndown') + '  ' + C.g('█'.repeat(fill)) + C.gray('░'.repeat(w-fill)) + '  ' + C.b(pct+'%'));
  console.log('  ' + C.b('Result') + '    ' + C.g(status.passed+' passed') + (status.failed?'  '+C.r(status.failed+' failed'):'') + (status.humanQueue.length?'  '+C.y(status.humanQueue.length+' need you'):'') + '\n');
}

async function doRun(){
  needBacklog();
  console.log(C.b('\n  swarmstand') + C.gray('  ·  gate: fresh browser, light+dark, 0 errors  ·  ' + CWD + '\n'));
  const { status } = await runBacklog(CWD, { safeOnly: false, log: logEvent });
  publish(status);
  summarize(status);
  return status;
}

async function doSwarm(){
  needBacklog();
  const workers = Math.max(1, parseInt(flagVal('--workers', '2'), 10) || 2);
  const dry = has('--dry');
  console.log(C.b('\n  swarmstand') + C.gray('  ·  swarm' + (dry?' (dry)':'') + ': ' + workers + ' worker' + (workers>1?'s':'') + ' · worktree per task → gate · ' + CWD + '\n'));
  const { status } = await runSwarm(CWD, { workers, dry, log: logEvent });
  publish(status);
  summarize(status);
  return status;
}

function serveBoard(){
  const MIME = { '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript', '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml' };
  const boardDir = join(PKG_ROOT, 'board');
  const srv = createServer((req, rq) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
    try { const buf = readFileSync(join(boardDir, p)); rq.writeHead(200, {'Content-Type': MIME[p.slice(p.lastIndexOf('.'))]||'application/octet-stream'}); rq.end(buf); }
    catch { rq.writeHead(404); rq.end('404'); }
  });
  const port = 7420;
  srv.listen(port, () => {
    const url = `http://127.0.0.1:${port}/`;
    console.log('  ' + C.b('Board') + '  ' + C.c(url) + C.gray('  (Ctrl-C to stop)\n'));
    const open = process.platform==='darwin'?'open':process.platform==='win32'?'start':'xdg-open';
    exec(`${open} ${url}`);
  });
}

(async () => {
  if (has('--list') || has('--plan')) {
    needBacklog();
    const bl = JSON.parse(readFileSync(backlogPath(), 'utf8'));
    console.log(C.b('\n  '+ (bl.project||'backlog') + '  (' + bl.tasks.length + ' tasks)\n'));
    for (const t of bl.tasks) console.log('   ' + C.gray((t.id||'').padEnd(22)) + ' [' + ((t.class||'safe')==='safe'?C.g('safe'):C.y('human')) + ']  ' + t.title);
    console.log('');
    process.exit(0);
  }
  if (has('--board')) { serveBoard(); return; }
  if (has('--swarm')) { await doSwarm(); if (!has('--run')) serveBoard(); else process.exit(0); return; }
  await doRun();
  if (!has('--run')) serveBoard(); else process.exit(0);
})().catch(e => { console.error(C.r('\n  swarmstand error: ') + (e.message||e) + '\n'); process.exit(3); });
