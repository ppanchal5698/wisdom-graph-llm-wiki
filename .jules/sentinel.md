## 2024-10-25 - Cross-Site WebSocket Hijacking (CSWSH) in Custom WebSocket Bridge

**Vulnerability:** The custom Next.js WebSocket bridge (`frontend/server.ts`) using the `ws` package did not validate the `Origin` header during connection upgrades. This exposed the application to Cross-Site WebSocket Hijacking (CSWSH), allowing arbitrary websites to connect to the local WebSocket server and interact with it on behalf of the user.

**Learning:** The `ws` package does not enforce origin validation by default. When building custom WebSocket servers (especially for local-first apps where CSRF/CSWSH are highly likely vectors), the `Origin` header must be manually checked against the expected `Host` or `x-forwarded-host` headers to ensure connections are only established from the application's origin.

**Prevention:** Always implement an explicit `Origin` vs `Host` validation check in the `upgrade` event handler of custom WebSocket servers. If the origin does not match the expected host, reject the connection with a `403 Forbidden` status and destroy the socket.
