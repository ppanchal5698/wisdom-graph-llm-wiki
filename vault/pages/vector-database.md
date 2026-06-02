---
title: Vector Database (Qdrant)
type: concept
tags: [vector-database, qdrant, embeddings, retrieval]
sources: [PRD.md]
status: active
created: 2026-06-01
updated: 2026-06-01
---

# Vector Database (Qdrant)

**Summary**: Qdrant is the dedicated vector store utilized by the RAG Application to store high-dimensional embeddings of document chunks, enabling fast and accurate semantic similarity searches.

**Sources**: `PRD.md`

**Last updated**: 2026-06-01

---

## 🗄️ Role in RAG

The primary role of Qdrant is to solve the "similarity search" problem. Instead of relying on exact keyword matches (like traditional keyword search engines), Qdrant measures the mathematical distance between vectors.

1.  **Ingestion**: When a chunk is embedded (using `qwen3-embedding:latest`), the resulting vector is stored in Qdrant. This vector, along with metadata (document_id, page, etc.), forms a record.
2.  **Retrieval**: When a user submits a query, the query is also converted into a vector. Qdrant then efficiently queries the stored vectors to find the top-K vectors (most similar chunks) closest to the query vector.

## 🏗️ Data Model

The data stored in Qdrant should contain:

*   **Vector**: The high-dimensional representation of the chunk.
*   **Payload**: Must contain essential context for grounding the LLM's answer, including:
    *   `document_id` (UUID)
    *   `collection_id` (UUID)
    *   `text` (The chunk content itself)
    *   `page` / `sheet_name` / `chunk_index` (Metadata for citation)
    *   `created_at` (Timestamp)

## ⚙️ Technical Details

*   **Connectivity**: Exposed as a service on the internal Docker network (Port 6333, 6334).
*   **Scalability**: Qdrant is designed for high-volume, low-latency vector lookups, crucial for the RAG's operational performance metric (< 200ms for non-LLM endpoints).
*   **Persistence**: Data must be persisted using a dedicated Docker volume to prevent loss upon container restart.

## ➡️ Interaction Flow

The Qdrant service sits *between* the embedding service (Ollama) and the FastAPI backend.

**Query Flow**:
1.  Client Request $\rightarrow$ FastAPI
2.  FastAPI $\rightarrow$ Ollama (Embedding) $\rightarrow$ Vector
3.  FastAPI $\rightarrow$ Qdrant (Search) $\rightarrow$ Top-K Chunks
4.  FastAPI $\rightarrow$ Ollama (Generative) $\rightarrow$ Answer
5.  FastAPI $\rightarrow$ Client (SSE Stream)

## 📚 Sources Covered

- **PRD.md**: Defines the service, port, and its role in the overall architecture.