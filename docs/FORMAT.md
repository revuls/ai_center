# AI Center file format

The whole framework lives in `library/`. Each item's **id** is its file name (lowercase with hyphens). The app and the CLI read and write exactly this format, so you can also edit it by hand.

## Common fields (frontmatter)

| Field | Type | Description |
|---|---|---|
| `name` | text | Display name |
| `description` | text | What it does and **when to use it** (read by people and agents) |
| `icon` | emoji | Icon |
| `tags` | list | Free tags |
| `audience` | list | `all`, `dev`, `po`, `qa`, `architecture`, `ux`, `business`, `data`, `ops` |
| `targets` | list | `copilot`, `m365`, `claude`, `chatgpt`, `cursor`, `any` |
| `status` | text | `draft`, `review`, `stable`, `deprecated` (deprecated items are not exported) |
| `version` | text | SemVer recommended |
| `author` | text | Who made it and can answer questions about it. The app fills it in from *Your name* in Settings |
| `area` | text | Tribe, area or department that owns it. The app fills it in from *Your Tribe / Area* in Settings |
| `updated` | text | Date of the last change (the app updates it) |

Unknown fields are preserved on save.

## 💬 Prompt · `prompts/<id>.prompt.md`

```markdown
---
name: Refine an idea into stories
description: Turns an idea into user stories with acceptance criteria.
mode: agent            # ask | edit | agent (Copilot mode)
agent: product-owner   # linked agent (optional)
model: Claude Sonnet 5.5
tools: [search, fetch]
---

# Idea
{{idea: Describe the idea}}
```

Variables: `{{name}}` or `{{name: hint text}}`. Special ones: `{{selection}}` and `{{file}}` (→ `${selection}` / `${file}` in Copilot).

### Generator templates (the prompts behind «Generate with AI»)

Prompts tagged `ai-center-generator` are not exported to AI tools: they are the prompts the app sends when it creates items and workflows with AI. Edit them to change how everything is generated for the whole team. The body is `system`, then a line with only `---`, then `user`.

| Id | Used by | Variables |
|---|---|---|
| `ai-center-generate-item` | «Generate / Improve with AI» on any item | `{{task}}`, `{{mode}}` (`create`/`improve`), `{{type}}`, `{{type_help}}`, `{{best_practices}}`, `{{request}}`, `{{reference}}` (current version or a library example), `{{team_rules}}`, `{{output_format}}` |
| `ai-center-generate-<type>` (optional) | Same, only for one type (`agent`, `skill`, `prompt`, `instruction`, `knowledge`, `mcp`, `hook`); overrides the one above | Same |
| `ai-center-design-workflow` | «Design with AI» for new workflows | `{{goal}}`, `{{catalog}}` (agents, prompts, skills, knowledge, MCP servers and hooks by id), `{{team_rules}}`, `{{best_practices}}`, `{{output_format}}` |
| `ai-center-edit-workflow` | «Edit with AI» in the workflow editor | `{{request}}`, `{{current}}` (the workflow as JSON, without canvas positions), `{{catalog}}`, `{{team_rules}}`, `{{best_practices}}`, `{{output_format}}` |

Workflow answers may include `newItems`: agents, prompts, skills, knowledge, MCP servers or hooks that the flow needs and the library lacks. The app shows them (with the changes to the flow) in a review dialog: only the pieces you check are created, as `draft`, and the workflow stops referencing the ones you uncheck. Nothing is created or changed until you accept.

`{{output_format}}` is the JSON contract the app parses: if you remove it, the app appends it at the end anyway. Deleting a template or marking it `deprecated` falls back to the built-in default. In the «Generate with AI» dialogs, **🔍 Prompt sent to the AI** shows the exact prompt and lets you edit it for a single run.

## 🤖 Agent · `agents/<id>.agent.md`

| Field | Description |
|---|---|
| `model` | Preferred model |
| `tools` | Copilot tools (`search`, `edit`, `runCommands`…) |
| `skills`, `knowledge`, `mcp` | ids of skills, knowledge and MCP servers |
| `handoffs` | ids of agents to pass the work to |
| `starters` | Conversation starters (Copilot M365) |
| `capabilities` | M365 capabilities: `WebSearch`, `OneDriveAndSharePoint`, `GraphConnectors`, `Email`, `TeamsMessages`, `Meetings`, `People`, `CodeInterpreter`, `GraphicArt` |
| `sharepointUrls` | M365 knowledge sources |

