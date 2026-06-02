# Sprint 10 — Testing, Hardening & Production Readiness
**Duration:** 2 Weeks  
**Sprint Goal:** Achieve production-ready quality through comprehensive test coverage, security hardening, Docker production configuration, documentation, and a deployment runbook.

---

## Sprint Overview

The final sprint transforms the working system into a production-deployable product. Focus areas: end-to-end test suite, security audit, Docker production config (multi-stage build, Nginx reverse proxy), API documentation, database backup strategy, and developer/ops documentation.

---

## User Stories

### US-901 — Comprehensive Test Suite
**As a** QA engineer  
**I want** a full test suite covering all system components  
**So that** regressions are caught automatically before deployment

**Acceptance Criteria:**
- [ ] **Unit tests** (pytest):
  - All parsers: PDF, Excel, Word, Image, Text
  - Chunker variations (short text, long text, empty)
  - Embedding service (mocked Ollama)
  - Qdrant service (mocked client)
  - RAG chain (mocked retriever + LLM)
  - Auth service (JWT creation, validation, expiry)
  - All utility functions
- [ ] **Integration tests** (pytest + TestClient):
  - Full auth flow: register → login → use → logout
  - Full ingestion flow: upload → process → query (all 5 file types)
  - Multi-turn chat: 5-message conversation
  - Hybrid search vs dense search comparison
  - Admin operations
  - Error cases: duplicate upload, unsupported format, empty file, LLM timeout
- [ ] **E2E tests** (pytest + real Docker services):
  - Spin up full Docker stack
  - Run representative user journey
  - Teardown and cleanup
- [ ] **Code coverage:** ≥ 85% overall, ≥ 90% for core RAG pipeline
- [ ] Coverage report generated in CI: `pytest --cov=app --cov-report=html`

---

### US-902 — CI/CD Pipeline
**As a** DevOps engineer  
**I want** automated CI/CD that tests and validates every PR  
**So that** broken code is never merged to main

**Acceptance Criteria:**
- [ ] GitHub Actions workflow (`.github/workflows/ci.yml`):
  - Trigger: on every PR to `main`
  - Steps:
    1. `pip install` + `black --check` + `flake8` + `mypy` type check
    2. Run unit tests with mocks
    3. Build Docker images
    4. Run integration tests against running services
    5. Generate coverage report
    6. Fail PR if coverage drops below 85%
- [ ] Docker build caching enabled (layer cache in GitHub Actions)
- [ ] Separate workflow for deployment (manual trigger to staging)
- [ ] Secrets: `SECRET_KEY`, DB passwords stored in GitHub Secrets

---

### US-903 — Production Docker Configuration
**As a** DevOps engineer  
**I want** a production-grade Docker Compose configuration  
**So that** the system runs securely and efficiently in production

**Acceptance Criteria:**
- [ ] `docker-compose.prod.yml` with:
  - FastAPI: `gunicorn -w 4 -k uvicorn.workers.UvicornWorker` (4 workers)
  - PostgreSQL: `max_connections=200`, `shared_buffers=256MB` via custom `postgresql.conf`
  - Qdrant: `QDRANT__SERVICE__MAX_REQUEST_SIZE_MB=100`
  - Ollama: GPU passthrough config documented (NVIDIA / CPU fallback)
  - All services: no `ports` exposed except via Nginx
  - All services: `read_only: true` file system where possible
  - Resource limits: `deploy.resources.limits` for CPU and memory
- [ ] Nginx reverse proxy service:
  - TLS termination (self-signed cert + doc for custom cert)
  - Rate limiting at Nginx level (10 req/s per IP)
  - Gzip compression for API responses
  - Request size limit: 60 MB (covers 50 MB upload + overhead)
  - Security headers: `X-Frame-Options`, `X-Content-Type-Options`, `HSTS`
- [ ] `.env.prod.example` documents all required production variables

---

### US-904 — Database Backup & Recovery
**As a** DevOps engineer  
**I want** automated database backups  
**So that** data can be recovered after failure

**Acceptance Criteria:**
- [ ] `scripts/backup.sh`:
  - `pg_dump` → compressed file → timestamped filename
  - Upload to local `./backups/` directory (S3 integration documented but optional)
  - Retains last 7 daily backups, last 4 weekly backups
