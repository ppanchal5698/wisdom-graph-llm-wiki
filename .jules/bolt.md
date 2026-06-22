## 2024-06-22 - Extracted ReactMarkdown inner props to module scope
**Learning:** In streaming chat applications where `ReactMarkdown` is used to render deltas, passing inline objects to `components` and `remarkPlugins` causes severe performance degradation, as React considers them new references every render and unmounts/remounts all inner elements on every stream tick.
**Action:** Always extract configuration objects and component maps for `ReactMarkdown` (or similar heavy components) into stable, module-scoped constants to guarantee reference equality across streaming updates.
