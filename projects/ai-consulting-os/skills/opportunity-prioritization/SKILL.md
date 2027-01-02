---
name: opportunity-prioritization
description: "Orders opportunities by value, feasibility, confidence and risk with explicit levels and a repeatable score. Use when there are several opportunities and somebody must choose where to start. Not for ROI or for a project schedule."
metadata:
  title: Opportunity prioritization
  icon: 🥇
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-02
---

# Opportunity prioritization

**Input**: `data.opportunities`, objectives, time and capacity. **Output**: the same opportunities, each with `priority`, and `missing`.

## Method
1. Give a level from 1 to 3 to each criterion, with its reason:

   | Criterion | 1 | 2 | 3 |
   |---|---|---|---|
   | `value` | Helps no stated objective | Helps an objective indirectly, or the size is unknown | Acts directly on a stated objective or problem of known size |
   | `feasibility` | A need is known to be missing | Needs are not confirmed | Needs are known to exist and the rule is clear |
   | `confidence` | It rests on hypotheses | One person, or partial data | Records or several sources |
   | `risk` | An error is seen and corrected without harm | An error costs money or time | It affects people, payments, legal duties or sensitive data without an easy way back |

2. `score` = value × feasibility × confidence (1 to 27). Risk is not compensated with value: it is a condition.
3. `decision`, the first one that applies: `review_risk_first` if risk is 3; `measure_first` if confidence is 1; `candidate` if value and feasibility are 2 or more; `later` in the other cases.
4. `rank`: first the `candidate` ones, then `measure_first`, `review_risk_first` and `later`; inside each group, by score. Each opportunity has its own rank, from 1 to the number of opportunities, never repeated: break ties by risk, lower first, then by the one that others depend on, and say so in `would_change_if`.
5. Write in `would_change_if` the fact that would move it, and in `first_step` the smallest reversible test.
6. Say how the order changes if the doubtful level of the first one goes down by one.

## Output
```json
{ "data": { "opportunities": [{ "id": "OPP-01", "name": "…",
  "priority": { "value": { "level": 3, "reason": "…" }, "feasibility": { "level": 2, "reason": "…" }, "confidence": { "level": 2, "reason": "…" }, "risk": { "level": 2, "reason": "…" },
    "score": 12, "decision": "candidate", "rank": 1, "would_change_if": "…", "first_step": "…" } }], "sensitivity": "…" },
  "missing": [{ "id": "GAP-01", "question": "…", "why": "…", "ask": "…", "blocking": false }] }
```
Keep all the other fields of each opportunity as they arrive.

## Checks
- Repeat every multiplication and apply the decisions in order.
- No rank is repeated or missing.
- If the highest score is not first, the summary says why.
- No money, no ROI, no number of jobs.
- The fact that the client likes an idea does not raise its value.

## Example
Value 3, feasibility 2, confidence 2, risk 2 → score 12, `candidate`. The same with risk 3 → score 12, `review_risk_first`, and it goes after the candidates.

## Limitations
Levels are judgements: they serve to discuss the order, not to replace the decision. RICE is better when reach and effort are known (common prompt `prioritize-backlog`).
