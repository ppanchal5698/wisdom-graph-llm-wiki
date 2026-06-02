# Sprint 2 — PDF & Text Document Ingestion Pipeline
**Duration:** 2 Weeks  
**Sprint Goal:** Build the complete document upload and ingestion pipeline for PDF and plain-text files, including async processing with background tasks, chunking, and status tracking.

---

## Sprint Overview

This sprint delivers the first working ingestion pipeline. Users can upload PDF and text files via the API; the system parses them asynchronously, splits them into chunks, and stores chunk text + metadata in PostgreSQL for later embedding (Sprint 4). Document processing status is trackable via a status endpoint.

---

## User Stories

### US-101 — Single File Upload Endpoint
**As a** user  
**I want** to upload a PDF or text file via an API endpoint  
**So that** I can start indexing my documents

**Acceptance Criteria:**
- [ ] `POST /api/v1/documents/upload` accepts `multipart/form-data`
- [ ] Fields: `file` (required), `collection_id` (optional, defaults to `general`)
- [ ] Validates file extension (`.pdf`, `.txt`, `.md` for this sprint)
- [ ] Validates file size ≤ 50 MB
- [ ] Computes SHA-256 hash; rejects duplicates with `409 Conflict`
- [ ] Returns `202 Accepted` with `document_id` and `status: "pending"`
- [ ] Saves document record to PostgreSQL immediately
- [ ] Triggers background processing task

**Example Response:**
```json
{
  "document_id": "uuid-here",
  "filename": "annual_report.pdf",
  "status": "pending",
  "message": "Document queued for processing"
}
```

---

### US-102 — PDF Text Extraction
**As a** system  
**I want** to extract full text from PDF files reliably  
**So that** the content is available for chunking and embedding

**Acceptance Criteria:**
- [ ] Uses `pypdf` as primary extraction method
- [ ] Extracts text per page; preserves page numbers in metadata
- [ ] Falls back to `pytesseract` OCR if a page yields < 50 characters
- [ ] Tesseract OCR: converts page to image at 300 DPI via `pdf2image`, then runs OCR
- [ ] Extraction stores raw text temporarily; does not persist raw text to DB
- [ ] Handles corrupt PDF gracefully: sets document status to `"failed"` with error message
- [ ] Supports password-protected PDFs: returns `422` with appropriate message

---

### US-103 — Plain Text & Markdown Extraction
**As a** system  
**I want** to extract text from `.txt` and `.md` files  
**So that** plain text documents can be ingested

**Acceptance Criteria:**
- [ ] Reads file with UTF-8 encoding; falls back to `latin-1` on decode error
- [ ] Strips Markdown formatting for `.md` files (using `markdown-it-py` or regex)
- [ ] Returns raw text string for chunking
- [ ] Handles empty files: sets status to `"failed"` with `"Empty document"` error

---

### US-104 — Recursive Text Chunking
**As a** system  
**I want** extracted text to be split into overlapping chunks  
**So that** context is preserved across chunk boundaries during retrieval

**Acceptance Criteria:**
- [ ] Uses LangChain `RecursiveCharacterTextSplitter`
- [ ] Default: `chunk_size=1000`, `chunk_overlap=200`
- [ ] Each chunk carries metadata:
  ```json
  {
    "document_id": "uuid",
    "filename": "report.pdf",
    "file_type": "pdf",
    "collection_id": "uuid",
    "page": 3,
    "chunk_index": 7
  }
  ```
- [ ] Minimum chunk size: 50 characters (discard smaller)
- [ ] Chunk count stored on the document record in PostgreSQL

---

### US-105 — Async Background Processing
**As a** system  
**I want** document processing to run asynchronously  
**So that** the upload API returns immediately without blocking

**Acceptance Criteria:**
- [ ] Uses FastAPI `BackgroundTasks` for immediate task dispatch
- [ ] Processing pipeline: `parse → chunk → store_chunks_to_db → update_status`
- [ ] Document status transitions: `pending → processing → indexed` (or `failed`)
- [ ] `updated_at` timestamp updated at each status change
- [ ] Processing errors are caught; `error_msg` saved to document record

---

### US-106 — Document Status Endpoint
**As a** user  
**I want** to check the processing status of a document  
**So that** I know when my document is ready to query

