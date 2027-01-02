---
name: task-classification
description: "Classifies each task as eliminate, standardize, automate, assist with AI or keep with a person, with the reason. Use when tasks are described and somebody asks what could change or where AI fits. Not for choosing tools or for estimating savings."
metadata:
  title: Task classification
  icon: 🏷️
  tags: ai-cos, consulting
  audience: business, architecture
  targets: claude, copilot, any
  status: draft
  version: "1.0.0"
  author: AI-COS maintainer
  updated: 2027-01-02
---

# Task classification

**Input**: tasks with rule, input, output and evidence. **Output**: `data.task_classes` and `missing`.

## Method
Ask these questions in order and stop at the first "yes":
1. Would nobody miss its output, or does it only repeat something already done? → `eliminate`.
2. Does a source show that people do it differently, or that nobody can say how the result is decided? → `standardize`. Ask in `missing` which common rule should apply and who decides it.
   A detail that the map does not give (a field list, the system, the channel) is not this case: go on to the next questions, classify by what is known and put the detail in `would_change_if` and `missing`.
3. Is the rule explicit and the input structured? → `automate`, without AI.
4. Does it mean reading, writing, searching or comparing free text, documents, images or speech, and can a person check the result quickly? → `ai_assist`.
5. Otherwise → `human`.

Then apply these limits. They add a person; they never turn a task into `ai_assist`:
- A decision about a person, a payment, a legal commitment or anything that cannot be undone keeps a person who decides or approves: write it in `human_keeps`. With an explicit rule the class is still `automate` (the rule prepares, the person approves). If the decision itself is a judgement, it is `human`; only when question 4 was "yes" is it `ai_assist`.
- If the input is free text or a PDF but the rule is explicit, split the reason: reading it may need AI; applying the rule does not.
- Write in `would_change_if` the missing fact that would change the class.

## Output
```json
{ "data": { "task_classes": [
  { "task": "TSK-04", "class": "automate", "reason": "Two amounts from the same system and a stated 2% rule", "input_kind": "structured", "error_effect": "A wrong payment; seen in the next review",
    "human_keeps": "Differences of 2% or more", "would_change_if": "The order is not in the system", "basis": "hypothesis", "evidence": ["EV-202"] }] },
  "missing": [{ "id": "GAP-01", "question": "…", "why": "…", "ask": "…", "blocking": false }] }
```
`class` is `eliminate`, `standardize`, `automate`, `ai_assist` or `human`; `input_kind`, `structured`, `document`, `free_text`, `conversation` or `unknown`. The class is your inference, so its `basis` is `hypothesis`; `evidence` points to what the task is like.

## Checks
- Every task received has exactly one class.
- Each `standardize` cites the evidence of different ways of working or of a decision nobody can explain. "Not stated" is not that evidence.
- No task is `ai_assist` only because the client asked for AI, or because it affects a payment. Its reason names the free text, document, image or speech.
- `eliminate` says who was asked, or asks who uses the output.

## Example
*Compare the amount with the order, under 2% it is accepted* → `automate`. *Read a complaint and say what it is about* → `ai_assist`, a person answers. *Decide which employee is promoted* → `human`. *Type a PDF delivery note into the system*, with the list of fields not stated → `ai_assist`: a person checks what was read, and the list is a question in `missing`.

## Limitations
It classifies the task as described. Access to data, volume and cost are seen later.
