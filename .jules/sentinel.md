
## 2024-06-16 - Prevent Cross-Site WebSocket Hijacking (CSWSH) in Custom WebSocket Bridge
**Vulnerability:** The custom WebSocket server (`frontend/server.ts`) implemented with the `ws` package did not validate the `Origin` header against the `Host` header during the HTTP upgrade process, leaving the local `/ws` bridge vulnerable to CSWSH from arbitrary external websites.
**Learning:** By default, the `ws` library does not validate the `Origin` of WebSocket connections. When bridging local Next.js servers to native services, explicit origin checks are mandatory to prevent attackers on a malicious website from driving a user's browser to send WebSocket commands to `localhost:3000`.
**Prevention:** Always manually validate `req.headers.origin` matches `req.headers.host` during the `server.on("upgrade")` phase when using the `ws` library for local-first/custom WebSocket integrations. Reject mismatched or unparseable origins with a 403 or 400 error.
