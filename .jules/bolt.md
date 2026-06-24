## 2024-06-24 - ReactMarkdown Custom Component Re-rendering Fix
**Learning:** In ReactMarkdown, defining the `components` map inline creates new component references on every render, causing React to unnecessarily unmount and remount every markdown node. This is especially problematic and resource-intensive when the content is being actively streamed (e.g., in a chat view).
**Action:** Always define custom React components outside of the `ReactMarkdown` render function and explicitly type them as `React.ComponentPropsWithoutRef<typeof ReactMarkdown>["components"]`.
