
## 2026-06-08 - Added missing aria-labels to icon-only refresh buttons
**Learning:** Found multiple instances of icon-only Buttons (using size="icon" prop) acting as refresh triggers that were completely lacking `aria-label`s. This makes them invisible to screen readers, violating accessibility standards.
**Action:** Consistently ensure that all `<Button size="icon">` elements include an explicit `aria-label` attribute if they do not have text content inside or aren't wrapped by an accessible generic (like `TooltipTrigger` when it handles accessibility properties).
