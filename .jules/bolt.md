## 2024-06-28 - Extracted ReactMarkdown Components Map

**Learning:** Extracted the custom components map from the `<ReactMarkdown>` render function in `frontend/components/common/markdown.tsx`. Previously, this map was being re-created on every render, which is inefficient and forces `ReactMarkdown` to needlessly unmount and re-mount nodes, leading to performance issues and potential state loss in the UI.

**Action:** When working with `ReactMarkdown` or similar libraries that accept a `components` prop mapping tags to custom React components, always declare the mapping outside of the component render cycle (or memoize it with `useMemo`) to prevent unnecessary object allocation and component remounting.
