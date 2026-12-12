/*
 * swarmstand — the orchestrator.
 *
 * The swarm half of orchestrator → workers → gate → ship.
 *
 *   1. Read .swarm/backlog.json. Only 'safe' tasks go to the swarm; 'human'
 *      tasks surface as a queue for a person (same rule the gate uses).
 *   2. For each safe task, spawn a WORKER in its own git worktree (branch
 *      swarm/<id>). The worker is a pluggable shell command — swarmstand is
 *      model-agnostic. The command's CWD is the worktree; SWARM_* env tells it
 *      which task it owns.
 *   3. Run the existing verify GATE against that worktree, so what's checked is
 *      the worker's actual output, in a fresh browser, light + dark.
 *   4. Collect results, tear the worktree down. Up to `workers` run at once.
 *
 * --dry swaps the real worker for a no-op so the whole loop (worktrees →
 * scheduling → gate → status) can be proven without any agent wired in.
 */

import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { gateOne } from './gate.mjs';
import { isGitRepo, baseRef, addWorktree, discardWorktree, pruneAll } from './worktree.mjs';

// Run one worker command to completion. Resolves with {code, ms, dry}.
function runWorker(cmd, cwd, task, log) {
  return new Promise(resolve => {
    const started = Date.now();
    if (!cmd) { // no command → dry/no-op worker (the task is pre-built in the tree)
      resolve({ code: 0, ms: 0, dry: true });
      return;
    }
    log({ type: 'worker-start', task, cmd });
    const child = spawn(cmd, {
      cwd, shell: true,
      env: { ...process.env, SWARM_TASK: task.id, SWARM_TITLE: task.title || '', SWARM_ROUTE: task.route || '/', SWARM_TOUCHES: (task.touches || []).join(' ') },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { out += d; });
    child.on('close', code => resolve({ code, ms: Date.now() - started, dry: false, output: out.slice(-2000) }));
    child.on('error', err => resolve({ code: 1, ms: Date.now() - started, dry: false, output: String(err.message || err) }));
  });
}

// Build + gate a single task inside its own worktree. Returns a gate result
// augmented with the worker's info; never throws (failures become a failed result).
async function runOne(root, task, defaultCmd, shotDir, log) {
  const cmd = task.run || defaultCmd || null;
  let wt = null;
  try {
    wt = addWorktree(root, task.id, baseRef(root));
    log({ type: 'worktree', task, dir: wt.dir, branch: wt.branch });

    const worker = await runWorker(cmd, wt.dir, task, log);
    log({ type: 'worker-done', task, worker });

    // the gate runs against the worktree so it checks the WORKER'S output
    const result = await gateOne(wt.dir, task, shotDir);
    result.worker = { cmd, code: worker.code, ms: worker.ms, dry: worker.dry, output: worker.output };
    // a non-zero worker exit is itself a failure, even if the page happened to pass
    if (worker.code !== 0) {
      result.ok = false;
      result.steps.unshift({ theme: 'build', name: 'worker exited 0', ok: false, detail: `exit ${worker.code}` });
    }
    return result;
  } catch (e) {
    return {
      id: task.id, title: task.title, class: task.class || 'safe', route: task.route,
      ok: false, ms: 0, steps: [{ theme: 'build', name: 'ran in worktree', ok: false, detail: String(e.message || e).slice(0, 120) }],
      activity: [{ step: 'result', label: 'Swarm error', note: String(e.message || e).slice(0, 120) }],
      diff: { files: [], patch: '', added: 0, removed: 0 }, screenshots: [], worker: { cmd, code: -1, dry: false },
    };
  } finally {
    if (wt) discardWorktree(root, task.id);
  }
}

// A tiny fixed-size worker pool: at most `n` tasks building + gating at once.
// Each lane is a worker; its index is passed to fn so results can be grouped by worker.
async function pool(items, n, fn) {
  const results = new Array(items.length);
  let next = 0;
  const lane = async (laneId) => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i, laneId);
    }
  };
  const width = Math.max(1, Math.min(n, items.length));
  await Promise.all(Array.from({ length: width }, (_, k) => lane(k)));
  return results;
}

/**
 * Run the backlog as a swarm.
 * @param {string} root  repo root containing .swarm/backlog.json
 * @param {object} opts  { workers=2, dry=false, only, log }
 * @returns { status }   same shape the board/gate produce, plus per-task .worker
 */
export async function runSwarm(root, { workers = 2, dry = false, only, log = () => {} } = {}) {
  if (!isGitRepo(root)) throw new Error(`Not a git repo: ${root}. The swarm builds each task in its own git worktree.`);

  const backlogPath = join(root, '.swarm', 'backlog.json');
  if (!existsSync(backlogPath)) throw new Error(`No .swarm/backlog.json in ${root}`);
  const backlog = JSON.parse(readFileSync(backlogPath, 'utf8'));

  const all = backlog.tasks || [];
  let safe = all.filter(t => (t.class || 'safe') === 'safe');
  if (only) safe = safe.filter(t => t.id === only);
  const human = all.filter(t => (t.class || 'safe') !== 'safe');
  // --dry ignores any configured command so nothing external runs
  const defaultCmd = dry ? null : (backlog.run || null);

  const shotDir = join(root, '.swarm');
  if (!existsSync(shotDir)) mkdirSync(shotDir, { recursive: true });

  pruneAll(root); // clear any leftovers from a crashed run before we start
  log({ type: 'swarm-start', total: safe.length, workers, dry });

  const laneWidth = Math.max(1, Math.min(workers, safe.length));
  const results = await pool(safe, workers, async (task, _i, laneId) => {
    log({ type: 'task-start', task, lane: laneId });
    const r = await runOne(root, task, dry ? null : task.run || defaultCmd, shotDir, log);
    r.lane = laneId;          // which worker ran it (0-based)
    log({ type: 'task-done', result: r });
    return r;
  });

  pruneAll(root); // belt-and-suspenders cleanup

  const passed = results.filter(r => r.ok).length;
  const failed = results.length - passed;
  const status = {
    ranAt: new Date().toISOString(),
    mode: dry ? 'swarm-dry' : 'swarm',
    workers,
    lanes: laneWidth,         // how many worker lanes actually ran in parallel
    project: backlog.project || root.split('/').pop(),
    total: results.length, passed, failed,
    humanQueue: human.map(t => ({ id: t.id, title: t.title })),
    results,
  };
  return { status, backlog };
}
