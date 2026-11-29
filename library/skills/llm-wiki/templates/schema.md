# Wiki schema

> Copy this file to the wiki root as `AGENTS.md` (or `CLAUDE.md` for Claude Code) and adapt it. It tells the AI how to maintain this wiki. Edit it together whenever a convention changes.

## Purpose
<!-- What this wiki is about and who reads it. E.g. "Competitive research on payment providers for the Payments tribe." -->

## Layout
- `raw/` — sources. **Read-only**: never edit, rename or delete.
- `raw/assets/` — images and attachments.
- `wiki/` — maintained by the AI.
  - `index.md` — catalog, read first for every question.
  - `log.md` — append-only history.
  - `overview.md` — current synthesis.
  - `sources/` — `src-<slug>.md`, one per raw file.
  - `entities/` — <!-- e.g. companies, products, people, systems -->
  - `concepts/` — <!-- e.g. methods, terms, themes -->
  - `syntheses/` — comparisons and filed answers.

## Conventions
- Links: `[[page-name]]`. File names: lowercase-with-hyphens.
- Every page has frontmatter: `type`, `tags`, `sources`, `updated`.
- Every claim cites a source page. Contradictions get a `> ⚠️ Contradiction:` callout naming both sources.
- Log entries: `## [YYYY-MM-DD] ingest|query|lint | <title>`, followed by the pages touched.

## Workflows
- **Ingest**: read the source → discuss the takeaways with me → source page → update entities and concepts → overview → index → log.
- **Query**: index → pages → answer with citations → offer to file it in `syntheses/`.
- **Lint**: contradictions, stale claims, orphans, broken links, missing pages, gaps → fix the mechanical ones, report the rest with suggested questions and sources.

## Domain rules
<!-- Anything specific: confidentiality, what counts as a reliable source, terms from the team glossary, review before sharing… -->
