## 2025-06-14 - Prevent Cross-Site WebSocket Hijacking
**Vulnerability:** The custom WebSocket server (`wss` in `frontend/server.ts`) did not validate the `Origin` header against the `Host` header, exposing the app to Cross-Site WebSocket Hijacking (CSWSH) attacks.
**Learning:** The `ws` package does not enforce origin validation by default, requiring manual validation during the HTTP `upgrade` event.
**Prevention:** Always validate the `Origin` header matches the expected `Host` or a specific allowed origins list in the WebSocket `upgrade` handler.
