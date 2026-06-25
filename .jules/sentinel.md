## 2024-05-24 - Missing WebSocket Origin Validation
**Vulnerability:** The custom WebSocket server (`wss` in `frontend/server.ts`) lacks `Origin` validation, making it vulnerable to Cross-Site WebSocket Hijacking (CSWSH) attacks.
**Learning:** The `ws` library does not validate the `Origin` header automatically. When handling upgrades manually via `server.on('upgrade')` to integrate with a custom server (like Next.js), you must implement origin validation yourself.
**Prevention:** Always validate the `Origin` header against `Host` or `x-forwarded-host` when manually calling `wss.handleUpgrade()`, failing securely with explicit HTTP status termination (`\r\n\r\n`) if it doesn't match.
