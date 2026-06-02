---
title: Embedding Pipeline & Qdrant Integration (Sprint 4)
type: concept
tags: [embeddings, qdrant, rrag, pipeline, qwen3]
sources: [Sprint_04_Embedding_Qdrant.md]
status: active
created: 2026-06-01
updated: 2026-06-01
---

# Embedding Pipeline & Qdrant Integration (Sprint 4)

**Summary**: This sprint focuses on upgrading the knowledge base's search capability by implementing a robust embedding service using Ollama's `qwen3-embedding:latest`. This enables storing document vectors in Qdrant and creating an end-to-end pipeline to search and re-index content semantically.

**Sources**:
- Sprint_04_Embedding_Qdrant.md (source: Sprint_04_Embedding_Qdrant.md)

**Last updated**: 2026-06-01

---

## 💡 Core Problem Statement

The existing system stores document chunks and metadata in PostgreSQL. The next step is to transition from simple keyword search to sophisticated *semantic search*. This requires generating high-quality vector embeddings and storing them in a dedicated vector database (Qdrant) for similarity lookups.

## ✨ Goals and Success Metrics

The primary goal is to achieve a queryable knowledge base capable of semantic search.

*   **Success Metric:** The `POST /api/v1/search` endpoint must return semantically relevant chunks, measured by the similarity score (e.g., achieving high scores for Q3 2026 revenue data, as per testing).
*   **Performance Target**: Embedding latency must be low, ideally maintaining a rate less than 2 seconds per 32-chunk batch.
*   **Coverage:** Implement the full cycle: Chunking $\rightarrow$ Embedding $\rightarrow$ Qdrant Upsert $\rightarrow$ PostgreSQL Status Update.

## 🏗️ Architecture & Technology Stack

**Core Components:**

1.  **Embedding Service:** Uses `langchain-ollama` wrapper around the Ollama REST API.
    *   **Model:** `qwen3-embedding:latest` (source: Sprint_04_Embedding_Qdrant.md:195).
    *   **Key Feature:** Implements batch requests and exponential backoff retry logic (source: Sprint_04_Embedding_Qdrant.md:25).
2.  **Vector Store:** Qdrant (`qdrant-client` SDK).
    *   **Configuration:** Uses `COSINE` distance and enables on-disk storage. Collections are prefixed with `rag_` (source: Sprint_04_Embedding_Qdrant.md:42).
3.  **Orchestration/Source of Truth:** PostgreSQL.
    *   **Role:** Tracks chunk status (`is_embedded`), document status (e.g., `pending`, `indexed`, `failed`), and manages the transaction boundary for the indexing process.
4.  **API Layer:** Next.js/Backend API.
    *   **Endpoints:** `/api/v1/search`, `/api/v1/documents/{id}/reindex`, `/health`.

## 🎯 Feature Requirements & Functional Areas

The requirements are broken down into core user stories:

### 1. Embedding Service (US-301)
The `EmbeddingService` is responsible for text encoding. It must reliably call the Ollama API for both single and batch inputs.

### 2. Qdrant Service (US-302)
This service ensures the vector store is ready. It handles collection creation, guaranteeing the correct distance metric (`COSINE`) is used and that collections are uniquely identified by their application purpose (e.g., `rag_general`).

### 3. Embedding Pipeline Integration (US-303)
This is the core asynchronous workflow.
*   **Trigger:** When a chunk's status in PostgreSQL is set to `processing` (i.e., `is_embedded = false`).
*   **Process:** Chunks are loaded in batches of 32 (`EMBED_BATCH_SIZE`). The resulting vectors are then upserted to Qdrant.
*   **Payload:** The payload stored in Qdrant must be rich, including `document_id`, `chunk_id`, `filename`, `page`, and the original text chunk (source: Sprint_04_Embedding_Qdrant.md:69-70).
*   **Completion:** Upon success, the chunk status is updated to `is_embedded = true` in PostgreSQL.

### 4. Semantic Search Endpoint (US-304)
The dedicated search API (`POST /api/v1/search`) allows developers to test retrieval quality without a full chat layer. It accepts query text, collection ID, `top_k` count, and an optional `score_threshold` (source: Sprint_04_Embedding_Qdrant.md:94).

### 5. Document Lifecycle Management (US-305 & US-307)
*   **Re-index:** The `/api/v1/documents/{id}/reindex` endpoint allows a full refresh. This requires deleting old vectors/chunks from Qdrant and resetting the document status to `pending` (source: Sprint_04_Embedding_Qdrant.md:126).
*   **Delete:** Deleting a document must cascade to delete all associated vectors in Qdrant (`DELETE /api/v1/documents/{id}`) to prevent vector pollution (source: Sprint_04_Embedding_Qdrant.md:154).

## 🧱 Data Models & Schemas

| Element | Schema/Field | Description |
| :--- | :--- | :--- |
| **PostgreSQL Chunk** | `is_embedded` (Boolean) | Controls if embedding pipeline must run. |
| **Qdrant Vector** | `document_id`, `chunk_id`, `filename`, `page`, `text` | Rich metadata payload ensuring traceability. |
| **Search Request** | `query`, `collection_id`, `top_k`, `score_threshold` | Defines the search scope and parameters. |

## ⚙️ Non-Functional Requirements

*   **Scalability:** The system must process multi-document uploads in parallel, utilizing a thread pool (max 4 workers) (source: Sprint_04_Embedding_Qdrant.md:75).
*   **Reliability:** Transactions must be atomic; if Qdrant fails during deletion, the PostgreSQL record must be preserved and set to a `"delete_pending"` status (source: Sprint_04_Embedding_Qdrant.md:156).

## 🔄 Operations & Observability

*   **Health Check (`/health`):** Must be extended to include a dedicated `qdrant` health check. This check must verify the connectivity to Qdrant and report key metrics like the number of available collections and their total vector counts (debug mode only) (source: Sprint_04_Embedding_Qdrant.md:142).
*   **Cleanup:** The process must be designed to handle partial failures gracefully, marking the document status as `"failed"` rather than simply crashing (source: Sprint_04_Embedding_Qdrant.md:74).