---
name: skill-design
description: Design, revise or review the package of a reusable Agent Skill. Use when choosing skill boundaries, writing discovery descriptions, structuring SKILL.md, selecting templates or references, checking the Agent Skills specification, or reviewing whether a skill is discoverable and reusable. Not for test-first skill writing with pressure scenarios, formal acceptance audits or independent effectiveness evaluations.
metadata:
  title: Skill design
  icon: 🧱
  tags: ai-center, meta, skills
  audience: all
  targets: claude, copilot, cursor, any
  status: review
  version: "1.0.0"
  author: AI Center
  updated: 2026-12-26
---

# Skill Design

## Purpose

Produce cohesive, discoverable and maintainable Agent Skills that package reusable methods or specialised knowledge without taking ownership of agent roles or external workflow coordination.

Follow the open Agent Skills specification. Apply the agreed, narrower local convention of exactly `name` and `description` in YAML frontmatter. This two-field convention is not a restriction imposed by the open specification.

**Project profile.** In an AI Center library (a `library/` folder documented in `docs/FORMAT.md`), read the *Library profile* section of `library/knowledge/ai-asset-best-practices.md` first. Where it differs from this skill, the profile applies. It covers the file location, extra frontmatter fields, section names, language and evaluation cases. Elsewhere, use the defaults below.

## When to use this skill

Apply it when creating a new skill, revising an existing one, extracting repeated procedural instructions, deciding whether supporting files are warranted, or reviewing discovery, dependencies, portability and activation with the aim of improving the design. Formal acceptance audits and independent effectiveness evaluations are separate tasks; routine design checks remain part of this skill.

## Inputs

- Representative tasks that should activate the skill, and adjacent tasks that should not.
- Reusable procedure, expertise, constraints and expected outputs.
- Existing instructions and skills that may overlap.
- Applicable local skill standard and documented Agent Skills specification.
- Copilot environment, tool capabilities and any required prerequisites.
- Existing examples, references, templates or scripts when relevant.

## Workflow

1. **Choose the right component.** Prefer a direct instruction for one-off requirements, a tool for an executable operation, an agent for autonomous responsibility and a workflow for coordination. Create a skill for repeatable expertise or procedures.
2. **Choose one cohesive capability.** Name its intended outcome and scope. Avoid organisational roles, fixed hand-off sequences and unrelated procedures bundled together.
3. **Write discoverable metadata.** Use a short, lowercase hyphenated `name` matching the directory. Make `description` explain both what the skill does and when Copilot should use it. Keep the YAML frontmatter to those two fields, plus any that the project profile allows.
4. **Design the core instructions.** Define purpose, inputs, method, decision criteria, expected output, failure behaviour and validation. State important exclusions to distinguish adjacent capabilities; for example, designing a skill is not the same as independently evaluating its runtime behaviour. Keep the skill self-contained and independent of any consuming agent or repository-wide instruction file. Do not copy generic agent operating rules into a specialist skill: the agent owns its permanent conduct, while the skill owns the specialised method.
5. **Apply progressive disclosure.** Use `references/` for substantial detail or examples read selectively, `assets/` for reusable output templates and `scripts/` only for tested executable helpers. Refer to each actual supporting file directly from `SKILL.md` and state when to use it.
6. **Check dependencies.** Avoid requiring another skill, a named role, a repository `AGENTS.md` or a particular workflow. Shared instructions may provide general behaviour, but must not replace instructions essential to the skill's operation. Record genuine environment prerequisites and explicit exceptions where necessary. Do not assume that a consuming agent can execute commands, edit files or delegate merely because a skill describes those actions.
7. **Create the complete package.** Adapt [the skill template](assets/skill-template.md); include only justified resources. Store the result under `library/skills/<skill-name>/` in an AI Center library, otherwise under `.github/skills/<skill-name>/` or `~/.copilot/skills/<skill-name>/`.
8. **Validate structure and plan activation checks.** Check filenames, frontmatter, links, unsupported tool claims and contradictory rules. Specify manual invocation, matching implicit invocation, adjacent non-triggering and execution after activation in each supported client. Run authorised checks if the necessary tools and runtime are available; otherwise provide a reproducible plan and mark them NOT RUN or BLOCKED. Do not require a separate evaluation skill for structural review. In an AI Center library, also draft `evals/evals.json` when the skill's value shows in a text answer.

For revisions, preserve existing valid requirements and identify intentional changes. A review does not itself authorise edits. Write reusable instructions, templates and examples in the project's documented language and spelling, or in British English when none is defined.

Do not duplicate a long procedure between `SKILL.md` and a reference. Do not create empty support directories to satisfy an arbitrary template.

## Decision criteria

- **Create a skill** when a distinct method is used repeatedly or across agents, and keeping it permanently loaded would create unnecessary context.
- **Extend an existing skill** when the new work shares the same primary purpose and discovery description.
- **Split a skill** when unrelated triggers, outputs, risks or procedures interfere with selective loading.
- **Add a reference** for detailed examples, schemas or guidance needed only in some tasks.
- **Add an asset** for a file to be copied or adapted in an output, such as a template.
- **Add a script** only for a deterministic operation with clear prerequisites and test coverage.
- **Omit supporting files** if a concise `SKILL.md` is self-contained.
- **Never use skill metadata as permission grants.** Leave executable capabilities and approvals under runtime control.

## Output

Provide the complete requested skill package with:

1. A specific capability and discovery description.
2. `SKILL.md` conforming to the approved section structure and two-field frontmatter.
3. Only resources that materially improve repeatability, correctness or context efficiency.
4. Any meaningful compatibility assumptions, overlaps and deliberate changes.
5. Static checks and a small positive/negative activation test plan, with actual execution status.

## Validation

- Check `SKILL.md` exists, YAML parses, and its only frontmatter keys are `name` and `description`, plus any that the project profile allows.
- Check `name` matches its directory, is 1–64 characters, uses lowercase letters, digits and hyphens only, and has no leading, trailing or consecutive hyphens.
- Check `description` is non-empty, at most 1,024 characters, and describes both capability and task-specific activation. Assess likely overlap statically; actual over-triggering requires runtime evidence.
- Verify all relative paths resolve, support files are useful, and instructions contain no implicit dependencies or untrusted-source authority escalation.
- Verify the skill remains usable without the original agent or repository's shared instructions.
- In an available Copilot CLI session, use `/skills reload` and `/skills info <name>` to check discovery. In VS Code, verify the skill appears in the relevant Copilot skill inventory.
- When authorised and available, test explicit invocation (for example, `/skill-design` where offered, or `Use the skill-design skill`), automatic selection, a negative trigger and the correctness of the final output. Otherwise record the expected observations and missing execution capability.
- Record observed behaviour separately for VS Code and CLI. Never claim behavioural success based on schema validation alone.

## References

- [Skill template](assets/skill-template.md) — copy for a new `SKILL.md`; preserve the required sections and omit References only when no supporting material is needed.
- [Skill package examples](references/package-examples.md) — consult when deciding whether to include supporting files.
- [Agent Skills specification](https://agentskills.io/specification) — authoritative file format, mandatory and optional fields, and naming requirements.
- [Skills in Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills) — verify Copilot-specific locations, activation and inspection commands.
- [Skills in VS Code](https://code.visualstudio.com/docs/agent-customization/agent-skills) — verify the selected Copilot harness's discovery behaviour.
