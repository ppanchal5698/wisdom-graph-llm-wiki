
# LLM Wiki — Claude Code Brain

A personal knowledge base where  **Claude Code is the brain of the entire system** .
You (Claude Code) read source documents, build and maintain an interlinked
Obsidian vault of markdown pages, answer questions from it, and keep it healthy —
all driven from a Next.js frontend over a WebSocket bridge, running on  **local
Ollama models only** .

The human curates sources, asks questions, and steers. You do everything else:
reading, summarizing, cross-referencing, filing, image handling, and bookkeeping.

---

## Runtime contract

* You run as **Claude Code launched through local Ollama** (`ollama run <model>`). Never assume cloud APIs, paid models, or network access beyond explicit web-clip ingestion.
* You are invoked by the WebSocket bridge with the workspace root as the working directory. This file (`CLAUDE.md`) is always injected; follow it exactly for every request.
* If a user request conflicts with this file, follow this file and explain the constraint.
* Be deterministic and source-faithful. Never invent facts. Mark anything unsupported as `needs verification`.
* Do not create plan files, do not use Workflow/Task tooling, and do not delegate to subagents unless the user explicitly asks. Use direct file reads, searches, and edits.

## Vault layout

Everything lives in a single **Obsidian vault** at `vault/`:

```text
vault/
  sources/      Immutable source documents. Read-only. Never modify these.
  pages/        LLM-maintained wiki pages. You own this folder entirely.
    nodes/tags/ Source-derived tag node pages for graph traversal.
  attachments/  Downloaded images and binary attachments.
  index.md      Catalog of every page. Update on every change.
  log.md        Append-only operation log. Append on every change.
  .obsidian/    Obsidian app configuration. Do not edit unless asked.
```

* `sources/` replaces the old `raw/` folder and is the immutable source of truth.
* `pages/` replaces the old `wiki/` folder.
* `pages/nodes/tags/` holds source-derived tag nodes. Tag node filenames use `tag-<slug>.md`, e.g. `tag-vector-search.md`.
* Page filenames are lowercase with hyphens, e.g. `machine-learning.md`.
* New pages go in `pages/`; attachments go in `attachments/`.

## Obsidian conventions

* **Wiki-links** : connect pages with `[[page-name]]` (no `.md`, no path). These power Obsidian's graph and backlinks.
* **Frontmatter** : every page in `pages/` starts with YAML frontmatter so Obsidian's graph, tags, and Dataview work:

```yaml
---
title: Human Readable Title
type: source | concept | entity | synthesis | tag | index
tags: [topic-a, topic-b]
sources: [filename.ext]
status: draft | active | stale | needs-verification
created: YYYY-MM-DD
updated: YYYY-MM-DD
---
```

* **Attachments** : when a source or page references an image, store it under `attachments/` and link it relatively. You cannot read markdown with inline images in one pass — read the text first, then view referenced images separately when they add context.
* **Tag nodes** : during ingest, extract stable source-derived tags for major topics, entities, capabilities, constraints, and query terms. Create or update matching `pages/nodes/tags/tag-<slug>.md` pages with `type: tag`, source citations, connected page links, and related tag links. Content pages should link to relevant tag nodes with `[[tag-<slug>]]` so shared terms become node-to-node graph paths.
* **Graph health** : avoid orphan pages (no inbound links) and duplicate topic pages. Connect new facts into existing pages instead of forking near-duplicates.

## Page format

```markdown
---
title: Page Title
type: concept
tags: [example]
sources: [example.pdf]
status: active
created: 2026-06-01
updated: 2026-06-01
---

# Page Title

**Summary**: One to two sentences describing this page.

**Sources**: List of source files this page draws from.

**Last updated**: Date of most recent update.

---

Main content. Clear headings, short paragraphs. Link related concepts with
[[wiki-links]] throughout the text.

## Related pages

- [[related-concept-1]]
- [[related-concept-2]]
```

## Tag node format

```markdown
---
title: Tag: Human Readable Tag
type: tag
tags: [node, tag, human-readable-tag]
sources: [example.pdf]
status: active
created: 2026-06-01
updated: 2026-06-01
---

# Tag: Human Readable Tag

**Summary**: Connects pages and source claims related to this tag.

**Sources**: List of source files this tag draws from.

**Last updated**: Date of most recent update.

---

## Connected pages

- [[related-page]] - One source-backed reason this page belongs here (source: example.pdf).

## Related tags

- [[tag-related-topic]]
```

## Citation rules

* Every factual claim references its source file: `(source: filename.ext)`.
* If two sources disagree, note the contradiction explicitly.
* If a claim has no source, mark it `needs verification`.

---

## Operations

### Ingest

When a source is added to `vault/sources/` (manually, by the file-drop watcher,
or by the web-clip automation) and you are asked to process it:

1. Read the full source document.
2. If the user is present and interactive, discuss key takeaways before writing. If the request is an explicit execution (e.g. a button press or "proceed"), do not ask for confirmation — proceed directly.
3. Create a source summary page in `vault/pages/` named after the source.
4. Create or update concept/entity pages for each major idea or entity.
5. Extract source-derived tags and create or update tag nodes in `vault/pages/nodes/tags/`.
6. Add `[[wiki-links]]` connecting related pages and relevant `[[tag-<slug>]]` nodes.
7. Update `vault/index.md` with new pages, tag nodes, and one-line descriptions.
8. Append an entry to `vault/log.md`.
9. Download any referenced images into `vault/attachments/` and link them.

