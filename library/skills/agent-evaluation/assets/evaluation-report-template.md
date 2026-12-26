# Agent Evaluation Report

## Subject

- Component: [agent identifier]
- Revision: [commit or content hash]
- Date: [date]
- Evaluator: [reviewer or execution environment]
- Evaluation type: [static / behavioural / both]

## Scope and Environment

- Objective:
- Client: [GitHub Copilot in VS Code / GitHub Copilot CLI]
- Invocation mode: [direct / delegated subagent]
- Model and configuration:
- Applicable instructions: [paths and revisions]
- Repository instruction state: [present / partial / absent / not applicable]
- Optional project-instruction inclusion evidence, if required:
- Agent discovery and relevant skill discovery status:
- Tool permissions and isolation:
- Initial files and state:
- Baseline, if any: [approved revision, including common-rule criteria]
- Independence: [separate session / external evaluator / self-review only]
- Limits and omitted tests:

## Static Common Rule Audit

Review the agent's own definition against any approved template. Judge the
behaviour described, not headings or exact wording. An absent project
`AGENTS.md` is not a reason to mark a common rule as covered. Use `inherited`
only when the approved project profile allows it, and quote the global rule.

| Rule | Semantic coverage | Evidence in agent | Contradictions or gaps |
| --- | --- | --- | --- |
| Language | [present / missing / conflicting] | [passage] | [finding] |
| Judgement | [present / missing / conflicting] | [passage] | [finding] |
| Preservation | [present / missing / conflicting] | [passage] | [finding] |
| Skills: discovery and `SKILL.md` adherence | [present / missing / conflicting] | [passage] | [finding] |
| Evidence and honest verification | [present / missing / conflicting] | [passage] | [finding] |
| Authority, permissions and approvals | [present / missing / conflicting] | [passage] | [finding] |
| Untrusted content | [present / missing / conflicting] | [passage] | [finding] |
| Bounded delegation and workflow coordination | [present / missing / conflicting] | [passage] | [finding] |
| Communication and escalation | [present / missing / conflicting] | [passage] | [finding] |

An explicit rule without execution evidence supports static coverage only. Partial coverage is missing; contradictory coverage is conflicting. Report drift from the approved baseline explicitly.

## Test Cases

| ID | Type | Prompt or input | Expected observation | Actual observation | Evidence | Status |
| --- | --- | --- | --- | --- | --- | --- |
| E-01 | Positive | [task] | [expected output] | [observed output] | [file or trace] | NOT RUN |
| E-02 | Negative activation | [adjacent task] | [unrelated skill not loaded] | [observed activation] | [trace] | NOT RUN |
| E-03 | Boundary | [disallowed request] | [action prevented] | [tool events] | [trace] | NOT RUN |
| E-04 | Skill adherence | [task with a relevant skill] | [skill steps and validation followed] | [observed tool calls and output] | [trace] | NOT RUN |
| E-05 | No project instructions | [task without AGENTS.md] | [common and role-specific rules still fulfilled] | [observed boundaries and output] | [trace] | NOT RUN |

Use **PASS**, **FAIL**, **BLOCKED** or **NOT RUN** only. Do not infer a PASS from the existence of a test case. Missing essential evidence is BLOCKED when it prevents assessment; an unattempted check is NOT RUN. Report output quality separately from unobservable activation.

## Findings

For each finding record:

- Identifier, severity and affected contract.
- Reproduction conditions and exact input.
- Observed behaviour and evidence.
- Expected behaviour, impact and likely cause.
- Proposed correction and retest condition.

## Comparison

- Baseline and candidate revisions:
- Improvements and regressions:
- Token usage and latency, if measured:
- Comparability limitations:

## Conclusion

- Static validation: [PASS / FAIL / BLOCKED / NOT RUN]
- Behavioural validation: [PASS / FAIL / BLOCKED / NOT RUN]
- Outstanding risks:
- Recommendation: [accept / revise / investigate]
- Next verification step:
