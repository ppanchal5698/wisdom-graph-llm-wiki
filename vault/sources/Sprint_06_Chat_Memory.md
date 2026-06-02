# Sprint 6 — Chat API, Conversation Memory & Session Management
**Duration:** 2 Weeks  
**Sprint Goal:** Build a stateful chat interface with persistent conversation history, allowing multi-turn conversations where the LLM remembers previous exchanges within a session.

---

## Sprint Overview

The RAG chain from Sprint 5 handles single-turn queries. This sprint adds stateful conversation sessions: the system maintains message history per session, injects relevant history into the prompt, and manages session lifecycle. Users get a ChatGPT-like multi-turn experience over their own documents.

---

## User Stories

### US-501 — Session Creation & Management
**As a** user  
**I want** to create a named chat session  
**So that** I can have multiple separate conversations about different topics

**Acceptance Criteria:**
- [ ] `POST /api/v1/sessions` creates a new session
- [ ] Request: `{ "name": "Q3 Analysis", "collection_id": "uuid" }` (both optional)
- [ ] Response: `{ "session_id": "uuid", "name": "Q3 Analysis", "created_at": "..." }`
- [ ] `GET /api/v1/sessions` lists user's sessions (paginated, sorted by `last_active` desc)
- [ ] `DELETE /api/v1/sessions/{id}` deletes session and all messages
- [ ] Sessions auto-expire after 30 days of inactivity (background cleanup job)
- [ ] Max 50 active sessions per user

---

### US-502 — Chat Endpoint with History
**As a** user  
**I want** to send messages in a session and receive context-aware answers  
**So that** I can have natural multi-turn conversations about my documents

**Acceptance Criteria:**
- [ ] `POST /api/v1/sessions/{session_id}/chat`
- [ ] Request: `{ "message": "Can you elaborate on that?", "top_k": 5 }`
- [ ] System loads last N messages from session (default N=6, configurable `HISTORY_WINDOW`)
- [ ] Constructs augmented prompt with:
  1. System prompt (grounding rules)
  2. Conversation history (last N turns)
  3. Retrieved context (from Qdrant, query = condensed question)
  4. Current user message
- [ ] Persists user message and assistant response to `messages` table
- [ ] Updates `sessions.last_active`
- [ ] Response:
  ```json
  {
    "message_id": "uuid",
    "answer": "The Q3 revenue of $4.2M represents a 12% increase...",
    "sources": [...],
    "session_id": "uuid"
  }
  ```

---

### US-503 — Streaming Chat Endpoint
**As a** user  
**I want** streaming responses for chat  
**So that** long answers appear progressively rather than all at once

**Acceptance Criteria:**
- [ ] `POST /api/v1/sessions/{session_id}/chat/stream` returns SSE
- [ ] Same behavior as US-502 but streams tokens
- [ ] Full response assembled server-side and saved to DB after streaming completes
- [ ] `done` event includes `message_id` so client can reference the saved message

---

### US-504 — Conversation History Retrieval
**As a** user  
**I want** to retrieve the full conversation history of a session  
**So that** I can review past exchanges

**Acceptance Criteria:**
- [ ] `GET /api/v1/sessions/{session_id}/messages`
- [ ] Returns messages in chronological order
- [ ] Pagination: `page`, `page_size` (default 50)
- [ ] Each message includes: `id`, `role`, `content`, `sources`, `created_at`
- [ ] User can only access their own sessions (returns `403` for others)

---

### US-505 — Contextual Question Condensation
**As a** system  
**I want** to reformulate follow-up questions into standalone questions before retrieval  
**So that** Qdrant receives complete queries (not "Can you elaborate on that?")

**Acceptance Criteria:**
- [ ] If session has prior messages: send condensation sub-chain first
- [ ] Condensation chain: `(chat_history + follow_up_question) → LLM → standalone_question`
- [ ] Condensation prompt:
  ```
  Given the conversation history below and a follow-up question, rephrase the 
  follow-up as a standalone question that captures all necessary context.
  
  Chat History:
  {chat_history}
  
  Follow-up Question: {question}
  
  Standalone Question:
  ```
