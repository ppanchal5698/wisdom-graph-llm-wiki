# Sprint 8 — Authentication, User Management & RBAC
**Duration:** 2 Weeks  
**Sprint Goal:** Implement complete JWT-based authentication, user registration/login, role-based access control (RBAC), and secure all existing endpoints.

---

## Sprint Overview

All endpoints built in prior sprints assumed an authenticated context. This sprint wires in real authentication: JWT access + refresh tokens, password hashing, user registration, and role enforcement. All prior endpoints are secured with proper `Depends(get_current_user)` guards.

---

## User Stories

### US-701 — User Registration
**As a** new user  
**I want** to create an account  
**So that** I can start uploading and querying documents

**Acceptance Criteria:**
- [ ] `POST /api/v1/auth/register`
- [ ] Request: `{ "email": "user@example.com", "password": "SecurePass123!" }`
- [ ] Password requirements: min 8 chars, 1 uppercase, 1 digit, 1 special char
- [ ] Email validated (format check + uniqueness)
- [ ] Password hashed with `bcrypt` (rounds=12) using `passlib`
- [ ] New users assigned role `"user"` by default
- [ ] First registered user in the system automatically assigned role `"admin"`
- [ ] Returns `201 Created` with user object (no password)
- [ ] Returns `409 Conflict` if email already exists
- [ ] Sends no emails (email verification out of scope for v1)

---

### US-702 — User Login
**As a** registered user  
**I want** to log in and receive JWT tokens  
**So that** I can make authenticated API calls

**Acceptance Criteria:**
- [ ] `POST /api/v1/auth/login`
- [ ] Request: `{ "email": "user@example.com", "password": "..." }` (form or JSON)
- [ ] Validates credentials; returns `401` on mismatch (no detail on which field is wrong)
- [ ] On success, returns:
  ```json
  {
    "access_token": "eyJ...",
    "refresh_token": "eyJ...",
    "token_type": "bearer",
    "expires_in": 3600
  }
  ```
- [ ] Access token TTL: 1 hour (`ACCESS_TOKEN_EXPIRE_MINUTES=60`)
- [ ] Refresh token TTL: 7 days (`REFRESH_TOKEN_EXPIRE_DAYS=7`)
- [ ] JWT payload: `{ "sub": user_id, "email": email, "role": role, "exp": ... }`
- [ ] Signs token with `SECRET_KEY` using HS256

---

### US-703 — Token Refresh
**As a** user  
**I want** to refresh my access token without re-logging in  
**So that** my session persists without interruption

**Acceptance Criteria:**
- [ ] `POST /api/v1/auth/refresh`
- [ ] Request: `{ "refresh_token": "eyJ..." }`
- [ ] Validates refresh token (signature, expiry, not revoked)
- [ ] Returns new access token (same TTL)
- [ ] Does NOT issue a new refresh token (same refresh token valid until expiry)
- [ ] Returns `401` for invalid or expired refresh token

---

### US-704 — Token Revocation (Logout)
**As a** user  
**I want** to log out and invalidate my tokens  
**So that** my session is securely terminated

**Acceptance Criteria:**
- [ ] `POST /api/v1/auth/logout`
- [ ] Requires valid access token in `Authorization: Bearer ...` header
- [ ] Stores refresh token in `revoked_tokens` table with expiry
- [ ] Background job purges expired revoked tokens daily
- [ ] Returns `200 OK`
- [ ] After logout, refresh token returns `401`

---

### US-705 — JWT Authentication Middleware
**As a** developer  
**I want** a reusable FastAPI dependency for authentication  
**So that** all protected endpoints have consistent auth enforcement

**Acceptance Criteria:**
- [ ] `get_current_user` dependency:
  - Extracts `Authorization: Bearer <token>` header
  - Validates JWT (signature, expiry)
  - Checks token not in revoked list
  - Returns `User` object on success
  - Returns `401` with `WWW-Authenticate: Bearer` on failure
- [ ] `get_current_admin_user` dependency:
  - Calls `get_current_user` then checks `role == "admin"`
  - Returns `403` for non-admin
- [ ] Applied to all existing endpoints as `Depends(get_current_user)`
- [ ] Public endpoints: `/health`, `/api/v1/auth/register`, `/api/v1/auth/login`

---

### US-706 — User Profile
**As a** user  
**I want** to view and update my profile  
**So that** I can manage my account

**Acceptance Criteria:**
- [ ] `GET /api/v1/users/me` — returns current user profile
  - Response: `{ "id", "email", "role", "is_active", "created_at", "document_count", "session_count" }`
