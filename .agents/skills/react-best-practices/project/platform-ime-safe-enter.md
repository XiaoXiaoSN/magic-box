---
title: Ignore the IME-Confirming Enter in Custom Key Handlers
impact: HIGH
impactDescription: prevents committing half-composed Traditional Chinese, Japanese, or Korean text
tags: platform, forms, keyboard, ime, i18n
---

## Ignore the IME-Confirming Enter in Custom Key Handlers

With an input method editor (such as Zhuyin/Cangjie/Pinyin in `zh_TW`), pressing Enter confirms the candidate being composed. A `keydown` handler that acts on every Enter accepts an autocomplete item, triggers copy, or submits a field while the user is still choosing characters.

**Incorrect (acts while the user is composing):**

```tsx
const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
  if (event.key === 'Enter') {
    onSave();
  }
};
```

**Correct (skips the IME-confirming keystroke):**

```tsx
const IME_PROCESS_KEY_CODE = 229;

const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
  if (event.key !== 'Enter') {
    return;
  }
  if (event.nativeEvent.isComposing || event.keyCode === IME_PROCESS_KEY_CODE) {
    return;
  }
  event.preventDefault();
  onSave();
};
```

- React's synthetic `KeyboardEvent` has no `isComposing`; read `event.nativeEvent.isComposing` (on native `window` `KeyboardEvent` listeners, read `event.isComposing` directly).
- Keep the `keyCode === 229` check alongside `isComposing`: WebKit can reset `isComposing` before the confirming `keydown` reaches the handler while still reporting `229`. Nesting it inside the `Enter` branch avoids affecting virtual keyboards that emit `229` for ordinary keys.
- Call `event.preventDefault()` only after the composition check so the IME still receives the keystroke when needed.
- In a `<textarea>` (such as `DirectiveAutocomplete` or `MagicBox` input), also check `!event.shiftKey` when plain Enter has custom behavior, and leave `Ctrl+Enter` / `Cmd+Enter` unaffected since modifier+Enter does not collide with IME confirmation.
- A plain `<form>` without a custom `keydown` Enter handler needs nothing; the browser suppresses implicit form submission during IME composition.

Source: Modern Web Guidance, `ime-safe-enter-submit` (Apache-2.0), adapted for React.
