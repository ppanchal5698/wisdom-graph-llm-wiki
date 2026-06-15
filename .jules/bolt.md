## 2024-06-15 - ReactMarkdown Re-render Performance Issue
**Learning:** `ReactMarkdown` takes a significant performance hit if `components` and `remarkPlugins` props are passed inline. React creates a new reference on every render, causing the library to fully unmount and remount the DOM.
**Action:** Always extract configuration objects and arrays for `ReactMarkdown` to static constants outside the component definition to maintain referential equality across renders.
