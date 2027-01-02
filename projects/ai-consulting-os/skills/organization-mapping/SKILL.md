---
name: organization-mapping
description: "Maps departments, teams, roles and responsibilities, and the processes and systems each one mentions, from evidence. Use when discovering a department or before choosing which process to map. Not for evaluating people or redesigning the structure."
metadata:
  title: Organization mapping
  icon: 🏛️
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-01
---

# Organization mapping

**Input**: evidence, statements and the department in scope. **Output**: `data.units`, `data.process_candidates`, `data.systems`, `data.interfaces`.

## Method
1. Place the department in the hierarchy, with the levels that really exist.
2. List teams and roles. A role is a set of responsibilities, not a person nor a job title alone.
3. Record responsibilities from what is done. If the chart and the practice differ, keep both and mark the conflict.
4. List systems and what each one is used for.
5. List interfaces: what the department receives, from whom, and what it delivers.
6. List the processes the sources mention, with trigger and outcome if known. Do not complete the list with typical processes of such a department.
7. Look for responsibilities with no owner or with two.

## Output
```json
{ "data": {
  "units": [{ "id": "ROLE-01", "level": "role", "name": "Accountant", "parent": "DEP-01", "headcount": null, "responsibilities": ["…"], "basis": "fact", "evidence": ["EV-02"] }],
  "process_candidates": [{ "id": "PRO-01", "name": "Supplier invoices", "trigger": null, "outcome": null, "pains": ["STM-03"], "basis": "fact", "evidence": ["EV-02"] }],
  "systems": [{ "name": "ERP", "used_for": "…", "evidence": ["EV-05"] }],
  "interfaces": [{ "direction": "in", "with": "Purchasing", "what": "approved orders", "evidence": ["EV-06"] }],
  "ownership_issues": [] } }
```
`level` is `organization`, `business_unit`, `department`, `team` or `role`. Every entry carries `basis` and `evidence` (ids). `basis` is `fact` (a document or record of the organization states it, or two independent sources agree), `reported` (only one person says it) or `hypothesis` (you infer it). Unknown values are `null`.

## Checks
- Every `parent` exists in the list, except for the top one (`null`).
- No personal names. No headcount that nobody gave.
- A typical process that nobody mentioned appears, at most, as a question.

## Example
"The warehouse supervisor also approves refunds because service has nobody on Mondays" → responsibility of the role, plus an ownership issue: approval shared between warehouse and service.

## Limitations
It shows what the sources cover. Roles nobody mentioned will be missing: say which sources would reveal them.