**Acceptance Criteria:**
- [ ] `GET /api/v1/documents/{document_id}` returns document metadata + status
- [ ] Returns `404` for unknown document ID
- [ ] Response includes: `id`, `filename`, `file_type`, `status`, `chunk_count`, `error_msg`, `created_at`

**Example Response:**
```json
{
  "id": "uuid",
  "filename": "report.pdf",
  "file_type": "pdf",
  "status": "indexed",
  "chunk_count": 42,
  "error_msg": null,
  "created_at": "2026-04-14T10:00:00Z"
}
```

---

### US-107 — Chunk Storage in PostgreSQL
**As a** system  
**I want** document chunks stored in PostgreSQL before embedding  
**So that** chunks can be re-embedded later without re-parsing

**Acceptance Criteria:**
- [ ] New table `document_chunks` created via Alembic migration:
  ```sql
  id UUID PK, document_id UUID FK, chunk_index INTEGER,
  text TEXT, page INTEGER, metadata JSONB,
  is_embedded BOOLEAN DEFAULT false, created_at TIMESTAMP
  ```
- [ ] All chunks for a document inserted in a single transaction
- [ ] `is_embedded` flag updated to `true` in Sprint 4 after Qdrant storage
- [ ] Cascade delete: deleting document deletes all chunks

---

### US-108 — Default "general" Collection
**As a** system  
**I want** a default collection to exist so uploads work without specifying one  
**So that** new users don't need to create a collection before uploading

**Acceptance Criteria:**
- [ ] Seed script / migration inserts `{ name: "general", description: "Default collection" }`
- [ ] Upload API defaults to `general` collection if none specified
- [ ] Collection cannot be deleted if it is the default

---

## Technical Tasks

| ID | Task | Owner | Estimate |
|----|------|-------|----------|
| T-201 | Create `DocumentService` class skeleton | Backend | 2h |
| T-202 | Implement upload router + file validation | Backend | 4h |
| T-203 | Implement SHA-256 hash + duplicate check | Backend | 2h |
| T-204 | Implement PDF text extractor (`pypdf`) | Backend | 4h |
| T-205 | Implement OCR fallback (`pdf2image` + `pytesseract`) | Backend | 4h |
| T-206 | Implement text/markdown extractor | Backend | 2h |
| T-207 | Implement `RecursiveCharacterTextSplitter` chunker | Backend | 3h |
| T-208 | Write `document_chunks` Alembic migration | Backend | 1h |
| T-209 | Implement chunk storage repository | Backend | 3h |
| T-210 | Wire up FastAPI `BackgroundTasks` for async pipeline | Backend | 3h |
| T-211 | Implement status update transitions | Backend | 2h |
| T-212 | Implement `GET /documents/{id}` endpoint | Backend | 2h |
| T-213 | Write unit tests for PDF extractor | QA | 3h |
| T-214 | Write unit tests for chunker | QA | 2h |
| T-215 | Write integration test: upload → status check | QA | 3h |
| T-216 | Add `general` collection seed migration | Backend | 1h |
| T-217 | Add Tesseract to Dockerfile | DevOps | 1h |

---

## Key Dependencies Added to requirements.txt

```
pypdf>=4.0.0
pdf2image>=1.17.0
pytesseract>=0.3.13
python-multipart>=0.0.9
langchain>=0.2.0
langchain-text-splitters>=0.2.0
markdown-it-py>=3.0.0
aiofiles>=23.0.0
```

System packages (Dockerfile):
```dockerfile
RUN apt-get install -y tesseract-ocr poppler-utils
```

---

## Definition of Done

- [ ] `POST /api/v1/documents/upload` accepts PDF and TXT files
- [ ] Async pipeline processes documents to `indexed` status
- [ ] Chunks stored in `document_chunks` table with correct metadata
- [ ] `GET /api/v1/documents/{id}` returns correct status
- [ ] Duplicate upload returns `409`
- [ ] All unit and integration tests pass
- [ ] Code coverage ≥ 80% for ingestion services

---

## Sprint Velocity

**Story Points Total:** 26  
**Team Capacity:** 2 backend devs + 1 QA  
**Sprint Review Date:** End of Week 4
