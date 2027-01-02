---
name: interview-analysis
description: "Structures interview transcripts or notes into statements by role, separating practice, pain, opinion and request, and detects contradictions. Use when interviews or workshop notes need to become usable findings. Not for meeting minutes with decisions and actions."
metadata:
  title: Interview analysis
  icon: 🎙️
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-01
---

# Interview analysis

**Input**: transcript or notes, role of each speaker, scope. **Output**: `data.statements`, `data.contradictions`, `data.follow_up_questions`.

## Method
1. Replace names with roles. Two people with the same role become "Accountant A" and "Accountant B".
2. Split what they say into statements, one idea each, with a literal quote.
3. Classify each one:

   | Kind | It says | Example |
   |---|---|---|
   | `practice` | What is done | "I copy the totals into Excel" |
   | `pain` | What hurts, and its effect | "We close late because of it" |
   | `opinion` | A judgement or a cause they suppose | "The ERP is useless" |
   | `request` | What they want | "We need a robot for this" |

4. Mark how they know it: `first_hand` if they do it or see it, `hearsay` otherwise.
5. Compare speakers. Record contradictions with both statements.
6. Write the questions that would resolve contradictions or fill gaps, each with the role to ask.

## Output
```json
{ "data": { "statements": [{ "id": "STM-01", "role": "Accountant A", "kind": "practice", "known": "first_hand", "text": "…", "evidence": ["EV-01"] }],
  "contradictions": [{ "statements": ["STM-01", "STM-04"], "about": "…" }],
  "follow_up_questions": [{ "ask": "Controller", "question": "…", "why": "…" }] },
  "evidence": [{ "id": "EV-01", "source": "SRC-01", "locator": "minute 4", "quote": "…" }] }
```

## Checks
- No personal names, health details or judgements about colleagues.
- A request is never recorded as a need already proven.
- Amounts said by a person stay as said: "about ten days", not 10.

## Example
"Approvals take forever, I think because the boss travels" → a `pain` (approvals are slow) and an `opinion` (the supposed cause).

## Limitations
Notes taken by a third person lose nuance: mark their statements as such. One interview shows one view, not how the department works.
