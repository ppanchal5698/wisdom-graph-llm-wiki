
## 2026-06-07 - Added ARIA labels to react-day-picker size="icon" buttons
**Learning:** `size="icon"` components in external libraries like `react-day-picker` often need custom renderers (e.g. `CalendarDayButton`) to inject accessibility attributes like `aria-label` based on formatted dates.
**Action:** When inspecting external date pickers or similar complex components, look for custom button renderers and ensure they calculate and provide appropriate ARIA labels for their current state/data.