- [ ] `PATCH /api/v1/users/me` — update profile
  - Allowed fields: `password` (new password, requires `current_password` verification)
  - Returns updated user object

---

### US-707 — Admin: User Management
**As an** admin  
**I want** to manage user accounts  
**So that** I can activate/deactivate users and update roles

**Acceptance Criteria:**
- [ ] `GET /api/v1/admin/users` — list all users (paginated)
  - Includes: `id`, `email`, `role`, `is_active`, `created_at`, `document_count`
- [ ] `GET /api/v1/admin/users/{id}` — get user details
- [ ] `PATCH /api/v1/admin/users/{id}` — update user
  - Allowed: `role` (user/admin), `is_active` (true/false)
  - Admin cannot deactivate themselves
- [ ] `DELETE /api/v1/admin/users/{id}` — delete user
  - Cascades: deletes all user documents (and Qdrant vectors), sessions, messages
  - Admin cannot delete themselves

---

### US-708 — Rate Limiting
**As a** DevOps engineer  
**I want** rate limiting on sensitive endpoints  
**So that** the API is protected against abuse

**Acceptance Criteria:**
- [ ] `/auth/login`: max 10 requests/minute per IP (lockout 5 min after 10 failures)
- [ ] `/auth/register`: max 5 requests/minute per IP
- [ ] `/query` and `/query/stream`: max 60 requests/minute per user
- [ ] Uses `slowapi` library (FastAPI rate limiter)
- [ ] Returns `429 Too Many Requests` with `Retry-After` header
- [ ] Rate limit state stored in memory (no Redis required for v1)

---

### US-709 — API Key Authentication (Optional)
**As a** developer  
**I want** to authenticate via API key (not just JWT)  
**So that** I can use the API programmatically without managing token refresh

**Acceptance Criteria:**
- [ ] `POST /api/v1/users/me/api-keys` — generate API key
  - Returns key once (not stored in plaintext; store hash)
  - Max 5 active API keys per user
- [ ] `GET /api/v1/users/me/api-keys` — list API keys (name, created_at, last_used)
- [ ] `DELETE /api/v1/users/me/api-keys/{key_id}` — revoke key
- [ ] API key passed as `X-API-Key: <key>` header
- [ ] `get_current_user` dependency checks both JWT and API key

---

## Technical Tasks

| ID | Task | Owner | Estimate |
|----|------|-------|----------|
| T-801 | Implement auth router: register, login, refresh, logout | Backend | 6h |
| T-802 | Implement JWT token creation + validation | Backend | 3h |
| T-803 | Implement `get_current_user` + `get_current_admin_user` deps | Backend | 3h |
| T-804 | Add `Depends(get_current_user)` to all existing routers | Backend | 3h |
| T-805 | Implement `revoked_tokens` table + cleanup job | Backend | 2h |
| T-806 | Implement user profile endpoints | Backend | 2h |
| T-807 | Implement admin user management endpoints | Backend | 4h |
| T-808 | Implement rate limiting with `slowapi` | Backend | 2h |
| T-809 | Implement API key generation + validation | Backend | 4h |
| T-810 | Write unit tests: JWT service | QA | 3h |
| T-811 | Write integration tests: register → login → query | QA | 4h |
| T-812 | Test RBAC enforcement on all endpoints | QA | 3h |
| T-813 | Test rate limiting | QA | 2h |
| T-814 | Security review: OWASP Top 10 checklist | Dev Lead | 3h |

---

## Key Dependencies Added

```
python-jose[cryptography]>=3.3.0
passlib[bcrypt]>=1.7.4
slowapi>=0.1.9
```

---

## Security Checklist

- [ ] Passwords never logged or returned in responses
- [ ] JWT secret loaded from environment (never hardcoded)
- [ ] `SECRET_KEY` min 32 chars enforced by config validation
- [ ] HTTPS enforced in production (Nginx TLS termination doc)
- [ ] SQL injection: SQLAlchemy ORM parameterized queries only
- [ ] CORS: origins configurable via `ALLOWED_ORIGINS` env var
- [ ] File upload: sanitize filename (no path traversal)
- [ ] Admin endpoints protected by role check

---

## Definition of Done

- [ ] Registration and login work end-to-end
- [ ] All existing endpoints return `401` without valid token
- [ ] Admin endpoints return `403` for regular users
- [ ] Rate limiting blocks excessive login attempts
- [ ] Security checklist completed and reviewed
- [ ] All integration tests pass including auth flow

---

## Sprint Velocity

**Story Points Total:** 28  
**Team Capacity:** 2 backend devs + 1 QA  
**Sprint Review Date:** End of Week 16
