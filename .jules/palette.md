## 2025-06-09 - Ensure aria-labels on Custom Component Renderers
**Learning:** When configuring external libraries like `react-day-picker` to use icon-only elements (`size="icon"`), custom renderers (e.g. `CalendarDayButton`) must be implemented to manually inject `aria-label` attributes based on their state/data for screen reader compatibility.
**Action:** Always check custom components passed to third-party library 'components' props to ensure they preserve or explicitly manage accessibility attributes like `aria-label` when returning icon-only variants.
