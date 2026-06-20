## 2024-06-20 - Ensure icon-only buttons have aria-label
**Learning:** Icon-only buttons (like refresh buttons in Vault and Context menus) lack accessible names, making them difficult for screen reader users to understand.
**Action:** Always add an `aria-label` attribute to `<Button>` components that only contain an icon and lack visible text. Wrap them in Tooltips when appropriate, but remember that Tooltips don't guarantee accessible names without `aria-label` depending on implementation. In this app, many icon buttons lack `aria-label`.
