# Sprint 7 — Document Management CRUD & Collections API
**Duration:** 2 Weeks  
**Sprint Goal:** Complete the document management API surface, including full CRUD for documents and collections, along with document metadata updates, collection scoping, and admin-level operations.

---

## Sprint Overview

Users need full control over their document library. This sprint delivers the complete management layer: creating and managing collections, moving documents between collections, updating metadata, and bulk operations. Admins gain visibility across all users.

---

## User Stories

### US-601 — Full Document Delete
**As a** user  
**I want** to permanently delete a document  
**So that** I can remove outdated or incorrect information from the knowledge base

**Acceptance Criteria:**
- [ ] `DELETE /api/v1/documents/{id}` permanently removes document
- [ ] Checks user ownership (non-admin cannot delete others' documents)
- [ ] Deletion sequence:
  1. Set document status to `"deleting"` (optimistic lock)
  2. Delete vectors from Qdrant by `document_id` filter
  3. Delete `document_chunks` from PostgreSQL
  4. Delete `document` record from PostgreSQL
- [ ] If Qdrant deletion fails: status set to `"delete_failed"`, returns `500` with retry guidance
- [ ] Logs deletion to `audit_logs`
- [ ] Returns `204 No Content` on success

---

### US-602 — Bulk Document Delete
**As a** user  
**I want** to delete multiple documents at once  
**So that** I can clean up my library efficiently

**Acceptance Criteria:**
- [ ] `DELETE /api/v1/documents` with body `{ "document_ids": ["uuid1", "uuid2"] }`
- [ ] Processes deletions in parallel (thread pool, max 5 concurrent)
- [ ] Returns per-document result:
  ```json
  {
    "results": [
      { "document_id": "uuid1", "status": "deleted" },
      { "document_id": "uuid2", "status": "failed", "error": "Not found" }
    ]
  }
  ```
- [ ] Returns `207 Multi-Status`

---

### US-603 — Collection CRUD
**As a** user  
**I want** to create, update, and delete document collections  
**So that** I can organize my knowledge base by topic or project

**Acceptance Criteria:**
- [ ] `POST /api/v1/collections` — create collection
  - Body: `{ "name": "Engineering Docs", "description": "..." }`
  - Name must be unique per user
  - Returns `201 Created` with collection object
- [ ] `GET /api/v1/collections` — list collections
  - Includes `document_count` per collection
  - Returns all collections accessible to the user
- [ ] `GET /api/v1/collections/{id}` — get collection details
  - Includes `document_count`, `total_chunks`, `created_at`
- [ ] `PUT /api/v1/collections/{id}` — update name/description
  - Cannot rename the `general` collection
- [ ] `DELETE /api/v1/collections/{id}` — delete collection
  - Requires `?action=move_to_general` or `?action=delete_documents`
  - `move_to_general`: moves all documents to default collection before deleting
  - `delete_documents`: deletes all documents and vectors first, then collection
  - Cannot delete the `general` collection
  - Returns `202 Accepted` (async operation for large collections)

---

### US-604 — Move Document to Collection
**As a** user  
**I want** to move a document to a different collection  
**So that** I can reorganize my library without re-uploading

**Acceptance Criteria:**
- [ ] `PATCH /api/v1/documents/{id}` — update document metadata
  - Allowed fields: `collection_id`
  - Moving to different collection: updates Qdrant payload (`collection_id` field) for all document vectors
  - Uses Qdrant `set_payload` operation (no re-embedding required)
  - Returns updated document object

---

### US-605 — Document Search with Full-Text
**As a** user  
**I want** to search my documents by filename or metadata  
**So that** I can quickly find specific documents without querying the LLM

**Acceptance Criteria:**
- [ ] Existing `GET /api/v1/documents` enhanced with:
  - `q` search parameter: full-text search on `filename` (PostgreSQL `ILIKE`)
  - `created_after`, `created_before` date filters
  - `min_chunk_count`, `max_chunk_count` filters
- [ ] Results sorted by relevance when `q` is provided
- [ ] Returns total count for pagination

---

### US-606 — Admin: List All Documents
**As an** admin  
**I want** to see all documents across all users  
**So that** I can monitor storage usage and manage the system

**Acceptance Criteria:**
- [ ] `GET /api/v1/admin/documents` — admin-only endpoint
  - Returns documents across all users
  - Includes `user_email` in each document record
  - Supports all existing filters + `user_id` filter
- [ ] Returns `403` for non-admin users
- [ ] Includes pagination and sorting

---

### US-607 — Admin: System Stats
**As an** admin  
**I want** a system statistics endpoint  
**So that** I can understand overall system usage and capacity

**Acceptance Criteria:**
- [ ] `GET /api/v1/admin/stats` — admin-only
  - Response:
    ```json
    {
      "total_users": 45,
      "total_documents": 312,
      "total_chunks": 18540,
      "documents_by_type": { "pdf": 180, "docx": 72, "xlsx": 35, "png": 15, "txt": 10 },
      "documents_by_status": { "indexed": 295, "failed": 12, "processing": 5 },
      "total_queries_today": 234,
      "qdrant_collections": 8,
      "qdrant_total_vectors": 18540,
      "storage_used_mb": 1240
    }
    ```

---

### US-608 — Document Metadata Endpoint
**As a** user  
**I want** to view chunk-level details for a document  
**So that** I can understand how my document was parsed

**Acceptance Criteria:**
- [ ] `GET /api/v1/documents/{id}/chunks` — list chunks for a document
  - Returns: `chunk_index`, `page`, `text` (truncated to 200 chars), `is_embedded`
  - Pagination: `page`, `page_size` (default 20)
- [ ] `GET /api/v1/documents/{id}/chunks/{chunk_index}` — get full chunk text

---

## Technical Tasks

| ID | Task | Owner | Estimate |
|----|------|-------|----------|
| T-701 | Complete `DELETE /documents/{id}` with Qdrant | Backend | 3h |
| T-702 | Implement bulk delete endpoint | Backend | 3h |
| T-703 | Implement collections CRUD router | Backend | 6h |
| T-704 | Implement collection delete with move/cascade | Backend | 4h |
| T-705 | Implement `PATCH /documents/{id}` with Qdrant payload update | Backend | 3h |
| T-706 | Enhance document list with full-text search | Backend | 2h |
| T-707 | Implement admin documents endpoint | Backend | 2h |
| T-708 | Implement admin stats endpoint | Backend | 3h |
| T-709 | Implement chunks endpoint | Backend | 2h |
| T-710 | Write unit tests: collection service | QA | 3h |
| T-711 | Write integration tests: document delete (single + bulk) | QA | 3h |
| T-712 | Write integration tests: collection CRUD | QA | 3h |
| T-713 | Test admin endpoints (role enforcement) | QA | 2h |

---

## Definition of Done

- [ ] Full document CRUD API complete
- [ ] Full collection CRUD API complete
- [ ] Admin endpoints enforce role authorization
- [ ] Qdrant vector deletion confirmed after document delete
- [ ] Qdrant payload update confirmed after collection move
- [ ] All integration tests pass
- [ ] API docs (Swagger/OpenAPI) auto-generated and accurate

---

## Sprint Velocity

**Story Points Total:** 26  
**Team Capacity:** 2 backend devs + 1 QA  
**Sprint Review Date:** End of Week 14
