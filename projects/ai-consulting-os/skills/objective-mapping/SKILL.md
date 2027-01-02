---
name: objective-mapping
description: "Links business objectives to priorities, problems and departments, with metric, baseline and target when they were stated. Use when deciding what a transformation must achieve or checking that initiatives serve an objective. Not for designing KPIs."
metadata:
  title: Objective mapping
  icon: 🎯
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-01
---

# Objective mapping

**Input**: priorities, problems and evidence, with their ids. **Output**: `data.objectives` and `missing`.

## Method
1. Collect the objectives the client expresses, also the implicit ones ("we cannot go on closing on day eight").
2. Word each one as a result, not as an activity: "close in three days", not "implement a closing tool".
3. Link it upwards (`serves`: priority or problem ids) and to the department that owns the result. Link only what a source links. Otherwise leave `serves` empty and write in `missing` that no source shows how it contributes to any priority: an orphan objective is a finding.
4. Fill in metric, baseline, target and deadline only from the evidence. A missing baseline is a gap: without it nobody can show the value later.
5. Separate the objectives of the client from the goal of the engagement.

## Output
```json
{ "data": { "objectives": [{ "id": "OBJ-01", "text": "…", "level": "business", "serves": ["STR-01", "PRB-02"], "owner": "department or role",
  "metric": "days to close", "baseline": "8", "target": null, "deadline": null, "basis": "fact", "evidence": ["EV-04"] }] },
  "missing": [{ "id": "GAP-01", "question": "What is the target, in days?", "why": "Without a target nobody can tell if it was achieved", "ask": "Head of finance", "blocking": false }] }
```
`level` is `business`, `department` or `engagement`. Every entry carries `basis` and `evidence` (ids). `basis` is `fact` (a document or record of the organization states it, or two independent sources agree), `reported` (only one person says it) or `hypothesis` (you infer it). Unknown values are `null`.

## Checks
- Nobody could "achieve" the objective by only installing something.
- Each `null` in baseline or target of a main objective has its question in `missing`.

## Example
"Put AI into finance" → ask what should change. If the evidence says the close takes eight days and the CFO wants three: objective "Close the month in three working days", metric, baseline and target complete.

## Limitations
It records objectives; it does not judge if they are achievable. Metric design belongs to `kpi-design` (phase 4).
