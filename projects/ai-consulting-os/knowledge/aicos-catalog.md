---
name: AI-COS component catalog
description: Every AI-COS agent, skill and workflow, its phase, its status and what it depends on. Use it to choose the next workflow or before proposing a new component.
icon: 🗂️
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

# Workflows

| Id | Needs | Produces | Phase | Status |
|---|---|---|---|---|
| `wf-01-client-onboarding` | The client's request | Client profile | 1 | Available |
| `wf-02-department-discovery` | Client profile, sources of one department | Department map | 1 | Available |
| `wf-03-process-mapping` | Department map, one process | Process map, flow | 1 | Available |
| `wf-04-ai-opportunity-assessment` | One or more process maps, client profile, measurements if any | Prioritized opportunities | 2 | Available |
| `wf-05-solution-design` | Opportunities chosen by a person, process map, client profile | Solution design, future flow, risk assessment | 3 | Available |
| `wf-06-transformation-roadmap` | Approved designs with their risk assessments, client profile | Initiatives in waves | 3 | Available |
| `wf-07-implementation-planning` | Roadmap, solution design, risk assessment | Plan, KPIs and acceptance tests of one initiative | 4 | Available |
| `wf-08-solution-evaluation` | Acceptance tests agreed before, results of the pilot | Evaluation with a proposed verdict | 4 | Available |
| `wf-09-value-measurement` | KPIs with a baseline, measured data, costs | Measured change, costs and return | 4 | Available |
| `wf-10-continuous-improvement` | Measured values, evaluations, feedback, roadmap | Decision on each initiative, signals for WF-03 to WF-05 | 4 | Available |

# Agents

| Id | Owns | Phase | Status |
|---|---|---|---|
| `ag-00-consulting-orchestrator` | Quality gates and the consultant's brief | 1 | Available |
| `ag-01-business-analyst` | Business, strategy, objectives | 1 | Available |
| `ag-02-organization-analyst` | Structure, roles, stakeholders | To be decided | Planned |
| `ag-03-discovery-analyst` | Documents, interviews, evidence | 1 | Available |
| `ag-04-process-analyst` | Processes, activities, tasks | 1 | Available |
| `ag-05-productivity-analyst` | Time, capacity, bottlenecks | 2 | Available |
| `ag-06-ai-opportunity-analyst` | Opportunities and their priority | 2 | Available |
| `ag-07-solution-architect` | Solution design, future flow, order of initiatives | 3 | Available |
| `ag-08-risk-governance-analyst` | Risk, security, privacy, controls | 3 | Available |
| `ag-09-value-analyst` | KPIs, measured change, ROI, TCO | 4 | Available |

Until `ag-02` exists, `ag-03` maps the organization with the `organization-mapping` skill.

# Skills

| Phase | Skills | Status |
|---|---|---|
| 1 | business-analysis, strategy-analysis, objective-mapping, organization-mapping, document-analysis, interview-analysis, evidence-extraction, process-mapping, task-decomposition, bpmn-generation | Available |
| 2 | time-analysis, capacity-analysis, bottleneck-detection, task-classification, ai-use-case-discovery, opportunity-prioritization | Available |
| To be decided, with `ag-02` | role-analysis, stakeholder-analysis | Planned |
| 3 | solution-architecture, workflow-design, risk-assessment, roadmap-sequencing | Available |
| 4 | implementation-planning, kpi-design, solution-testing, roi-analysis, improvement-review | Available |

From the common library: `security-review` (used by `ag-08`), `ai-autonomy-levels` (used by `ag-07` and `ag-08`) and `agent-design`, which takes the place of `ai-agent-design`: use it to write an agent once its solution is approved.

Never present a planned component as usable. When one is needed, say which phase brings it and what a person can do meanwhile.
