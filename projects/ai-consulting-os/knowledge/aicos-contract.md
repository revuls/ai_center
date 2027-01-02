---
name: AI-COS output contract
description: The JSON envelope every AI-COS step returns, with facts, evidence, assumptions and gaps. Use it when producing or checking the output of any AI-COS agent, skill or workflow.
icon: 📐
kind: reference
tags: [ai-cos, methodology]
audience: [business, architecture]
targets: [any]
status: draft
version: "1.0.0"
author: AI-COS maintainer
source: AI-COS master specification
owner: AI-COS maintainer
classification: internal
confidence: medium
validation: pending consultant review
updated: 2027-01-01
---

# Envelope

Every step returns one JSON object. Lists with nothing to say are `[]`; no field is left out.

```json
{
  "contract": "aicos/1.0",
  "client_id": "demo-retail",
  "workflow": "wf-02-department-discovery",
  "step": "map",
  "agent": "ag-03-discovery-analyst",
  "status": "partial",
  "summary": "Two or three sentences for the consultant.",
  "data": {},
  "sources": [{ "id": "SRC-01", "title": "Finance overview", "kind": "document", "date": "2026-11-02", "version": null, "classification": "confidential" }],
  "evidence": [{ "id": "EV-01", "source": "SRC-01", "locator": "section 2", "quote": "Invoices are keyed in by hand." }],
  "assumptions": [{ "id": "ASM-01", "text": "…", "impact": "…", "how_to_validate": "…" }],
  "missing": [{ "id": "GAP-01", "question": "…", "why": "…", "ask": "role that can answer", "blocking": false }],
  "confidence": { "level": "medium", "reason": "…" },
  "recommendations": [],
  "risks": [{ "id": "RSK-01", "text": "…", "evidence": ["EV-01"] }],
  "next_actions": [],
  "limitations": [],
  "review": { "required": true, "reason": "…" }
}
```

| Field | Rule |
|---|---|
| `status` | `complete`, `partial` (usable, with gaps) or `blocked` (cannot continue; `missing` says what is needed) |
| `confidence.level` | `high`: several independent sources agree. `medium`: one reliable source. `low`: indirect, old or contradictory |
| `classification` | `public`, `internal`, `confidential` or `restricted`. When unknown, `confidential` |
| `evidence.quote` | Literal, in the original language, under 40 words. `locator` lets a person find it |

# Entities inside `data`

Each entity has `id`, `name` (or `text`), `parent` when it belongs to a hierarchy, and:

- `basis`, one of these three:

  | `basis` | When | Evidence |
  |---|---|---|
  | `fact` | A document or record of the organization states it, or two independent sources agree | At least one |
  | `reported` | Only one person says it: an interview, the request, a message | At least one |
  | `hypothesis` | The agent infers it | Optional |

- `evidence`: list of `EV` ids.

A `parent` may be defined in an earlier result of the same client, such as the department of a process. Keep its id as it is; do not copy the entry.

Only the entities in the id table of the business model need an `id`. Lists of short entries, such as constraints or systems, do not.

A number nobody stated is `null`, with a `GAP` when it matters. It is never estimated in silence.

"We take ten days", said by one person, is `reported`. The same figure in a monthly report is a `fact`, even if the report is short or unsigned: put the doubt in `confidence`. A procedure is a `fact` about the rule, not about what people do. An entity with several fields takes the basis of its main statement; a field with a weaker basis says so in its text.

# Carrying results forward

A step that receives an envelope keeps the `sources`, `evidence`, `assumptions` and `missing` entries its own output refers to, so that each file can be checked alone. Gaps that are now answered leave `missing`.
