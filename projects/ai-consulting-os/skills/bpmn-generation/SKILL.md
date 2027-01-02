---
name: bpmn-generation
description: "Turns a mapped process into a structured flow with lanes, decisions and ends, ready to convert into a BPMN 2.0 diagram. Use when a process map must become a diagram for its owner or a BPMN tool. Not for discovering the process."
metadata:
  title: BPMN generation
  icon: 🔷
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-01
---

# BPMN generation

**Input**: activities with ids, roles, order, exceptions and waiting points. **Output**: `data.flow`.

The AI writes the flow; [`scripts/to-bpmn.mjs`](scripts/to-bpmn.mjs) turns it into BPMN 2.0 with coordinates, always in the same way. Do not write the XML by hand.

## Method
1. One lane per role that does something. Systems are not lanes.
2. One `start` for the trigger and one `end` for each different outcome.
3. Each activity is a `task` node with its id in `ref`.
4. Each decision is an `exclusive` node worded as a question, with a label on every way out. Use `parallel` only if things really happen at the same time.
5. Draw exceptions that change the path. Put the others in `notes`.
6. A wait for a date or for somebody outside is a `wait` node.
7. Walk through the flow: from the start one can reach every node, and from every node an end.

## Output
```json
{ "data": { "flow": { "process": "PRO-01", "name": "Supplier invoices",
  "lanes": [{ "id": "L1", "name": "Accountant" }],
  "nodes": [{ "id": "n1", "type": "start", "name": "Invoice received", "lane": "L1", "ref": null },
            { "id": "n2", "type": "task", "name": "Enter the invoice", "lane": "L1", "ref": "ACT-01" },
            { "id": "n3", "type": "end", "name": "Invoice registered", "lane": "L1", "ref": null }],
  "edges": [{ "from": "n1", "to": "n2", "label": null }, { "from": "n2", "to": "n3", "label": null }],
  "notes": [] } } }
```
`type` is `start`, `end`, `task`, `exclusive`, `parallel` or `wait`.

To get the diagram: `node scripts/to-bpmn.mjs process-flow.json process.bpmn`. It opens in any BPMN 2.0 editor.

## Checks
- Every `exclusive` node has at least two labelled ways out.
- No activity of the map is missing, and none is new.
- Steps marked as hypothesis keep "(to confirm)" in their name.

## Example
"If the amount is over 5,000 it goes to the CFO" → `exclusive` node "Over 5,000?", way out *yes* to the CFO lane, *no* to the next activity.

## Limitations
No message flows between companies, subprocess markers or boundary events. The layout is basic: adjust it in the editor.
