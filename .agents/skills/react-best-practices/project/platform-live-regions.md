---
title: Announce Status Changes Without Flooding the Screen Reader
impact: MEDIUM
impactDescription: status messages that are heard once, at the right urgency
tags: platform, accessibility, aria-live, snackbar, status
---

## Announce Status Changes Without Flooding the Screen Reader

A live region announces a DOM change without moving focus. Too many live regions, or one wrapped around rapidly updating output, queues stale speech and drowns out actionable feedback.

| Urgency  | Markup / Primitive                          | Use for                                                          |
| -------- | ------------------------------------------- | ---------------------------------------------------------------- |
| Critical | `role="alert"`                              | Actionable failures: failed save, network/worker error, crash.   |
| Standard | `role="status"` or `CustomizedSnackbar`     | Discrete completions: "Copied", backup status, model ready.      |
| Silent   | plain content (no live region)              | Continuous or per-keystroke output: live box results, timers.    |

**Incorrect (wraps rapidly changing tool output in a live region):**

```tsx
<div aria-live="polite" className="boxes">
  {boxes.map((box) => (
    <BoxCard box={box} key={box.key} />
  ))}
</div>
```

Every debounced input run queues every matching card's text for speech.

**Correct (plain result list; discrete copy feedback uses `CustomizedSnackbar`, errors use `role="alert"`):**

```tsx
<div className="boxes">
  {boxes.map((box) => (
    <BoxCard box={box} key={box.key} />
  ))}
</div>
<CustomizedSnackbar notify={notify} />
```

```tsx
{error ? <p role="alert">{error}</p> : null}
```

- Route transient copy/share notifications through `CustomizedSnackbar` (`@components/Snackbar`) instead of creating ad-hoc toast elements per component.
- `role="status"` already implies `aria-live="polite"` and `aria-atomic="true"`; `role="alert"` already implies `aria-live="assertive"`. Reserve `role="alert"` for errors and blocking warnings because it interrupts current speech.
- Do not attach live regions to every micro-spinner; use a single polite status message when an async operation takes perceptible time (such as pending tool evaluation, model download state, or cloud backup sync).
- When a modal (`ModalShell` or `Dialog`) is open, render any `role="status"` or `role="alert"` feedback inside the modal so it is not hidden with the background document.

Source: Modern Web Guidance, `accessibility` (Live Regions) (Apache-2.0), adapted for React.
