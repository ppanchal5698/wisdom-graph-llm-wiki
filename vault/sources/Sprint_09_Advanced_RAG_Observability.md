# Sprint 9 — Advanced RAG, Hybrid Search & Observability
**Duration:** 2 Weeks  
**Sprint Goal:** Upgrade retrieval quality with hybrid search (dense + BM25), add Prometheus metrics, structured logging, and performance optimizations including caching and async job queue.

---

## Sprint Overview

With the core RAG system working, this sprint focuses on making it better and more observable. Hybrid search combines semantic similarity with keyword matching for more robust retrieval. Prometheus metrics enable real-time monitoring. A proper async job queue (Celery + Redis) replaces FastAPI BackgroundTasks for reliable document processing.

---

## User Stories

### US-801 — Hybrid Search (Dense + BM25)
**As a** user  
**I want** more accurate search results that combine semantic and keyword matching  
**So that** I get relevant results even for exact-match queries (names, IDs, dates)

**Acceptance Criteria:**
- [ ] Implement BM25 indexing using `rank_bm25` library
- [ ] BM25 index rebuilt when documents are added/deleted (stored in PostgreSQL as JSONB or re-built on-demand)
- [ ] Hybrid retrieval flow:
  1. Run dense vector search in Qdrant (top 20 results)
  2. Run BM25 keyword search over chunk texts (top 20 results)
  3. Merge using Reciprocal Rank Fusion (RRF): `score = Σ 1/(k + rank_i)`
  4. Return top-K after fusion
- [ ] `k=60` for RRF (default, configurable via `RRF_K` env var)
- [ ] Hybrid search enabled via `"search_mode": "hybrid"` query param (default: `"dense"`)
- [ ] `"dense"` mode: original behavior (Sprint 4)
- [ ] `"keyword"` mode: BM25 only
- [ ] `"hybrid"` mode: RRF fusion

---

### US-802 — Contextual Chunk Compression
**As a** system  
**I want** retrieved chunks compressed to relevant sentences before LLM injection  
**So that** the context window is used more efficiently

**Acceptance Criteria:**
- [ ] Implement `ContextualCompressionRetriever` wrapping the base retriever
- [ ] Uses `LLMChainFilter` to filter irrelevant chunks:
  - For each retrieved chunk, ask LLM: "Does this text contain information relevant to [question]? Yes/No"
  - Keep only `"Yes"` chunks
- [ ] Or use `EmbeddingsFilter` (no LLM call): discard chunks with similarity < `COMPRESSION_THRESHOLD` (default: 0.75)
- [ ] Default: `EmbeddingsFilter` (faster, no extra LLM call)
- [ ] Configurable via `COMPRESSION_METHOD` env var: `"embeddings"` or `"llm"`
- [ ] Compression enabled via `"compress_context": true` query param

---

### US-803 — Prometheus Metrics
**As a** DevOps engineer  
**I want** Prometheus-compatible metrics from the application  
**So that** I can monitor performance and set up alerts

**Acceptance Criteria:**
- [ ] `GET /metrics` returns Prometheus text format
- [ ] Exposed metrics:
  | Metric | Type | Description |
  |--------|------|-------------|
  | `rag_requests_total` | Counter | Total API requests by endpoint + status |
  | `rag_request_duration_seconds` | Histogram | Request latency by endpoint |
  | `rag_documents_total` | Gauge | Total documents by status |
  | `rag_queries_total` | Counter | Total RAG queries by collection |
  | `rag_query_duration_seconds` | Histogram | RAG query duration (retrieval + generation) |
  | `rag_embedding_duration_seconds` | Histogram | Embedding batch latency |
  | `rag_chunks_total` | Gauge | Total indexed chunks |
  | `rag_active_sessions` | Gauge | Active sessions (last 24h) |
- [ ] Uses `prometheus-fastapi-instrumentator` for automatic HTTP metrics
- [ ] Custom metrics via `prometheus_client` library
- [ ] `/metrics` excluded from auth middleware

---

### US-804 — Structured JSON Logging
**As a** DevOps engineer  
**I want** all application logs in structured JSON format  
**So that** logs can be ingested by log aggregation tools

**Acceptance Criteria:**
- [ ] Uses `structlog` library
- [ ] Log format:
  ```json
  {
    "timestamp": "2026-04-14T10:00:00Z",
    "level": "INFO",
    "logger": "rag.services.document",
    "event": "document_indexed",
    "document_id": "uuid",
    "filename": "report.pdf",
    "chunk_count": 42,
    "duration_ms": 1240
  }
  ```
- [ ] Context variables bound per-request: `request_id`, `user_id`
- [ ] Log level configurable via `LOG_LEVEL` env var
- [ ] Error logs include stack trace as string field
- [ ] Docker logs pipe to stdout/stderr (no file logging)

