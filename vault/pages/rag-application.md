---
title: Retrieval-Augmented Generation (RAG) Application
type: concept
tags: [rag-application, llm-operations, knowledge-base, document-management]
sources: [PRD.md]
status: active
created: 2026-06-01
updated: 2026-06-01
---

# RAG Application

**Summary**: The RAG Application is a self-hosted, enterprise-grade knowledge platform that allows users to query private, multi-format documents using a local Large Language Model (LLM) via Ollama, ensuring data privacy and high accuracy.

**Sources**: `PRD.md`

**Last updated**: 2026-06-01

---

## Core Functionality

The core loop of the RAG Application involves three major stages:
1.  **Ingestion**: Uploading diverse documents (PDF, DOCX, images, etc.) $\rightarrow$ Parsing $\rightarrow$ Chunking $\rightarrow$ Embedding $\rightarrow$ Storing in Qdrant.
2.  **Retrieval**: Takes a natural language query $\rightarrow$ Embeds the query $\rightarrow$ Searches Qdrant for top-K relevant chunks.
3.  **Generation**: Passes the retrieved context chunks and the original query to the local LLM (Ollama) to generate a grounded, cited answer.

## 🔗 Related Concepts

- [[document-ingestion]] - Details the source processing pipeline.
- [[vector-database]] - Describes the underlying vector storage mechanism (Qdrant).
- [[llm-deployment]] - Outlines the local AI infrastructure using Ollama.
- [[multi-format-support]] - Details the file parsing capabilities.
- [[user-authentication]] - Governs access control and user identity.

## 🛡️ Architectural Constraint

The most critical constraint is that the entire stack must run **off-cloud and self-hosted**, relying exclusively on local infrastructure (Docker/Ollama). This architectural decision dictates the need for secure, internal communication between services.

## 📚 Sources Covered

- **PRD.md**: Primary design source detailing the architecture, components, and feature requirements (V1.0).

## 🚀 Development Milestones

The project follows a phased, sprint-based approach, moving from basic infrastructure to advanced features like Hybrid Search and Observability. The roadmap is detailed in the [Timeline Summary]([[sprint-10-testing-production]]).

## 💡 Key Takeaways

*   **End-to-end process**: The system is a full pipeline, not just a search engine.
*   **Citation is mandatory**: Every fact must link back to its source document and specific chunk/page.

## Related pages

- [[document-ingestion]]
- [[vector-database]]
- [[llm-deployment]]
- [[user-authentication]]
- [[multi-format-support]]
- [[rag-application-prd]] - The source PRD containing detailed requirements.