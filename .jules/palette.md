## 2024-06-23 - Accessibility in Custom Renderers for External UI Libraries
**Learning:** When configuring external libraries (like `react-day-picker`) to use icon-only elements (e.g., `<Button size="icon">`), the default attributes provided by the library may not be sufficient for accessibility.
**Action:** Custom renderers (e.g., `CalendarDayButton`) must be implemented to manually inject `aria-label` attributes based on their state/data for screen reader compatibility.
