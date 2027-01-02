---
name: improvement-review
description: "Decides, with the measured results, tests and feedback of the initiatives under way, which to stop, adjust, extend, keep or measure more, and which new signals to study. Use in a periodic review of changes already in use. Not for measuring results or designing solutions."
metadata:
  title: Improvement review
  icon: ♻️
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-02
---

# Improvement review

**Input**: measured results, acceptance verdicts, feedback and the roadmap. **Output**: `data.decisions`, `data.signals` and `missing`.

## Method
1. One entry in `decisions` for each initiative with results or feedback. `decision`, the first that applies:
   - `stop`: its `stop_if` has been met, the acceptance is `reject`, or it harms somebody now.
   - `adjust`: a guardrail is `worse` or its limit is not met, or the main result is `worse` or has `no_clear_change`.
   - `measure_more`: the main result is missing or `not_comparable`, or the acceptance is `not_enough_evidence`.
   - `extend`: the main result `improved`, its target is met, and there is work outside the present scope.
   - `keep`: in any other case.
2. Say in `reason` which rule applied and with which results. The feedback explains a result; it does not replace it. An enthusiastic or angry opinion does not change the decision.
3. `next_step`: one concrete thing, with its role. Stopping also has one: return to the earlier way of working.
4. Collect the `signals`: what the results or the feedback show that is not solved. Group those that say the same. `kind`: `side_effect` (caused by the change), `new_problem`, `idea` or `drift` (people no longer use the agreed way).
5. `goes_to`: `WF-03` if the process is no longer as mapped; `WF-04` if it is a problem or idea to study; `WF-05` if the design must change; `WF-09` if data is missing; `none` if it is enough to watch it. An idea of a tool is studied as the problem behind it.
6. Do not prioritize the signals: WF-04 does it.

## Output
```json
{ "data": { "decisions": [
  { "initiative": "INI-01", "decision": "adjust", "reason": "MV-02, a guardrail, got worse: …", "results": ["MV-01", "MV-02"], "next_step": { "what": "…", "role": "…" }, "decides": "Head of finance", "basis": "hypothesis", "evidence": ["EV-901"] }],
  "signals": [
  { "id": "PRB-901", "text": "Purchasing receives the same query twice", "kind": "side_effect", "initiative": "INI-01", "goes_to": "WF-05", "why": "…", "basis": "reported", "evidence": ["EV-1001"] }] },
  "missing": [{ "id": "GAP-01", "question": "…", "why": "…", "ask": "…", "blocking": false }] }
```
A decision is a proposal: its `basis` is `hypothesis`, and `decides` is the role of the client that takes it.

## Checks
- Apply the order of the five decisions again.
- No initiative with results is missing.
- If the feedback blames or compares people, leave that out everywhere, also in the gaps: keep only what it says about the work.

## Example
Form in use: incomplete requests from 30% to 8%, target 10%, waits the same, only one of four teams → `extend`. Comment "two people still write emails because the form does not open on the phone" → signal `drift`, `WF-05`.

## Limitations
It decides with what has been measured. It does not know the reasons of the business that nobody has written down.
