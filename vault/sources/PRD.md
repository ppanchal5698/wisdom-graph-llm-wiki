# Product Requirements Document (PRD)
## RAG Application — Enterprise Document Intelligence Platform

**Version:** 1.0  
**Date:** April 14, 2026  
**Status:** Approved  

---

## 1. Executive Summary

This document defines the requirements for an enterprise-grade **Retrieval-Augmented Generation (RAG)** application that enables users to upload documents in multiple formats, index their content into a vector store, and query the knowledge base through a natural-language chat interface powered by a local LLM via Ollama.

The system is designed to be **self-hosted**, **privacy-first**, and **scalable**, running entirely within a Docker environment with no reliance on external AI APIs.

---

## 2. Problem Statement

Organizations accumulate vast amounts of unstructured knowledge scattered across PDFs, Word documents, spreadsheets, images, and text files. Employees waste hours searching for answers already buried in internal documentation. Existing solutions either require cloud-based LLMs (privacy risk), lack multi-format support, or are too complex to self-host.

**This product solves:**
- Inability to query internal knowledge in natural language
- Privacy concerns with cloud-hosted AI
- Lack of a unified interface for multi-format document search
- Slow onboarding due to inaccessible institutional knowledge

---

## 3. Goals & Success Metrics

| Goal | Metric | Target |
|------|--------|--------|
| Fast document indexing | Time to index a 50-page PDF | < 30 seconds |
| Accurate retrieval | Top-5 retrieval precision | > 85% |
| Low query latency | End-to-end query response time | < 10 seconds |
| Multi-format support | Supported file types | PDF, Excel, Image, Word, Text |
| High availability | System uptime | 99.5% |
| User adoption | Documents indexed in first month | 500+ |

---

## 4. Stakeholders

| Role | Name/Team | Responsibility |
|------|-----------|----------------|
| Product Owner | Platform Team | Requirements & prioritization |
| Backend Engineers | 2–3 engineers | FastAPI, LangChain, DB, Qdrant |
| DevOps Engineer | 1 engineer | Docker, infra, CI/CD |
| QA Engineer | 1 engineer | Testing, validation |
| End Users | Knowledge workers | Upload docs, run queries |

---

## 5. System Architecture

