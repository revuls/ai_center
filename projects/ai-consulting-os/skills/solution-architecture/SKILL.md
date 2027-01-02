---
name: solution-architecture
description: "Designs how a chosen opportunity would work, comparing options and defining parts, data, human control, failures and pilot. Use when an opportunity has been chosen and somebody must describe the solution before building it. Not for choosing opportunities, costs or writing code."
metadata:
  title: Solution architecture
  icon: 🧩
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-02
---

# Solution architecture

**Input**: chosen opportunities, the tasks they affect, constraints and evidence. **Output**: `data.solutions` and `missing`.

## Method
1. One solution per opportunity. Join two only if they cannot work apart, and list both in `opportunities`.
2. Write at least two `options`, one of kind `no_new_technology`. Choose the simplest that solves the problem and say why the others were not chosen. If the client asked for a tool, treat it as one more option.
3. List the `parts`. For each: what it must do, `kind`, and `exists`: `yes` only if a source says so, `no`, or `unknown`.
4. List the `data` it reads or writes, where it comes from, and whether it has personal data.
5. Write in `human_control` each point where a person decides: the role, what they see and what they decide. Anything that affects people, payments, legal duties or third parties needs one.
6. If there is an AI part, fill in `ai`; if not, `null`. Choose the lowest useful autonomy level (0 to 3). Say how its result is checked and what happens when it is not sure.
7. Write in `when_it_fails` how it is noticed and how people go on working without it.
8. Design the `pilot`: small, reversible, with what would make you stop. Limits that no source gives are proposals: say "to agree".
9. `readiness`, the first that applies: `blocked` if a part that is needed is known not to be possible, or `ruled_out_if` is met; `confirm_first` if any part or data is `unknown`; `ready_for_pilot` otherwise. A part with `exists: no` that the pilot creates is not a block.

## Output
```json
{ "data": { "solutions": [
  { "id": "SOL-01", "name": "Check invoices against orders by rule", "parent": "OPP-01", "opportunities": ["OPP-01"],
    "options": [{ "name": "Checklist by hand", "kind": "no_new_technology", "chosen": false, "reason": "…" }, { "name": "Rule in the ERP", "kind": "automation", "chosen": true, "reason": "…" }],
    "parts": [{ "name": "Comparison rule", "kind": "rule", "must_do": "Mark differences of 2% or more", "exists": "no" }, { "name": "ERP", "kind": "system", "must_do": "Run the rule on each invoice", "exists": "unknown" }],
    "data": [{ "what": "Invoice and order amounts", "origin": "ERP", "personal": "no", "exists": "yes" }],
    "human_control": [{ "role": "Accountant", "sees": "Invoices with a difference", "decides": "Accept or ask purchasing" }],
    "ai": null, "when_it_fails": "…", "pilot": { "scope": "…", "undo": "…", "stop_if": "…", "success_if": "…" },
    "readiness": "confirm_first", "not_included": [], "basis": "hypothesis", "evidence": ["EV-202"] }] },
  "missing": [{ "id": "GAP-01", "question": "…", "why": "…", "ask": "…", "blocking": false }] }
```
`kind` of an option: `no_new_technology`, `process_change`, `automation`, `integration` or `ai`. `kind` of a part: `system`, `rule`, `form`, `connection`, `ai` or `role`. `personal` and `exists` are `yes`, `no` or `unknown`. `ai` is `{ "task": "…", "autonomy": 0, "check": "…", "when_unsure": "…", "test_before_use": "…" }`. A design is a proposal: its `basis` is `hypothesis`, and `evidence` supports what it is built on.

## Checks
- Exactly one option is chosen, and its kind agrees with the parts: with an `ai` part, `ai` is not `null`.
- Every `unknown` has a question in `missing`.
- No product, provider, price, saving or accuracy figure.

## Example
"Classify the customer's emails" → options: a form with a list of subjects (`no_new_technology`) or AI that proposes the department (`ai`, autonomy 0). If customers can use a form, the form is chosen. If not, the AI proposes, a person sends, and without an answer the email goes to the general inbox as it does today.

## Limitations
It describes a solution, it does not prove that it works: the pilot does. The software part needs a technical design.
