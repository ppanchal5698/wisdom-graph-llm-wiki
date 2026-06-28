## 2024-10-24 - Missing ARIA labels on Icon-only UI Elements
**Learning:** Icon-only buttons (like Radix-based `<CalendarDayButton>` custom renders, and `<Button size="icon">` standalone refresh actions) frequently miss accessible names in this app's component tree.
**Action:** When working on components that return `<Button size="icon">` or similar element with visually hidden meaning, carefully analyze if they render meaningful textual content or need a manual `aria-label` injection.
