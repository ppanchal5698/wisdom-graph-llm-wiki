# Sprint 5 — LangChain RAG Chain Implementation
**Duration:** 2 Weeks  
**Sprint Goal:** Build the full RAG chain using LangChain LCEL (LangChain Expression Language), connecting Qdrant retrieval → prompt construction → Ollama `qwen3.5:397b-cloud` generation, with a streaming query API.

---

## Sprint Overview

This is the core intelligence sprint. The RAG chain wires together all previous work: Qdrant as the retriever, a carefully engineered prompt template, and the Ollama LLM. The query endpoint streams responses using Server-Sent Events (SSE) and returns source citations alongside the answer.

---

## User Stories

### US-401 — LangChain LCEL RAG Chain
**As a** system  
**I want** a reusable LangChain LCEL chain for RAG queries  
**So that** the retrieval → generation pipeline is composable and maintainable

**Acceptance Criteria:**
- [ ] Chain defined using LCEL pipe syntax:
  ```python
  chain = (
      {"context": retriever | format_docs, "question": RunnablePassthrough()}
      | prompt_template
      | llm
      | StrOutputParser()
  )
  ```
- [ ] `retriever` = `QdrantVectorStore.as_retriever(search_kwargs={"k": 5})`
- [ ] `llm` = `ChatOllama(model="qwen3.5:397b-cloud", temperature=0.1)`
- [ ] Prompt template injects context + question (see US-402)
- [ ] Chain supports `ainvoke` (async) and `astream` (async streaming)
- [ ] Chain configured via `RAGChainConfig` dataclass (top_k, temperature, model)

---

### US-402 — System Prompt Engineering
**As a** system  
**I want** a well-engineered system prompt that produces accurate, grounded answers  
**So that** the LLM cites sources and avoids hallucination

**Acceptance Criteria:**
- [ ] Prompt template:
  ```
  You are a helpful assistant that answers questions based solely on the provided context.
  
  Rules:
  1. Answer only from the provided context. Do not use prior knowledge.
  2. If the context does not contain the answer, say: "I don't have enough information to answer this question."
  3. Be concise and accurate.
  4. When referring to specific information, mention the source document and page/section.
  
  Context:
  {context}
  
  Question: {question}
  
  Answer:
  ```
- [ ] Context formatted as numbered blocks:
  ```
  [1] Source: report.pdf (Page 5)
  Revenue in Q3 2026 reached $4.2M...
  
  [2] Source: summary.docx (Section: Executive Summary)
  The company exceeded targets by 12%...
  ```
- [ ] Configurable system prompt override via `SYSTEM_PROMPT` env var
- [ ] Context window limit: truncate to `MAX_CONTEXT_TOKENS` (default: 6000 tokens, estimated by char count)

---

### US-403 — Non-Streaming Query Endpoint
**As a** user  
**I want** a synchronous query endpoint that returns a complete answer  
**So that** clients that don't support SSE can still use the API

**Acceptance Criteria:**
- [ ] `POST /api/v1/query`
- [ ] Request:
  ```json
  {
    "question": "What was the Q3 revenue?",
    "collection_id": "uuid",      // optional
    "top_k": 5,                   // optional, default 5
    "temperature": 0.1,           // optional, default 0.1
    "document_ids": ["uuid1"]     // optional: restrict to specific docs
  }
  ```
- [ ] Response:
  ```json
  {
    "answer": "Q3 revenue was $4.2M, exceeding targets by 12%.",
    "sources": [
      {
        "document_id": "uuid",
        "filename": "report.pdf",
        "page": 5,
        "chunk_index": 7,
        "score": 0.93,
        "text": "Revenue in Q3 2026 reached $4.2M..."
      }
    ],
    "model": "qwen3.5:397b-cloud",
    "retrieval_ms": 45,
    "generation_ms": 2100,
    "total_ms": 2145
  }
  ```
- [ ] If no relevant chunks found (all scores < threshold): return "no information" response (no LLM call)
- [ ] Timeout: 60 seconds for LLM generation

---

### US-404 — Streaming Query Endpoint (SSE)
**As a** user  
**I want** a streaming API that returns the answer token-by-token  
**So that** I can display real-time responses in a UI

**Acceptance Criteria:**
- [ ] `POST /api/v1/query/stream` returns `text/event-stream`
- [ ] Same request body as `POST /api/v1/query`
- [ ] SSE event types:
  - `sources` event: emitted first with retrieved sources as JSON
  - `token` event: emitted for each generated token
  - `done` event: emitted when generation completes (includes timing metadata)
  - `error` event: emitted on failure
- [ ] Uses FastAPI `StreamingResponse` with async generator
- [ ] Implements `keep-alive` comment every 15 seconds to prevent timeout

