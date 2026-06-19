## 2025-02-12 - Fix CSWSH vulnerability in WebSocket Server
**Vulnerability:** Cross-Site WebSocket Hijacking (CSWSH) attack via missing origin validation.
**Learning:** The custom WebSocket server (`wss` in `frontend/server.ts`) relies on manual validation of the `Origin` header against the `x-forwarded-host` or `Host` headers to prevent CSWSH attacks. This is necessary because the `ws` package does not enforce origin validation by default.
**Prevention:** Always manually validate the origin of incoming WebSocket requests when using the `ws` package by parsing the origin URL and comparing the host against the expected host header.
