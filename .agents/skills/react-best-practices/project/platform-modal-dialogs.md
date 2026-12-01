---
title: Use Shared Modal Primitives and Keep Dismissal Scoped
impact: MEDIUM-HIGH
impactDescription: consistent focus containment, accessible naming, and Escape handling across modals
tags: platform, dialog, modal, mui, accessibility
---

## Use Shared Modal Primitives and Keep Dismissal Scoped

`magic-box` uses two modal primitives instead of hand-rolled overlays:

- `ModalShell` (`@components/MagicBox/ModalShell`, built on `@mui/material/Modal`) for card-style views and settings panels (`BoxModal`, `LocalAISettingsDialog`).
- `@mui/material/Dialog` for confirmation and alert dialogs (`SettingsPage` reset confirmation).

Both already trap focus, mark background content `aria-hidden`, portal into the top overlay, restore focus on close, and handle `Escape` via `onClose`.

**Incorrect (manual body scroll lock, global `Escape` listener, unnamed dialog):**

```tsx
useEffect(() => {
  document.body.style.overflow = 'hidden';
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') onClose();
  };
  window.addEventListener('keydown', onKeyDown);
  return () => {
    document.body.style.overflow = '';
    window.removeEventListener('keydown', onKeyDown);
  };
}, [onClose]);
```

**Correct (`ModalShell` with `titleId` and localized close/backdrop labels):**

```tsx
<ModalShell
  backdropLabel={t('boxModal.closeBackdrop')}
  closeLabel={t('boxModal.close')}
  kind={kind}
  onClose={onClose}
  open={open}
  tag={tag}
  title={name}
  titleId="box-modal-title"
>
  {children}
</ModalShell>
```

**Correct (destructive confirmation with `@mui/material/Dialog` focusing the safe action):**

```tsx
<Dialog
  aria-describedby="reset-defaults-description"
  aria-labelledby="reset-defaults-title"
  onClose={() => setConfirmReset(false)}
  open={confirmReset}
  role="alertdialog"
>
  <h2 id="reset-defaults-title">{t('settings.resetDefaultsTitle')}</h2>
  <p id="reset-defaults-description">{t('settings.defaultsHint')}</p>
  <div className="settings-reset-actions">
    <button
      ref={(button) => button?.focus()}
      className="btn-subtle"
      onClick={() => setConfirmReset(false)}
      type="button"
    >
      {t('settings.cancelReset')}
    </button>
    <button className="btn-danger" onClick={handleReset} type="button">
      {t('settings.confirmReset')}
    </button>
  </div>
</Dialog>
```

- Name every modal with `titleId` / `aria-labelledby` pointing at its heading (or `aria-label` when visually untitled), and always keep a visible close button inside it.
- Do not mutate `document.body.style.overflow` manually or attach a second `window` `Escape` listener; handle close guards inside `onClose`.
- Widgets inside a modal that use `Escape` themselves (`Dropdown`, autocomplete popups) must stop propagation when closing their own popup so a single `Escape` press does not also dismiss the parent modal.
- Global page keyboard listeners (such as `MagicBox` result shortcuts) must bail out when focus is inside `[role="dialog"], .box-modal-root, .MuiModal-root`.
- Render status and error messages that occur while a modal is open inside the modal (`role="status"` / `role="alert"`), because the background document is hidden from assistive technology while the modal is open.

Source: Modern Web Guidance, `dialog`, `prevent-page-scroll-under-modal-dialog` (Apache-2.0), adapted for React and MUI `Modal` / `Dialog`.
