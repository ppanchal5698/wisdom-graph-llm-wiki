## 2024-06-17 - [CSWSH in custom WebSocketServer]
**Vulnerability:** The custom WebSocket server (`frontend/server.ts`) implemented via the `ws` package did not validate the `Origin` header during connection upgrade, making it susceptible to Cross-Site WebSocket Hijacking (CSWSH) attacks.
**Learning:** The `ws` package does not enforce origin validation by default. Since this application uses custom authentication or state that could be hijacked by a malicious site opening a WS connection, origin validation is critical.
**Prevention:** Always manually validate that the `Origin` header matches the `Host` header (or an allowed list of origins) in the HTTP `upgrade` event handler before calling `wss.handleUpgrade`.
