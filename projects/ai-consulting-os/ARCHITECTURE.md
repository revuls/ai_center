# AI-COS architecture

Status of 2 January 2027: the four phases created as `draft`. Only AG-02 and its two skills are still to be decided.

## 1. What the platform offers

| AI-COS needs | AI Center has | How it is covered |
|---|---|---|
| Agents | `.agent.md`: instructions, skills, knowledge, tools | Purpose, limits, inputs, outputs and criteria are sections of the text |
| Skills | `SKILL.md` with resources and evaluation cases | As they are |
| Workflows | Steps, AI decisions, command checks, human reviews, loops, files | As they are. Trigger, preconditions and errors are in the notes |
| Tools with input and output schemas | Tool names and MCP servers, without schemas | Register in section 5. Phase 1 only needs to read |
| JSON contracts | Free text between steps | Contract in `aicos-contract`, AI quality gate, and validator afterwards |
| Structured knowledge | Markdown with free metadata | `source`, `owner`, `classification`, `confidence` and `validation` in each document |
| Human approval | Steps that stop the run | One in every workflow |
| Logging | `run.json`, `activity.log`, report and files of each run | As it is |
| Retries | `aic resume`, and 5 passes per step at most | As it is |
| Tests | Skill evaluations, `npm test` | Skills: cases. Contract, flow and catalog: `tests/aicos.test.mjs` |

## 2. Limitations and how they are handled

| Limitation | Consequence | Alternative |
|---|---|---|
| The engine does not validate JSON during a run | A badly formed result may reach the review | WF-04 to WF-10 run `validate-contract.mjs` after each result, repair it once and show a final check in the review. In WF-01 to WF-03 the quality gate looks at it and a person runs the validator afterwards |
| A gate that sends work back can loop until the run fails | Cost, and no result | One automatic correction. The corrected result is not checked again by the gate: the consultant reviews it with the list of defects |
| Limits written in an agent are text, not a technical barrier | An agent could ignore them | `--read-only` in the CLI and the permission off in the app, which are technical barriers; human review |
| No isolation between clients in the engine | It depends on which files are given to each run | One folder and one `client_id` per client; the validator detects mixtures. For strict isolation, one computer user or repository per client |
| `aic eval` does not accept `--project` | Skills of a project are not evaluated from the app | `--lib projects/ai-consulting-os` |
| Evaluations exist for skills, not for agents | Agents have no automatic score | End-to-end run with the fictional client, which includes a malicious instruction |
| No orchestrator that launches workflows | AG-00 cannot start the next one | It recommends it in the brief; the consultant launches it |
| The AI can get a calculation wrong | A wrong figure looks as solid as a good one | `validate-contract.mjs` repeats hours, load, scores, order, risk levels, verdicts, sizes, changes, return and cost of ownership, inside WF-04 to WF-10 |
| The same inputs give different priorities in each run | In five runs with the fictional client, the three first opportunities and their scores changed | Use the order to start the discussion with the client, never as a verdict. Run WF-04 twice when the choice is expensive |
| The correction step of WF-01 to WF-06 does not receive the sources | If the gate asks for new evidence, a quote may stay empty; the validator shows it where it runs | WF-07 to WF-10 already give it the sources. Pending for the others |
| WF-08 can add a test after the pilot, and its failure counts in the verdict | A limit that nobody agreed beforehand could weigh in a rejection | The test is marked as new and its expected value as not agreed: the person who decides may set it aside |
| WF-07 to WF-10 tried only with a fictional pilot that fails, one initiative and Claude Haiku | No proof with a good pilot, several initiatives, a real client, other models, Copilot CLI or the app | Try them with a real case before relying on them |
| Briefs come out longer than asked | In the last runs of phase 4, about 700 to 1,350 words in the plan, evaluation and value briefs | Read the first section, which has the decision |
| No database of entities | Each package is a file | Stable ids and files that pass from one workflow to the next |

## 3. Dependencies

