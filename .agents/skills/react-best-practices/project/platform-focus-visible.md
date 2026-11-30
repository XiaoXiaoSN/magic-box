---
title: Never Remove a Focus Indicator Without a Replacement
impact: HIGH
impactDescription: keeps every control reachable and visible by keyboard
tags: platform, accessibility, focus, keyboard, css
---

## Never Remove a Focus Indicator Without a Replacement

`src/global/styles.css` defines the baseline `:focus-visible` ring (`outline: 2px solid var(--accent)` with `outline-offset`). Suppressing `outline` on a control without drawing an equally visible `:focus-visible` indicator makes keyboard navigation invisible.

**Incorrect (outline removed, unlabeled icon button):**

```css
.icon-action:focus {
  outline: none;
}
```

```tsx
<button className="icon-action" onClick={onOpen} type="button">
  <CloseIcon fontSize="small" />
</button>
```

**Correct (accessible name, decorative icon hidden, `:focus-visible` outline preserved):**

```css
.icon-action:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
```

```tsx
<button
  aria-label={t('boxModal.close')}
  className="icon-action"
  onClick={onClose}
  type="button"
>
  <CloseIcon aria-hidden="true" fontSize="small" />
</button>
```

- Style `:focus-visible`, not `:focus`, so keyboard users see the ring while pointer clicks stay clean.
- Prefer `outline` + `outline-offset` over `box-shadow` alone: `box-shadow` is stripped in forced-colors (Windows High Contrast) mode, whereas `outline` is preserved. If a custom surface suppresses the default border/outline and draws a custom indicator, use `outline: 2px solid transparent` rather than `outline: none` so forced-colors mode still paints it.
- Keep at least 3:1 contrast between the focus indicator and adjacent surfaces.
- Containers that only receive programmatic focus (`tabIndex={-1}`, such as a modal root focused on open) may suppress their outline; elements in the tab order may not.
- Never use a positive `tabIndex`. Do not add `tabIndex={0}` to static text or to elements that are already natively focusable (`<button>`, `<a>`, `<input>`, `<select>`, `<textarea>`).
- Give every interactive target at least 24 by 24 CSS pixels via padding or `min-width` / `min-height`, rather than a fixed size that clips text.

Source: Modern Web Guidance, `accessibility` (Keyboard and Focus Management) (Apache-2.0), adapted for React and CSS custom properties.