- [ ] If first message in session: skip condensation, use original question
- [ ] Condensation result used for Qdrant retrieval (not the original follow-up)
- [ ] Original follow-up stored as the user message (for history display)

---

### US-506 — LangChain Conversation Memory
**As a** developer  
**I want** to use LangChain's memory abstractions for conversation history  
**So that** history is consistently formatted for the LLM context window

**Acceptance Criteria:**
- [ ] Uses `ConversationBufferWindowMemory` concept (custom implementation backed by PostgreSQL)
- [ ] `PostgresChatMessageHistory` class: loads/saves messages from `messages` table
- [ ] Implements LangChain `BaseChatMessageHistory` interface
- [ ] History window limited to last N messages (configurable)
- [ ] History formatted as `HumanMessage`/`AIMessage` pairs for LangChain

---

### US-507 — Session Statistics
**As a** user  
**I want** to see summary statistics for a session  
**So that** I can understand how my conversation has evolved

**Acceptance Criteria:**
- [ ] `GET /api/v1/sessions/{session_id}` returns:
  ```json
  {
    "id": "uuid",
    "name": "Q3 Analysis",
    "collection_id": "uuid",
    "message_count": 14,
    "created_at": "...",
    "last_active": "...",
    "documents_referenced": 5
  }
  ```
- [ ] `documents_referenced`: count of unique document IDs across all session sources

---

## Technical Tasks

| ID | Task | Owner | Estimate |
|----|------|-------|----------|
| T-601 | Implement sessions router (CRUD) | Backend | 4h |
| T-602 | Implement `PostgresChatMessageHistory` class | Backend | 4h |
| T-603 | Implement question condensation sub-chain | Backend | 4h |
| T-604 | Implement `POST /sessions/{id}/chat` endpoint | Backend | 5h |
| T-605 | Implement `POST /sessions/{id}/chat/stream` SSE | Backend | 4h |
| T-606 | Implement message persistence (user + assistant) | Backend | 2h |
| T-607 | Implement `GET /sessions/{id}/messages` | Backend | 2h |
| T-608 | Implement session auto-expiry background job | Backend | 2h |
| T-609 | Implement session statistics endpoint | Backend | 2h |
| T-610 | Unit tests: PostgresChatMessageHistory | QA | 3h |
| T-611 | Unit tests: question condensation | QA | 3h |
| T-612 | Integration test: multi-turn chat (5 messages) | QA | 4h |
| T-613 | Integration test: streaming chat | QA | 3h |
| T-614 | Test condensation quality (10 follow-ups) | QA/Backend | 3h |

---

## Multi-Turn Chat Prompt Architecture

```
┌─────────────────────────────────────────────────────┐
│                   Full Chat Prompt                  │
├─────────────────────────────────────────────────────┤
│ SYSTEM: You are a helpful assistant...              │
├─────────────────────────────────────────────────────┤
│ CONTEXT (from Qdrant, based on condensed question): │
│ [1] Source: report.pdf (Page 5)                     │
│     Revenue in Q3 was $4.2M...                      │
├─────────────────────────────────────────────────────┤
│ HISTORY (last 6 messages):                          │
│ Human: What was Q3 revenue?                         │
│ AI: Q3 revenue was $4.2M...                         │
│ Human: How does that compare to Q2?                 │
│ AI: Q2 revenue was $3.8M, so Q3 grew 10.5%         │
├─────────────────────────────────────────────────────┤
│ CURRENT: Can you elaborate on the growth drivers?   │
└─────────────────────────────────────────────────────┘
```

---

## Definition of Done

- [ ] Multi-turn chat works correctly for 5+ consecutive messages
- [ ] Condensation reformulates follow-ups into standalone questions
- [ ] Messages persisted to PostgreSQL with correct role/content
- [ ] Session expiry background job runs correctly
- [ ] Streaming chat endpoint works
- [ ] 403 returned for cross-user session access
- [ ] All integration tests pass

---

## Sprint Velocity

**Story Points Total:** 29  
**Team Capacity:** 2 backend devs + 1 QA  
**Sprint Review Date:** End of Week 12
