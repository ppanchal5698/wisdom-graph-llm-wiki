## 2024-06-09 - ReactMarkdown Components Reference Equality
**Learning:** Inline object and array literals for `components` and `remarkPlugins` in `ReactMarkdown` trigger heavy, unnecessary unmounts and remounts of all custom markdown renderers whenever the parent updates, which happens frequently in this application (e.g. streaming chat).
**Action:** Always hoist `components` maps and `remarkPlugins` arrays to the module scope outside the component, and use `ComponentPropsWithoutRef<typeof ReactMarkdown>["components"]` to accurately type the components map without `any`.