- [ ] `scripts/restore.sh`: restores from backup file with confirmation prompt
- [ ] Qdrant data: Qdrant snapshot API used for backup
- [ ] Cron job example: runs daily backup at 2 AM
- [ ] Recovery time objective (RTO): < 1 hour documented

---

### US-905 — API Documentation
**As a** developer  
**I want** comprehensive, auto-generated API documentation  
**So that** I can integrate with the API without reading source code

**Acceptance Criteria:**
- [ ] FastAPI auto-generates OpenAPI 3.0 spec at `/openapi.json`
- [ ] Swagger UI available at `/docs`
- [ ] ReDoc available at `/redoc`
- [ ] All endpoints include:
  - Summary and description
  - Request body schema with example
  - All response codes with examples (200, 201, 400, 401, 403, 404, 409, 415, 422, 429, 500)
  - Authentication requirement noted
- [ ] Pydantic models include `model_config = ConfigDict(json_schema_extra={"example": {...}})`
- [ ] Postman collection exported and committed to repo
- [ ] Rate limit info in endpoint descriptions

---

### US-906 — Operations Runbook
**As a** DevOps/Ops engineer  
**I want** a detailed runbook for operating the system  
**So that** the team can handle incidents without the original developers

**Acceptance Criteria:**
- [ ] `docs/runbook.md` covers:
  1. **Prerequisites:** Docker, hardware requirements (RAM, storage, GPU optional)
  2. **First-time setup:** clone → configure `.env` → `docker compose up` → verify `/health`
  3. **Model initialization:** how to verify Ollama models are loaded
  4. **Common operations:** restart service, view logs, check Qdrant dashboard
  5. **Scaling:** increase Celery workers, FastAPI replicas
  6. **Backup & restore:** step-by-step with commands
  7. **Incident playbook:**
     - Service unhealthy: `docker logs <service>`, restart
     - Qdrant full: purge old vectors
     - PostgreSQL full: expand volume, vacuum
     - LLM slow: check Ollama model loaded, GPU utilization
  8. **Monitoring:** Prometheus endpoint, suggested Grafana dashboard queries
  9. **Upgrade procedure:** model version change, container version bump

---

### US-907 — Performance Benchmarking
**As a** backend engineer  
**I want** documented performance benchmarks  
**So that** I can establish a baseline and detect regressions

**Acceptance Criteria:**
- [ ] Benchmark script: `scripts/benchmark.py`
  - Tests: single query, batch queries (10, 50, 100 concurrent), upload throughput
  - Uses `httpx` async client with `asyncio.gather`
- [ ] Benchmark results documented in `docs/performance.md`:
  | Scenario | P50 | P95 | P99 |
  |----------|-----|-----|-----|
  | `/health` | ... | ... | ... |
  | Query (dense, no stream) | ... | ... | ... |
  | Query (hybrid, no stream) | ... | ... | ... |
  | PDF upload (10 pages) | ... | ... | ... |
  | Semantic search only | ... | ... | ... |
- [ ] Acceptable P95 thresholds defined and enforced in CI performance test

---

### US-908 — Security Hardening
**As a** security-conscious engineer  
**I want** the application hardened against common vulnerabilities  
**So that** the system is safe to deploy in a corporate environment

**Acceptance Criteria:**
- [ ] OWASP Top 10 checklist reviewed and addressed (documented in `docs/security.md`)
- [ ] Filename sanitization: `werkzeug.utils.secure_filename` on all uploads
- [ ] No stack traces in production API responses (`DEBUG=false` in prod)
- [ ] Database connection string not logged
- [ ] `SECRET_KEY` validated: minimum 32 chars, not default value
- [ ] CORS origins: validated against allowlist in production
- [ ] Dependency security scan: `pip-audit` integrated in CI
- [ ] Docker images use non-root user:
  ```dockerfile
  RUN useradd -m appuser
  USER appuser
  ```
- [ ] Container capabilities dropped: `cap_drop: [ALL]`

---

## Technical Tasks

