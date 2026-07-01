## 2024-07-01 - Missing ARIA Labels on Icon-only Buttons
**Learning:** Icon-only buttons (`size="icon"`), including those in custom third-party renderers (like `CalendarDayButton` via `react-day-picker`), lack implicit context and must have explicit `aria-label` attributes injected so screen readers can describe their action.
**Action:** Whenever configuring third-party libraries or writing custom UI elements with icon-only buttons, ensure an `aria-label` is manually provided (using props or dynamic state where applicable).
