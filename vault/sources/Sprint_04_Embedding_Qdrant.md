# Sprint 4 — Embedding Pipeline & Qdrant Integration
**Duration:** 2 Weeks  
**Sprint Goal:** Implement the embedding service using Ollama `qwen3-embedding:latest`, store vectors in Qdrant with rich metadata payloads, and provide a semantic search endpoint.

---

## Sprint Overview

This sprint bridges ingestion and retrieval. Chunks stored in PostgreSQL (Sprints 2–3) are now embedded and pushed to Qdrant. The embedding pipeline runs asynchronously after chunking, and a semantic search endpoint returns the most relevant chunks for a given query.

---

## User Stories

### US-301 — Ollama Embedding Service
**As a** system  
**I want** to generate text embeddings using Ollama's `qwen3-embedding:latest`  
**So that** document chunks can be encoded into vectors for similarity search

**Acceptance Criteria:**
- [ ] `EmbeddingService.embed_text(text: str) -> List[float]` calls Ollama REST API
- [ ] `EmbeddingService.embed_batch(texts: List[str]) -> List[List[float]]` sends batch requests
- [ ] Uses `langchain-ollama` `OllamaEmbeddings` class
- [ ] Model configured via `OLLAMA_EMBEDDING_MODEL` env var (default: `qwen3-embedding:latest`)
- [ ] Retries failed requests up to 3 times with exponential backoff (1s, 2s, 4s)
- [ ] Logs embedding latency per batch
- [ ] Raises `EmbeddingServiceError` on persistent failure

---

### US-302 — Qdrant Collection Setup
**As a** system  
**I want** Qdrant collections created and configured on startup  
**So that** vectors can be stored immediately after embedding

**Acceptance Criteria:**
- [ ] `QdrantService.ensure_collection(collection_name: str, vector_size: int)` creates collection if not exists
- [ ] Uses `qdrant-client` Python SDK
- [ ] Vector distance: `COSINE`
- [ ] On-disk storage enabled for large datasets
- [ ] One Qdrant collection per application collection (e.g., `rag_general`, `rag_engineering`)
- [ ] Collection names normalized: lowercase, spaces → underscores, prefix `rag_`
- [ ] Called on application startup for all existing collections

---

### US-303 — Embedding Pipeline Integration
**As a** system  
**I want** document chunks automatically embedded and stored in Qdrant after parsing  
**So that** documents become queryable without manual intervention

**Acceptance Criteria:**
- [ ] After `document_chunks` are saved to PostgreSQL (status: `processing`), embedding pipeline triggers
- [ ] Pipeline:
  1. Load all unembedded chunks for document from PostgreSQL (`is_embedded = false`)
  2. Batch embed chunks in groups of 32 (configurable: `EMBED_BATCH_SIZE`)
  3. Upsert vectors to Qdrant with payload:
     ```json
     {
       "document_id": "uuid",
       "chunk_id": "uuid",
       "filename": "report.pdf",
       "file_type": "pdf",
       "collection_id": "uuid",
       "page": 3,
       "chunk_index": 7,
       "text": "The chunk text content...",
       "created_at": "2026-04-14T10:00:00Z"
     }
     ```
  4. Mark chunks as `is_embedded = true` in PostgreSQL
  5. Update document status to `indexed`
- [ ] Qdrant point ID = chunk UUID (deterministic, enables upsert on re-index)
- [ ] Document status set to `failed` with error message on embedding failure
- [ ] Processes in parallel for multi-document uploads (thread pool, max 4 workers)

---

### US-304 — Semantic Search Endpoint
**As a** developer/user  
**I want** a semantic search endpoint to retrieve relevant chunks for a query  
**So that** I can test retrieval quality before building the full chat interface

**Acceptance Criteria:**
- [ ] `POST /api/v1/search` endpoint
- [ ] Request body:
  ```json
  {
    "query": "What was the revenue in Q3 2026?",
    "collection_id": "uuid",         // optional
    "top_k": 5,                      // 1-20, default 5
    "score_threshold": 0.7           // optional, default null
  }
  ```
- [ ] Embeds query using same model as documents
- [ ] Searches Qdrant with optional collection filter
- [ ] Returns ranked chunks:
  ```json
  {
    "results": [
      {
        "chunk_id": "uuid",
        "document_id": "uuid",
        "filename": "report.pdf",
        "page": 5,
        "score": 0.92,
        "text": "Q3 2026 revenue reached $4.2M..."
      }
    ],
    "query_embed_ms": 120,
    "search_ms": 45
  }
  ```
