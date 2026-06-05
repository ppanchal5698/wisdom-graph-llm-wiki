## 2024-06-05 - Icon-only Button Accessibility
**Learning:** Icon-only buttons wrapped in Tooltips in this codebase still require an explicit `aria-label` attribute on the `<button>` element itself. Screen readers may not consistently announce the Tooltip content when focusing on the button, or users might disable tooltips while still needing screen reader support.
**Action:** Always verify that icon-only buttons (`size="icon"`) have a descriptive `aria-label` attribute, even if they are wrapped in a Radix Tooltip or similar hover-reveal component.
