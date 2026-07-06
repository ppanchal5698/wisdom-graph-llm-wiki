## 2024-05-24 - ReactMarkdown Unnecessary Remounts
**Learning:** Passing an inline object for the `components` prop to `ReactMarkdown` causes every custom component (like h1, code) to unmount and remount on every re-render of the parent component, degrading performance, especially for long markdown content like chat.
**Action:** Always extract static configuration objects, arrays, and component maps outside of the React component's render body (or use `useMemo` if dependencies exist) to maintain stable references. Use `ComponentPropsWithoutRef<typeof ReactMarkdown>["components"]` for typing.
