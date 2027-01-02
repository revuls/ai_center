---
name: bottleneck-detection
description: "Finds where work waits, piles up or is repeated in a mapped process, and how to confirm each case. Use when a process is slow or irregular and its map exists. Not for proposing solutions or for blaming a role."
metadata:
  title: Bottleneck detection
  icon: 🚧
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-02
---

# Bottleneck detection

**Input**: process map, `data.time`, `data.capacity` and evidence. **Output**: `data.bottlenecks` and `missing`.

## Method
1. Go through the waiting points, the exceptions that go back, the single roles and the tasks with most hours.
2. Name the kind: `wait` (for a person or third party), `batch` (work accumulates until a date), `capacity` (more hours needed than available), `rework` (it is done again), `single_role` (only one role can do it) or `handoff` (information is lost or typed again between two).
3. Describe the effect with the figures that exist. Without figures, say "size unknown".
4. Separate what is observed from its cause. A cause is `hypothesis` unless a source demonstrates it.
5. If sources disagree about the wait or the cause, record both versions. Do not choose.
6. Write in `confirm` the cheapest check that would prove or reject it.
7. Say whether it is on the path of the result the client cares about: `yes`, `no` or `unknown`.

## Output
```json
{ "data": { "bottlenecks": [
  { "id": "BOT-01", "parent": "ACT-04", "kind": "wait", "effect": "Invoices with a difference stop for 1 to 3 working days", "cause": "Not known", "cause_basis": "hypothesis",
    "on_path_of": { "objective": "OBJ-01", "answer": "unknown" }, "confirm": "Record question and answer dates of 30 cases", "basis": "reported", "evidence": ["EV-203"] }] },
  "missing": [{ "id": "GAP-01", "question": "…", "why": "…", "ask": "…", "blocking": false }] }
```
Every entry carries `basis` and `evidence` (ids). `basis` is `fact` (a document or record of the organization states it, or two independent sources agree), `reported` (only one person says it) or `hypothesis` (you infer it). Unknown values are `null`.

## Checks
- A task with many hours is not a bottleneck by itself: something has to wait for it.
- No solution is written in `effect` or `cause`.
- Roles, not people. If a source blames somebody, leave the opinion out everywhere, also from `cause` and `missing`: do not even say that the source blames a person. Keep only the wait it describes.

## Example
"The manager signs on Fridays" → `batch` at the approval; an invoice that arrives on Monday waits four days. Cause: not known. Confirm: compare arrival and signature dates of 30 invoices.

## Limitations
A map shows candidates. Only dated records prove where the time is lost.
