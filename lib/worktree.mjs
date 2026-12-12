/*
 * swarmstand — git worktree lifecycle.
 *
 * Each worker gets its own worktree so N tasks can build in parallel without
 * stepping on each other's files or the user's working tree. A worktree is a
 * second checkout of the same repo sharing one .git — cheap to make, cheap to
 * throw away. Branch per task: swarm/<taskid>.
 *
 * Nothing here runs an LLM; it's plumbing the orchestrator stands on.
 */

import { execFileSync } from 'node:child_process';
import { rmSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const git = (root, args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }).trim();
// quiet form: swallow both the throw AND git's stderr (expected misses — a worktree
// that isn't there yet, a branch already gone — are normal during cleanup).
const gitQuiet = (root, args) => { try { return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };

export function isGitRepo(root) {
  return gitQuiet(root, ['rev-parse', '--is-inside-work-tree']) === 'true';
}

/** The ref a worktree should branch from: current HEAD of the repo. */
export function baseRef(root) {
  return gitQuiet(root, ['rev-parse', 'HEAD']) || 'HEAD';
}

/** Where swarmstand keeps its worktrees for a repo (outside the repo, so they never get served or scanned). */
export function worktreeHome(root) {
  const slug = root.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(-60);
  const dir = join(tmpdir(), 'swarmstand-worktrees', slug);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Create a fresh worktree for a task, branched from `base`.
 * Returns the absolute path to the worktree root (where the gate will run).
 * Idempotent: a stale worktree/branch from a previous run is removed first.
 */
export function addWorktree(root, taskId, base = baseRef(root)) {
  const branch = `swarm/${taskId}`;
  const dir = join(worktreeHome(root), taskId);

  // clean any leftovers from a crashed prior run
  removeWorktree(root, taskId);

  // a branch may still linger even after its worktree is gone
  gitQuiet(root, ['branch', '-D', branch]);

  git(root, ['worktree', 'add', '--quiet', '-b', branch, dir, base]);
  return { dir, branch, base };
}

/** Remove a task's worktree (and its working files). Safe to call when it doesn't exist. */
export function removeWorktree(root, taskId) {
  const dir = join(worktreeHome(root), taskId);
  // --force: drop even if the worktree has uncommitted changes (expected — the worker built there)
  gitQuiet(root, ['worktree', 'remove', '--force', dir]);
  if (existsSync(dir)) { try { rmSync(dir, { recursive: true, force: true }); } catch {} }
  gitQuiet(root, ['worktree', 'prune']);
}

/** Tear down a task's worktree AND its branch — a full clean once results are collected. */
export function discardWorktree(root, taskId) {
  removeWorktree(root, taskId);
  gitQuiet(root, ['branch', '-D', `swarm/${taskId}`]);
}

/** Belt-and-suspenders: prune any swarm/* worktrees/branches left behind across runs. */
export function pruneAll(root) {
  gitQuiet(root, ['worktree', 'prune']);
  const branches = gitQuiet(root, ['for-each-ref', '--format=%(refname:short)', 'refs/heads/swarm'])
    .split('\n').map(s => s.trim()).filter(Boolean);
  for (const b of branches) gitQuiet(root, ['branch', '-D', b]);
}
