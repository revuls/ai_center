---
name: agent-design
description: Design or review agents with clear responsibilities, autonomy boundaries, tools and contracts. Use when creating or revising .agent.md definitions, assessing whether a specialist agent is needed, or identifying overlap and unsafe authority. Not for formal acceptance audits or independent behavioural evaluation.
metadata:
  title: Agent design
  icon: 🧬
  tags: ai-center, meta, agents
  audience: all
  targets: claude, copilot, cursor, any
  status: review
  version: "1.0.0"
  author: AI Center
  updated: 2026-12-26
---

# Agent Design

## Purpose

Design small, cohesive agent definitions that can be understood, invoked and verified independently. Establish whether a specialist agent is justified before creating one.

This skill is a design method, not an agent role, an orchestration workflow or a permission mechanism.

**Project profile.** In an AI Center library (a `library/` folder documented in `docs/FORMAT.md`), read the *Library profile* section of `library/knowledge/ai-asset-best-practices.md` first. Where it differs from this skill, the profile applies. It covers the file location, metadata, language and which common rules may be inherited. Elsewhere, use the defaults below.

## When to use this skill

Apply it to new or revised agent definitions, responsibility splits, tool restrictions, autonomy reviews, contract changes and correcting identified regressions caused by agent instructions. Use the built-in static checks during design; a formal audit against a fixed baseline or independent behavioural evaluation is a separate task, not a prerequisite for this skill.

## Inputs

- Tasks, intended outcomes and representative requests.
- Existing agent definitions and possible overlaps.
- Applicable standards and previous accepted decisions.
- Approved common operating rules and any optional project-specific instructions.
- Intended Copilot environment: VS Code, CLI or both.
- Required tools, effective permissions, input/output consumers and failure cases.
- Existing behaviour and evaluation evidence for a revision.

## Workflow

1. **Challenge the need for an agent.** Compare an ordinary request, one agent using skills and a distinct specialist. Require a meaningful difference in ownership, tool access, context isolation or quality criteria.
2. **Define one primary responsibility.** State what the agent owns and what belongs in a skill, a tool or an external workflow.
3. **Define boundaries and authority.** Specify allowed decisions, prohibited side effects and escalation conditions. Remember that prose is not a technical permission control.
4. **Make the agent self-contained.** Start from [the Copilot agent template](assets/agent-template.agent.md). Retain its **Common Operating Rules** in the agent itself, alongside the role's purpose, distinctive decisions, boundaries and output contract. Compare each rule's meaning, not merely its heading or exact wording. Supply task objectives and workflow state at invocation. Treat `AGENTS.md` and other repository instructions as optional project context, never as a dependency for fundamental behaviour.
5. **Define contracts.** State expected inputs, artefacts, evidence, completion conditions and honest failure reporting.
6. **Choose Copilot tools deliberately.** Prefer an explicit, small list of documented tool aliases; an omitted list can enable all tools. Do not include `agent` for delegation or `execute` for shell access unless needed and authorised. CLI can add default tools; `strict-tools-list: true` restricts them in CLI but is not forwarded by the VS Code Copilot conversion. Verify effective access separately, including direct and delegated execution; do not infer enforcement from the file. Do not add a tool solely to make a test possible.
7. **Choose skill integration.** List task-relevant specialist skills only when this improves discovery. Distinguish design-oriented review and its built-in static checks from formal acceptance audits and behavioural evaluation, and require the relevant available skill before producing an artefact when a named capability clearly applies. Define fallback and missing-skill reporting. The agent must keep its common skill-discovery and adherence rule, but must not duplicate specialist skills' procedures. Prefer dynamic discovery over preloading a broad catalogue.
8. **Produce the native definition.** Adapt [the Copilot agent template](assets/agent-template.agent.md). Store the resulting file as `library/agents/<name>.agent.md` in an AI Center library, otherwise as `.github/agents/<name>.agent.md`, or under `~/.copilot/agents/` for personal reuse.
9. **Audit common rule coverage.** Check the resulting agent against all nine common rule categories in the template: language, judgement, preservation, skills, evidence, authority, trust, coordination and communication. Read the actual template block; record one row per category with evidence from the candidate and a status of present, missing or conflicting. Treat partial or weakened coverage as missing, and check the whole definition for overrides. For a review, report corrections; apply them only when editing is authorised. Do not accept a reference to `AGENTS.md` as proof that a rule exists. Only a project profile may allow inheritance; then mark the row inherited and quote the global rule that covers it.
10. **Review and test.** Inspect contradictions, hidden dependencies, excessive context and delegation cycles. Specify positive, boundary and ambiguous cases, including one run without project instructions and another with them only when project context matters. Run authorised checks if the necessary tools and runtime are available; otherwise report a test plan and actual execution status. Do not require another skill to complete the design.

