# ✦ AI Center

**The team framework for working with AI.** Store in files everything that makes AI work well in your context —prompts, agents, skills, instructions, knowledge, MCP tools and workflows— and take it to **GitHub Copilot**, **Copilot M365**, Claude, Cursor or any AI in one click.

- 📁 **100% files** (`.md` with frontmatter and `.json`): versionable in Git, reviewable in PRs. No database.
- 🖱 **No installation**: open `index.html` with a double click. No server, no dependencies.
- 🔀 **Visual workflows**: drag agents, prompts, skills, knowledge, MCP, human reviews and decisions onto a canvas.
- ▶ **E2E execution**: in the app (manual for Copilot M365, APIs or simulation), from the CLI (Copilot CLI, Claude Code, Codex, Anthropic, OpenAI, Azure OpenAI, Ollama) or by an agent (Copilot in agent mode, Copilot coding agent).
- 📦 **Native export**: `.github/agents`, `prompts`, `skills`, `instructions`, `copilot-instructions.md`, `.vscode/mcp.json`, `AGENTS.md`, M365 declarative agents (manifest + `declarativeAgent.json` + icons), `.claude/`, `.cursor/`.
- 🩺 **Governance**: quality validation, statuses (draft → stable → deprecated), versioning, secret detection and CI.

---

## Get started in 1 minute

1. Open **`index.html`** in Chrome or Edge (double click).
2. Click **Connect folder** and pick this folder (the one containing `library/`). From then on, every change is saved to files.
3. Browse the starter library: 10 agents, 16 prompts, 26 skills, 4 instructions, 6 knowledge documents, 5 MCP servers, 4 hooks and 7 workflows.
4. Open **Feature end to end** and click **Run → Simulation** to see an E2E workflow.
5. Go to **Export to AIs**, pick *GitHub Copilot* and *Copilot M365* and write the files into your repository.