The body holds the agent instructions (system prompt).

## 🧩 Skill · `skills/<id>/SKILL.md`

Follows the open **Agent Skills** standard: `name` = id (lowercase with hyphens, ≤ 64), `description` (≤ 1024), optional `license` and `allowed-tools`. AI Center metadata goes in `metadata` (map of strings).

**Skill resources** — every other file in the skill folder (`scripts/`, `templates/`, `references/`, `assets/`…) belongs to the skill:

- Any file type: text files are stored as text, binary files (images, PDFs, spreadsheets…) as base64 in `library.bundle.js`. Limit: 2 MB per file (larger files are skipped with a warning). `.DS_Store`, `.git` and `node_modules` are ignored.
- Exported with the skill to GitHub Copilot (`.github/skills/<id>/`), Claude Code (`.claude/skills/<id>/`), Cursor (`.cursor/skills/<id>/`, linked from the rule) and *Any AI* (`ai/skills/<id>/`). Copilot M365 has no skill folders: the skill text goes into the agent instructions.
- Scripts with a shebang (`#!`) or a shell extension keep the executable bit when exported from the CLI.
- In the app, the skill editor's **📎 Skill resources** panel adds files or whole folders, creates and edits text files, downloads and removes them (removed files are deleted from the folder on save). Importing a folder that contains a `SKILL.md` brings all its files.

```markdown
---
name: adr-writing
description: Documents architecture decisions as ADRs…
metadata:
  title: Architecture Decision Records
  tags: architecture, documentation
  status: stable
---
```

### Evaluation cases · `skills/<id>/evals/evals.json`

Optional. Real tasks that tell whether the skill works. They stay in the library: exports leave `evals/` out.

```json
{
  "target": 90,
  "cases": [
    { "id": "bug-with-issue", "prompt": "Commit message for…",
      "checks": [{ "type": "regex", "value": "^fix(\\(.+\\))?: " }, { "type": "judge", "value": "Explains why the change was needed" }] },
    { "id": "docs-only", "holdout": true, "prompt": "…", "checks": [{ "type": "contains", "value": "docs" }] }
  ]
}
```

