---
name: time-analysis
description: "Calculates the work time and waiting time of tasks from measured or stated figures, as ranges with visible inputs. Use when a process is mapped and somebody asks where the time goes. Not for savings or for measuring people."
metadata:
  title: Time analysis
  icon: ⏱️
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-02
---

# Time analysis

**Input**: tasks and waiting points with ids, evidence, and measurements if there are any. **Output**: `data.time` and `missing`.

## Method
1. For each task, look for volume and minutes per case. For each wait, its elapsed time.
2. Say where each figure comes from: `measured` (a record or a timed sample), `stated` (a person says it) or `unknown`. A calculation with one stated input is `stated`. A task or wait without a figure is `unknown`, never `null`, and it keeps the `basis` and `evidence` of the task itself.
3. Use ranges. With a single figure, `min` and `max` are equal. With a sample, give its usual range and its size in `note`.
4. Calculate `hours_per_period` = volume × minutes ÷ 60, separately for min and max, with one decimal. Both inputs must cover the same cases; if the volume only counts a part of them, say it in `note`.
5. Leave `null` whatever lacks an input, and ask in `missing` what to measure and how (for example: time 20 cases over two weeks).
6. Put waits in `elapsed`, in the unit of the source. Do not turn them into work hours or add them to them.

## Output
```json
{ "data": { "time": [
  { "task": "TSK-02", "kind": "work", "volume": { "value": 300, "unit": "invoices", "period": "month" }, "minutes_per_case": { "min": 4, "max": 6 },
    "hours_per_period": { "min": 20, "max": 30 }, "source_kind": "measured", "note": "sample of 20", "basis": "fact", "evidence": ["EV-401"] },
  { "task": "ACT-04", "kind": "wait", "elapsed": { "min": 1, "max": 3, "unit": "working days" }, "source_kind": "stated", "note": null, "basis": "reported", "evidence": ["EV-203"] }] },
  "missing": [{ "id": "GAP-01", "question": "…", "why": "…", "ask": "…", "blocking": false }] }
```
Every entry carries `basis` and `evidence` (ids). `basis` is `fact` (a document or record of the organization states it, or two independent sources agree), `reported` (only one person says it) or `hypothesis` (you infer it). Unknown values are `null`. A calculation takes the weakest basis of its inputs.

## Checks
- Repeat every multiplication.
- No total adds tasks whose time is unknown without saying so.
- Nothing is called a saving.

## Example
"We enter 300 invoices a month" and a sample of 20 that took 4 to 6 minutes → 20 to 30 hours a month. "It takes ages" → `null`, and a question with the way to measure it.

## Limitations
A small sample shows an order of magnitude. People also work faster or slower when they are being timed.
