# AI Consulting OS (AI-COS)

A consulting copilot that lives as an AI Center project. The agents read, structure and propose; the consultant validates and decides. **Phases 1, 2 and 3 are available**: onboarding, department discovery, process mapping, opportunity assessment, solution design and roadmap.

Design, full catalog, dependencies and limitations: [ARCHITECTURE.md](ARCHITECTURE.md).

## Use it

In the app, choose **AI Consulting OS** in the selector at the top, open a workflow and press **Run**. At the end, press **Download ZIP** and unzip it in `workspace/`: until then the files are only in the browser. From the terminal, in the AI Center folder, with the fictional client:

```bash
node cli/aic.mjs run wf-01-client-onboarding --project ai-consulting-os --provider claude-code \
  --read-only --cwd workspace --write-files workspace \
  --input client_id=demo-retail \
  --input request=@projects/ai-consulting-os/examples/demo-retail/request.md \
  --input documents=@projects/ai-consulting-os/examples/demo-retail/documents/
```

| Order | Workflow | Give it | You get, in `workspace/clients/<client_id>/` |
|---|---|---|---|
| 1 | WF-01 Client Onboarding | Request, first documents | `onboarding/client-profile.json`, `brief.md` |
| 2 | WF-02 Department Discovery | `client-profile.json`, documents, interviews | `<department>/department-map.json`, `brief.md` |
| 3 | WF-03 Process Mapping | `department-map.json`, the process id | `<department>/<process>/process-map.json`, `process-flow.json`, `process-sheet.md` |
| 4 | WF-04 AI Opportunity Assessment | `process-map.json` (one or more), `client-profile.json`, measurements | `<department>/opportunities/opportunities.json`, `productivity.json`, `task-classes.json`, `brief.md` |
| 5 | WF-05 Solution Design, once per process | The ids **you** choose, `opportunities.json`, `process-map.json`, `client-profile.json` | `<department>/<process>/solution/solution-design.json`, `future-flow.json`, `risk-assessment.json`, `brief.md` |
| 6 | WF-06 Transformation Roadmap | The approved ids, one or more `solution-design.json` with their `risk-assessment.json`, `client-profile.json` | `roadmap/roadmap.json`, `brief.md` |

WF-05 designs only what you choose, and a verdict or a risk is never accepted by the AI: the role named in `accepts` does it. WF-06 gives an order and a size by counting parts, systems and roles, not dates, effort or cost.

Each workflow stops for your approval. Do not use `--auto-approve` with a real client.

**Keep `--read-only`.** Without it, the CLI lets the agents edit files and run commands while they read documents written by others. In the app that permission is off by default: leave it off.

## Collect the information

| Step | Use | Save it as |
|---|---|---|
| 1. First conversation with the client | [templates/request.md](templates/request.md) | `request.md` |
| 2. Ask for documents | [templates/document-checklist.md](templates/document-checklist.md) | `documents/` |
| 3. Run WF-01. Its brief lists the open questions: take them to the interviews | | |
| 4. Interviews | [templates/interview-guide.md](templates/interview-guide.md) | |
| 5. Clean the notes: by hand with [templates/interview-notes.md](templates/interview-notes.md), or from a transcript with the prompt `interview-notes` | | `<department>/interviews/<role>.md` |
| 6. Run WF-02, choose a process, speak with its owner and run WF-03 | Block 3 of the guide | `<department>/<process>/sources/` |
| 7. Measure before WF-04 | [templates/measurement-sheet.md](templates/measurement-sheet.md) | `<department>/measurements/` |

```text
workspace/clients/<client_id>/
  request.md                    for WF-01
  documents/                    for WF-01
  onboarding/                   written by WF-01
  <department>/
    documents/  interviews/     for WF-02
    department-map.json         written by WF-02
    <process>/sources/          for WF-03
    <process>/solution/         written by WF-05
    measurements/               for WF-04
    opportunities/              written by WF-04
  roadmap/                      written by WF-06
```

Read the notes before using them: a name may have been left in. A transcript contains personal data, so use the prompt only with a provider the client has accepted.

## Check and draw

```bash
node projects/ai-consulting-os/scripts/validate-contract.mjs workspace/clients/demo-retail
```

```bash
node projects/ai-consulting-os/skills/bpmn-generation/scripts/to-bpmn.mjs process-flow.json process.bpmn
```

The first one checks the contract: facts with evidence, references that exist, one single client. It also repeats the calculations and rules of WF-04 to WF-06 (hours, load, scores, order, risk levels, verdicts, sizes and dependencies). WF-04 to WF-06 run it by themselves and show the result in your review; after WF-01 to WF-03, run it yourself. The second one creates a BPMN 2.0 diagram for any BPMN editor, also from `future-flow.json`.

## Real clients

- Keep their files in `workspace/clients/<client_id>/` or outside AI Center, **never in `projects/` or `library/`**: those are shared through Git.
- `workspace/` and `runs/` are ignored by Git, but they hold client information on your computer. Every run leaves a copy in `runs/`: delete it when the engagement ends.
- The sources are sent to the AI provider you choose. Check that the client has agreed to it.

## Evaluate a skill

Each skill has its cases in `evals/evals.json`. This makes AI calls:

```bash
node cli/aic.mjs eval evidence-extraction --lib projects/ai-consulting-os --provider claude-code
```

Scores on 2027-01-01, Claude Haiku as author and judge, two answers per case, target 85:

| Skill | With | Without |
|---|---|---|
| document-analysis | 100 | 61.1 |
| interview-analysis | 100 | 36.1 |
| evidence-extraction | 94.5 | 88.9 |
| business-analysis | 94.5 | 75 |
| strategy-analysis | 100 | 61.1 |
| objective-mapping | 96.9 | 41.7 |
| organization-mapping | 100 | 61.1 |
| process-mapping | 100 | 70.9 |
| task-decomposition | 100 | 63.8 |
| bpmn-generation | 100 | 75 |

Phase 2, on 2027-01-02, with the same method and an evaluator that now explains before it decides. The two tables are therefore not comparable:

| Skill | With | Without |
|---|---|---|
| time-analysis | 100 | 95.9 |
| capacity-analysis | 100 | 55 |
| bottleneck-detection | 100 | 83.3 |
| task-classification | 100 | 33.3 |
| ai-use-case-discovery | 100 | 58.4 |
| opportunity-prioritization | 100 | 31.3 |

Phase 3, same day and method:

| Skill | With | Without |
|---|---|---|
| solution-architecture | 100 | 66.7 |
| workflow-design | 100 | 56.3 |
| risk-assessment | 87.5 | 36.1 |
| roadmap-sequencing | 100 | 54.2 |

`risk-assessment` finds the serious risks in all its cases, but is too cautious with harmless changes: it sometimes asks for conditions that are not needed.

These are 4 to 6 short cases per skill: they show that the method is followed, not that it is right for a real client.

There are only 3 or 4 cases per skill, so a few points of difference mean nothing. Evaluate again after changing a skill or a criterion.
