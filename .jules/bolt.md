## 2024-06-11 - ReactMarkdown Optimization
**Learning:** Extracting custom components and plugins outside `ReactMarkdown` is critical to prevent unnecessary unmounts and re-renders, especially in chat or preview interfaces, and explicit TypeScript types like `React.ComponentPropsWithoutRef<typeof ReactMarkdown>["components"]` ensure safety.
**Action:** Always verify `ReactMarkdown` props are stable references, particularly when using custom component mapping or remark/rehype plugins.
