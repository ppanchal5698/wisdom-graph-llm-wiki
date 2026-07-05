## 2026-07-05 - Icon-only buttons require explicit ARIA labels
**Learning:** Custom components like CalendarDayButton and icon-only refresh buttons lack aria-labels by default, making them inaccessible to screen readers.
**Action:** Always add explicit aria-label attributes to icon-only buttons, dynamically deriving the label from available context when appropriate (e.g., date strings).
