## 2024-05-18 - Missing WebSocket Origin Validation
**Vulnerability:** The custom WebSocket server (`wss` in `frontend/server.ts`) did not validate the `Origin` header during connection upgrades, making it vulnerable to Cross-Site WebSocket Hijacking (CSWSH) attacks.
**Learning:** The `ws` package does not enforce origin validation by default. When building custom Node.js upgrade handlers, `Origin` headers must be manually validated against expected hosts (`Host` or `x-forwarded-host`).
**Prevention:** Always implement `Origin` validation in WebSocket upgrade handlers, securely parse the headers using `try...catch`, and appropriately reject malicious connections with HTTP error codes using `socket.end(data)` with explicit `\r\n\r\n` CRLF sequences.