### 5.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Docker Network                        │
│                                                             │
│  ┌─────────────┐    ┌───────────────┐    ┌──────────────┐  │
│  │  FastAPI     │───▶│  PostgreSQL   │    │    Qdrant    │  │
│  │  Backend     │    │  (Metadata)   │    │ (Vector DB)  │  │
│  │  :8000       │    │  :5432        │    │  :6333       │  │
│  └──────┬───────┘    └───────────────┘    └──────┬───────┘  │
│         │                                         │          │
│         │            ┌───────────────┐            │          │
│         └───────────▶│    Ollama     │◀───────────┘          │
│                      │  :11434       │                       │
│                      │  - qwen3-     │                       │
│                      │    embedding  │                       │
│                      │  - qwen3.5:   │                       │
│                      │    397b-cloud │                       │
│                      └───────────────┘                       │
└─────────────────────────────────────────────────────────────┘
```

### 5.2 Technology Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| API Framework | FastAPI (Python 3.11+) | REST API, async support |
| Relational DB | PostgreSQL 15 | Document metadata, user data, audit logs |
| Vector Database | Qdrant | Embedding storage & similarity search |
| LLM Runtime | Ollama | Local model serving |
| Embedding Model | qwen3-embedding:latest | Text-to-vector encoding |
| Chat Model | qwen3.5:397b-cloud | Generative responses |
| AI Orchestration | LangChain | RAG pipeline, chains, memory |
| Containerization | Docker + Docker Compose | Service orchestration |
| File Parsing | pypdf, python-docx, openpyxl, Pillow + Tesseract | Multi-format ingestion |
| Auth | JWT (python-jose) | Stateless authentication |
| Migrations | Alembic | Database schema versioning |
| Validation | Pydantic v2 | Request/response models |
| Testing | pytest + httpx | Unit & integration tests |

---

## 6. Feature Requirements

### 6.1 Document Ingestion

**FR-001 — File Upload**
- Users SHALL be able to upload files via a REST API endpoint
- Supported formats: `.pdf`, `.xlsx`, `.xls`, `.csv`, `.png`, `.jpg`, `.jpeg`, `.tiff`, `.docx`, `.doc`, `.txt`, `.md`
- Maximum file size: 50 MB per file
- Batch upload: up to 10 files per request

**FR-002 — Document Parsing**
- PDF: Extract text using pypdf; fallback to OCR (Tesseract) for scanned PDFs
- Excel/CSV: Extract cell values, preserve sheet names as metadata
- Images: OCR via pytesseract with preprocessing (grayscale, deskew)
- Word (.docx): Extract paragraphs, tables, headings using python-docx
- Text/Markdown: Direct UTF-8 extraction

**FR-003 — Chunking Strategy**
- Default: Recursive Character Text Splitter (chunk_size=1000, overlap=200)
- Configurable per collection
- Metadata preserved: filename, page number, sheet name, paragraph index, timestamp

**FR-004 — Embedding Generation**
- Embed each chunk using Ollama `qwen3-embedding:latest`
- Store vectors in Qdrant with payload (chunk text + metadata)
- Store document record in PostgreSQL (status, chunk count, file hash)

**FR-005 — Duplicate Detection**
- Compute SHA-256 hash of file content
- Reject re-upload of identical files (return existing document ID)
- Allow forced re-index with `?force=true` parameter

### 6.2 Retrieval & Query

**FR-006 — Semantic Search**
- Query endpoint accepts natural language questions
- Embed query using `qwen3-embedding:latest`
- Retrieve top-K chunks from Qdrant (default K=5, configurable 1–20)
- Optional: filter by document ID, collection, date range

**FR-007 — RAG Chain**
- Construct prompt with retrieved context chunks
- Send to Ollama `qwen3.5:397b-cloud` via LangChain
- Return: answer, source documents (filename, page, chunk text)
- Stream response via Server-Sent Events (SSE)

**FR-008 — Conversation Memory**
- Maintain conversation history per session (stored in PostgreSQL)
- Include last N exchanges in context window (configurable, default N=5)
- Session expiry: 24 hours of inactivity

**FR-009 — Hybrid Search (Optional, Sprint 9)**
- Combine dense vector search (Qdrant) with BM25 keyword search
- Reciprocal Rank Fusion (RRF) for result merging

### 6.3 Document Management

**FR-010 — CRUD Operations**
- List all documents (with pagination, filtering, sorting)
- Get document details (metadata, chunk count, status)
- Delete document (removes from PostgreSQL + Qdrant)
- Re-index document (re-parse and re-embed)

**FR-011 — Collections**
- Organize documents into named collections
- Query can be scoped to specific collection(s)
- Default collection: `general`

### 6.4 User Management & Auth

**FR-012 — Authentication**
- JWT-based authentication (access token: 1hr, refresh token: 7 days)
- Endpoints: `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`

**FR-013 — Authorization**
- Roles: `admin`, `user`
- Admin: full CRUD on all documents and users
- User: upload own documents, query all documents

### 6.5 Observability

**FR-014 — Health Checks**
- `/health` endpoint: returns status of all services (FastAPI, PostgreSQL, Qdrant, Ollama)
- `/metrics` endpoint (Prometheus-compatible)

**FR-015 — Audit Logging**
- Log all document uploads, deletions, and queries to PostgreSQL
- Include: user ID, action, timestamp, document ID, query text (hashed)

---

## 7. Non-Functional Requirements

| Category | Requirement |
|----------|------------|
| Performance | API response < 200ms for non-LLM endpoints |
| Scalability | Horizontal scaling of FastAPI via Docker replicas |
| Security | All endpoints authenticated except `/health` and `/auth/*` |
| Data Privacy | No data leaves the Docker network; no external API calls |
| Reliability | Auto-restart policies for all containers |
| Portability | Runs on Linux x86_64; ARM64 (Apple Silicon) with minor changes |
| Storage | Qdrant data persisted via Docker volume; PostgreSQL on named volume |

---

## 8. API Design Overview

### Base URL: `http://localhost:8000/api/v1`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/register` | Register new user |
| POST | `/auth/login` | Login, get JWT tokens |
| POST | `/auth/refresh` | Refresh access token |
| POST | `/documents/upload` | Upload & index document(s) |
| GET | `/documents` | List documents |
| GET | `/documents/{id}` | Get document details |
| DELETE | `/documents/{id}` | Delete document |
| POST | `/documents/{id}/reindex` | Re-index document |
| POST | `/query` | RAG query |
| GET | `/query/stream` | SSE streaming query |
| POST | `/collections` | Create collection |
| GET | `/collections` | List collections |
| GET | `/sessions/{id}/history` | Get chat history |
| DELETE | `/sessions/{id}` | Delete session |
| GET | `/health` | Health check |
| GET | `/metrics` | Prometheus metrics |

---

## 9. Data Models

### Document
```
id            UUID (PK)
user_id       UUID (FK → users)
collection_id UUID (FK → collections)
filename      VARCHAR(255)
file_type     VARCHAR(20)
file_size     BIGINT
file_hash     VARCHAR(64) (SHA-256)
status        ENUM (pending, processing, indexed, failed)
chunk_count   INTEGER
error_msg     TEXT
created_at    TIMESTAMP
updated_at    TIMESTAMP
```

### Chunk (Qdrant payload)
```
id            UUID
document_id   UUID
collection_id UUID
text          TEXT
page          INTEGER
sheet_name    VARCHAR
chunk_index   INTEGER
created_at    TIMESTAMP
```

### Session
```
id            UUID (PK)
user_id       UUID (FK → users)
created_at    TIMESTAMP
last_active   TIMESTAMP
```

### Message
```
id            UUID (PK)
session_id    UUID (FK → sessions)
role          ENUM (user, assistant)
content       TEXT
sources       JSONB
created_at    TIMESTAMP
```

---

## 10. Docker Compose Services

| Service | Image | Port | Volume |
|---------|-------|------|--------|
| fastapi | ./backend (custom build) | 8000 | - |
| postgres | postgres:15-alpine | 5432 | pg_data |
| qdrant | qdrant/qdrant:latest | 6333, 6334 | qdrant_data |
| ollama | ollama/ollama:latest | 11434 | ollama_data |

---

## 11. Out of Scope (v1.0)

- Web UI / Frontend (separate project)
- Multi-tenant isolation at storage level
- Fine-tuning of models
- Support for audio/video files
- Real-time collaborative sessions
- Mobile applications

---

## 12. Risks & Mitigations

| Risk | Probability | Impact | Mitigation |
|------|------------|--------|-----------|
| Ollama model download slow | High | Medium | Pre-pull in Dockerfile entrypoint |
| Large file parsing OOM | Medium | High | Streaming parsers, chunk size limits |
| Qdrant data loss on restart | Low | High | Named Docker volumes + backup scripts |
| qwen3.5:397b-cloud API changes | Low | Medium | Pin model version, test on upgrade |
| PostgreSQL migration failures | Low | High | Alembic with rollback support |

---

## 13. Timeline Summary

| Sprint | Duration | Focus |
|--------|----------|-------|
| Sprint 1 | 2 weeks | Infrastructure & project skeleton |
| Sprint 2 | 2 weeks | PDF & Text ingestion pipeline |
| Sprint 3 | 2 weeks | Excel, Word & Image ingestion |
| Sprint 4 | 2 weeks | Embedding pipeline + Qdrant integration |
| Sprint 5 | 2 weeks | LangChain RAG chain |
| Sprint 6 | 2 weeks | Chat API + streaming + session memory |
| Sprint 7 | 2 weeks | Document management CRUD APIs |
| Sprint 8 | 2 weeks | Auth, user management, RBAC |
| Sprint 9 | 2 weeks | Advanced RAG + hybrid search + observability |
| Sprint 10 | 2 weeks | Testing, hardening & production readiness |

**Total estimated duration: 20 weeks**

---

*Document prepared by: Platform Engineering Team*  
*Last updated: April 14, 2026*
