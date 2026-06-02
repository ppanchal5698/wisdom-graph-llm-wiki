---
title: User Authentication and Authorization
type: concept
tags: [user-authentication, security, auth, jwt, rbac]
sources: [PRD.md]
status: active
created: 2026-06-01
updated: 2026-06-01
---

# User Authentication and Authorization

**Summary**: The system must enforce strong, stateless security mechanisms to ensure only authorized users can interact with the knowledge base and that actions are traceable.

**Sources**: `PRD.md`

**Last updated**: 2026-06-01

---

## 🔐 Authentication Mechanism (FR-012)

The system must use JSON Web Tokens (JWTs) for a modern, stateless authentication flow.

*   **Login**: Users authenticate using credentials, receiving a token pair.
*   **Token Structure**:
    *   **Access Token**: Short-lived (1 hour). Used for most API requests.
    *   **Refresh Token**: Long-lived (7 days). Used to obtain new access tokens without requiring the user to log in again.
*   **Endpoints**: Dedicated endpoints are required for `/auth/register`, `/auth/login`, `/auth/refresh`, and `/auth/logout`.

## 👑 Authorization (RBAC)

Authorization is handled via Role-Based Access Control (RBAC). The primary roles identified are:

*   **Admin**: Full, unrestricted access. Can perform all CRUD operations on documents and manage user accounts.
*   **User**: Limited access. Can only upload their own documents and query documents visible to them.

Every API endpoint must be protected and check the JWT token for both valid signature and the user's associated role/scope.

## 📜 Audit Logging (FR-015)

Security and compliance demand comprehensive logging of all high-impact actions:

*   **What to log**: Document uploads, deletions, and all queries.
*   **Data Points**: Must include the user ID, action taken, timestamp, and a hashed version of the query text for privacy.
*   **Storage**: All logs are persisted in PostgreSQL to maintain a permanent, queryable audit trail.

## 🔗 Related Concepts

- [[rag-application]] - These mechanisms protect the application's core function.
- [[document-ingestion]] - User actions (upload/delete) trigger events that must be logged.
- [[user-management]] - The management of roles and user data.

## 📚 Sources Covered

- **PRD.md**: Defines the specific roles, token lifetimes, and mandatory logging requirements.