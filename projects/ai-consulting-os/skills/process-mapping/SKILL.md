---
name: process-mapping
description: "Describes one process as it works today, with its boundaries, subprocesses, activities, roles, systems, variants and waiting points. Use when a process must be understood, agreed with its owner or prepared for improvement. Not for redesigning it."
metadata:
  title: Process mapping
  icon: 🗺️
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-01
---

# Process mapping

**Input**: evidence or a department map, and the process to map. **Output**: `data.processes`, `data.exceptions`, `data.waiting_points` and `missing`.

## Method
1. Agree the boundaries: trigger, outcome, who receives the outcome, what is left out.
2. Name the process owner by role. If nobody owns it, that is a finding.
3. Write the most common path as activities: verb + object, one role each, in order.
4. Group activities into subprocesses only if there are more than about nine.
5. Add system, input and output to each activity.
6. Add variants and exceptions, and how often they happen if somebody said so.
7. Mark the waiting points: where the work stops until another person, date or system acts.
8. Mark the steps you deduced as `hypothesis`, with `role` null unless a source names who does it. The person who tells the story is not necessarily the one who does the step.
9. Write in `missing` a question for the owner about each deduced step, each role or owner that is `null` and each wait without a cause.

## Output
```json
{ "data": {
  "processes": [
    { "id": "PRO-01", "level": "process", "name": "…", "parent": "DOM-01", "trigger": "…", "outcome": "…", "owner": "…", "out_of_scope": [], "basis": "fact", "evidence": ["EV-01"] },
    { "id": "ACT-01", "level": "activity", "name": "Check the invoice", "parent": "PRO-01", "order": 1, "role": "Accountant", "system": "ERP", "input": "…", "output": "…", "basis": "fact", "evidence": ["EV-02"] }],
  "exceptions": [{ "at": "ACT-01", "when": "…", "then": "…", "frequency": null, "evidence": ["EV-04"] }],
  "waiting_points": [{ "after": "ACT-02", "waits_for": "…", "duration": null, "evidence": ["EV-05"] }] },
  "missing": [{ "id": "GAP-01", "question": "Who approves the invoice when the manager is away?", "why": "The step would stop", "ask": "Process owner", "blocking": false }] }
```
`level` is `domain`, `process`, `subprocess` or `activity`. Every entry carries `basis` and `evidence` (ids). `basis` is `fact` (a document or record of the organization states it, or two independent sources agree), `reported` (only one person says it) or `hypothesis` (you infer it). Unknown values are `null`.

## Checks
- The first activity answers to the trigger and the last one produces the outcome.
- No activity has two roles: split it.
- `missing` is not empty if there is any `hypothesis` or `null` role.
- No improvement ideas inside the map.

## Example
"When the invoice arrives I type it in, and my boss signs it when she is back" → activities *Enter the invoice* (accountant) and *Approve the invoice* (manager), and a waiting point after the first one.

## Limitations
A map from interviews describes what is remembered. Rare exceptions appear when watching the work or in system records.