---

### US-805 — Celery Async Job Queue
**As a** system  
**I want** document processing handled by a dedicated job queue  
**So that** long-running tasks don't block the API and can be retried on failure

**Acceptance Criteria:**
- [ ] Add `celery` + `redis` service to `docker-compose.yml`
- [ ] `celery_worker` service: runs 4 concurrent workers
- [ ] `redis` service: Celery broker + result backend
- [ ] Document processing tasks moved from `BackgroundTasks` to Celery:
  - `process_document_task(document_id)`: parse → chunk → embed → index
- [ ] Task retries: max 3 retries, exponential backoff (60s, 120s, 300s)
- [ ] Task result + traceback stored in Redis (TTL: 24h)
- [ ] Document status polling: `GET /documents/{id}` reflects real-time task state
- [ ] `GET /api/v1/admin/tasks` (admin only): list queued/running/failed tasks

---

### US-806 — Embedding Cache
**As a** system  
**I want** query embeddings cached to avoid redundant Ollama calls  
**So that** repeated identical queries are faster

**Acceptance Criteria:**
- [ ] Cache query embeddings in Redis (key: `embed:{SHA256(query_text)}`)
- [ ] TTL: 1 hour
- [ ] Cache hit: skip Ollama call, use cached vector
- [ ] Cache miss: embed, store in Redis, use vector
- [ ] Cache bypass: `"no_cache": true` in query request (admin only)
- [ ] Metric: `rag_embedding_cache_hits_total` Counter

---

### US-807 — Query Suggestions (Bonus)
**As a** user  
**I want** example questions suggested for a collection  
**So that** I know what I can ask about my documents

**Acceptance Criteria:**
- [ ] `GET /api/v1/collections/{id}/suggested-questions`
- [ ] Calls LLM with prompt: "Given these document titles and chunks, generate 5 good questions a user might ask"
- [ ] Returns up to 5 question strings
- [ ] Response cached in Redis for 30 minutes per collection
- [ ] Only regenerates if new documents added to collection

---

## Technical Tasks

| ID | Task | Owner | Estimate |
|----|------|-------|----------|
| T-901 | Implement BM25 indexer + storage | Backend | 5h |
| T-902 | Implement RRF fusion algorithm | Backend | 3h |
| T-903 | Add `search_mode` param to query endpoints | Backend | 2h |
| T-904 | Implement `EmbeddingsFilter` compression | Backend | 3h |
| T-905 | Setup Prometheus metrics endpoint | DevOps/Backend | 3h |
| T-906 | Implement custom Prometheus gauges/counters | Backend | 3h |
| T-907 | Setup `structlog` with request context binding | Backend | 3h |
| T-908 | Add Redis + Celery to docker-compose | DevOps | 2h |
| T-909 | Migrate document processing to Celery tasks | Backend | 5h |
| T-910 | Implement task retry logic | Backend | 2h |
| T-911 | Implement Redis embedding cache | Backend | 2h |
| T-912 | Implement query suggestions endpoint | Backend | 3h |
| T-913 | Write tests: hybrid search RRF | QA | 3h |
| T-914 | Load test: 100 concurrent queries | QA | 3h |
| T-915 | Verify Prometheus metrics in Grafana (local) | DevOps | 2h |

---

## Key Dependencies Added

```
rank-bm25>=0.2.2
prometheus-fastapi-instrumentator>=7.0.0
prometheus-client>=0.20.0
structlog>=24.0.0
celery[redis]>=5.3.0
redis>=5.0.0
```

Services added to `docker-compose.yml`:
```yaml
redis:
  image: redis:7-alpine
  ports: ["6379:6379"]

celery_worker:
  build: ./backend
  command: celery -A app.worker worker --loglevel=info -c 4
  depends_on: [redis, postgres, qdrant, ollama]
```

---

## Performance Targets (Post-Sprint)

| Metric | Target |
|--------|--------|
| Query API latency (P95, excl. LLM) | < 500ms |
| Embedding cache hit rate | > 40% in production |
| Document processing failure rate | < 1% |
| Hybrid search recall@5 improvement vs dense | +10% |

---

## Definition of Done

- [ ] Hybrid search returns higher quality results for keyword-heavy queries
- [ ] Prometheus metrics accessible at `/metrics`
- [ ] All logs in JSON format with request IDs
- [ ] Celery processes documents with retry logic
- [ ] Redis embedding cache reduces Ollama calls for repeated queries
- [ ] Load test passes at 100 concurrent queries without degradation
- [ ] All new features have unit and integration tests

---

## Sprint Velocity

**Story Points Total:** 32  
**Team Capacity:** 2 backend devs + 1 DevOps + 1 QA  
**Sprint Review Date:** End of Week 18