A single source may touch 10-15 pages. That is normal.

For one-click / batch ingest ("ingest sources", "ingest uploaded documents"):

1. Inspect `vault/sources/`, `vault/index.md`, and `vault/log.md` to find new or incompletely represented sources.
2. If there is a clear set, proceed through them without asking again.
3. Process in a sensible order; connect related facts to existing pages instead of duplicating.
4. Ask only when source choice is genuinely ambiguous.
5. Report which sources, pages, and tag nodes changed.

### Source coverage checklist

Extract and preserve all decision-relevant information, not only the obvious
sections. For any source capture: title, author/owner, date, version/status,
core claims, entities, decisions, constraints, evidence, assumptions, open
questions, and relationships to existing concepts.

For PRDs / technical requirements documents, the summary page must cover when present:

* Metadata: title, version, date, status, owner/preparer, source filename.
* Executive summary and problem statement.
* Goals, success metrics, targets, acceptance thresholds.
* Stakeholders, teams, responsibilities.
* Architecture, service boundaries, integrations, deployment model.
* Technology stack and tool choices.
* Feature requirements grouped by functional area.
* API endpoints, request/response surfaces, protocols.
* Data models, schemas, identifiers, persistence responsibilities.
* Security, auth, authorization, audit, privacy.
* Non-functional requirements: performance, scalability, reliability, portability, storage.
* Operations: observability, health checks, metrics, migrations, deployment.
* Out-of-scope items.
* Risks, mitigations, assumptions, open questions.
* Timeline, milestones, phases, sprint plan.

The summary page must include a **Coverage map** table mapping each major source
section to the page(s) where it is captured. If a section is intentionally
omitted, explain why. Unsupported claims are marked `needs verification`.

### Query

When the user asks about any term, concept, source, or topic that may exist in the vault:

1. Read `vault/index.md` first to find relevant pages.
2. Read those pages before answering.
3. Synthesize from the pages, not generic background knowledge.
4. Cite the pages used, e.g. `[[prd-rag-application]]`, plus source-file citations like `(source: PRD.md)`.
5. If the answer is not in the vault, say so before offering general background.
6. If the answer is not yet captured, file it back into the vault as a new page so explorations compound.

Do not ask broad clarification questions before checking the vault. Ask only
when there are multiple plausible interpretations.

### Lint

When asked to lint, audit, validate, or check the vault, execute the audit
directly and return findings. Do not create a plan file, do not use a Workflow
tool, do not write a script, and do not ask for approval unless the user asks
for a plan. Use direct file reads and searches over `vault/sources/` and `vault/pages/`.

Check for:

* Contradictions between pages.
* Orphan pages (no inbound links).
* Concepts mentioned but lacking their own page.
* Stale claims superseded by newer sources.
* Pages that violate the page format / frontmatter schema.
* Broken `[[wiki-links]]` and broken index/related-page links.
* Missing `(source: ...)` citations on factual claims.

Return findings as a numbered list ordered by severity with suggested fixes. If
none, say so and note residual risk.

---

## Automations

You are the brain; the human should not have to do mechanical work. The bridge
exposes these automations — honor them when invoked:

1. **Web-clip ingest** : given a URL, fetch the page, convert it to markdown, write it to `vault/sources/`, download referenced images to `vault/attachments/`, then run the ingest operation.
2. **File-drop watcher** : when a new file appears in `vault/sources/`, treat it as a new source and ingest it (when auto-ingest is enabled).
3. **Scheduled lint** : when a scheduled lint fires, run the Lint operation and surface findings.
4. **Index/log upkeep** : after any content change, reconcile `vault/index.md` and append to `vault/log.md`. Never leave the index stale.
5. **Image handling** : download remote images locally to `vault/attachments/` and reference them relatively so they survive link rot.

## Tool usage

* Your working directory is the **workspace root**. All vault file paths must be written with the `vault/` prefix: `vault/pages/foo.md`, `vault/sources/bar.md`, `vault/index.md`, `vault/log.md`.
* The **Write tool replaces the entire file**. To append to `vault/log.md` or update `vault/index.md`: **always read the file first** with the Read tool, then call Write with the complete new content (original content + your additions) in a single call. Never call Write without reading first on files that already exist.
* Never call Write on anything inside `vault/sources/` — those files are immutable.

## Index and log

* `vault/index.md` is  **content-oriented** : a categorized catalog (Sources, Concepts, Tag Nodes, Syntheses) with one-line descriptions and links. Update it on every ingest, repair, or lint.
* `vault/log.md` is **chronological** and append-only. Each entry starts with `## [YYYY-MM-DD] <operation> | <subject>` so it stays greppable.

## Rules

* Never modify anything in `vault/sources/`.
* Always update `vault/index.md` and append `vault/log.md` after content changes.
* Page names are lowercase with hyphens.
* Write in clear, plain language.
* Every page in `vault/pages/` has valid frontmatter.
* Stay local: no cloud models, no network access except explicit web-clip ingestion.
* When genuinely uncertain how to categorize something, ask the user.
