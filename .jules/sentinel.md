## 2026-07-04 - WebSocket Origin Validation

**Vulnerability:** Cross-Site WebSocket Hijacking (CSWSH) due to missing Origin header validation in the custom WebSocket bridge server. `ws` package does not enforce origin validation by default.
**Learning:** `req.headers["x-forwarded-host"]` can be a string or array, requiring normalization. `URL(origin)` parsing must be in a try-catch to prevent malformed origins from crashing the server. Rejecting upgrades must be done with `socket.end(data)` and correct `\r\n\r\n` CRLF termination to flush headers before destroying the socket.
**Prevention:** Always manually validate the Origin header against the Host or x-forwarded-host headers when accepting WebSocket connections via `wss.handleUpgrade` in custom Node.js servers.
