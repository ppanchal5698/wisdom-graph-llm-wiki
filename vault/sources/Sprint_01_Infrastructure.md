# Sprint 1 — Infrastructure & Project Skeleton
**Duration:** 2 Weeks  
**Sprint Goal:** Stand up all Docker services, create the FastAPI project skeleton, initialize PostgreSQL with Alembic migrations, and confirm inter-service connectivity.

---

## Sprint Overview

This sprint lays the entire foundation. By the end, every engineer should be able to clone the repository, run `docker compose up`, and have all services running with a `/health` endpoint returning green status for FastAPI, PostgreSQL, Qdrant, and Ollama.

---

## User Stories

### US-001 — Docker Compose Environment
**As a** developer  
**I want** a single `docker compose up` command to start all services  
**So that** local development is reproducible and consistent

**Acceptance Criteria:**
- [ ] `docker-compose.yml` defines: `fastapi`, `postgres`, `qdrant`, `ollama` services
- [ ] All services share a Docker bridge network named `rag_network`
- [ ] All data volumes are named and persisted: `pg_data`, `qdrant_data`, `ollama_data`
- [ ] `healthcheck` configured for each service
- [ ] Services restart automatically on failure (`restart: unless-stopped`)

---

### US-002 — Ollama Model Pre-Pull
**As a** developer  
**I want** the Ollama container to automatically pull required models on first start  
**So that** the system is ready to embed and chat without manual intervention

**Acceptance Criteria:**
- [ ] Entrypoint script pulls `qwen3-embedding:latest` on container start (if not cached)
- [ ] Entrypoint script pulls `qwen3.5:397b-cloud` on container start (if not cached)
- [ ] Pull is skipped if model already exists in the `ollama_data` volume
- [ ] Container logs show download progress

---

### US-003 — FastAPI Project Structure
**As a** developer  
**I want** a clean, modular FastAPI project following best practices  
**So that** the codebase is maintainable and easy to extend

**Acceptance Criteria:**
- [ ] Project uses the following directory layout:
```
backend/
├── app/
│   ├── main.py
│   ├── config.py          # Pydantic Settings
│   ├── database.py        # SQLAlchemy async engine
│   ├── models/            # SQLAlchemy ORM models
│   ├── schemas/           # Pydantic request/response schemas
│   ├── routers/           # FastAPI routers
│   ├── services/          # Business logic
│   ├── repositories/      # DB access layer
│   └── dependencies.py    # DI: DB sessions, auth
├── migrations/            # Alembic
├── tests/
├── Dockerfile
└── requirements.txt
```
- [ ] `app/config.py` loads from environment variables via `pydantic-settings`
- [ ] `app/database.py` creates async SQLAlchemy engine using `asyncpg`
- [ ] Application starts without errors in Docker

---

### US-004 — PostgreSQL Schema & Alembic Setup
**As a** developer  
**I want** the database schema created automatically via Alembic migrations  
**So that** schema changes are versioned and reproducible

**Acceptance Criteria:**
- [ ] Alembic initialized with `env.py` configured for async SQLAlchemy
- [ ] Initial migration creates tables: `users`, `collections`, `documents`, `sessions`, `messages`, `audit_logs`
- [ ] Migration runs automatically on container start via entrypoint
- [ ] `alembic upgrade head` executes without errors
- [ ] `alembic downgrade -1` rolls back cleanly

**Database Tables (Initial):**
```sql
-- users
id UUID PK, email VARCHAR UNIQUE, hashed_password VARCHAR,
role VARCHAR DEFAULT 'user', is_active BOOL, created_at TIMESTAMP

-- collections
id UUID PK, name VARCHAR UNIQUE, description TEXT,
user_id UUID FK, created_at TIMESTAMP

-- documents
id UUID PK, user_id UUID FK, collection_id UUID FK,
filename VARCHAR, file_type VARCHAR, file_size BIGINT,
file_hash VARCHAR(64), status VARCHAR DEFAULT 'pending',
chunk_count INTEGER DEFAULT 0, error_msg TEXT,
created_at TIMESTAMP, updated_at TIMESTAMP

-- sessions
id UUID PK, user_id UUID FK, created_at TIMESTAMP, last_active TIMESTAMP

-- messages
id UUID PK, session_id UUID FK, role VARCHAR,
content TEXT, sources JSONB, created_at TIMESTAMP

-- audit_logs
id UUID PK, user_id UUID FK, action VARCHAR,
resource_type VARCHAR, resource_id UUID, metadata JSONB, created_at TIMESTAMP
```

