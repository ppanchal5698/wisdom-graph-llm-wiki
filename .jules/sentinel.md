## 2025-02-18 - Missing WebSocket Origin Validation (CSWSH)
**Vulnerability:** The custom WebSocket server (`wss` via `ws` package) did not validate the `Origin` header. An attacker on `https://evil.com` could open a WebSocket to `ws://localhost:3000/ws` and use the local Claude Code agent, potentially executing file writes or other actions as the user.
**Learning:** The `ws` library does not validate origins automatically; custom `server.on('upgrade')` handlers must verify the origin before accepting the connection.
**Prevention:** Always validate `req.headers.origin` against `req.headers.host` (or an explicit allowlist like localhost) inside the `upgrade` listener before calling `wss.handleUpgrade`.

## 2025-02-18 - Avoiding Security Theater (noopener vs noreferrer)
**Vulnerability:** External links were identified as using `rel="noreferrer"` but missing `noopener`.
**Learning:** Adding `noopener` when `noreferrer` is already present provides exactly zero added security, because web standards dictate that `noreferrer` implicitly enables `noopener` behavior. This is "security theater".
**Prevention:** Do not submit patches for `noopener` if `noreferrer` is already in place. Verify standard web specs before assuming a vulnerability exists.
