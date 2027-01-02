---
name: workflow-design
description: "Designs the future flow of a process with its chosen solutions, and what changes for each role and task. Use when a solution is designed and people need to see how the work will be done. Not for mapping the current process or building automations."
metadata:
  title: Workflow design
  icon: 🔁
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-02
---

# Workflow design

**Input**: the process map and `data.solutions`. **Output**: `data.flow`, `data.changes` and `missing`.

## Method
1. Start from the current process, not from a blank page. Keep everything that no solution changes.
2. Give every task of the map one entry in `changes`: `kept`, `changed`, `removed` or `moved` (another role or system does it). Add the `new` ones. All except `kept` name the solution that causes them.
3. Before a `removed`, say what its output was for and who gives it now. If nobody knows, keep the task and ask.
4. Draw the flow: one lane per role; if a system does a task alone, a lane "System". One `start`, and one `end` for each different outcome.
5. Draw each point of `human_control` as a task of its role, before the action it controls.
6. Draw the way out when the solution fails or is not sure: it must reach a person.
7. Steps that are not confirmed keep "(to confirm)" in their name.
8. Walk through it: the start reaches every node, and every node reaches an end.

## Output
```json
{ "data": { "flow": { "process": "PRO-01", "name": "Supplier invoices · future",
  "lanes": [{ "id": "L1", "name": "Accountant" }, { "id": "L2", "name": "System" }],
  "nodes": [{ "id": "n1", "type": "start", "name": "Invoice registered", "lane": "L1", "ref": null },
            { "id": "n2", "type": "task", "name": "Compare amounts (to confirm)", "lane": "L2", "ref": "TSK-04" },
            { "id": "n3", "type": "exclusive", "name": "Difference of 2% or more?", "lane": "L2", "ref": null },
            { "id": "n4", "type": "task", "name": "Decide on the difference", "lane": "L1", "ref": "TSK-05" },
            { "id": "n5", "type": "end", "name": "Invoice checked", "lane": "L1", "ref": null }],
  "edges": [{ "from": "n1", "to": "n2", "label": null }, { "from": "n2", "to": "n3", "label": null }, { "from": "n3", "to": "n4", "label": "yes" }, { "from": "n3", "to": "n5", "label": "no" }, { "from": "n4", "to": "n5", "label": null }], "notes": [] },
  "changes": [{ "task": "TSK-04", "change": "moved", "before": "The accountant compares by hand", "after": "The system compares every invoice", "role": "Accountant", "solution": "SOL-01" },
              { "task": "TSK-05", "change": "kept", "before": "The accountant decides", "after": "The same", "role": "Accountant", "solution": null }] },
  "missing": [{ "id": "GAP-01", "question": "…", "why": "…", "ask": "…", "blocking": false }] }
```
`type` is `start`, `end`, `task`, `exclusive`, `parallel` or `wait`. An `exclusive` node has at least two ways out, each with a label. For a new task, `task` is a short name and `before` is `null`.

## Checks
- Every task of the map is in `changes`, once.
- No point of human control of the solution is missing from the flow.
- No change mentions fewer people or time saved.

## Example
"The form sends the request directly to purchasing" → *Type the request* `removed` (the form already holds its data), *Review the request* `kept`, *Fill in the form* `new`. If the form does not work, the way out is the email used today.

## Limitations
It shows how the work should go, not how people will adopt it. Validate it with those who do the work.