Ready to make it yours? See [Build your company's library from scratch](#build-your-companys-library-from-scratch).

To run workflows with your agent CLIs too, open **`ai-center.command`** (double click on macOS, `./ai-center.command` on Linux): it starts the local server and opens the browser. Needs Node 18+. The AI works in `workspace/`, which Git ignores: put or clone there what it should work on, or pick another **Working folder** in the runner. To run *New agent or skill*, pick the AI Center folder itself, because it writes in `library/`.

> Firefox/Safari: the app works in read-only mode; changes are kept as browser drafts and you can download them as a ZIP.

## Build your company's library from scratch

You have two options: **adapt the starter library** (fastest: delete what you don't need and tailor the rest) or **start from an empty library**. To start from scratch:

### 1. Create your repository

Fork or copy this repository into your company's GitHub organization and clone it locally.

### 2. Empty the library

Delete the starter content, keeping only the workspace configuration:

```bash
cd library && find . -mindepth 1 ! -name 'ai-center.json' -delete && cd ..
```

Then **regenerate the bundle**. This step matters: if the bundle still contains the starter items, the app will refill the empty folder with them when you connect it.

```bash
node cli/aic.mjs bundle
```

### 3. Configure your workspace

Open `index.html`, click **Connect folder** and pick the repository folder. In **Settings**, fill in:

- The workspace name and description.
- The default target AIs.
- The list of Tribes / Areas, plus your own name and Tribe / Area (they fill in the authorship of what you create).
- Organization, website, privacy and terms URLs (only needed if you will publish Copilot M365 agents).

### 4. Create the pieces in this order

Each piece builds on the previous ones:

| Order | Piece | Start with |
|---|---|---|
| 1 | 📚 **Knowledge** | Your business glossary, real architecture, Definition of Done, internal processes |
| 2 | 📏 **Instructions** | One global rule set (language, security, tone), then one per language or technology using `applyTo` |
| 3 | 🧩 **Skills** | Your "how we do it here": how you write stories, review code, document… |
| 4 | 🔌 **MCP** | The tools you use: GitHub, Jira, Confluence, internal databases |
| 5 | 🤖 **Agents** | Your team's roles, linked to their skills, knowledge and tools |
| 6 | 💬 **Prompts** | The requests your team repeats every week |
| 7 | 🔀 **Workflows** | Your real processes, combining everything above, with human reviews at the milestones |

Create each item from **+ New**. The **Health** view warns you about broken references, weak descriptions and plain-text secrets.

### 5. Shortcuts

- **Import what you already have**: **+ New → Import files…** brings in prompts, agents and instructions you already use in Copilot (`.github/…`, `.chatmode.md`, `SKILL.md`, Cursor rules). Variables are converted automatically.
- **Workflows with AI**: **New workflow → Design with AI** — describe the process and Copilot or Claude proposes the flow using your pieces. In the editor, **Edit with AI** changes an existing workflow from a request. In both, the AI may propose new agents, prompts, skills, knowledge, MCP servers or hooks the flow needs: you review the changes and accept each piece before it is created.
- **Everything else with AI**: the **✨ Generate with AI** button in the editor writes a prompt, agent, skill, instruction, knowledge document or MCP server from a description, or improves the current one (**Improve with AI**). Engines: Copilot CLI (with `node cli/aic.mjs serve`), Anthropic, OpenAI-compatible, Azure OpenAI or manual copy/paste. Nothing is saved until you click Save.
- **Polish existing prompts**: keep the `improve-prompt` prompt before emptying the library and use it to clean up the loose prompts people already have.
- **From the terminal**: `new` creates items from a template, for example:

```bash
node cli/aic.mjs new agent "Data Analyst"
```

### 6. Roll it out to the team

1. Start small: 1 global instruction, 3–4 knowledge documents, 2 agents, 5 prompts and 1 workflow for a process that really hurts.
2. Validate and export: run `node cli/aic.mjs lint`, then use **Export to AIs** to write the Copilot and M365 files into your product repositories.
3. Make changes go through Pull Requests, and mark as **Stable** only what has been tested.
4. Grow it based on what people ask for; **Health** keeps the quality up.

> **Tip:** don't empty everything. Keep `definition-of-done`, `code-review-checklist`, `conventional-commits`, `security-review` and the `workflow-orchestrator` agent — they are generic and work for almost any company — and rewrite the rest with your context. What improves results the most is **knowledge** (a real glossary and architecture): fill that in first.

## The pieces

| | Piece | What for | File |
|---|---|---|---|
| 🔀 | Workflow | E2E process combining everything + human reviews | `library/workflows/<id>.workflow.json` |
| 🤖 | Agent | Specialized role with tools, skills, knowledge and handoffs | `library/agents/<id>.agent.md` |
| 💬 | Prompt | Reusable template with `{{variables}}` | `library/prompts/<id>.prompt.md` |
| 🧩 | Skill | Packaged procedure (*Agent Skills* standard) with its scripts, templates, references and assets | `library/skills/<id>/SKILL.md` + any files in that folder |
| 📏 | Instruction | Global or per-file (`applyTo`) rules | `library/instructions/<id>.instructions.md` |
| 📚 | Knowledge | Business and technical context | `library/knowledge/<id>.md` |
| 🔌 | MCP | Tool servers | `library/mcp/<id>.mcp.json` |
| 🪝 | Hook | Scripts that run automatically on tool events (guardrails, lint, context) | `library/hooks/<id>.hook.json` |

Full specification: [docs/FORMAT.md](docs/FORMAT.md).

## Running workflows end to end

| Where | How |
|---|---|
| **App** | **Run** button → *Manual* (copy/paste into Copilot M365, Copilot Chat…), *API* (Anthropic, OpenAI‑compatible, Azure) or *Simulation*. On-screen human reviews. Report at the end. |
| **GitHub Copilot (VS Code)** | Export and type `/wf-<id>` in the chat in agent mode. |
| **Copilot coding agent** | Assign an issue: «Run the workflow in `.github/prompts/wf-<id>.prompt.md` with …». It reads `AGENTS.md`. |
| **GitHub Copilot CLI** | Export, open `copilot` in the repo and type `/run-<id> <your input>` (each workflow is also exported as a skill). |
| **CLI** | `node cli/aic.mjs run <id> --input key=value --provider copilot` |

**Files as inputs and context**: workflow inputs can be of type **File(s)** or **Folder** (`{{spec}}` becomes the files' content), and each step can list **📂 Context files** (`src/**/*.ts`, `docs/`, `{{suspects}}`) to read from your repository. The app asks you to pick the files/folder, the CLI reads `--input spec=@path` and the `--cwd` folder, and agents with tools read them directly. Details in [docs/FORMAT.md](docs/FORMAT.md#input-and-context-files).

**Steps that must produce files**: list them in the step's **📄 Output files** field (e.g. `docs/design/{{feature}}.md`). The AI returns each file in a `file=<path>` block; the app lets you download them or write them into your repository, the CLI saves them in `runs/<run>/files/` (add `--write-files <dir>` to write them into a folder), and agents with tools create them directly in the repo. Details in [docs/FORMAT.md](docs/FORMAT.md#output-files).

CLI providers: `manual` · `copilot` (Copilot CLI) · `claude-code` (Claude Code) · `codex` (Codex CLI) · `anthropic` · `openai` · `azure` · `ollama`. The first three run tools in your repo and use your subscription login (see below). GitHub Models was retired by GitHub on 2026-07-30, so the old `github` provider is gone.

## Using it with GitHub Copilot CLI

**In the app**: start it with `node cli/aic.mjs serve [--cwd <repo>]` and open `http://localhost:4317`. The agent CLI engines then run workflows (Runner) and generate workflows, prompts, agents, skills… (**Generate with AI**) with your own login. Use `--copilot-bin`, `--claude-bin` or `--codex-bin <path>` if the one in your PATH is not the right one.

### Use your subscription instead of paying per token

📘 **Step-by-step setup guide for your team** (prerequisites, install, sign-in and troubleshooting for Copilot, Claude, Codex and Ollama): [docs/ENGINES.md](docs/ENGINES.md).

| Engine | Install and sign in | Plans that include it |
|---|---|---|
| 🐙 **Copilot CLI** (`copilot`) | `npm install -g @github/copilot`, then `copilot` → `/login` | Your GitHub Copilot plan |
| ✳️ **Claude Code** (`claude-code`) | `npm install -g @anthropic-ai/claude-code`, then `claude` → `/login` | Claude Pro, Max or Ultra |
| ⬛ **Codex CLI** (`codex`) | `npm install -g @openai/codex`, then `codex login` → *Sign in with ChatGPT* | ChatGPT Free (light use), Go, Plus, Pro, Business, Edu, Enterprise |

Usage counts against your plan's limits, not an API bill. To make sure of that, `serve` and `run` **do not pass** `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `OPENAI_API_KEY` or `CODEX_API_KEY` to these CLIs (otherwise they would bill the API); add `--use-api-keys` if you want them to. Use it for yourself only: the providers do not allow offering your subscription login to other people, so do not expose `serve` to your team. Without tool permissions, Claude Code runs with `--permission-mode dontAsk` and Codex in a `read-only` sandbox; with them, `acceptEdits` + Bash and `workspace-write`.

**In your repositories**:

**In your repositories**:

`node cli/aic.mjs export copilot --out ../my-repo` generates everything Copilot CLI reads:

| File | Used by Copilot CLI for |
|---|---|
| `AGENTS.md`, `.github/copilot-instructions.md`, `.github/instructions/*.instructions.md` | Custom instructions (loaded automatically) |
| `.github/agents/*.agent.md` | Custom agents: `/agent`, or `copilot --agent code-reviewer -p "…"` |
| `.github/skills/*/SKILL.md` | Skills, loaded when relevant or invoked with `/<skill>` |
| `.github/skills/run-<id>/SKILL.md` | E2E workflows: `/run-bugfix Login fails after the 2FA change` |
| `.github/mcp.json` | MCP servers (needs the folder to be trusted; `${VAR}` values come from your environment) |

Agent tools keep the VS Code names and also add the cross-tool aliases (`read`, `edit`, `search`, `execute`, `web`, `todo`), because Copilot CLI ignores names it does not know. `.github/prompts/` and `.vscode/mcp.json` are only for VS Code. Two harmless warnings in Copilot CLI: `unknown field ignored: handoffs` (VS Code only) and, when an agent's `model` (a VS Code display name such as `Claude Opus 5.5`) is not available in the CLI, it falls back to your current model.

To let AI Center drive Copilot CLI step by step (with human reviews in your terminal and a report in `runs/`):

```bash
node cli/aic.mjs run bugfix --input symptoms="…" --provider copilot --cwd ../my-repo
```

It calls `copilot -p <step prompt> -s --no-ask-user --allow-all-tools` in `--cwd` for each step. Override the permissions with `AIC_COPILOT_ARGS` (e.g. `AIC_COPILOT_ARGS="--allow-tool=write --allow-tool=shell(git:*)"`) and the binary with `AIC_COPILOT_BIN`. Prompts over ~100 KB are passed as a file (with `--add-dir` to the run folder).

## CLI

```bash
node cli/aic.mjs help
node cli/aic.mjs lint                                   # validate (exit 1 on errors)
node cli/aic.mjs bundle                                 # regenerate library/library.bundle.js
node cli/aic.mjs export copilot m365 --out ../my-repo   # generate native files
node cli/aic.mjs runbook feature-e2e --flavor copilot   # E2E runbook of a workflow
node cli/aic.mjs run bugfix --input symptoms="…" --provider copilot --cwd ../my-repo
node cli/aic.mjs run meeting-to-actions --input meeting="…" --provider codex --write-files ../my-repo
node cli/aic.mjs run bugfix --input symptoms="…" --input suspects="src/auth/" --input spec=@docs/spec.md --cwd ../my-repo --provider claude-code
node cli/aic.mjs eval conventional-commits --provider claude-code --model haiku     # score a skill, with and without it
node cli/aic.mjs improve conventional-commits --provider claude-code --model haiku --judge-model opus   # improvement loop
node cli/aic.mjs schedule add morning --workflow meeting-to-actions --cron "0 9 * * 1-5" --input meeting=@notes/today.md   # run it by itself
node cli/aic.mjs resume                                 # runs waiting for your review
node cli/aic.mjs agents-md                              # regenerate this repo's AGENTS.md
```

Requires Node 18+. No dependencies (`npm` is not needed; `package.json` only adds shortcuts).

## Sharing with the team

- Push this folder to a **Git repository**. Changes are proposed via **Pull Request** (the diff is readable Markdown).
- The app regenerates `library/library.bundle.js` automatically: whoever opens `index.html` **without connecting the folder** (e.g. from OneDrive/SharePoint) sees the up-to-date library in read-only mode.
- CI included (`.github/workflows/ai-center.yml`): validates the library and checks the bundle is up to date.

## Projects: one per squad

With many teams, nobody needs the whole library. A project in `projects/<id>/` selects what a squad uses from the common library and adds its own pieces:

```bash
node cli/aic.mjs projects                                              # which ones exist
node cli/aic.mjs new project "Payments"                                # create one
node cli/aic.mjs list --project payments                               # what that squad sees
node cli/aic.mjs export copilot --project payments --out ../payments-api
node cli/aic.mjs run bugfix --project payments --input symptoms="…" --provider copilot --cwd ../payments-api
```

`payments` and `people` are fictional examples. In the app, choose the project in the selector at the top: the library, runs, exports and health show only what that squad uses. **➕ New project…**, in the same selector, creates one: pick the common pieces and what they need comes along. **Share**, on a squad's own piece, moves it to the common library so that others can use it. **Edit project**, next to its name, changes its pieces, owners and targets. The pieces themselves are read-only in the app while a project is selected: edit a squad's own ones as files or with the CLI, then run `node cli/aic.mjs bundle` (the local server always shows the current files). Projects organize, they do not restrict access: anyone who can read the repository sees them all. Format and rules in [docs/FORMAT.md](docs/FORMAT.md#-project--projectsidprojectjson).

## Structure

```text
index.html                 ← the app (open it with a double click)
assets/css, assets/js      ← app code (no dependencies)
  js/core.js               ← core shared by app + CLI: format, workflow engine, exporters
cli/aic.mjs                ← CLI
ai-center.command          ← starts the local server and opens the app
workspace/                 ← where the AI works when you use the launcher (ignored by Git)
library/                   ← ⭐ your framework: everything in files
projects/                  ← one folder per squad: what it uses and its own pieces
runs/                      ← run reports (ignored by Git by default)
docs/FORMAT.md             ← file specification
AGENTS.md                  ← guide for agents working in this repo
```

## Security

- Never store secrets in files: in MCP use `${input:NAME}` or environment variables (validation detects them).
- The runner's API keys stay in your browser, and only if you tick *Remember*.
- Workflow human reviews are mandatory checkpoints for agents.
