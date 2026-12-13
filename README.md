<div align="center">

# swarmstand

### Watch a swarm of AI agents build your code — and verify every change before it ships.

[**▶ Live demo**](https://sinhaankur.github.io/swarmstand/swarm/) &nbsp;·&nbsp; [**About**](https://sinhaankur.github.io/swarmstand/) &nbsp;·&nbsp; MIT &nbsp;·&nbsp; Node + Playwright

![The swarmstand dashboard in motion — agents calling an LLM, the files they touch flowing through a verify gate, and what ships](docs/swarm.gif)

</div>

---

Agents build in parallel, each in its own git worktree. A **verify gate** — a fresh
headless browser, **not an LLM** — checks the live result. A living dashboard shows you
the agents, the LLM they call, the files they touch, the gate, and exactly what ships.

**An agent shouldn't grade its own homework.** swarmstand is the layer that makes running
agents unattended *safe*: you always see the diff, and nothing passes on a summary.

## Try it in 30 seconds

```sh
npx swarmstand --swarm    # run a swarm of workers, each gated, then open the board
```

Or just **[open the live dashboard](https://sinhaankur.github.io/swarmstand/swarm/)** — it runs a sample swarm right in your browser.

## How it works

**Orchestrator → workers → gate → ship.**

1. **Workers, in parallel.** Every task gets a worker in its own git worktree (`swarm/<id>`), so N run at once without touching each other or your working tree.
2. **Pluggable agents.** A worker is any shell command — `claude -p`, a script, your own agent CLI. swarmstand is model-agnostic. It's told which task it owns via `SWARM_TASK`, `SWARM_ROUTE`, `SWARM_TOUCHES`.
3. **The gate is plain code.** A fresh browser verifies each worktree: `0 console errors`, `0 failed requests`, your asserts, in **light and dark**. An LLM never grades its own work.
4. **You decide what ships.** Failures surface first, then human decisions, then the verified work. Worktrees are torn down after; the repo is left pristine.

## The dashboard

The **[live dashboard](https://sinhaankur.github.io/swarmstand/swarm/)** visualizes a run as a living graph — agents, the LLM, the files, the gate, the ship — with an agent rail, a flow view, and an **agent editor** where you shape each agent (model, instructions, skills, allowed files, definition-of-done) and improve it from its gate failures.

<div align="center">

![The board — the diff front and centre, with checks, activity and screenshots](docs/hero-board.png)

</div>

The board puts the **diff** front and centre (never behind a toggle) — it's the control point, not a log to skim — alongside the checks, a plain-English activity log, and the screenshots the gate captured.

## In your editor — VS Code, Cursor, Antigravity

The dashboard also ships as an editor extension ([`extension/`](extension)) — describe
what you want, see the plan, watch the swarm build it, then ship or undo each result
in one click, without leaving the editor. It runs in **VS Code and its forks** (Cursor,
Antigravity): the same `.vsix`, the same panel.

- **Planning** uses VS Code's built-in model (Copilot) where available; in Cursor /
  Antigravity you set `swarm.plannerCommand` to **your own agent CLI** — a swarm of
  your agents, not one built-in model.
- **Nothing runs on its own.** Every command (plan, run, ship, undo) is shown and runs
  in a terminal only after you confirm.

Build it: `cd extension && npx @vscode/vsce package`. See [`extension/README.md`](extension/README.md).

## The backlog

Point it at any repo with a `.swarm/backlog.json` — machine-checkable definitions of "done":

```json
{
  "project": "my-app",
  "run": "claude -p \"$SWARM_TITLE\"",
  "tasks": [
    {
      "id": "add-faq",
      "title": "FAQ section is present and opens",
      "class": "safe",
      "touches": ["index.html"],
      "route": "/",
      "themes": ["light", "dark"],
      "asserts": [
        { "kind": "count", "selector": "#faq .qa", "equals": 6, "desc": "6 FAQ items" },
        { "kind": "click", "selector": "#faq .qa:first-child .q", "thenHasClass": "#faq .qa:first-child", "class": "open", "desc": "FAQ opens" }
      ]
    }
  ]
}
```

`class: "safe"` = the gate may verify it; `"human"` = it waits on a person. Assert kinds:
`count` · `exists` · `textContains` · `textNotContains` · `click`.

## Commands

```sh
npx swarmstand --swarm                # a worker per task, in parallel, each gated → board
npx swarmstand --swarm --workers 4    # set parallelism (default 2)
npx swarmstand --swarm --dry          # no-op workers — prove the loop without an agent
npx swarmstand                        # gate the backlog in place, then open the board
npx swarmstand --board                # just open the board for the last run
npx swarmstand --list | --plan        # list the backlog / show safe vs human-gated
```

Needs [Playwright](https://playwright.dev) (project-local or global) and Node 18+.

## Examples

| | |
|---|---|
| [`examples/hello`](examples/hello) | A self-contained swarm demo — `node examples/hello/make-demo.mjs` |
| [`examples/hello-agent`](examples/hello-agent) | A **real** `claude -p` worker building a section, gated |
| [`examples/certifold`](examples/certifold) | A real-world backlog |

---

<div align="center">

Built to the design bar of [sinhaankur.com](https://www.sinhaankur.com). MIT.

</div>
