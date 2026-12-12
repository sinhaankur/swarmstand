#!/usr/bin/env node
/*
 * Real-agent demo. Stamps examples/hello-agent into a throwaway git repo and
 * runs the swarm — where the worker is `claude -p`, a real coding agent, building
 * the missing FAQ section in its own worktree. The gate then verifies it.
 *
 *   node examples/hello-agent/make-demo.mjs          # 1 worker (the agent)
 *
 * Requires the `claude` CLI on PATH. Prints the demo repo path.
 */
import { cpSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = resolve(HERE, '..', '..');
const demo = join(tmpdir(), 'swarmstand-demo-hello-agent');

if (existsSync(demo)) rmSync(demo, { recursive: true, force: true });
mkdirSync(demo, { recursive: true });
cpSync(HERE, demo, { recursive: true, filter: s => !s.endsWith('make-demo.mjs') });

const git = a => execFileSync('git', a, { cwd: demo, stdio: 'ignore' });
git(['init', '-q']);
git(['config', 'user.email', 'demo@swarmstand']);
git(['config', 'user.name', 'swarmstand demo']);
git(['add', '-A']);
git(['commit', '-qm', 'hello-agent demo: page with FAQ missing']);

console.log('\n  demo repo: ' + demo + '\n');
const passthru = process.argv.slice(2);
execFileSync(process.execPath, [join(PKG_ROOT, 'bin', 'swarmstand.mjs'), '--swarm', '--workers', '1', '--run', ...passthru], { cwd: demo, stdio: 'inherit' });
