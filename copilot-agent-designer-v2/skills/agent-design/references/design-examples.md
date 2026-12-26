# Agent Design: Worked Decisions

Consult these examples when role boundaries or tool permissions are ambiguous. They illustrate reasoning, not mandatory agent names.

## Example A: Unnecessary specialisation

**Proposal:** Create separate debugging, refactoring and implementation agents with the same repository access and output contract.

**Assessment:** Begin with one engineering agent and task-selected capabilities. Split only if distinct permissions, context isolation or observed quality justify the coordination cost.

**Risk:** More hand-offs, duplicated context and conflicting file changes.

## Example B: Justified independent review

**Proposal:** A security reviewer must inspect source and report findings but must not make changes.

**Assessment:** Its different authority and evaluation contract may justify a distinct agent. Configure read/search tools and verify effective permissions in the intended Copilot client.

**Contract:** Input is the change and approved scope. Output is evidenced findings, severity, mitigations and verification conditions. No approval to release or modify code is implied.

## Example C: Coordination is not a role

**Proposal:** An engineering agent should always call a designer, tester and writer, then retry until all agree.

**Assessment:** This is a workflow requiring sequencing and bounded delegation. Keep coordination outside specialist agents. A prompt-based workflow may suffice when durable state is unnecessary.

## Example D: Deliberate duplication for independent agents

**Proposal:** Every specialist agent repeats British English, skill discovery,
evidence reporting and communication conventions in its own definition.

**Assessment:** Accept a short, standard common operating contract in each
agent definition. The reusable template prevents accidental omissions at
design time; each deployed agent remains usable without external instructions.
Preserve role-specific decisions, authority and output contracts alongside it.

**Cost:** Common rules can drift between agents. Treat a rule that says only "use skills when useful" as missing coverage if it omits reading and following the selected skill and its validation. Treat "never invent results" followed by "assume tests pass if unavailable" as conflicting. A review should report both without editing unless authorised. Review each changed agent
against the template's nine categories and test behaviour, rather than
accepting a heading or file reference as proof of compliance.

**Example:** A reviewer prohibited from editing source retains that additional
prohibition in its definition and actual tool configuration. Project-specific
instructions may still be read when present, but do not replace either rule.

## Review questions

1. What distinct responsibility would be lost if this agent did not exist?
2. Could an existing agent with a skill fulfil the same contract?
3. Which tool permissions differ, and are they technically enforced?
4. Can the agent work without knowing another agent's identity?
5. Can its outputs and failure behaviour be verified independently?
6. Does the agent itself contain all nine common operating rule categories?
7. Are any common rules missing, weakened, contradicted or delegated to optional files?
8. Does the review distinguish a proposed correction from an authorised edit, and static coverage from independently observed behaviour?
