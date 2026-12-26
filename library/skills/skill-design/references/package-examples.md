# Skill Package Examples

Consult these examples when deciding which supporting files improve a skill and which add only maintenance cost.

## A. Minimal skill

**Capability:** Review a public API change for compatibility.

**Package:** `api-compatibility-review/SKILL.md` only.

**Discovery description:** Review public API changes for backward compatibility, affected consumers and migration risks. Use when request, response or endpoint contracts change.

**Core method:** Compare previous and proposed contracts; identify incompatible changes and affected consumers; report evidence, migration options and uncertainty.

**Why no references?** The method is concise enough to be self-contained. Do not create a separate file merely to match another skill's directory layout.

## B. Skill with selective reference

**Capability:** Review authentication attack scenarios for an interface.

**Package:**

- `authentication-threat-review/SKILL.md`
- `authentication-threat-review/references/common-threats.md`

The main file contains the review method and an instruction to consult the reference when identifying possible threats or checking coverage. The reference holds worked cases such as token replay, session fixation and insecure account recovery.

**Why a reference?** Those examples are useful during certain reviews but should not be loaded for every invocation.

## C. Skill with output asset

**Capability:** Produce a consistently structured, human-readable assessment.

**Package:**

- `assessment-report/SKILL.md`
- `assessment-report/assets/report-template.md`

The template is copied into the deliverable; it is not a second version of the procedural instructions.

## Avoid

- A single skill combining unrelated coding, testing, documentation and deployment procedures.
- One skill for every trivial instruction already familiar to the agent.
- Empty `references/`, `assets/` or `scripts/` folders.
- References to unnamed prerequisites or mandatory other skills.
- Procedures that require shell or edit access without stating the prerequisite or a safe fallback.
- Descriptions that trigger a design skill for an unrelated live evaluation, or vice versa.
- Frontmatter fields added because a provider happens to support them, when the approved local profile requires only `name` and `description`.

The open Agent Skills specification permits additional optional fields. The two-field profile in this project is a deliberate, narrower convention.
