## 2024-06-29 - Extracting ReactMarkdown components map

**Learning:** Passing an inline object `components={{ h1: ... }}` to `<ReactMarkdown>` creates a new object reference on every render. Because `react-markdown` uses these object values as React components, a new reference causes React to unmount and remount all child elements instead of just updating them. In a chat interface with streaming text, this causes severe performance degradation and DOM thrashing.

**Action:** Always extract the `components` map outside the render function into a constant (e.g., `MARKDOWN_COMPONENTS`), typing it with `React.ComponentPropsWithoutRef<typeof ReactMarkdown>["components"]` to satisfy TypeScript.