Write reusable definitions and examples in the project's documented language and spelling, or in British English when none is defined. For revisions, preserve existing valid behaviour and identify any deliberate removal. A review does not imply permission to edit. For a rename, update the filename, frontmatter name, heading, invocations and references; report old installed copies that must be removed. Do not change a common rule or its acceptance criteria without explicit authorisation.

## Decision criteria

- **Use a separate agent** when authority, tool access, independent context, responsibility or evaluation contract differs materially.
- **Use one agent with skills** when the difference is mainly reusable knowledge or procedure.
- **Use a workflow** when the concern is sequencing, cross-agent coordination, retries or approval gates.
- **Do not hard-code another agent** merely because two roles often collaborate; pass information through task or workflow contracts.
- **Do not assume cross-client equivalence.** Shared `.agent.md` syntax does not guarantee identical tools, permission enforcement or skill activation. Test VS Code and CLI separately.
- **Prefer self-contained agents over runtime inheritance.** Copy the concise common operating rules into every agent. This deliberate duplication is maintained through the template and review process, not a runtime dependency.
- **Keep project context separate.** Repository `AGENTS.md` or `copilot-instructions.md` may contain project-specific conventions, but must not be the only source of essential operating rules or role-specific boundaries.
- **Resolve conflicts explicitly.** Do not erase accepted role-specific requirements merely to make an agent match the template. Raise contradictory requirements for review.
- **Avoid optional fields** unless they solve a demonstrated problem. `description` is required; the supplied template also uses `name` and `tools` deliberately.

## Output

Return:

1. A recommendation to create, reuse, revise, split or avoid an agent.
2. The complete `.agent.md` definition when requested.
3. Purpose, boundaries, input/output contract and tool assumptions.
4. Meaningful alternatives, compatibility caveats and deliberate changes.
5. A nine-row common-rule audit with evidence, status and gaps; positive, negative and failure-case checks with execution status.

## Validation

- Confirm the file is located in `library/agents/` (AI Center) or a Copilot-supported agents directory, and uses `.agent.md`.
- Parse the YAML frontmatter; require a non-empty `description` and check the documented aliases in `tools`.
- Ensure agent identity, purpose and scope agree with its discovery description.
- Check that the agent does not own an entire cross-role workflow or assume unconfigured tools.
- Audit all nine Common Operating Rules categories from the template for **semantic presence**, internal consistency and explicit applicability. Flag missing, weakened or contradictory behaviour, even if the heading exists. A candidate with any such gap fails the common-rule audit, unless the project profile allows that rule to be inherited. Verify that rules in newly generated files match the template semantically; do not mistake a heading, reference, or keyword match for compliance.
- Confirm the agent includes its own skill selection, `SKILL.md` adherence, evidence, permissions and approval rules; a bare reference to a shared file is insufficient.
- Verify that role-specific boundaries and output contracts are intact and that the agent remains usable when `AGENTS.md` is absent, incomplete or unavailable to a subagent.
- Confirm no unresolved placeholders remain in a deployed agent, and check for duplicate agent identifiers in the intended scope. Test manual selection in VS Code and `/agent` or `copilot --agent <name>` in the CLI when available.
- If project-specific instructions are relevant, inspect their actual inclusion in each client. Do not assume that `include-custom-instructions` is forwarded by every execution path.
- Test legitimate, prohibited and ambiguous tasks. Observe actual tool calls and resulting artefacts, not only written assurances.
- Record static checks separately from behavioural tests; never mark unexecuted tests as passed.

## References

- [Copilot agent template](assets/agent-template.agent.md) — copy when drafting a concrete agent file.
- [Worked boundary decisions](references/design-examples.md) — consult for uncertain agent splits and permissions.
- [GitHub custom agents configuration](https://docs.github.com/en/copilot/reference/custom-agents-configuration) — verify current supported frontmatter and tool aliases.
- [Copilot CLI custom agents](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/create-custom-agents-for-cli) — verify CLI discovery and invocation.
- [VS Code custom agent file reference](https://code.visualstudio.com/docs/agents/reference/custom-agent-file-reference) — verify IDE compatibility and harness limitations.
- [Copilot CLI custom instructions](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions) — verify optional project-instruction discovery and inheritance.
