---
name: task-decomposition
description: "Breaks activities into tasks that could be assigned to a different person or tool, with role, input, output, rule and frequency. Use when activities must be detailed before measuring time or looking for AI opportunities. Not for project plans."
metadata:
  title: Task decomposition
  icon: 🪜
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-01
---

# Task decomposition

**Input**: activities with ids, and evidence on how they are done. **Output**: `data.tasks`.

## Method
1. Split an activity where the *kind of work* changes: receive, search, type, check, decide, write, communicate, move.
2. Stop when the piece has one role, one output and one rule. Do not go down to clicks.
3. For each task record what makes it start, what it uses, what it leaves, and the rule applied.
4. Say whether the rule is `explicit` (written or can be stated), `judgement` (the person decides case by case: "it depends", "I see how it looks") or `unknown` (nobody said how it is done). With `judgement`, ask in `missing` what it depends on.
5. Add frequency, volume and time only as stated.
6. Keep the decisions as tasks: they are usually the most important ones.

## Output
```json
{ "data": { "tasks": [{ "id": "TSK-01", "name": "Compare the amount with the order", "parent": "ACT-01", "order": 1, "work": "check", "role": "Accountant",
  "input": "invoice, order", "output": "amount accepted or difference", "system": "ERP", "rule": "difference under 2%", "rule_type": "explicit",
  "frequency": null, "volume": null, "duration": null, "basis": "fact", "evidence": ["EV-03"] }] } }
```
Every entry carries `basis` and `evidence` (ids). `basis` is `fact` (a document or record of the organization states it, or two independent sources agree), `reported` (only one person says it) or `hypothesis` (you infer it). Unknown values are `null`.

## Checks
- Every `parent` is a known activity.
- Together, the tasks produce the output of their activity, without gaps.
- No comment about AI or automation, not even to say that it was left out: that is `task-classification` (phase 2).

## Example
Activity "Approve the refund" → *Find the order* (search), *Check that it is within 30 days* (check, explicit), *Decide whether the damage is the customer's* (decide, judgement), *Tell the customer* (communicate).

## Limitations
Without watching the work or a detailed interview, many tasks will be hypotheses. Say so instead of filling in the detail.