- **checks**: `contains`, `not_contains` (ignore case), `regex`, `not_regex` (`^` and `$` match each line; AIs often put a one-line answer between backticks, so start with ``^`?``), `max_words`, and `judge` (an AI decides whether the answer meets the criterion). Prefer the exact ones: they are free and always give the same result.
- **Score**: percentage of checks passed in each case, averaged over the cases. The same cases run without the skill to show what it adds.
- **holdout**: cases the improvement loop never shows to the AI that rewrites the skill. Keep about a third.
- **Loop**: evaluate → rewrite from the failures → evaluate again, always from the best version. It ends on the target, after `patience` rounds without improving, at the round limit or at the AI call limit. A version is proposed only if it scores better and does not get worse on the holdout cases, and it is saved only when a person accepts it (or with `--auto-approve`).
- The AI answers with text, without tools, from an empty folder, and only `SKILL.md` is sent. Skills whose value is in running commands or in their scripts cannot be measured this way. With Claude Code, Copilot CLI and Codex, your personal settings on this machine still apply.

## 📏 Instruction · `instructions/<id>.instructions.md`

| Field | Description |
|---|---|
| `global` | `true` → goes to `copilot-instructions.md`, `CLAUDE.md`, `AGENTS.md` |
| `applyTo` | Comma-separated glob(s), e.g. `**/*.ts,**/*.tsx` |

## 📚 Knowledge · `knowledge/<id>.md`

Extra fields: `kind` (`glossary`, `architecture`, `process`, `guideline`, `domain`, `template`, `reference`) and `source`.

## 🔌 MCP · `mcp/<id>.mcp.json`

```json
{
  "name": "GitHub",
  "description": "…",
  "transport": "http",              // stdio | http | sse
  "url": "https://api.githubcopilot.com/mcp/",
  "command": "npx", "args": ["…"], // if stdio
  "env": { "API_TOKEN": "${input:API_TOKEN}" },
  "headers": {},
  "notes": "Usage notes"
}
```

Never store secrets: use `${input:NAME}`.

## 🪝 Hook · `hooks/<id>.hook.json`

A script the AI tool runs automatically on a lifecycle event (guardrails, formatting, linting, context).

```json
{
  "name": "Block dangerous commands",
  "description": "Blocks destructive shell commands… Use it in every repository where agents can run commands.",
  "event": "preToolUse",          // preToolUse | postToolUse | userPromptSubmit | sessionStart | sessionEnd | stop | subagentStop | preCompact | notification | errorOccurred
  "matcher": "Bash",              // tool events only: regex of tool names
  "command": "",                  // optional; empty = run "script"
  "timeout": 10,                  // seconds
  "script": "#!/usr/bin/env bash\n…" // the editor body
}
```

The script reads the event JSON from stdin, exits `0` to continue and `2` with a reason on stderr to block (Claude Code); Copilot and Cursor read a JSON decision (`permissionDecision` / `permission`) on stdout.

| Event | Claude Code | GitHub Copilot | Cursor |
|---|---|---|---|
| `preToolUse` | `PreToolUse` | `preToolUse` | `beforeShellExecution` / `beforeMCPExecution` / `beforeReadFile` (by matcher) |
| `postToolUse` | `PostToolUse` | `postToolUse` | `afterFileEdit` (no matcher or `Edit`/`Write`) |
| `userPromptSubmit` | `UserPromptSubmit` | `userPromptSubmitted` | `beforeSubmitPrompt` |
| `sessionStart` / `sessionEnd` | `SessionStart` / `SessionEnd` | `sessionStart` / `sessionEnd` | — |
| `stop` | `Stop` | — | `stop` |
| `subagentStop`, `preCompact`, `notification` | ✔ | — | — |
| `errorOccurred` | — | `errorOccurred` | — |

**In workflows**: list hook ids in the workflow's `hooks` field (*Guardrail hooks* in the editor). The Runner enforces them in every Claude Code step (run-only `--settings`, nothing written to the repository); the `serve` bridge reads them by id from its own library, so the page never sends scripts. New workflows start with every stable hook tagged `guardrail`.

**In a step**: a step's `hooks` field adds hooks for that step only (e.g. lint after edits in the implementation step, stricter rules in a deploy step). They are applied **on top of** the workflow guardrails: a step can never switch a guardrail off. Only agent steps take hooks (Claude Code engine). In exported files every library hook is installed for the whole repository, so per-step scoping only exists in the Runner; runbooks list each step's own hooks.

Exported to `.claude/settings.json` + `.claude/hooks/<id>.sh`, `.github/hooks/ai-center.json` + `.github/hooks/scripts/<id>.sh`, `.cursor/hooks.json` + `.cursor/hooks/<id>.sh`. If your repository already has `.claude/settings.json`, merge the `hooks` block instead of overwriting it.

## ✅ Best practices and quality checks

Every type has a short list of best practices (`BEST_PRACTICES` in `assets/js/core.js`, explained in `library/knowledge/ai-asset-best-practices.md`). The same list is:

- sent to the AI in «Generate / Improve with AI» (`{{best_practices}}`),
- shown in each editor (✅ *Best practices*),
- checked by `node cli/aic.mjs lint` and the editor's 🩺 *Quality* card where it can be verified automatically (description says when to use it, prompt variables and output format, agent structure, skill length, global instruction size, pinned MCP versions, https, plain-text secrets, hook event/timeout/shebang/dangerous commands).

## 🔀 Workflow · `workflows/<id>.workflow.json`

```json
{
  "name": "…", "description": "…",
  "hooks": ["block-dangerous-commands", "protect-secret-files"],   // guardrails for every agent step (optional)
  "inputs": [
    { "name": "idea", "label": "Idea", "description": "…", "required": true },
    { "name": "spec", "label": "Spec", "type": "file" },
    { "name": "refs", "label": "References", "type": "folder", "pattern": "**/*.md" }
  ],
  "nodes": [
    { "id": "start", "type": "start", "title": "Start", "x": 40, "y": 200 },
    { "id": "n1", "type": "step", "title": "Refine", "agent": "product-owner", "prompt": "refine-idea",
      "skills": [], "knowledge": [], "mcp": [], "hooks": [], "instructions": "Use {{idea}}", "deliverable": "…",
      "outputKey": "stories", "context": "prev", "model": "opus", "vars": { "idea": "{{idea}}" },
      "contextFiles": ["src/**/*.ts", "docs/architecture/"],
      "files": ["docs/stories/{{idea_slug}}.md"], "x": 260, "y": 180 },
    { "id": "h1", "type": "human", "title": "Approval", "owner": "PO", "instructions": "…" },
    { "id": "c1", "type": "condition", "title": "OK?", "question": "…", "agent": "…" },
    { "id": "k1", "type": "check", "title": "Run tests", "command": "npm test", "timeout": 600, "outputKey": "tests" },
    { "id": "end", "type": "end", "title": "End", "instructions": "(optional) consolidation", "deliverable": "…" },
    { "id": "note", "type": "note", "text": "…" }
  ],
  "edges": [{ "id": "e1", "from": "start", "to": "n1", "label": "optional" }],
  "notes": "Workflow README"
}
```

### Execution semantics

- Execution starts at the `start` nodes. A node runs when its pending predecessors have finished (allows parallel branches that join).
- **step**: composes the prompt = agent role + global instructions + skills + knowledge + MCP + inputs + previous results (`context`: `prev` | `all` | `none`) + instructions + prompt (with `vars`) + deliverable.
- **human**: stops and shows the result of the previous step; with `"context": "all"`, every result so far, newest first and without replaced ones. Approve → outputs without a rejection label. Reject → outputs labelled `changes`/`rejected`/`no` (or the previous step) with the feedback.
- **condition**: the AI answers with one of the output labels on its first line; if it does not match, a person is asked.
- **check**: runs `command` (bash; cmd on Windows) in the run's working folder (`--cwd` in the CLI, the Runner's working folder with `serve`), with `timeout` seconds (default 600). Exit code 0 follows the outputs not labelled as failure; anything else follows the outputs labelled `fail` (also `ko`, `error`, `fix`, `retry`, `back`, `changes`…) and gives their target the command output as feedback. With no `fail` output, a failing check stops the run. The `serve` bridge only runs commands of saved workflows in its own library (the page sends the workflow and node ids, never a command); without the bridge, the Runner shows the command and asks a person for the result. Exported runbooks tell the agent to run the command and follow pass/fail. The command can name three folders, also in the app: `{{run_files}}` (files produced so far in the run), `{{run_inputs}}` (text files given as inputs, each in a folder named after its input) and `{{project_dir}}` (the folder of the project, or the common library). The first two are temporary copies, deleted after the check. Put them between double quotes; no other `{{variable}}` is replaced. Scripts of a project do not travel with `export`.
- **end**: if it has `instructions`, an agent consolidates the final result.
- **files** (steps and end): files the step must produce, as relative paths (`{{variables}}` allowed). See *Output files* below.
- **contextFiles** (steps, decisions and end): files or folders the step reads as context. See *Input and context files* below.
- Variables: `{{input}}`, `{{outputKey}}`, `{{prev}}`, `{{steps.<id>.output}}`.
- Limit of 5 iterations per node to avoid infinite loops. A loop that uses them all ends the run with status `error`; it is never reported as completed.
- **model** (steps, decisions and end): optional. Each one runs with the first model its engine can run, in this order: node > prompt > agent > model of the run (`--model`, or the one picked in the Runner). `--force-model`, or the matching box in the Runner, ignores the first three.
  - Claude engines accept ids (`claude-opus-5-6`) and display names (`Claude Opus 5.6`); Claude Code also accepts aliases (`opus`).
  - The other engines use a preferred model only if it is in their list (`models` in `ai-center.json`, or the list loaded from the provider). An exact id set on the node is always sent.
- Without a terminal (cron, CI) a human review is never approved by itself: the run stops with status `pending-review`. `--auto-approve` approves every review.
- From the CLI, agents with tools can edit files and run commands in `--cwd`. `--read-only` prevents it (Claude Code, Copilot CLI and Codex); `check` nodes still run. Use it when they read documents from others. In the app that permission is off unless you turn it on.
- Exit codes of `aic run`: `0` completed, `1` error, `2` waiting for a human review.

### Input and context files

**File/folder inputs** — an input with `"type": "file"` or `"type": "folder"` (optional `"pattern"` glob to filter a folder) takes files instead of text:

- `{{spec}}` is replaced by the content of the files (each one under a `### path` heading in a fenced block); `{{spec.paths}}` gives the list of paths.
- If no step references the input, its content is attached to **every** step as *Input files*.
- **Binary files** (images, PDF, Office documents…) are not pasted as text: they travel as **attachments** with the steps that reference the input (or every step, if none does). The Anthropic API receives images and PDF; OpenAI-compatible and Azure receive images; Claude Code, Copilot CLI and Codex get them saved in a temp folder they can read, with the paths in the prompt. With the manual engine, attach them to your chat yourself. Limits: 5 MB per file, 8 MB and 10 files per input. They are not stored in the run history, so a run reopened later no longer has them.
- **App**: the runner shows *Choose file(s)* / *Choose folder*. **CLI**: `--input spec=@docs/spec.md`, `--input refs=@docs/` (`@` also works for text inputs). **Agents**: the runbook asks for the path and tells them to read it.

**Context files per step** — `contextFiles` lists files, folders (`docs/`) or globs (`src/**/*.ts`, `*.{md,txt}`) relative to a base folder, usually your repository. `{{variables}}` are allowed and a variable may hold several comma-separated paths (e.g. a text input `suspects` = `src/auth/, src/session.ts`); empty variables are ignored.

- **App**: the runner asks for the *Context files folder* (choose your repository); matching files are attached to the step prompt.
- **CLI**: files are read from `--context-dir` (default `--cwd` or the current folder). Agentic providers (`copilot`, `claude-code`) read the files themselves; force inlining with `--inline-context`.
- **Agents with tools**: the runbook lists them as *Read first*. Without a folder or reader, the prompt also lists them under *Read these files first*.

Common rules: only text files are read as text (binary files of file/folder inputs go as attachments, see above; context files are text only); `.git`, `node_modules`, `dist`, `build`, `vendor`, `.venv`, `runs`… are skipped; paths with `..` or absolute paths are rejected; limits of 60 files, 60,000 characters per file and 240,000 in total (the rest is truncated or omitted and flagged in the prompt). Patterns that match nothing are reported as warnings.

### Output files

When a step declares `files`, its prompt asks the AI to return **each file complete** in its own fenced block tagged with the path:

`````text
````markdown file=docs/design/technical-design.md
# Technical design
…
````
`````

- Use four backticks so the file itself can contain code blocks.
- The engine extracts every `file=<path>` block from the answer (even undeclared ones). Absolute paths, `..` and drive letters are rejected.
- **App**: the run shows *Generated files* (view, download, ZIP, or *Write to folder…* into your repository). With the folder connected they are also saved in `runs/<run>/files/`.
- **CLI**: files go to `runs/<run>/files/`; add `--write-files <dir>` to also write them into a folder (e.g. your repository).
- **Agents with tools** (Copilot agent mode, coding agent, `--provider copilot` / `claude-code`): the runbook tells them to create the files directly in the repository.
- Declared files that the AI did not return are listed as *Missing files* in the report.

## ⏰ Schedule · `schedules/<id>.schedule.json`

Runs a workflow, or evaluates or improves a skill, at fixed times on this computer.

```json
{
  "name": "Morning summary", "workflow": "meeting-to-actions", "cron": "0 9 * * 1-5",
  "inputs": { "meeting": "@/Users/me/notes/today.md" },
  "provider": "claude-code", "model": "sonnet", "cwd": "/Users/me/my-repo",
  "autoApprove": false, "maxMinutes": 120, "notify": "always"
}
```

- For a skill, replace `workflow` and `inputs` with `"skill": "<id>", "action": "improve"` (or `eval`), and optionally `judgeModel`.
- **cron**: minute, hour, day, month, weekday, in the local time of the computer. Lists, ranges, steps, names (`mon-fri`) and `@hourly`, `@daily`, `@weekly`, `@monthly`. With both day and weekday set, either one is enough.
- **Turning it on** is per computer (`aic schedule on <id>` or the switch in **Schedules**) and creates a LaunchAgent in `~/Library/LaunchAgents`. On other systems the command prints the line for `crontab`.
- **Editing the file turns it off in practice**: a schedule runs only as it was when someone turned it on. After a change, also one that comes from Git, review it and turn it on again. This covers the schedule file, not the workflow it launches.
- **Asleep or off**: launchd runs a missed schedule when the computer wakes up, once. If it was off or you were signed out, that run is lost.
- **Never two at once**: if the previous run of the same schedule is still going, the new one is skipped. `maxMinutes` stops a run that hangs.
- **Human reviews** stop the run as `pending-review` unless `autoApprove` is true. Answer it in **Runs** or **Schedules**, or with `aic resume`, and the run continues from there (see below). While it waits, the schedule keeps launching new runs.
- **API engines** (`anthropic`, `openai`, `azure`) are not accepted: scheduled runs do not see the keys of your terminal, and AI Center does not write them to disk.
- **Agents with tools** can edit files and run commands in `cwd` with nobody watching. Point it at a separate checkout when in doubt.
- Results: `runs/schedules/<id>/`, with `history.jsonl` and one folder per run.

## 👥 Project · `projects/<id>/project.json`

What one squad uses. `projects/` sits next to `library/`, and each project can hold the same folders as the library (`agents/`, `skills/`, `knowledge/`…) with its own pieces.

```json
{
  "name": "Payments", "description": "…", "area": "Operations", "owners": ["Payments squad"],
  "uses": ["workflow:bugfix", "agent:architect"],
  "targets": ["copilot"]
}
```

- **uses**: common items, as `type:id`. The ones they need (agents, prompts, skills, knowledge, MCP servers and hooks) come along. Handoffs do not: a handoff to an agent the project does not use is left out.
- **Own pieces** are always included. With the same type and id as a common item, the project's version wins **also inside the common agents and workflows**: a `knowledge/glossary.md` in the project is the glossary every agent reads there.
- **Mandatory**: global instructions and stable hooks tagged `guardrail` are in every project, and the hooks apply to all its workflows. They cannot be replaced (`lint` reports an error and the common one is used).
- Replace knowledge freely. Replacing other types gives a warning, because that piece stops receiving the common improvements.
- **targets**: default targets of `export`: `copilot`, `m365`, `claude`, `cursor`, `generic`.
- **area** and **owners** are informative.
- `--project <id>` works in `list`, `lint`, `export`, `runbook`, `run`, `resume` and `new`; other commands refuse it. `lint` without it checks the common library and every project.
- In the app, the selector at the top does the same as `--project`. **➕ New project…** creates `project.json` from a form (with the folder connected or through `serve`). **Share**, on an own item, moves its files to `library/` and adds it to the project's `uses`; the other projects then add it to theirs. It refuses items that replace a common one or need another item that is only in the project. **Edit project** changes `project.json` with the same form; the folder name does not change. The pieces are read-only there while a project is selected; creating items, schedules and skill evaluations need *Whole library*.
- A run remembers its project, so `resume` does not need the flag.

## Resuming a run

A run launched by the CLI or a schedule that stops at a human review keeps the exact point in `run.json` (`state`, `pending`, `settings`). `pending.json` marks the folder as waiting.

```bash
node cli/aic.mjs resume                                   # what is waiting
node cli/aic.mjs resume runs/<folder>                     # answer in the terminal
node cli/aic.mjs resume runs/<folder> --approve           # also --changes "…", --option "…", --discard
```

- The steps before the review are not repeated, and the run keeps its inputs, engine, model and working folder. Flags such as `--model` replace the saved ones.
- One answer is for one review: the next one stops the run again.
- Agents, prompts and skills are read again, so their latest version is used. If the steps or connections of the workflow changed, the run is refused.
- A run that fails in a step can be retried from that step with `aic resume <folder>`. The step starts again from the beginning, so check the working folder for half-made changes.
- Runs started in the app wait in the page and are not saved until they end: closing the tab still loses them.

## Other files

- `ai-center.json`: workspace configuration (`workspace`, `description`, `defaultTargets`, `areas` (shared list of Tribes/Areas suggested in the editor), `models` (models offered per engine, e.g. `{ "copilot": ["…"], "claude": ["opus", "sonnet"] }`), `organization`, `websiteUrl`, `privacyUrl`, `termsUrl`, `accentColor`).
- `library.bundle.js`: generated snapshot of the library and the projects (do not edit). Regenerate with `node cli/aic.mjs bundle`.
- `runs/<date>-eval-<skill>/` and `runs/<date>-improve-<skill>/`: `result.json` and `REPORT.md`.
- `runs/<date>-<workflow>/`: `run.json`, `REPORT.md` and one file per step.
