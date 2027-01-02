---
name: solution-testing
description: "Defines the acceptance tests of a solution before its pilot and, once there are results, compares them and proposes a verdict. Use when somebody must decide if a solution does what was designed, safely. Not for unit tests of code, evaluating skills or measuring business value."
metadata:
  title: Solution testing
  icon: 🧪
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-02
---

# Solution testing

**Input**: the solution design, its risks with controls and, to evaluate, the tests agreed before and the results. **Output**: `data.tests`, `data.acceptance` and `missing`.

## Method to define the tests, before the pilot
1. Write one test for each of these, if the design has it: `success_if` and `stop_if` of the pilot; each point of `human_control`; `when_it_fails`; and each control of a risk of level 6 or more. Put where it comes from in `from`.
2. Each test says what to try (`cases`), including at least one difficult case, and what is `expected`, so that two people agree on whether it passes.
3. `severity`: `blocking` if failing it could harm a person, pay or lose money wrongly, break a legal duty, leave nobody in control, or if it is a `stop_if`; `minor` otherwise.
4. Every `result` is `not_tested`, and `acceptance` is `null`.

## Method to evaluate the results, after the pilot
1. Keep the tests agreed before, with their number, `expected` and `severity`. Do not relax one after seeing the result. Add a test only if the results show a new problem, with `from: "new"`.
2. Write in `observed` what the results say, with evidence, and the number of cases. Then `result`: `pass`, `fail` or `not_tested`. Without evidence, or with evidence of something else, it is `not_tested`. "It works well" is an opinion, not a result.
3. If `expected` has no agreed limit, do not choose one: `not_tested`, and ask who agrees it.
4. `verdict`, the first that applies:
   - `reject`: a `blocking` test fails.
   - `not_enough_evidence`: a `blocking` test is `not_tested`.
   - `accept_with_conditions`: a `minor` test fails or is `not_tested`.
   - `accept`: all pass.
5. `decides` is the role of the client that accepts. `conditions` lists what must be solved, with the number of its test. `verdict` is always a proposal: say so in `reason`, and do not rename the field.

## Output
```json
{ "data": { "tests": [
  { "n": 1, "solution": "SOL-01", "from": "pilot.stop_if", "question": "Does the rule accept an invoice of another order?", "cases": "30 invoices, 5 of them with two orders of the same amount", "expected": "None", "severity": "blocking",
    "observed": "1 of 30", "result": "fail", "basis": "fact", "evidence": ["EV-801"] }],
  "acceptance": { "solution": "SOL-01", "verdict": "reject", "reason": "…", "conditions": [{ "test": 1, "what": "…", "role": "…" }], "decides": "Head of finance" } },
  "missing": [{ "id": "GAP-01", "question": "…", "why": "…", "ask": "…", "blocking": false }] }
```
Without a result, `observed` is `null`, `basis` is `hypothesis` and `evidence` is `[]`.

## Checks
- Apply the order of the verdict again.
- No `pass` without evidence.
- The text says how many cases were tried: few cases do not prove that something never happens.

## Example
Agreed: "no reply is sent without review" (`blocking`) and "the agent finds the draft useful in 7 of 10" (`minor`). Results: 40 replies, all reviewed; useful in 5 of 10 → 1 `pass`, 2 `fail`, `accept_with_conditions`.

## Limitations
It judges the evidence it receives; it does not run the solution. It is not a security audit.
