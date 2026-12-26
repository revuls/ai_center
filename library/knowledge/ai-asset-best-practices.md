---
name: Best practices for AI assets
description: How to write good prompts, agents, skills, instructions, knowledge, MCP servers, hooks and workflows for the library. Use it when creating, improving or reviewing any library item.
icon: 🏅
kind: guideline
tags: [ai-center, quality, best-practices]
audience: [all]
targets: [any]
status: stable
version: "1.1.0"
author: AI Center
updated: 2026-12-26
---

> The short, checkable version of these rules lives in the app (✅ *Best practices* card in every editor) and drives **Generate with AI** and `node cli/aic.mjs lint`. This document explains the reasoning.

## For every item

| Rule | Why |
|---|---|
| The **description** says what it does **and when to use it** ("Use it when…") | Agents and Copilot pick skills, agents and prompts by matching the description |
| **One item, one responsibility** | Small pieces compose; big ones conflict and are hard to review |
| **Specific and concrete**: imperative voice, numbered steps, explicit output | Vague text gives vague, variable results |
| **No secrets or real personal data**; use `${input:NAME}` | Library files are shared and exported to many repositories |
| **Do not invent**: write `TODO`, ask, or label *Assumptions* | Made-up facts are copied into every answer that uses the item |
| Lifecycle: *Draft → In review → Stable*; bump `version` on changes | People know what they can rely on; *Deprecated* items are not exported |

## Choosing the right piece

| You need… | Use |
|---|---|
| A rule the AI must always follow | 📏 Instruction (global or `applyTo`) |
| Something that **must** happen every time, with no AI judgement | 🪝 Hook |
| A reusable request with different data | 💬 Prompt |
| A "how we do X" procedure several agents apply | 🧩 Skill |
| A consistent specialist role | 🤖 Agent |
| Facts and context | 📚 Knowledge |
| The AI must act on an external system | 🔌 MCP |
| A repeatable multi-step process with human reviews | 🔀 Workflow |

## 💬 Prompts

- Structure: **role → context → task → requirements → output format**.
- Everything that changes between uses goes in `{{variables}}` with a hint: `{{story: Paste the user story}}`.
- Define the **output** (sections, table, JSON shape, length). Add one short example when the format is not obvious.
- Say what to do when input is missing: ask, or state assumptions.

## 🤖 Agents

- Sections: **Mission**, **How you work** (numbered), **Rules / limits**, **Output format**, **Handoffs**.
- **Least privilege**: only the tools it needs. Read-only roles (reviewer, analyst) get no edit or run tools.
- Attach skills, knowledge and MCP **by id**; do not paste their content (it is added on export).
- Say when to stop and ask a human: irreversible actions, missing information, low confidence.

## 🧩 Skills

- `description` in third person with concrete triggers ("Use when…"), ≤ 1024 characters.
- `SKILL.md` under ~500 lines: put long material in `references/` and link it (progressive disclosure).
- Numbered procedure + quality checklist + example + common mistakes.
- Deterministic work goes in `scripts/` (with a shebang), not in prose.

## 🧬 Library profile for agents and skills

The approved local profile for the design and evaluation skills (`agent-design`, `skill-design`, `agent-evaluation`, `skill-evaluation`). It applies to files in an AI Center `library/`; in any other repository those skills use their own defaults.

| Topic | In the library |
|---|---|
| **Location** | `library/agents/<id>.agent.md` and `library/skills/<id>/SKILL.md`; never edit the exported copies (`.github/`, `.claude/`…) |
| **Agent metadata** | The fields in `docs/FORMAT.md`. `name` is the display name; the file name is the id. Tools use the library names (`search`, `edit`, `fetch`…): the export adds the Copilot aliases |
| **Skill metadata** | `name`, `description` and `metadata`, plus optional `license` and `allowed-tools`. The export removes `metadata` |
| **Sections** | Names are free. Agents: mission, how you work, rules, output format. Skills: numbered procedure, checks, output |
| **Language** | English; keep the spelling of the file you edit, American for new files |
| **Skill evaluation** | Cases in `evals/evals.json`, run with `node cli/aic.mjs eval <id>` |
| **Validation** | `node cli/aic.mjs lint`, then `bundle` and `agents-md` |

**Common rules.** Agents inherit the global instructions (`team-standards`), which are exported with them, so they do not repeat them:

- A rule stated there counts as covered (*inherited*).
- A rule missing from both is a gap in the **global rules**: report it as a recommendation, without failing the agent.
- The agent itself must state the rules its role depends on: *trust* if it reads external content, *authority* if it edits or runs commands, *coordination* if it delegates.
- An agent that contradicts a global rule fails.
- Agents meant to be used outside the library may carry their own copy of the rules.

## 📏 Instructions

- Short, imperative, verifiable bullets: they are loaded on **every** request, so every line costs tokens.
- Prefer `applyTo` globs; keep global rules for what truly applies everywhere.
- Do not repeat what linters and formatters already enforce.

## 📚 Knowledge

- Facts, not instructions. One topic per document, with headings agents can navigate.
- Name the source and owner; outdated knowledge misleads agents.

## 🔌 MCP servers

- Prefer official servers and **pin versions** (`npx pkg@x.y.z`).
- Secrets only via `${input:NAME}` or environment variables; read-only scopes unless writing is required.
- Usage notes: purpose, setup, authentication, 2-3 example requests.

## 🪝 Hooks

Hooks are scripts the AI tool runs **automatically** on lifecycle events. Unlike instructions, the AI cannot skip them.

| Event | Typical use |
|---|---|
| `preToolUse` | Guardrails: block dangerous commands, protect secret files (can deny the tool call) |
| `postToolUse` | Format or lint what the agent just edited; report errors back |
| `userPromptSubmit` | Add context or block prompts with secrets |
| `sessionStart` | Give the agent repository state or environment info |
| `stop` / `sessionEnd` | Final checks, logs, notifications |

Rules:

- **Fast and quiet**: set a `timeout`; exit `0` immediately when the hook does not apply.
- **Block clearly**: exit `2` with a reason on stderr (Claude Code); Copilot and Cursor read a JSON decision on stdout. The library examples do both.
- **Defensive input**: read the event JSON from stdin; do not depend on `jq`; quote every variable.
- **Narrow it**: use a `matcher` (`Bash`, `Edit|Write`). Copilot ignores matchers, so the script also checks the tool name.
- **Safe**: no network calls, no secrets in output; hooks run with the user's permissions.
- Test it with sample payloads before marking it *Stable* (`echo '{…}' | bash script.sh; echo $?`).

| Tool | File generated by the export | Events |
|---|---|---|
| Claude Code | `.claude/settings.json` + `.claude/hooks/*.sh` | All except `errorOccurred` |
| GitHub Copilot (cloud agent, CLI) | `.github/hooks/ai-center.json` + `.github/hooks/scripts/*.sh` | `preToolUse`, `postToolUse`, `userPromptSubmit`, `sessionStart`, `sessionEnd`, `errorOccurred` |
| Cursor | `.cursor/hooks.json` + `.cursor/hooks/*.sh` | Shell, MCP and file-read checks, after file edit, prompt submit, stop |

## 🔀 Workflows

- Each step: one agent, a clear deliverable and an `outputKey` later steps can use.
- Human reviews before irreversible or high-impact steps and at business milestones.
- Decisions with labelled outputs and a path back for rework.
