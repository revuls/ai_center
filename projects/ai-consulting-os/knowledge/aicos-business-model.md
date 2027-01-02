---
name: AI-COS business model and ids
description: The common hierarchy of organization, operation and transformation, with its id prefixes. Use it whenever an AI-COS component names a department, process, task or opportunity.
icon: 🧱
kind: domain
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

# Three linked hierarchies

| Hierarchy | Levels, from parent to child |
|---|---|
| Organization | Client → Organization → Business unit → Department → Team → Role |
| Operation | Department → Business domain → Process → Subprocess → Activity → Task |
| Transformation | Task → Opportunity → Solution → Initiative → KPI → Measured value |

Levels may be skipped when they do not exist: a small company may have no business units. Set `parent` to the nearest real ancestor. Never add a level only to complete the tree, and never assume that two departments are structured alike.

# Ids

`<PREFIX>-<two or more digits>`, for example `PRO-03`.

| Prefix | Entity | Prefix | Entity |
|---|---|---|---|
| `ORG` | Organization | `OPP` | Opportunity |
| `BU` | Business unit | `SOL` | Solution |
| `DEP` | Department | `INI` | Initiative |
| `TEAM` | Team | `KPI` | KPI |
| `ROLE` | Role | `MV` | Measured value |
| `DOM` | Business domain | `OBJ` | Objective |
| `PRO` | Process | `STR` | Strategic priority |
| `SUB` | Subprocess | `PRB` | Problem |
| `ACT` | Activity | `STM` | Interview statement |
| `TSK` | Task | `SRC` | Source |
| `EV` | Evidence | `ASM` | Assumption |
| `GAP` | Missing information | `RSK` | Risk |
| `BOT` | Bottleneck | | |

- The client is identified by `client_id`, a slug such as `demo-retail`. Use a code name when the real name is confidential.
- An id that arrives in an input never changes. New entities continue the numbering of their prefix.
- Ids are unique inside one department package. To refer to another department's package, write `<department_id>/<ID>`, for example `finance/PRO-02`. Tasks, activities and evidence are numbered inside each process map: when a result uses several maps, write `pro-02/TSK-01`.
- `parent` holds the id of the level above. Organizations have `parent: null`.

# Words that are easy to confuse

| Word | Meaning |
|---|---|
| Domain | An area of responsibility, such as "Accounts payable". It has no start or end |
| Process | Starts with a trigger and ends with an outcome somebody needs |
| Activity | A stage of a process done by one role without waiting for another |
| Task | The smallest piece of work that could be given to a different person or tool |
| Problem | Something observed that hurts a result. A missing tool is not a problem: its effect is |
| Opportunity | A possible change to one or more tasks. It is not a solution yet |
