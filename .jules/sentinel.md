## 2024-05-18 - [CSWSH in Custom WebSocket Bridge]
**Vulnerability:** The `/ws` upgrade handler lacked `Origin` header validation, exposing the application to Cross-Site WebSocket Hijacking (CSWSH) where a malicious site could open connections on behalf of users.
**Learning:** When using `ws` (which doesn't enforce origin policies by default) outside of a full web framework context, we must manually validate `Origin` against `Host` or `x-forwarded-host` headers.
**Prevention:** Always implement origin validation on WebSocket upgrade handlers and securely reject mismatched or malformed origins using `socket.end` with correct CRLF termination.
