## 2025-02-14 - Fix CSWSH in custom WebSocket Server
**Vulnerability:** Cross-Site WebSocket Hijacking (CSWSH) vulnerability in `frontend/server.ts` because the `ws` package does not enforce origin validation by default on custom custom HTTP server upgrade handlers.
**Learning:** In custom WebSocket servers using `ws`, `Origin` validation must be manually implemented to prevent unauthorized cross-origin requests connecting to the WebSocket, especially for reverse proxy setups.
**Prevention:** Always manually validate the `Origin` header against `Host` or `x-forwarded-host` headers in `server.on('upgrade')` events when using `ws`.
