# Swarm

Describe what you want, check the plan, watch a swarm of coding agents build it, then ship or undo each result in one click. Swarm is a panel in your editor, so you never have to read a terminal to know what your agents did.

This is a preview (0.1.0). Read "What works today" before you rely on it.

## The flow

1. **Describe.** Say what you want in plain words.
2. **Plan.** Swarm splits the request into small tasks, one agent each — using the chat model you're signed in to (VS Code / Copilot), or your own agent CLI in editors without that API (Cursor, Antigravity). Nothing runs until you have seen the plan.
3. **Build.** Your runner starts the agents. Each result is checked before it reaches you.
4. **Ship.** Results that passed wait in **Needs you**. Ship one, ship all, or undo a ship. Results that failed offer **Fix it for me** or **Skip**.

Switch to **Pro** at any time for the full picture: the live graph (agent → model → file → gate → ship), the trace of every step a task took, the process editor, repo history and settings.

## Install

Extensions view → `...` menu → **Install from VSIX...** and pick `swarm-panel-0.1.0.vsix`.
Or from a terminal: `code --install-extension swarm-panel-0.1.0.vsix`

Then click **Swarm** in the status bar, or run **Swarm: Open Swarm** from the Command Palette.

### Cursor & Antigravity

Swarm runs in VS Code **and its forks** — Cursor and Antigravity. Install the same `.vsix` (Extensions view → **Install from VSIX…**, or `cursor --install-extension swarm-panel-0.1.0.vsix`). The panel, views and run-watching work exactly the same.

The one difference: those editors don't expose VS Code's built-in Language Model API, so for **planning** set **`swarm.plannerCommand`** to your own agent CLI — Swarm shows the command and runs it in a terminal only after you confirm. Example:

```
claude -p "plan this as .swarm/backlog.json tasks: ${prompt}"
```

This is the point: Swarm is a swarm of **your** agents, not one built-in model.

## What works today

| Part | State |
| --- | --- |
| The panel, Simple and Pro views, walkthrough, light and dark | Works. Follows your editor's light or dark theme. |
| Showing a run | Works. Swarm reads `.swarm/run.json` and redraws when the file changes. With no file it plays a built-in sample, labelled as a sample. |
| Planning from a prompt | In VS Code, uses the Language Model API (a chat model you're signed in to, e.g. Copilot). In Cursor / Antigravity (no such API), set `swarm.plannerCommand` to plan with your own agent CLI. With neither, you get the sample plan and a note saying so. |
| Running agents | Swarm does not ship a runner. Set `swarm.runCommand` to yours. Swarm saves the plan to `.swarm/backlog.json`, shows you the exact command, and runs it in a terminal only after you confirm. |
| Ship and Undo | Run git in a terminal after you confirm the exact command. Ship merges the task's branch (`swarm/<task>`). Undo reverts that merge. |
| Fix it for me | Needs `swarm.retryCommand`. Without it the panel only shows what a retry would do. |
| Open the full diff | Opens `HEAD ↔ swarm/<task>` for a file in the editor's diff view, through the built-in Git extension. |

## The run file

Your runner writes one JSON file. Run **Swarm: Write a Sample Run File** to get a complete example in `.swarm/run.sample.json`. The minimum is:

```json
{
  "project": "storefront",
  "lanes": 2,
  "elapsedMs": 8300,
  "humanQueue": [{ "id": "launch-price", "title": "Set the launch price" }],
  "results": [
    {
      "id": "nav", "title": "Rebuild the nav bar", "lane": 0, "ok": true, "ms": 2100,
      "worker": { "cmd": "claude -p ...", "model": "claude" },
      "diff": { "files": [{ "file": "components/nav.tsx", "added": 14, "removed": 3 }] }
    }
  ]
}
```

Optional fields make the panel richer: `results[].steps`, `results[].learn`, `diff.files[].hunks` (patch excerpts for the Trace view), `agents[]`, `skills[]`, `repo`, `history[]`.

Swarm expects each task's work on a branch named `swarm/<id>`, where `<id>` is the task id.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `swarm.runFile` | `.swarm/run.json` | Where your runner writes results. Must be inside the workspace folder. |
| `swarm.runCommand` | empty | Starts your agents. `${backlog}` and `${runFile}` are filled in. |
| `swarm.shipCommand` | `git merge --no-ff ${branch} -m "swarm: ship [${task}]"` | What Ship runs. |
| `swarm.undoCommand` | reverts the merge commit Ship made | What Undo runs. Needs a shell that understands `$( )`: bash, zsh or PowerShell. |
| `swarm.retryCommand` | empty | What Fix it for me runs. `${task}` is filled in. |
| `swarm.plannerModel` | empty | Model family for planning. Empty uses the first chat model available. |

## What Swarm will not do

- It never runs a command without showing it to you first. Every command appears in a confirmation with **Copy instead** as an option.
- Task ids and branch names come from a file in your workspace and end up in a shell command, so anything that is not a plain name (letters, digits, `. _ - /`) is refused, not quoted.
- In a folder you have not trusted, Swarm only displays a run file. Planning and commands are off.
- When you plan, the model receives your prompt and up to 200 file paths from the folder. It does not receive file contents.
- The panel loads no remote code, fonts or images. Its content security policy allows scripts from this extension only.

## Known limits

- Ship and Undo assume you are on the branch you want to merge into, with a clean working tree. Git will say so if you are not.
- If you undo a ship and later ship the same branch again, git treats the branch as already merged. Revert the revert, or have the agent redo the task on a fresh branch.
- Decisions in the human queue (for example "Set the launch price") are marked done in the panel only. Nothing is written back to your backlog.
- Agent editing, skills, process changes and what-if comparisons in the Pro view are a replay of the loaded run. They do not change how your runner behaves yet.
