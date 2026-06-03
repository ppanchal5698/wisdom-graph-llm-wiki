## 2026-06-03 - ReactMarkdown Inline Allocations Prevent Memoization
**Learning:** In React components wrapping `ReactMarkdown`, defining the `remarkPlugins` array or `components` map inline causes React to recreate them on every render. Because `react-markdown` compares these props, new references force it to unmount and remount all markdown nodes, causing severe rendering overhead, especially in streaming applications like `MessageBubble`.
**Action:** Always extract configuration objects and arrays like `remarkPlugins` and `components` to module-level constants outside the React component.
