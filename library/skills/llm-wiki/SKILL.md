---
name: llm-wiki
description: Builds and maintains a persistent, interlinked Markdown wiki from curated sources (Karpathy's LLM Wiki pattern), with ingest, query and lint operations. Use it when knowledge should build up across many documents, meetings or research sessions instead of being re-derived from raw files on every question.
metadata:
  title: LLM Wiki (Karpathy pattern)
  icon: 🗂️
  tags: knowledge, documentation, research, wiki
  audience: all
  targets: claude, copilot, cursor, any
  status: review
  version: "1.0.0"
  author: AI Center (pattern by Andrej Karpathy)
  updated: 2026-11-28
  source: https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f
---

# LLM Wiki

A pattern for keeping knowledge in a wiki that gets better over time. Plain RAG retrieves raw chunks and works out the answer again on every question. Here the AI **compiles** each source once into a Markdown wiki: it writes summaries, entity and concept pages, cross-links and flagged contradictions, then **keeps them current**. Every source and every good answer adds to it.

**Roles**: the person curates sources, asks questions and approves the takeaways. The AI reads, summarizes, files, cross-links and does the bookkeeping. Think of Obsidian as the IDE, the AI as the programmer and the wiki as the codebase.

## When to use it
- Research that spans weeks: papers, articles, competitor analysis, due diligence.
- A team or project wiki fed by meeting notes, decisions, tickets and chats.
- Onboarding onto a domain, a codebase's history, a book or a course.
- Any time you keep re-uploading the same documents to a chat and asking again.

## Layout (default, adjust it in the schema)

```text
<wiki-root>/
├── AGENTS.md          # the schema: structure, conventions, workflows (CLAUDE.md for Claude Code)
├── raw/               # sources, immutable: the AI reads them, never edits them
│   └── assets/        # downloaded images and attachments
└── wiki/              # owned by the AI: it creates, updates and links every page
    ├── index.md       # catalog of every page, grouped by category
    ├── log.md         # append-only history of ingests, queries and lint passes
    ├── overview.md    # the current big-picture synthesis
    ├── sources/       # one summary per raw source
    ├── entities/      # people, organizations, products, systems…
    ├── concepts/      # ideas, terms, methods, recurring themes
    └── syntheses/     # comparisons, analyses and answers worth keeping
```

To set it up, copy `templates/schema.md` to `AGENTS.md` (or `CLAUDE.md`), `templates/index.md` to `wiki/index.md` and `templates/log.md` to `wiki/log.md`. Then adapt the categories to your domain together with the person.

## Conventions
- **Links**: `[[page-name]]` wikilinks (Obsidian-compatible), file names in lowercase with hyphens. Link the first mention of every entity or concept that has a page.
- **Frontmatter** on every page, following `templates/page.md`: `type`, `tags`, `sources`, `updated`. Tools such as Dataview can query it.
- **Citations**: every claim points to a source page (`[[src-…]]`), and a source page points to its file in `raw/`.
- **Contradictions** are flagged, never silently overwritten: add a `> ⚠️ Contradiction:` callout that names both sources.
- **index.md** is updated on every change. It is the first thing read when answering a question.
- **log.md** entries start with `## [YYYY-MM-DD] <op> | <title>` so `grep "^## \[" wiki/log.md | tail -5` lists the latest ones.

## Operations

### 1. Ingest a source
1. Read the new file in `raw/` completely. For images, read the text first, then look at the referenced images.
2. **Discuss the key takeaways with the person** before writing anything (skip this only if they asked for a batch ingest).
3. Create `wiki/sources/src-<slug>.md`: summary, key facts, quotes worth keeping, and a link to the raw file.
4. Update or create the affected entity and concept pages. A single source often touches 10–15 pages. Add new facts, revise the summaries and flag contradictions.
5. Update `overview.md` if the big picture changed.
6. Update `index.md` and append an `ingest` entry to `log.md` that lists the pages touched.

### 2. Answer a question (query)
1. Read `index.md`, then the relevant pages. Go to `raw/` only when the wiki has a gap.
2. Answer with citations to wiki pages. The format can be prose, a table, a slide outline or a chart.
3. If the answer is worth keeping, **file it** as `wiki/syntheses/<slug>.md`, link it from the related pages and the index, and log a `query` entry. That way explorations add to the wiki instead of getting lost in chat history.

### 3. Health check (lint)
Run it periodically or when asked. Look for:
- Contradictions between pages, and claims that newer sources have replaced.
- Orphan pages (no inbound links) and broken `[[links]]`.
- Concepts that are mentioned often but have no page of their own, and missing cross-references.
- Pages with no source, or with a stale `updated` date.
- Gaps that a new source or a web search could fill.

Fix what is mechanical. List the rest for the person, together with **suggested questions and sources to add next**. Log a `lint` entry.

## Rules
- Never modify `raw/`. It is the source of truth.
- The AI writes the wiki. If the person edits a page by hand, keep their change and integrate it.
- Process one source at a time with supervision unless told otherwise.
- Never invent facts: everything in the wiki must trace back to a source or be marked as *Assumption* or *Open question*.
- Keep secrets and personal data out of the wiki unless the person explicitly wants them there.
- The schema file rules: if a convention here conflicts with the project's `AGENTS.md`/`CLAUDE.md`, follow the schema and propose updating it.

## Scaling
Up to about 100 sources and a few hundred pages, `index.md` is enough, with no embeddings or vector database. Past that, add a local Markdown search tool (for example [qmd](https://github.com/tobi/qmd), which has a CLI and an MCP server) or a small search script. Keep the wiki in Git to get history, diffs and reviews for free.

## Optional tooling
- **Obsidian** to browse the wiki. Its graph view shows hubs and orphan pages.
- **Obsidian Web Clipper** to save web articles as Markdown into `raw/`. Set the attachment folder to `raw/assets/`.
- **Marp** for slide decks and **Dataview** for frontmatter queries.

*Pattern from Andrej Karpathy's "LLM Wiki" idea file (see `source`). This skill turns it into a concrete procedure and set of templates.*
