## 2024-06-08 - Hoisting ReactMarkdown components

**Learning:** When using `react-markdown`, defining `components` or `remarkPlugins` inline causes the objects to be recreated on every render. Because `react-markdown` uses complex internal hooks and parses the markdown ast, inline references can trigger deep unnecessary re-renders.

**Action:** Always extract static components and plugins maps to module-level constants. When extracting `components` explicitly type the components map using `import type { Components } from "react-markdown";` or `React.ComponentPropsWithoutRef<typeof ReactMarkdown>["components"]` to preserve tight type checks.
