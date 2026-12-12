# swarmstand

**A local, no-black-box view of what your build agent did.**

[**Live site →**](https://sinhaankur.github.io/swarmstand/) · MIT · runs anywhere with Node + Playwright

When an AI agent builds something, you want to see *what it actually did* before you trust it.
swarmstand runs your backlog through a **verify gate** — a fresh headless browser (not an LLM)
that checks the live result — and shows you the **diff, the checks, and the screenshots** in one
crafted board. Runs locally, from a shell, against any repo.

![the swarmstand board — a radial run-visualization with a GitHub-style diff viewer](site/img/board-dark.png)

## Why

The single most important surface for a coding agent is the **diff** — it's the control point,
not a log to skim. swarmstand puts the diff front-and-centre (never behind a toggle), alongside
an honest verify gate, so "done" means *verified*, not *claimed*.

- **The gate is plain code, not AI.** An LLM shouldn't grade its own homework. The gate opens a
  fresh browser and checks: `0 console errors`, `0 failed requests`, your asserts, in light **and**
  dark. Nothing passes on a summary.
- **Supervise, don't report.** Failures surface first ("needs you"), then anything waiting on a
  human decision, then the verified work.
- **One source of truth.** The card, the diff and the status never disagree.

## Use it

In any repo that has a `.swarm/backlog.json`:

```sh
npx swarmstand            # run the gate over the backlog, then open the board
npx swarmstand --board    # just open the board for the last run
npx swarmstand --run      # run the gate, no browser
npx swarmstand --list     # list the backlog
npx swarmstand --plan     # show safe vs human-gated; run nothing
```

Needs [Playwright](https://playwright.dev) available (project-local or global) and Node 18+.

## The backlog

A backlog is machine-checkable task definitions — what "done" means, as asserts the gate can run:

```json
{
  "project": "my-app",
  "tasks": [
    {
      "id": "add-faq",
      "title": "FAQ section is present and opens",
      "class": "safe",                       // safe = the gate may verify it; "human" = needs a decision
      "touches": ["index.html"],             // files the task changed → the diff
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

Assert kinds: `count` · `exists` · `textContains` · `textNotContains` · `click` (`thenHasClass` / `thenTextIs`).
See [`examples/certifold`](examples/certifold) for a real one.

## What it shows per task

- **Diff** — the git diff of the touched files (syntax-coloured, `+added −removed`), front and centre.
- **Checks** — every assert, in each theme, pass/fail with detail.
- **Activity** — a plain-English log: built → verified → result.
- **Screens** — the screenshots the gate captured (light + dark).

## How it fits a swarm

swarmstand is the **watch + review** surface for an agent build loop (orchestrator → workers →
**gate** → ship). It's the part that makes running agents unattended *safe* — you can always see,
in a diff, exactly what was done. Pairs with worktree-per-worker isolation for true parallelism.

Built to the design bar of [sinhaankur.com](https://www.sinhaankur.com). MIT.
