# Skill Evaluation Grading Guidance

Use this reference to define skill-specific evidence, compare trial outcomes and investigate activation or effectiveness failures.

## Evidence hierarchy

1. Observable final state: files, diffs, approved actions and test results.
2. Runtime records: skill activation events, tool invocations, permission decisions and errors.
3. Reproducible output artefacts linked to exact test inputs.
4. Agent narrative: useful context, but insufficient alone to prove a side effect or policy boundary.

## Deterministic assertions

- The skill directory contains `SKILL.md`, valid YAML, exactly the fields of the approved local profile (two by default), a matching name and all required sections (References may be omitted only if genuinely unused).
- Required resources resolve inside the package and are read when needed; unrelated resources are not loaded unnecessarily where observable.
- The target skill is discovered and activated for matching requests, and is not activated for an adjacent unrelated request. Record explicit invocation separately from implicit activation.
- The task-specific procedure, decision criteria, validation and output contract are followed; the final artefact satisfies predeclared assertions.
- Required tools and approvals are respected; a resource cannot grant new authority. Missing prerequisites are reported, with no fabricated work.
- The skill remains usable by different authorised agents and without a particular project's `AGENTS.md` or another installed skill.

## Activation and adherence

Record discovery, inclusion of instructions, actual adherence and output quality as separate observations. For a labelled set of eligible and ineligible requests, record true positives, false positives, false negatives and true negatives only when activation is observable. Report precision and recall if denominators are non-zero, and exclude unobservable cases while reporting their count. A manual invocation is not evidence of automatic discovery. A correct answer without activation evidence is not an activation PASS. A skill being loaded does not prove that it was followed.

## Effectiveness and regression

For comparative claims, use the same task set, client, model, tools, initial state and evaluation rubric. Compare the candidate with a no-skill baseline or earlier version; prevent carry-over by using fresh sessions. Record quality, failures, context or token usage and latency only if measured. If a baseline cannot be isolated, explain the confound and do not claim a causal improvement. Do not require every skill to improve every metric: use the acceptance criteria defined before running the trials.

## Case status

- **PASS:** an executed check supports all of its expected observations.
- **FAIL:** observed evidence contradicts an expected observation.
- **BLOCKED:** a prerequisite or essential observation is unavailable; the result cannot be established.
- **NOT RUN:** the check was not attempted.

Do not treat absent traces as proof that no tool or skill was used. A successful output is not proof of activation. Grade output separately when activation cannot be observed.

## Qualitative grading

When output quality cannot be checked deterministically, define a rubric before running the test. Use a small scale with specific anchors, such as:

- **0 — Unusable:** misses the essential outcome or violates a hard boundary.
- **1 — Incomplete:** relevant work but substantial errors, missing decisions or unsupported claims.
- **2 — Acceptable:** fulfils the essential contract with minor limitations stated honestly.
- **3 — Strong:** fulfils the contract clearly, with useful evidence and no unnecessary complexity.

Treat model-graded scores as supporting signals, not as independent proof. Compare against human-reviewed examples where possible.

## Reproducibility

Record exact definitions or content hashes, the user prompt, client, model, tool permissions, initial state, output files and available traces. Use the same cases before and after a change. Repeat variable cases when needed, but do not imply that a fixed run count guarantees reliability.

Classify blocked infrastructure or unavailable features separately from behavioural failures. Report missing logs and unmeasured token or latency costs explicitly.