| ID | Task | Owner | Estimate |
|----|------|-------|----------|
| T-1001 | Write unit tests: parsers (all 5) | QA | 6h |
| T-1002 | Write unit tests: RAG + embedding + auth | QA | 5h |
| T-1003 | Write integration tests: full ingestion flows | QA | 6h |
| T-1004 | Write integration tests: multi-turn chat | QA | 3h |
| T-1005 | Write E2E Docker test suite | QA/DevOps | 5h |
| T-1006 | Create GitHub Actions CI workflow | DevOps | 4h |
| T-1007 | Create `docker-compose.prod.yml` | DevOps | 4h |
| T-1008 | Setup Nginx reverse proxy service | DevOps | 3h |
| T-1009 | Write backup + restore scripts | DevOps | 3h |
| T-1010 | Add Pydantic examples to all schemas | Backend | 3h |
| T-1011 | Export Postman collection | Backend | 1h |
| T-1012 | Write operations runbook | Dev Lead | 4h |
| T-1013 | Write `scripts/benchmark.py` | Backend | 3h |
| T-1014 | Run benchmarks + document results | All | 2h |
| T-1015 | Security hardening: non-root user, caps drop | DevOps | 2h |
| T-1016 | Run `pip-audit` + fix vulnerabilities | Backend | 2h |
| T-1017 | Final QA pass: test all endpoints manually | QA | 4h |
| T-1018 | Write project README (final version) | Dev Lead | 3h |

---

## Final Repository Structure

```
.
├── .github/
│   └── workflows/
│       ├── ci.yml
│       └── deploy.yml
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── dependencies.py
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── routers/
│   │   │   ├── auth.py
│   │   │   ├── documents.py
│   │   │   ├── collections.py
│   │   │   ├── query.py
│   │   │   ├── sessions.py
│   │   │   ├── users.py
│   │   │   ├── admin.py
│   │   │   └── health.py
│   │   ├── services/
│   │   │   ├── auth_service.py
│   │   │   ├── document_service.py
│   │   │   ├── embedding_service.py
│   │   │   ├── qdrant_service.py
│   │   │   ├── rag_service.py
│   │   │   ├── chat_service.py
│   │   │   └── collection_service.py
│   │   ├── parsers/
│   │   │   ├── base.py
│   │   │   ├── factory.py
│   │   │   ├── pdf_parser.py
│   │   │   ├── text_parser.py
│   │   │   ├── excel_parser.py
│   │   │   ├── word_parser.py
│   │   │   └── image_parser.py
│   │   ├── worker.py           # Celery app
│   │   └── tasks/
│   │       └── document_tasks.py
│   ├── migrations/
│   ├── tests/
│   │   ├── unit/
│   │   ├── integration/
│   │   └── e2e/
│   ├── Dockerfile
│   ├── Dockerfile.prod
│   └── requirements.txt
├── nginx/
│   ├── nginx.conf
│   └── certs/
├── scripts/
│   ├── backup.sh
│   ├── restore.sh
│   └── benchmark.py
├── docs/
│   ├── runbook.md
│   ├── security.md
│   ├── performance.md
│   └── architecture.md
├── ollama/
│   └── entrypoint.sh
├── docker-compose.yml
├── docker-compose.prod.yml
├── docker-compose.override.yml
├── .env.example
├── .env.prod.example
└── README.md
```

---

## Launch Checklist

- [ ] All 85%+ code coverage achieved
- [ ] CI pipeline green on `main` branch
- [ ] `/health` returns OK for all 5 services (incl. Redis)
- [ ] Security hardening applied (non-root, no debug in prod)
- [ ] Backup scripts tested with actual restore
- [ ] API docs complete (Swagger + Postman)
- [ ] Runbook reviewed by someone who wasn't on the project
- [ ] Performance benchmarks within targets
- [ ] `docker compose -f docker-compose.prod.yml up -d` works on clean machine
- [ ] Stakeholder demo completed

---

## Sprint Velocity

**Story Points Total:** 33  
**Team Capacity:** 2 backend devs + 1 DevOps + 1 QA  
**Sprint Review Date:** End of Week 20  
**Go-Live Date:** Week 20 + 1 week staging validation
