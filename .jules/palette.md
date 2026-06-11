## 2025-06-11 - Custom Renderers in External Libraries Need Manual Accessibility

**Learning:** When using external UI components (like `react-day-picker`) and overriding their default rendering with custom elements (like passing a custom `CalendarDayButton` that returns a `<Button size="icon">`), accessibility attributes (such as `aria-label`) are not automatically inherited or generated for the custom wrapper. This causes icon-only elements to lose critical context for screen readers.
**Action:** Always manually synthesize and inject accessibility attributes (e.g., dynamically building an `aria-label` with date and state information) when writing custom renderers for third-party library elements, especially for icon-only buttons.
