# Staff interface

Use `SuccessDialog` from `src/Dialog.tsx` for every completed staff action that needs a success message, including new features and currently hidden screens. Show it only after the write succeeds. Never use an inline success label, toast, or timed dismissal.

- Replace the form with one result dialog. Give it a short Japanese title and outcome, or the actual before and after balances. For customers, use the nickname with さん and the code at the upper right.
- Keep the shared centered OK button and focus behavior. OK and Escape should return to the same logical next screen. Keep registration and balance changes connected to the customer's details.
- Show errors through `useShowError()` or the app's `showError` callback. Use the same result dialog with a red X, a concise Japanese message and OK. Keep the draft mounted and restore it on dismissal. The separate server-rendered login page should match this pattern and never echo passwords.
- Show a load error once per outage and keep a retry control available. Filters, navigation, and live clock changes are state updates and should stay uninterrupted.
- Nickname edits preserve the customer code, balances and history. Keep 編集 beside the name on the detail dialog and leave the code at the upper right.
- Check success, cancel, and failed writes at phone width. Confirm there is only one open dialog and no leftover success text after dismissal.
