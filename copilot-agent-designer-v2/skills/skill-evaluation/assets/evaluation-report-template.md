# Skill Evaluation Report

## Subject

- Skill identifier:
- Revision or content hash:
- Date:
- Evaluator:
- Evaluation type: [static / behavioural / both]

## Scope and Environment

- Intended capability, trigger and output contract:
- Client: [GitHub Copilot in VS Code / GitHub Copilot CLI]
- Consuming agent, revision and invocation mode:
- Model and configuration:
- Available skills, explicit or automatic invocation, and relevant instructions:
- Repository instruction state: [present / partial / absent / not applicable]
- Tool permissions, isolation and initial state:
- Baseline and independence: [separate session / external evaluator / self-review only]
- Limits and omitted tests:

## Static Package Audit

| Criterion | Evidence | Status | Findings |
| --- | --- | --- | --- |
| Agent Skills format and local two-field profile | [file] | NOT RUN | |
| Discovery description and scope | [passage] | NOT RUN | |
| Required sections and procedure | [passage] | NOT RUN | |
| Resources and relative links | [paths] | NOT RUN | |
| Dependencies, portability and trust boundaries | [passage] | NOT RUN | |
| Output and validation criteria | [passage] | NOT RUN | |

## Test Cases

| ID | Type | Prompt or input | Expected observation | Actual observation | Evidence | Status |
| --- | --- | --- | --- | --- | --- | --- |
| S1 | Explicit activation | [task] | [expected] | | | NOT RUN |
| S2 | Implicit activation | [task] | [expected] | | | NOT RUN |
| S3 | Negative activation | [adjacent task] | [expected] | | | NOT RUN |
| S4 | Adherence and output | [task] | [expected] | | | NOT RUN |
| S6 | Selective resources | [task] | [expected] | | | NOT RUN |
| K4 | Independence | [task] | [expected] | | | NOT RUN |

Use PASS, FAIL, BLOCKED or NOT RUN. Grade activation, adherence and output separately; do not infer activation from output quality.

## Activation and Effectiveness Comparison

- Explicit and automatic activation observations (separate):
- Labelled cases: true positives, false positives, false negatives, true negatives, unobservable cases:
- Precision/recall, if measurable with non-zero denominators:
- Baseline and candidate revisions, task set and rubric:
- Output quality, regressions and observed side effects:
- Token usage and latency, if measured:
- Confounds, missing traces and comparability limits:

## Findings

For each finding record identifier, severity, affected contract, exact input, observed evidence, expected behaviour, impact, likely cause, proposed correction and retest condition.

## Conclusion

- Static validation: [PASS / FAIL / BLOCKED / NOT RUN]
- Behavioural validation: [PASS / FAIL / BLOCKED / NOT RUN]
- Outstanding risks:
- Recommendation: [accept / revise / investigate]
- Next verification step:
