---
title: Validate at the Right Moment and Expose the Error
impact: MEDIUM
impactDescription: lets users edit drafts freely while exposing programmatic validation errors
tags: platform, forms, validation, accessibility, controls
---

## Validate at the Right Moment and Expose the Error

Rejecting keystrokes mid-typing traps the user; showing errors only through border color is silent to assistive technology. Reuse `Field`, `Toggle`, `Select`, and `Dropdown` from `@components/Controls` so settings and inline tool forms share consistent labels and layout.

| Moment           | Do                                                                                      |
| ---------------- | --------------------------------------------------------------------------------------- |
| Typing (`input`) | Update local draft state; commit or clear an existing error once valid. Do not block.   |
| Leaving (`blur`) | Validate an edited field if not yet valid, and expose its error message.                |
| Submitting       | Validate all fields, expose errors, and move focus to the first invalid control.        |

**Incorrect (color only, placeholder used as label, no programmatic error link):**

```tsx
<>
  <input
    className={error ? 'text-input is-invalid' : 'text-input'}
    placeholder="https://example.com"
    value={draft}
  />
  {error ? <p className="field-error">{error}</p> : null}
</>
```

**Correct (`Field` label + `useId()` + `aria-invalid` + `aria-describedby`):**

```tsx
const id = useId();
const inputId = `${id}-url`;
const errorId = `${id}-url-error`;

<Field controlId={inputId} hint={t('settings.toolboxUrlHint')} label={t('settings.toolboxUrl')}>
  <input
    aria-describedby={error ? errorId : undefined}
    aria-invalid={error ? true : undefined}
    autoCapitalize="none"
    autoCorrect="off"
    className={`text-input${error ? ' is-invalid' : ''}`}
    id={inputId}
    inputMode="url"
    onChange={(event) => setDraft(event.target.value)}
    spellCheck={false}
    type="text"
    value={draft}
  />
  {error ? (
    <p className="field-error" id={errorId}>
      {error}
    </p>
  ) : null}
</Field>
```

- Generate control and error IDs with `useId()` when a form or dialog can mount multiple times.
- Set `aria-invalid={true}` only while the field is invalid, and omit or clear it once valid.
- Every control needs an accessible label (`<Field controlId={...}>`, `labelId` on `Dropdown`, or `aria-label` on compact toolbar inputs). A `placeholder` is not a label.
- Do not disable a submit button as a substitute for validation; disable it while an async operation (`busy` / `loading`) is in flight to prevent duplicate submissions.
- For native CSS constraint styling (`required`, `pattern`), use `:user-invalid` rather than `:invalid` so untouched fields do not start in an error state.
- On fields holding code, directives, hashes, URLs, or aliases (`magicInput`, server URLs, custom short-URL aliases), turn off prose assistance: `spellCheck={false}`, `autoCapitalize="none"`, `autoCorrect="off"`.

Source: Modern Web Guidance, `forms` (Apache-2.0), adapted for React and `@components/Controls`.
