---
name: risk-assessment
description: "Assesses the risks of a solution or change for people, privacy, security, legal duties and operation, with levels, controls and a verdict. Use when a design exists and somebody must decide whether and how to start. Not for legal advice or a technical security audit."
metadata:
  title: Risk assessment
  icon: ⚖️
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-02
---

# Risk assessment

**Input**: the solution with its parts, data, human control and pilot, and the process it changes. **Output**: `data.risk_register`, `data.verdicts` and `missing`.

## Method
1. Go through these categories and write only the risks that apply, at most six per solution, the most serious first: `people`, `privacy`, `security`, `legal`, `money`, `operation`, `ai_quality`, `dependency`.
2. Write each one as cause → event → effect on somebody. "It may fail" is not a risk. The cause must be in the design, in the process or in something the design should say and does not. Do not imagine a misuse that contradicts what is stated: if the design says there is no personal data, somebody adding it is at most likelihood 1.
3. `likelihood` and `impact`, from 1 to 3, with the reason:

   | | 1 | 2 | 3 |
   |---|---|---|---|
   | `likelihood` | Needs several failures at once | Could happen in normal use | Expected, or it already happens |
   | `impact` | Annoying, corrected the same day | Costs money or time, or delays somebody | Harms a person, breaks a legal duty or cannot be undone |

   Rate the usual effect, not the worst imaginable one, and count the controls and the way back that the design already has. With no data about frequency, use 2 and say that it is a judgement. A small change that is undone in a day and touches no personal data, payments or third parties normally has no level above 4.
4. `level` = likelihood × impact, before the new controls. If the solution reduces a problem that exists today, register what may remain of it, with `exists_today: yes`, and say in `reason` that it gets smaller.
5. Propose a `control`: what is done, `type` (`prevent`, `detect` or `recover`), role that does it and `when` (`before_pilot` or `during_pilot`). If none would work, `null`.
6. `decision`: level 6 or 9 without control, `stop`; level 6 or 9 with control, `control_before_pilot`; level 3 or 4, `control_during_pilot`; level 1 or 2, `accept`. Level 6 or 9 controls have `when: before_pilot`.
7. One verdict per solution: `do_not_start` if any decision is `stop`; `start_with_conditions` if any is `control_before_pilot` or if `specialist_review` is not empty; `can_start` otherwise. `conditions` lists the risks that must be controlled first.
8. In `specialist_review`, write the questions for a lawyer, the data protection officer or security. Always if there is personal data or `unknown` personal data, or if a decision affects somebody's rights. Otherwise leave it empty: if the design says that there is no personal data and no level is 6 or more, a smaller doubt is a question in `missing` for whoever runs the process, not a condition to start.

## Output
```json
{ "data": { "risk_register": [
  { "id": "RSK-501", "parent": "SOL-01", "category": "money", "text": "The base of the 2% is not agreed → the rule accepts a wrong invoice → it is paid", "likelihood": 2, "impact": 2, "level": 4, "reason": "…",
    "exists_today": "yes", "control": { "action": "Agree the base in writing and review 30 accepted invoices", "type": "prevent", "role": "Head of finance", "when": "during_pilot" },
    "decision": "control_during_pilot", "basis": "hypothesis", "evidence": ["EV-202"] }],
  "verdicts": [{ "solution": "SOL-01", "verdict": "can_start", "conditions": [], "specialist_review": [], "accepts": "Role that must accept the remaining risks" }] },
  "missing": [{ "id": "GAP-01", "question": "…", "why": "…", "ask": "…", "blocking": false }] }
```
`exists_today` is `yes`, `no` or `unknown`. A risk is a forecast: its `basis` is `hypothesis`, and `evidence` supports its cause.

## Checks
- Repeat each multiplication, decision and verdict.
- Each solution has one verdict, also when it has no risks.
- No law or article is quoted unless a source does.
- `accepts` is a role of the client, never the AI or the consultant.

## Example
An AI proposes which CVs to discard → `people`: the AI repeats past preferences → a valid candidate is discarded → 2 × 3 = 6, `control_before_pilot`: a person reads every CV and the AI only orders them. Verdict `start_with_conditions`, with a question for the lawyer about automated decisions.

## Limitations
Levels are judgements that order the conversation, and they tend to be cautious: a harmless change may get more conditions than it needs. Lower them with the client if they know better. It does not replace a data protection assessment or a security test.
