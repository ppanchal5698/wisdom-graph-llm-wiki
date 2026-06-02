---
title: Tag: Security
type: tag
tags: [node, tag, security, auth, rbac, compliance]
sources: [PRD.md, Sprint_08_Auth_RBAC.md]
status: active
created: 2026-06-01
updated: 2026-06-01
---

# Tag: Security

**Summary**: Connects pages and source claims related to securing the application, controlling access, and ensuring data compliance.

**Sources**: `PRD.md`, `Sprint_08_Auth_RBAC.md`

**Last updated**: 2026-06-01

---

## Core Security Principles

1.  **Confidentiality**: Achieved through local deployment (no cloud APIs) and enforcing Role-Based Access Control (RBAC).
2.  **Integrity**: Maintained by secure document versioning and strict audit logging.
3.  **Availability**: Covered by the infrastructure requirements (Docker orchestration, health checks).

## Components

*   **Authentication**: Mandatory use of JWT tokens (Access/Refresh) for API endpoints.
*   **Authorization**: Role-Based Access Control (RBAC) is mandatory, defining distinct permissions for `user` and `admin`.
*   **Data Protection**: Encryption/hashing of sensitive data, particularly query text, for storage in audit logs.
*   **Scope**: Security must be layered: API layer (JWT) $\rightarrow$ Service layer (RBAC) $\rightarrow$ Data layer (Database access control).

## 🔗 Connected Concepts

- [[user-authentication]] - The specific implementation guide for authentication.
- [[rag-application]] - Security must wrap the entire RAG pipeline.
- [[project-sprint-lifecycle]] - Sprint 8 focused entirely on implementing these controls.

## 📚 Sources Covered

- **PRD.md**: Outlines the initial security requirements (JWT, RBAC).
- **Sprint_08_Auth_RBAC.md**: Provides the detailed, actionable implementation plan and endpoints.