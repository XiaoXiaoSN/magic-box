---
title: Use Shared Storage Helpers, Validated Schemas, and Privacy Guards
impact: MEDIUM-HIGH
impactDescription: prevents storage crashes, invalid state hydration, and secret persistence
tags: client, localStorage, storage, validation, privacy
---

## Use Shared Storage Helpers, Validated Schemas, and Privacy Guards

Route all browser storage access through `src/functions/storage.ts` (`readStorageItem`, `writeStorageItem`, `readJson`, `writeJson`, `removeStorageItem`, `onStorageChange`, `notifyLocalStorageChange`). Never call `window.localStorage` directly in components, and never persist `isPrivateInput` (`::secret`) values.

**Incorrect (raw `localStorage`, unvalidated `JSON.parse`, persists private input):**

```ts
const saved = JSON.parse(localStorage.getItem('history') ?? '[]');
localStorage.setItem('history', JSON.stringify([...saved, rawInput]));
```

**Correct (shared wrapper, `mb:` key namespace, type guard, privacy check, tab sync):**

```ts
import { isPrivateInput } from '@functions/localAIPrivacy';
import {
  notifyLocalStorageChange,
  onStorageChange,
  readJson,
  writeJson,
} from '@functions/storage';

const STORAGE_KEY = 'mb:saved-inputs:v1';

function isSavedEntryList(value: unknown): value is SavedEntry[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as { id?: unknown }).id === 'string' &&
        typeof (item as { input?: unknown }).input === 'string',
    )
  );
}

export function loadSavedEntries(): SavedEntry[] {
  return readJson(STORAGE_KEY, isSavedEntryList) ?? [];
}

export function saveEntries(entries: readonly SavedEntry[]): void {
  const safe = entries.filter((entry) => !isPrivateInput(entry.input));
  writeJson(STORAGE_KEY, safe);
  notifyLocalStorageChange(STORAGE_KEY);
}
```

- Prefix keys with `mb:` (and include a version suffix such as `:v1` when evolving structured payloads) so keys stay scoped and migratable.
- Validate parsed JSON with an explicit type guard passed to `readJson` / `readJsonResult`; treat corrupt or outdated shapes as missing/default rather than trusting `as SomeType`.
- Subscribe to `onStorageChange(key, reload)` and `LOCAL_DATA_CLEARED_EVENT` in providers/hooks that cache persisted settings in React state so "Clear local data" and multi-tab edits stay in sync.
- Check `isPrivateInput` before writing user input to history, drafts, saved inputs, or feedback storage.
