---
title: Local LLM Deployment with Ollama
type: concept
tags: [llm-deployment, ollama, llm-operations, architecture]
sources: [PRD.md]
status: active
created: 2026-06-01
updated: 2026-06-01
---

# Local LLM Deployment with Ollama

**Summary**: The RAG Application is constrained to run entirely on local infrastructure, using Ollama to serve all required Large Language Models (LLMs), including both embedding and generative models.

**Sources**: `PRD.md`

**Last updated**: 2026-06-01

---

## 🖥️ Ollama Integration

Ollama acts as the centralized service endpoint for all AI computations. This service layer is critical because it enforces the system's commitment to privacy and self-hosting.

### Required Models & Roles
The architecture specifies the use of three key models:

1.  **Generative Model (Chat Model)**: `qwen3.5:397b-cloud`
    *   **Role**: Receiving retrieved context and generating the final, natural language answer.
    *   **API**: Used via LangChain/FastAPI to process the RAG prompt.
2.  **Embedding Model**: `qwen3-embedding:latest`
    *   **Role**: Converting both user queries and document chunks into high-dimensional vectors for storage and similarity search.
    *   **API**: Used during both ingestion and retrieval stages.

### Technical Considerations
*   **Local Endpoint**: The services communicate over the internal Docker network at `http://ollama:11434`.
*   **Model Management**: The deployment requires pre-pulling and management of these specific model versions to ensure reliable operation and avoid runtime download failures (Risk identified in PRD.md).
*   **Latency**: Communication with Ollama is a primary source of latency that the system must manage (target latency < 10 seconds).

## ☁️ Constraint: No External APIs

The absolute rule is **no reliance on cloud-based LLM APIs** (OpenAI, Anthropic, etc.). The use of Ollama is mandatory and defines the operational envelope of the entire system.

## 🌐 Related Components

- [[rag-application]] - The system that consumes these models.
- [[vector-database]] - The storage mechanism for vectors created by the embedding model.
- [[document-ingestion]] - The process that relies on both embedding and chat models.

## 📚 Sources Covered

- **PRD.md**: Defines the required models, versions, and local deployment strategy.

## 💡 Key Takeaway

The choice of Ollama enforces the core architectural principle of data residency and privacy, which is the primary selling point of the product.