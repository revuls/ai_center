---
name: implementation-planning
description: "Turns one approved initiative into an ordered plan of steps with roles, dependencies, approvals, pilot, decision and way back. Use when an initiative goes first in the roadmap and somebody must prepare it. Not for ordering several initiatives, estimating costs or writing code."
metadata:
  title: Implementation planning
  icon: 🗓️
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-02
---

# Implementation planning

**Input**: one initiative with its entry conditions, its solution design, its risks with controls, and the capacity or dates the client has given. **Output**: `data.plan` and `missing`.

## Method
1. Write the `steps` in order and number them from 1. Each has one responsible `role`, and a `done_when` that somebody can check.
2. Give each one a `phase`: `prepare`, `build`, `pilot`, `decide` or `extend`. The phases go in that order. There is at least one `pilot` step and one `decide` step after it.
3. In `conditions`, put every entry condition of the initiative and every control with `when: before_pilot`, with the `step` that meets it. That step goes before the first `pilot` step.
4. `needs`: the numbers of the earlier steps whose result it uses. Steps that do not need each other can be done at the same time.
5. `touches`: what the step changes outside the team that plans: `systems`, `people`, `money`, `third_parties`. If it is not empty, `approval` is the role of the client that authorizes that step before it is done. Measuring or asking changes nothing: `[]`.
6. Include what is often forgotten, if it applies: measure the situation before the change, explain it to those who do the work, teach them, and decide who looks after the solution afterwards.
7. The `decide` step says who decides, with which results, and the possible ways out: extend, adjust or stop.
8. `way_back`: how to return to today's way of working, and who can order it.
9. `dates` and `effort` only if a source gives them; if not, `null`, and a gap asking how much time the people named have. A date that the client wants is a constraint in `notes`, never a promise.

## Output
```json
{ "data": { "plan": { "initiative": "INI-01", "goal": "…",
  "steps": [
    { "n": 1, "phase": "prepare", "name": "Agree the base of the 2% in writing", "role": "Head of finance", "needs": [], "touches": [], "approval": null, "done_when": "The text is signed", "dates": null, "effort": null },
    { "n": 2, "phase": "build", "name": "Configure the rule in the test environment", "role": "ERP administrator", "needs": [1], "touches": ["systems"], "approval": "Head of finance", "done_when": "…", "dates": null, "effort": null },
    { "n": 3, "phase": "pilot", "name": "…", "role": "Accountant", "needs": [2], "touches": ["people"], "approval": "Head of finance", "done_when": "…", "dates": null, "effort": null },
    { "n": 4, "phase": "decide", "name": "…", "role": "Head of finance", "needs": [3], "touches": [], "approval": null, "done_when": "…", "dates": null, "effort": null }],
  "conditions": [{ "what": "Base of the 2% in writing", "from": "GAP-104", "step": 1 }],
  "way_back": { "how": "…", "role": "Head of finance" }, "owner_after": "Role, or null if nobody has been named", "notes": [], "basis": "hypothesis", "evidence": [] } },
  "missing": [{ "id": "GAP-01", "question": "…", "why": "…", "ask": "…", "blocking": false }] }
```
A plan is a proposal: its `basis` is `hypothesis`.

## Checks
- No entry condition and no control before the pilot is missing from `conditions`.
- Every step that changes systems, people, money or third parties has an `approval`.
- No date, duration, cost or provider that no source gives.

## Example
"Single request form for purchases; condition: agree the mandatory fields" → 1 *agree the fields* (`prepare`), 2 *count how many requests arrive incomplete today* (`prepare`), 3 *create the form* (`build`, approval of purchasing), 4 *one team uses it* (`pilot`), 5 *extend, adjust or return to email* (`decide`).

## Limitations
It orders the work; it does not know who is available. The dates are agreed by the people who will do it.
