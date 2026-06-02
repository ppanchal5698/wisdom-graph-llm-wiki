---
title: Document Ingestion Pipeline
type: concept
tags: [document-ingestion, data-pipeline, chunking, embedding]
sources: [PRD.md]
status: active
created: 2026-06-01
updated: 2026-06-01
---

# Document Ingestion Pipeline

**Summary**: This pipeline transforms raw, multi-format documents into structured, embeddable chunks, making them searchable and linkable within the RAG system.

**Sources**: `PRD.md`

**Last updated**: 2026-06-01

---

## 🧱 The Ingestion Workflow

The process is a multi-step pipeline, ensuring data quality, structure, and completeness:

1.  **Upload & Validation (FR-001, FR-005)**: A document is uploaded via the API. The system first calculates a SHA-256 hash to check for duplicates against the document metadata stored in PostgreSQL.
2.  **Parsing (FR-002)**: The raw file is parsed into plain text/structured data. This step is highly complex and requires different logic per format.
    *   **PDF**: Uses `pypdf`; OCR (Tesseract) is a necessary fallback for scanned content.
    *   **Office/Images**: Uses `python-docx`, `openpyxl`, and `Pillow`/`pytesseract` respectively.
3.  **Chunking (FR-003)**: The parsed text is split into smaller, manageable units (chunks). The default strategy is a recursive character splitter with a chunk size of 1000 characters and an overlap of 200 characters. Crucially, *metadata* (page number, sheet name, chunk index) must be preserved with every chunk.
4.  **Embedding & Storage (FR-004)**: Each chunk is passed to the local embedding model (`qwen3-embedding:latest` via Ollama). The resulting vector is stored in Qdrant, alongside the chunk text and its preserved metadata.
5.  **Indexing**: Metadata about the entire document (chunk count, status) is recorded in PostgreSQL.

## 🗄️ Key Components

*   **Parsing Libraries**: `pypdf`, `openpyxl`, `python-docx`, `Pillow`, `Tesseract` (for OCR).
*   **Embedding Model**: `qwen3-embedding:latest` (Source: PRD.md).
*   **Storage**: Qdrant (for vectors) and PostgreSQL (for metadata/metadata).

## 🔗 Related Concepts

- [[multi-format-support]] - Details the required parsing capabilities.
- [[vector-database]] - Defines where the embedded chunks are stored.
- [[document-management]] - Defines the APIs for CRUD operations on documents.
- [[rag-application]] - This entire pipeline serves the RAG core goal.

## ⚠️ Constraints & Risks

*   **OCR Fallback**: Using Tesseract for scanned PDFs adds complexity and potential failure points.
*   **Statefulness**: The process relies heavily on accurate state management (PostgreSQL/Qdrant synchronization).

## Sources Covered

- **PRD.md**: Source of truth for the workflow and technical stack.