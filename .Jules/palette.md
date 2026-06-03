## 2024-06-25 - ARIA Labels on Icon-only Buttons
**Learning:** Found multiple instances where the application uses `size="icon"` buttons containing only a Lucide react icon (e.g., `RefreshCw`) but lacking an accessible name, which makes it impossible for screen reader users to discern the button's purpose.
**Action:** Always ensure that any button containing only an icon has a descriptive `aria-label` attribute indicating the action that will be performed (e.g., "Refresh context" instead of relying on visual context alone).
