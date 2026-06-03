## 2026-06-03 - SSRF and Missing Timeout in Web Clipper
**Vulnerability:** The web clipper allowed arbitrary URL protocols (e.g., `file://`) and lacked timeout controls for `fetch` requests.
**Learning:** Functions accepting user-provided URLs for fetching remote resources must enforce strict protocol allowlists (`http:`, `https:`) and bounded timeouts to prevent internal resource exposure (SSRF) and hanging requests (DoS).
**Prevention:** Always parse URLs before fetching and validate the `protocol` property. Always provide an `AbortSignal.timeout` to `fetch` calls.
