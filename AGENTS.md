# Staff interface

Use `SuccessDialog` from `src/Dialog.tsx` for every completed staff action that needs a success message, including new features and currently hidden screens. Show it only after the write succeeds. Never use an inline success label, toast, or timed dismissal.

- Replace the form with one result dialog. Give it a short Japanese title and outcome, or the actual before and after balances. For customers, use the nickname with さん and the code at the upper right.
- Keep the shared centered OK button and focus behavior. OK and Escape should return to the same logical next screen. Keep registration and balance changes connected to the customer's details.
- Keep validation and save errors at the point of correction. Filters, previews, navigation, background sync, and live clock changes are state updates and should stay uninterrupted.
- Check success, cancel, and failed writes at phone width. Confirm there is only one open dialog and no leftover success text after dismissal.
