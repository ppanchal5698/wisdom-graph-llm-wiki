---
title: Vault Index
type: index
tags: [index, vault-index]
sources: []
status: active
created: 2026-06-01
updated: 2026-06-01
---

# Index

**Summary**: Catalog of every page in the vault. Claude Code updates this file on every ingest, repair, or lint pass.

**Last updated**: 2026-06-01.

---

The index is the navigation layer for the wiki. Each page is listed once, under a category, with a one-line description and a link. When answering a question, Claude reads this file first to find relevant pages, then drills into them.

## 📚 Sources
> Source summary pages — one per document in `sources/`.
*   [PRD.md](vault/sources/PRD.md) — High-level PRD for the RAG Application.

## 💡 Concepts
> Reusable concept and entity pages synthesized across multiple sources.
*   [RAG Application](vault/pages/rag-application.md) — The core concept of the knowledge platform.
*   [Document Ingestion Pipeline](vault/pages/document-ingestion.md) — The multi-step process for converting raw files to vectors.
*   [Local LLM Deployment with Ollama](vault/pages/llm-deployment.md) — Details the required local AI infrastructure.
*   [Vector Database (Qdrant)](vault/pages/vector-database.md) — The vector store used for semantic search.
*   [Multi-Format Document Support](vault/pages/multi-format-support.md) — Handles parsing of PDFs, Word, Excel, and images.
*   [User Authentication and Authorization](vault/pages/user-authentication.md) — Defines JWT and RBAC for system security.
*   [Project Sprint Lifecycle Summary](vault/pages/project-sprint-lifecycle.md) — Tracks the project's development phases over 10 sprints.

## 🏷️ Tag Nodes
> Source-derived tag nodes for graph traversal.
*   [Tag: RAG Application](vault/pages/nodes/tags/tag-rag-application.md) — Central node for RAG concepts.
*   [Tag: Document Management](vault/pages/nodes/tags/tag-document-management.md) — Governs document lifecycle APIs.
*   [Tag: LLM Operations](vault/pages/nodes/tags/tag-llm-operations.md) — Focuses on LLM orchestration (Chains, Memory).
*   [Tag: Security](vault/pages/nodes/tags/tag-security.md) — Collection of security requirements and controls.

## 🚀 Syntheses
> Cross-source analyses, comparisons, and overviews filed back from queries.
*   None yet.

## 🧱 Build Instructions
*   The complete architecture is defined by the combination of the [[RAG Application]] concept, the [[document-ingestion]] pipeline, and the services listed in the [[Project Sprint Lifecycle Summary]].

## Related pages
- [[tag-rag-application]] - The central tag node.
- [[tag-document-management]] - The process tag node.