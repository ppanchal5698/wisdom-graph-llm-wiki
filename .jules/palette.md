## 2024-06-29 - Missing ARIA labels on refresh buttons
**Learning:** Found multiple instances where refresh icon-only buttons lacked `aria-label`s, making them inaccessible to screen readers.
**Action:** Always add descriptive `aria-label`s to icon-only buttons, even when their context might seem obvious visually.