- [ ] `score_threshold` filters out low-relevance results
- [ ] Returns empty array (not error) if no results above threshold

---

### US-305 — Re-index Document Endpoint
**As a** user  
**I want** to re-index a document after it was modified or if it failed  
**So that** I can refresh stale or failed document embeddings

**Acceptance Criteria:**
- [ ] `POST /api/v1/documents/{id}/reindex` triggers full re-parse + re-embed
- [ ] Deletes existing Qdrant vectors for the document (by `document_id` filter)
- [ ] Deletes existing `document_chunks` for the document
- [ ] Resets document status to `pending`
- [ ] Re-runs full pipeline (parse → chunk → embed → store)
- [ ] Returns `202 Accepted`

---

### US-306 — Qdrant Health Integration
**As a** DevOps engineer  
**I want** Qdrant status included in the health endpoint  
**So that** I can detect vector store failures

**Acceptance Criteria:**
- [ ] `GET /health` already includes `qdrant` key (Sprint 1)
- [ ] Qdrant health check: calls `qdrant_client.get_collections()` and verifies response
- [ ] Reports collection names and vector counts in extended health response (debug mode only)

---

### US-307 — Vector Deletion on Document Delete
**As a** user  
**I want** Qdrant vectors deleted when I delete a document  
**So that** stale vectors do not pollute future search results

**Acceptance Criteria:**
- [ ] `DELETE /api/v1/documents/{id}` (Sprint 7 full implementation; hook added here)
- [ ] Calls `QdrantService.delete_by_document_id(document_id, collection_name)`
- [ ] Uses Qdrant filter: `must: [{ key: "document_id", match: { value: document_id } }]`
- [ ] Runs deletion before removing PostgreSQL record (transactional pattern)
- [ ] Partial failure (Qdrant down): document record preserved, status set to `"delete_pending"`

---

## Technical Tasks

| ID | Task | Owner | Estimate |
|----|------|-------|----------|
| T-401 | Implement `EmbeddingService` with `langchain-ollama` | Backend | 4h |
| T-402 | Implement retry logic with exponential backoff | Backend | 2h |
| T-403 | Implement `QdrantService` client wrapper | Backend | 3h |
| T-404 | Implement `ensure_collection()` startup routine | Backend | 2h |
| T-405 | Implement batch embedding pipeline | Backend | 5h |
| T-406 | Implement Qdrant upsert with full metadata payload | Backend | 3h |
| T-407 | Update processing pipeline: integrate embedding after chunking | Backend | 3h |
| T-408 | Implement `POST /search` endpoint | Backend | 4h |
| T-409 | Implement `POST /documents/{id}/reindex` | Backend | 3h |
| T-410 | Implement Qdrant vector deletion | Backend | 2h |
| T-411 | Update `/health` endpoint with Qdrant check | Backend | 1h |
| T-412 | Add `qdrant-client`, `langchain-ollama` to requirements | Backend | 0.5h |
| T-413 | Write unit tests: EmbeddingService (mock Ollama) | QA | 3h |
| T-414 | Write unit tests: QdrantService (mock client) | QA | 3h |
| T-415 | Write integration test: upload → embed → search | QA | 4h |
| T-416 | Benchmark embedding throughput | QA/Backend | 2h |

---

## Key Dependencies Added

```
qdrant-client>=1.9.0
langchain-ollama>=0.1.0
langchain-qdrant>=0.1.0
```

---

## Embedding Model Notes

**Model:** `qwen3-embedding:latest`
- Expected vector dimensions: check via `ollama show qwen3-embedding` → update `EMBED_VECTOR_SIZE` env var
- Typical dimension: 1024 or 1536 (verify at runtime)
- Qdrant collection created with auto-detected vector size on first embed

**Auto-detection pattern:**
```python
sample_vector = await embedding_service.embed_text("test")
vector_size = len(sample_vector)
await qdrant_service.ensure_collection(name, vector_size)
```

---

## Definition of Done

- [ ] Embedding pipeline runs end-to-end: chunk → embed → Qdrant
- [ ] `POST /search` returns semantically relevant results for test queries
- [ ] Re-index endpoint works correctly
- [ ] Document delete removes Qdrant vectors
- [ ] Unit + integration tests pass
- [ ] Tested with 20+ real documents across all supported formats
- [ ] Embedding latency benchmarked and within target (< 2s per 32-chunk batch)

---

## Sprint Velocity

**Story Points Total:** 27  
**Team Capacity:** 2 backend devs + 1 QA  
**Sprint Review Date:** End of Week 8
