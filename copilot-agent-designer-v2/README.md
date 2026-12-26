# GitHub Copilot — Agent Designer and Skills

This package contains one agent and four Agent Skills, with their templates and reference files. All definitions are written in British English.

## Installation

Copy the `agents/` and `skills/` directories from this package into the `.github/` directory at the root of your Git repository. The resulting paths should include:

- `.github/agents/agent-designer.agent.md`
- `.github/skills/agent-design/SKILL.md`
- `.github/skills/skill-design/SKILL.md`
- `.github/skills/agent-evaluation/SKILL.md`
- `.github/skills/skill-evaluation/SKILL.md`

Create `.github/` if it does not exist. Alternatively, copy the directories into `~/.copilot/` on the machine where the Copilot harness runs for personal reuse. Use the Copilot harness in VS Code, and confirm discovery in both clients.

## Migration

This package replaces the former agent identifier `agent-architect` with `agent-designer`. Remove the old agent file from your active Copilot locations and update explicit references in prompts or workflows. Do not remove the ordinary software `architect` agent. Replace the retired `agentic-evaluation` directory in every active skill location with the two independent evaluation packages. Update prompts and workflows to use `agent-evaluation` for agent contracts and behaviour, or `skill-evaluation` for skill packages, activation and effectiveness. Do not leave the retired skill active. `agent-design` and `skill-design` retain their identifiers. Keep the README and verification report outside the deployed `agents/` and `skills/` directories.

The archive uses visible `agents/` and `skills/` folders because macOS Finder hides folders beginning with a dot, such as `.github/`, which can make a correctly populated archive appear empty.

The skills and the agent have self-contained operating rules and do not require a repository-level `AGENTS.md` file. Project-specific instructions may still be added separately.

## Verification

Select `agent-designer` in VS Code and in Copilot CLI (`/agent`). Check the four skills are discovered (CLI: `/skills info <name>`). Test agent creation, skill creation, formal agent evaluation, formal skill evaluation, and an unrelated task in separate sessions, including one repository with no `AGENTS.md`. Verify effective tools and skill activation rather than relying on editor recognition.

See [verification report](VERIFICATION.md) for the executed checks, dry-run assessments and pending client trials. This package has been checked statically; behavioural trials in VS Code and Copilot CLI have not been run. The explicit tool list and role boundaries express intended access, not an independently verified security guarantee. Copilot CLI may add default tools, and VS Code does not forward `strict-tools-list` to converted Copilot agents. The agent has no shell or delegation requirement; use a separate authorised evaluation session for live tests.