```mermaid
flowchart LR
  R([Client request]) --> W1[WF-01 Onboarding]
  W1 -->|client-profile| W2[WF-02 Discovery]
  W2 -->|department-map| W3[WF-03 Process mapping]
  W3 -->|process-map| W4[WF-04 Opportunities]
  W4 -->|opportunities chosen by a person| W5[WF-05 Solution design]
  W3 -->|process-map| W5
  W5 -->|solution-design, risk-assessment| W6[WF-06 Roadmap] -->|roadmap| W7[WF-07 Implementation planning]
  W5 -->|solution-design, risk-assessment| W7
  W7 -->|acceptance-tests| P([Pilot, done by people])
  P -->|results| W8[WF-08 Evaluation]
  W7 -->|kpis| W9[WF-09 Value]
  W8 -->|evaluation| W9 -->|value| W10[WF-10 Improvement]
  W10 -.->|signals chosen by a person| W4
```

| Workflow | Agents | Skills | Phase |
|---|---|---|---|
| WF-01 | AG-03, AG-01, AG-00 | document-analysis, evidence-extraction, business-analysis, strategy-analysis, objective-mapping | 1 |
| WF-02 | AG-03, AG-00 | document-analysis, interview-analysis, evidence-extraction, organization-mapping | 1 |
| WF-03 | AG-04, AG-00 | process-mapping, task-decomposition, evidence-extraction, bpmn-generation | 1 |
| WF-04 | AG-05, AG-06, AG-00 | time-analysis, capacity-analysis, bottleneck-detection, task-classification, ai-use-case-discovery, opportunity-prioritization | 2 |
| WF-05 | AG-07, AG-08, AG-00 | solution-architecture, workflow-design, risk-assessment, security-review (common) | 3 |
| WF-06 | AG-07, AG-00 | roadmap-sequencing | 3 |
| WF-07 | AG-07, AG-09, AG-08, AG-00 | implementation-planning, kpi-design, solution-testing | 4 |
| WF-08 | AG-08, AG-00 | solution-testing, evidence-extraction | 4 |
| WF-09 | AG-09, AG-00 | roi-analysis, evidence-extraction | 4 |
| WF-10 | AG-06, AG-00 | improvement-review, evidence-extraction | 4 |

## 4. Duplicates and decisions

| Found | Decision |
|---|---|
| The specification places AG-02, `role-analysis` and `stakeholder-analysis` in no phase, but WF-02 needs to map the organization | `organization-mapping` is in phase 1 and AG-03 uses it. AG-02 is still to be decided: WF-04 does not need it, and adding it means changing and testing WF-02 again |
| AG-00 and the common *Workflow Orchestrator* | Different: the common one runs a workflow in an AI tool; AG-00 judges results and writes briefs |
| `ai-agent-design` and the common skill `agent-design` | The common one is in the project. WF-05 does not use it: it describes the AI part of a solution in the field `ai`. Use it to write the agent once its solution is approved |
| `roadmap-sequencing` and `opportunity-prioritization` | Both kept. The specification has no skill to order initiatives: the second one orders by value and feasibility before a design exists; the first one, by dependencies, conditions and size once it does. AG-06 is therefore not needed in WF-06 |
| AG-07 and the common *Solution Architect* | The common one designs software from stories. AG-07 chooses between process change, automation and AI. It may hand over the software part |
| `risk-assessment` and the common `security-review` | Complementary: business and AI risk; code and technical design. AG-08 uses both |
| AG-07 and the common Solution Architect | Complementary: AG-07 chooses between process change, automation and AI and designs the work; the common one designs the software part, if there is one |
| `interview-analysis` and the common `meeting-summary` | Different: statements as evidence; decisions and actions |
| `opportunity-prioritization` and the common RICE prompt | Kept both: RICE needs reach and effort in figures, which are not known yet at this stage. The skill uses levels from 1 to 3 and points to RICE for when they are |
| `time-analysis`, `capacity-analysis`, `bottleneck-detection` | Kept: hours of a task; load of a role; where the work stops |
| `task-classification`, `ai-use-case-discovery` | Kept: what kind of change suits a task; which change is worth testing |
| `business-analysis`, `strategy-analysis`, `objective-mapping` | Kept, with limits: how it works today; what it prioritizes; which result it wants |
| `document-analysis`, `evidence-extraction` | Kept: the first one judges the document; the second one takes out what it says |
| `process-mapping`, `bpmn-generation` | Kept: content and drawing. The XML is made by a script, not by the AI |
| WF-06, WF-07 | Kept: order of all the initiatives; detailed plan of one |
| WF-09, WF-10 | Kept: WF-09 measures one initiative; WF-10 reviews all of them together and has its own approval. WF-10 does not prioritize: WF-04 does |
| `implementation-planning`, `solution-testing`, `improvement-review` | Added: the specification gives WF-07, WF-08 and WF-10 no skill for their main work. `solution-testing` writes the tests before the pilot and judges them after it, so that nobody moves the limits |
| `solution-testing` and the common `test-case-design` | Both kept: acceptance of a way of working, with its people; tests of software |

