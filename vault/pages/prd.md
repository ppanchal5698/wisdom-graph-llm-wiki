---
title: RAG Application PRD
type: source
tags: [prd, rag, architecture, llm-operations, document-management]
sources: [PRD.md]
status: active
created: 2026-04-14
updated: 2026-04-14
---

# RAG Application PRD

**Summary**: This document outlines the requirements for an enterprise-grade, self-hosted Retrieval-Augmented Generation (RAG) system, designed to allow users to query a private, multi-format knowledge base using a local LLM via Ollama.

**Sources**: `PRD.md`

**Last updated**: April 14, 2026

---

# RAG Application Design

The platform is designed to ingest unstructured knowledge from various enterprise sources (PDFs, Excel, Word, Images, etc.), chunk it, embed the chunks, and store them in a vector database (Qdrant). The core functionality is a natural language chat interface that uses the retrieved context chunks to ground the LLM's answer, ensuring privacy and traceability.

## 🧠 Architecture Overview (Self-hosted, Local Ollama)

The system operates on a Dockerized microservice architecture, which includes:
1.  **FastAPI Backend**: Handles all API routing, orchestration, and business logic.
2.  **PostgreSQL**: Stores document metadata, user accounts, and chat history.
3.  **Qdrant**: Stores the vector embeddings generated from document chunks.
4.  **Ollama**: Serves the local LLMs (e.g., `qwen3.5:397b-cloud` for generation, `qwen3-embedding:latest` for embeddings).

This architecture strictly avoids external cloud APIs, fulfilling the primary requirement of a privacy-first solution.

## ⚙️ Key Functional Requirements (FRs)

### Document Ingestion (Data Handling)
The system must be highly robust in ingestion (FR-001 to FR-005). This is the most complex part, requiring:
*   **Multi-Format Support**: Must handle PDF (including OCR for scanned pages), XLSX, DOCX, JPG, PNG, and TXT.
*   **Chunking**: Uses a configurable recursive character splitter (default 1000/200).
*   **Embedding**: Uses Ollama's embedding model to generate vectors for each chunk and store them in Qdrant.
*   **Metadata**: Every chunk must preserve metadata (page number, sheet name, source filename, etc.) for citation purposes.
*   **Deduplication**: Must calculate and check SHA-256 hashes of file content to reject re-uploads.

### Retrieval and Querying (RAG Core)
The query phase (FR-006 to FR-009) is the primary user interaction:
*   **Semantic Search**: Embeds the user query and performs top-K search on Qdrant.
*   **RAG Chain**: Constructs a prompt with the top-K context chunks and sends it to the generative LLM via Ollama.
*   **Streaming**: Responses must be streamed using Server-Sent Events (SSE) for a good user experience.
*   **Memory**: Supports conversation history by passing the last N turns (FR-008) to the LLM context.

### Security and Operations
*   **Authentication**: Uses stateless JWT for securing endpoints (FR-012), requiring role-based access control (RBAC) for roles like `admin` and `user`.
*   **Monitoring**: Includes dedicated `/health` and `/metrics` endpoints for DevOps observability.
*   **Auditing**: All uploads, deletions, and queries must be logged to PostgreSQL for compliance and auditing (FR-015).

## 🗺️ Coverage Map

| Source Section | Coverage Map | Notes |
| :--- | :--- | :--- |
| **Executive Summary** | Core system objective. | Focus on self-hosted, privacy-first RAG. |
| **Problem Statement** | Defines the need for internal knowledge search. | Addresses cloud API risk and multi-format limitation. |
| **Goals/Metrics** | Establishes measurable success criteria. | Metrics like top-5 precision (> 85%) and latency (< 10s) are critical. |
| **Architecture** | Detailed diagram and stack. | Defines FastAPI, Postgres, Qdrant, Ollama interaction. |
| **Feature Requirements** | Complete list of required APIs and capabilities. | Especially FR-002 (Multi-format) and FR-007 (RAG Chain). |
| **Data Models** | Defines schema for Document, Chunk, Session, Message. | Critical for development phase. |
| **Risks** | Potential failure points. | e.g., Ollama model download slow, Large file parsing OOM. |
| **Timeline** | Project roadmap broken down by sprint. | Shows incremental development milestones. |

**Needs verification**: The specific embedding model name `qwen3-embedding:latest` and the generative model `qwen3.5:397b-cloud` should be confirmed by the Ops team against the current available models on the local Ollama instance.