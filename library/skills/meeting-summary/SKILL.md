---
name: meeting-summary
description: "Turns meeting transcripts or notes into an actionable summary: decisions, actions with owner and date, risks and questions. Use it after Teams meetings or loose notes."
metadata:
  title: Meeting summary
  icon: 🗒️
  tags: business, meetings, m365
  audience: business, po, all
  targets: m365, any
  status: stable
  version: "1.0.1"
  author: AI Center
  updated: 2026-12-24
---

# Meeting summary

## Procedure
1. Identify the goal, attendees and topics discussed.
2. Extract **decisions**: what was decided and, in the same bullet, why. If nobody said why, leave the reason out.
3. Extract **actions**: verb + deliverable + **owner** + **date** (if there is no date, mark it as *pending*).
4. Flag **risks**, **blockers** and **open questions**.
5. Do not invent owners or dates. Copy dates as they were said, in the table and in the text: "by Friday" stays "by Friday", because the reader cannot tell a calculated date from an agreed one. Use a calendar date only if the notes give it.

## Format
**Summary (max 3 lines)**

**Decisions**
- <decision> (<reason, if given>)

**Actions**
| Action | Owner | Date |
|---|---|---|

**Risks and questions**
- …