## 5. Tool register

| Id | Platform tool | Input → output | Permission | Agents | Risks and errors |
|---|---|---|---|---|---|
| `T-READ` | `search` and run inputs | Files → text | Read | All | Instructions inside documents; unreadable or cut files (60,000 characters each) |
| `T-VALIDATE` | `scripts/validate-contract.mjs` | Envelopes → list of problems | Read | None: the engine runs it in WF-04 to WF-10, a person in the others | Checks form and references, not whether a quote is true |
| `T-FIGURES` | `validate-contract.mjs`, same command | `data.time`, `capacity`, `opportunities`, `solutions`, `changes`, `risk_register`, `verdicts`, `initiatives`, `plan`, `kpis`, `tests`, `acceptance`, `measured`, `value`, `decisions` → wrong calculations and rules | Read | None: the engine runs it in WF-04 to WF-10 | It repeats the operations; it does not know if the inputs are true |
| `T-BPMN` | `bpmn-generation/scripts/to-bpmn.mjs` | `data.flow` → BPMN 2.0 | Writes one local file | None: a person runs it | Refuses incorrect flows |
| `T-REPORT` | `scripts/final-report.mjs` | All the envelopes of a client → one HTML report in English | Writes one local file | None: a person runs it | Copies without AI. Does not know who approved each file, refuses mixed clients, and points out files with errors or not in English |

No agent needs tools to write, run commands, browse or reach client systems. With `--read-only` the engine denies editing and commands to the agents, and still runs the checks written in the workflow; without it, the CLI allows them. A later tool that acts on systems, people, money or third parties needs its row here and a human review just before.

## 6. Knowledge areas

| Area | Where | Status |
|---|---|---|
| Methodology | `knowledge/aicos-*.md` | 4 documents, pending your validation |
| Industry | `knowledge/industry-<sector>.md` | Empty. Create with sources, when an engagement needs it |
| Transformation patterns | `knowledge/pattern-<name>.md` | Empty. Only anonymized and approved by a person |
| Client | `workspace/clients/<client_id>/` | Outside the library and Git |

## 7. Phases

| Phase | Creates | Starts when |
|---|---|---|
| 1 · Core | AG-00, AG-01, AG-03, AG-04, 10 skills, WF-01 to WF-03 | Done, as draft |
| 2 · Intelligence | AG-05, AG-06, 6 skills, WF-04 | Done, as draft. Created before validating phase 1 with a real department |
| 3 · Design | AG-07, AG-08, 4 skills, WF-05, WF-06 | Done, as draft. Created before validating phases 1 and 2 with a real department |
| 4 · Delivery | AG-09, 5 skills, WF-07 to WF-10 | Done, as draft. Created before validating the earlier phases with a real department |

A component goes from `draft` to `review` when its tests pass, and to `stable` when a person has used it in a real engagement.
