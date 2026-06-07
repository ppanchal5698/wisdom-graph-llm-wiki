## 2024-06-07 - Sanitize File Name Path Traversal
**Vulnerability:** The `sanitizeFileName` function only replaced slashes with hyphens, but allowed filenames composed solely of dots (`..`) or starting with dots (`.bashrc`), potentially causing path traversal when used with `path.join`.
**Learning:** Naively replacing invalid characters without stripping directory components and leading dots fails to address path traversal vectors effectively.
**Prevention:** Use `path.basename` first to extract the filename from the path, and strip leading dots (`^\.+`) and all slashes to enforce a strict base filename.
