---
name: roadmap-sequencing
description: "Orders designed solutions into initiatives and waves by dependencies, conditions and size, with what must be true to start each one. Use when there are several solutions and somebody must plan what goes first. Not for dates, budgets or the detailed plan of one initiative."
metadata:
  title: Roadmap sequencing
  icon: 🛤️
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-02
---

# Roadmap sequencing

**Input**: `data.solutions`, `data.verdicts`, objectives and constraints. **Output**: `data.initiatives`, `data.waves`, `data.left_out` and `missing`.

## Method
1. One initiative per solution. Join two only if they share the pilot and the people.
2. Leave out the solutions with `readiness: blocked` or verdict `do_not_start`: put them in `left_out` with the reason and what would bring them back.
3. `depends_on`: another initiative whose result is needed, not only convenient. Say in `depends_why` what it needs.
4. `entry_conditions`: what must be true to start, taken from the gaps of the design and from the conditions and specialist questions of the risk assessment, each with its role.
5. Size, by counting: `new_parts` (parts with `exists` `no` or `unknown`, except those of kind `system`: what nobody has confirmed may have to be made), `systems` (parts of kind `system`, whether confirmed or not) and `roles` (roles whose work changes). `size`: the sum up to 3, `small`; 4 to 6, `medium`; 7 or more, `large`. It is not an estimate of effort.
6. `wave`: 1 if it depends on nothing and its conditions can be met with questions, agreements or measurements; otherwise 2, or 3 if it depends on something of wave 2. Never before or in the same wave as something it depends on. If one role has to change its work in more than two initiatives of a wave, move the last one to the next wave.
7. `order`: 1 to the number of initiatives, without repeating. First by wave; inside it, first those that others depend on, then those that serve a stated objective directly, then the smaller ones.
8. Close each wave with the `decision` a person must take with what has been learned. Dates only if a source gives them: a deadline of the client is a constraint to check, not a plan.

## Output
```json
{ "data": { "initiatives": [
  { "id": "INI-01", "name": "Agree the invoice rule and test it", "parent": "SOL-01", "solutions": ["SOL-01"], "objectives": ["OBJ-01"], "wave": 1, "order": 1, "depends_on": [], "depends_why": null,
    "entry_conditions": [{ "what": "Base of the 2% agreed in writing", "from": "GAP-104", "role": "Head of finance" }],
    "count": { "new_parts": 1, "systems": 1, "roles": 1 }, "size": "small", "owner_role": "Head of finance", "done_when": "…", "stop_if": "…", "basis": "hypothesis", "evidence": [] }],
  "waves": [{ "wave": 1, "goal": "…", "initiatives": ["INI-01"], "decision": "…" }],
  "left_out": [{ "solution": "SOL-03", "reason": "…", "back_if": "…" }] },
  "missing": [{ "id": "GAP-01", "question": "…", "why": "…", "ask": "…", "blocking": false }] }
```
An order is a proposal: its `basis` is `hypothesis`.

## Checks
- The count agrees with the parts of the design.
- Each solution received is in one initiative or in `left_out`.
- Each initiative is in the wave it says, and after everything it depends on.
- No date, duration, cost or saving that no source gives.

## Example
SOL-01 *Number every order*, SOL-02 *Match invoices by order number* → SOL-02 depends on SOL-01: wave 1 and wave 2. "We want results before summer" is a constraint: say what wave 1 can show by then, without promising it.

## Limitations
It orders; it does not schedule. Real dates need the availability of the people, in the implementation plan (`implementation-planning`).