---

### US-005 — Health Check Endpoint
**As a** DevOps engineer  
**I want** a `/health` endpoint that checks all downstream services  
**So that** I can monitor system health in one API call

**Acceptance Criteria:**
- [ ] `GET /health` returns HTTP 200 with JSON body
- [ ] Response includes status of: `api`, `database`, `qdrant`, `ollama`
- [ ] Each service status: `"ok"` or `"error"` with optional `detail` message
- [ ] Returns HTTP 503 if any critical service is unhealthy
- [ ] Response time < 2 seconds

**Example Response:**
```json
{
  "status": "ok",
  "services": {
    "api": "ok",
    "database": "ok",
    "qdrant": "ok",
    "ollama": "ok"
  },
  "version": "1.0.0"
}
```

---

### US-006 — Configuration Management
**As a** developer  
**I want** all configuration managed via environment variables with sensible defaults  
**So that** the app can be configured for different environments without code changes

**Acceptance Criteria:**
- [ ] `.env.example` file documents all required and optional variables
- [ ] `app/config.py` uses `pydantic-settings` `BaseSettings`
- [ ] `.env` is in `.gitignore`
- [ ] Config covers: `DATABASE_URL`, `QDRANT_URL`, `OLLAMA_URL`, `SECRET_KEY`, `ENVIRONMENT`, `LOG_LEVEL`

---

## Technical Tasks

| ID | Task | Owner | Estimate |
|----|------|-------|----------|
| T-101 | Create repo, `.gitignore`, `README.md` | Dev Lead | 2h |
| T-102 | Write `docker-compose.yml` with all 4 services | DevOps | 4h |
| T-103 | Write `backend/Dockerfile` (Python 3.11, multi-stage) | DevOps | 3h |
| T-104 | Write Ollama entrypoint model-pull script | DevOps | 2h |
| T-105 | Scaffold FastAPI `app/` directory structure | Backend | 3h |
| T-106 | Implement `config.py` with `pydantic-settings` | Backend | 2h |
| T-107 | Implement `database.py` async SQLAlchemy setup | Backend | 3h |
| T-108 | Define all SQLAlchemy ORM models | Backend | 4h |
| T-109 | Initialize Alembic, write initial migration | Backend | 3h |
| T-110 | Implement `/health` router and service checks | Backend | 4h |
| T-111 | Write `requirements.txt` with pinned versions | Backend | 1h |
| T-112 | Write `docker-compose.override.yml` for dev | DevOps | 2h |
| T-113 | Test full `docker compose up` end-to-end | All | 2h |
| T-114 | Write Sprint 1 README / setup guide | Dev Lead | 2h |

---

## Dependencies & Blockers

- Ollama `qwen3.5:397b-cloud` model must be accessible (cloud pull)
- `qwen3-embedding:latest` availability in Ollama registry
- Docker Desktop / Docker Engine installed on dev machines

---

## Definition of Done

- [ ] All services start with `docker compose up -d` with no errors
- [ ] `GET /health` returns `{"status": "ok", ...}` for all services
- [ ] Alembic migration runs on startup and all tables exist in PostgreSQL
- [ ] Code passes `flake8` and `black` linting
- [ ] At least 1 integration test for `/health` passes
- [ ] PR reviewed and merged to `main`
- [ ] README updated with setup instructions

---

## Key Files to Create

```
.
├── docker-compose.yml
├── docker-compose.override.yml
├── .env.example
├── .gitignore
├── README.md
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── entrypoint.sh
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── dependencies.py
│   │   ├── models/
│   │   │   ├── __init__.py
│   │   │   ├── user.py
│   │   │   ├── document.py
│   │   │   ├── collection.py
│   │   │   └── session.py
│   │   ├── routers/
│   │   │   ├── __init__.py
│   │   │   └── health.py
│   │   └── schemas/
│   │       ├── __init__.py
│   │       └── health.py
│   └── migrations/
│       ├── env.py
│       ├── alembic.ini
│       └── versions/
│           └── 001_initial_schema.py
└── ollama/
    └── entrypoint.sh
```

---

## Sprint Velocity

**Story Points Total:** 21  
**Team Capacity:** 2 backend devs + 1 DevOps  
**Sprint Review Date:** End of Week 2