**SSE Format:**
```
event: sources
data: [{"filename": "report.pdf", "page": 5, "score": 0.93}]

event: token
data: Q3

event: token
data:  revenue

event: done
data: {"total_ms": 2145, "token_count": 42}
```

---

### US-405 — Document Filter in RAG Chain
**As a** user  
**I want** to restrict a query to specific documents  
**So that** I can get answers from a focused subset of my knowledge base

**Acceptance Criteria:**
- [ ] `document_ids` array in query request filters Qdrant search
- [ ] Qdrant filter: `must: [{ key: "document_id", match: { any: document_ids } }]`
- [ ] If `document_ids` provided but none match: return empty sources + "no info" response
- [ ] If `collection_id` provided: further filters by collection

---

### US-406 — LangChain Retriever Abstraction
**As a** developer  
**I want** Qdrant retrieval wrapped in a LangChain-compatible retriever  
**So that** I can use standard LangChain chain composition

**Acceptance Criteria:**
- [ ] `QdrantRetriever` extends `BaseRetriever`
- [ ] Implements `_get_relevant_documents(query: str)` and `_aget_relevant_documents`
- [ ] Applies filters: `collection_id`, `document_ids`, `score_threshold`
- [ ] Returns `List[Document]` with `page_content` and `metadata`
- [ ] Configurable `k` and `score_threshold`

---

### US-407 — Query Audit Logging
**As a** system  
**I want** all queries logged to the audit table  
**So that** usage can be analyzed and queries reviewed

**Acceptance Criteria:**
- [ ] On each query: insert into `audit_logs` table
- [ ] Fields: `user_id`, `action: "query"`, `metadata: { question_hash, collection_id, top_k, source_count, answer_length }`
- [ ] Question stored as SHA-256 hash (not plaintext) for privacy
- [ ] Logging is async and non-blocking (does not affect query latency)
- [ ] Logging failure does not propagate to user (silent catch + error log)

---

## Technical Tasks

| ID | Task | Owner | Estimate |
|----|------|-------|----------|
| T-501 | Implement `RAGService` class | Backend | 4h |
| T-502 | Implement LCEL chain with LCEL syntax | Backend | 4h |
| T-503 | Engineer and test system prompt | Backend | 3h |
| T-504 | Implement context formatter (numbered blocks) | Backend | 2h |
| T-505 | Implement `QdrantRetriever(BaseRetriever)` | Backend | 4h |
| T-506 | Implement `POST /query` endpoint | Backend | 3h |
| T-507 | Implement `POST /query/stream` SSE endpoint | Backend | 5h |
| T-508 | Implement document ID filter in retriever | Backend | 2h |
| T-509 | Implement query audit logging | Backend | 2h |
| T-510 | Handle LLM timeout (60s) and error cases | Backend | 2h |
| T-511 | Add `langchain-community`, `langchain-core` to requirements | Backend | 0.5h |
| T-512 | Write unit tests: RAGService (mock LLM + retriever) | QA | 4h |
| T-513 | Write integration test: upload → query | QA | 3h |
| T-514 | Write integration test: streaming query | QA | 3h |
| T-515 | Evaluate RAG quality with 10 Q&A pairs | QA/Backend | 4h |

---

## RAG Quality Evaluation

Create a test set of 10 question-answer pairs across all file types:

| # | File | Question | Expected in Answer |
|---|------|----------|-------------------|
| 1 | report.pdf | Revenue in Q3? | Specific number from doc |
| 2 | data.xlsx | Top region by sales? | Region name from data |
| 3 | policy.docx | Vacation policy? | Policy text |
| 4 | screenshot.png | What text is shown? | OCR text |
| 5 | notes.txt | Meeting attendees? | Names from text |
| 6-10 | Mixed | Cross-document queries | Accurate multi-source answers |

**Metric:** answer contains expected content = pass. Target: ≥ 8/10

---

## Key Dependencies Added

```
langchain>=0.2.0
langchain-core>=0.2.0
langchain-community>=0.2.0
langchain-ollama>=0.1.0
langchain-qdrant>=0.1.0
```

---

## Definition of Done

- [ ] `POST /query` returns answer + sources for all 5 file types
- [ ] `POST /query/stream` streams tokens in correct SSE format
- [ ] Document filter restricts results correctly
- [ ] Query audit logging works
- [ ] RAG quality ≥ 8/10 on test set
- [ ] P95 non-streaming query latency < 10s (excluding LLM generation)
- [ ] All tests pass

---

## Sprint Velocity

**Story Points Total:** 30  
**Team Capacity:** 2 backend devs + 1 QA  
**Sprint Review Date:** End of Week 10
