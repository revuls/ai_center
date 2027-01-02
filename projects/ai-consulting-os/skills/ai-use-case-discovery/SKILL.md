---
name: ai-use-case-discovery
description: "Turns classified tasks, problems and bottlenecks into opportunities with a clear change, the person's role and the simplest alternative. Use when looking for where AI or automation could help in a mapped process. Not for designing or buying the solution."
metadata:
  title: AI use case discovery
  icon: 🔦
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-02
---

# AI use case discovery

**Input**: `data.task_classes`, problems, bottlenecks, objectives and tasks. **Output**: `data.opportunities` and `missing`.

## Method
1. Group the tasks that would change together. One opportunity is one change that could be tested alone.
2. Link it to what it would improve: a problem, a bottleneck or an objective, by id. Without a link, it is not an opportunity: mention it in `limitations`.
3. Choose the type: `process_change`, `automation`, `integration` or `ai`. If the type is `ai`, say in `simpler_option` what could be done without it and why that is not enough, or that it should be tried first.
4. Describe the change in two sentences: what would happen, and what the person would do and decide.
5. List in `needs` the data, access and permissions, and whether the sources say they exist.
6. Write in `ruled_out_if` the fact that would make it useless.
7. If the client asked for a tool, say which opportunities answer the need behind it, and which part has no evidence.

## Output
```json
{ "data": { "opportunities": [
  { "id": "OPP-01", "name": "Check invoices against orders by rule", "parent": "TSK-04", "tasks": ["TSK-04", "TSK-05"], "type": "automation", "addresses": ["BOT-01", "OBJ-01"],
    "change": "The system compares the amounts and accepts differences under 2%. The accountant reviews only the rest.", "human_role": "Decides on differences of 2% or more",
    "simpler_option": "It is already the simplest", "needs": [{ "what": "Orders in the ERP", "known": "unknown" }], "ruled_out_if": "Orders are not recorded before the invoice",
    "basis": "hypothesis", "evidence": ["EV-202"] }] },
  "missing": [{ "id": "GAP-01", "question": "…", "why": "…", "ask": "…", "blocking": false }] }
```
`parent` is the main task. `known` is `yes`, `no` or `unknown`. An opportunity is a proposal: its `basis` is `hypothesis`, and `evidence` supports the problem behind it.

## Checks
- No product or provider names.
- No percentages of saving or accuracy, not even from a vendor's leaflet.
- Each opportunity would still make sense if the word AI were removed from its name.

## Example
"We want a chatbot", and 40% of the calls ask where the order is → OPP-01 *Tell customers the state of their order without calling* (`process_change`: a notice by email). The chatbot is an option for later, not the opportunity.

## Limitations
It finds candidates. Feasibility is checked in the solution design (`solution-architecture`).
