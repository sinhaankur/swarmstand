#!/usr/bin/env node
/*
 * Stamp the `hello` example into a throwaway git repo in a temp dir and run the
 * swarm against it — so the whole loop (worktree → worker → gate → board) is
 * reproducible with one command, without touching the swarmstand repo:
 *
 *   node examples/hello/make-demo.mjs            # real no-op workers
 *   node examples/hello/make-demo.mjs --dry      # pass straight through to --dry
 *
 * Prints the demo repo path; cd there and run `swarmstand --swarm` yourself too.
 */
import { cpSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = resolve(HERE, '..', '..');
const demo = join(tmpdir(), 'swarmstand-demo-hello');

if (existsSync(demo)) rmSync(demo, { recursive: true, force: true });
mkdirSync(demo, { recursive: true });
cpSync(HERE, demo, { recursive: true, filter: s => !s.endsWith('make-demo.mjs') });

const git = a => execFileSync('git', a, { cwd: demo, stdio: 'ignore' });
git(['init', '-q']);
git(['config', 'user.email', 'demo@swarmstand']);
git(['config', 'user.name', 'swarmstand demo']);
git(['add', '-A']);
git(['commit', '-qm', 'hello demo: initial page']);

console.log('\n  demo repo: ' + demo + '\n');
const passthru = process.argv.slice(2);
execFileSync(process.execPath, [join(PKG_ROOT, 'bin', 'swarmstand.mjs'), '--swarm', '--run', ...passthru], { cwd: demo, stdio: 'inherit' });
