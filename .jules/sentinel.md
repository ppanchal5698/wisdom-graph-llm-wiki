## 2025-02-18 - Missing WebSocket Origin Validation
**Vulnerability:** Cross-Site WebSocket Hijacking (CSWSH) could be carried out because the custom WebSocket bridge using the `ws` package in `frontend/server.ts` did not validate the `Origin` header.
**Learning:** The `ws` library does not validate the `Origin` header automatically; developers must implement it. Furthermore, when writing these protections, validating strictly against `req.headers.host` can break functionality in environments using reverse proxies or load balancers unless `x-forwarded-host` is also considered.
**Prevention:** Always implement origin validation on WebSocket connection upgrades and consider reverse proxy setups (falling back to `x-forwarded-host`).
