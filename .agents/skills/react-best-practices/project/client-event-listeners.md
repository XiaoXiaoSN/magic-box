---
title: Deduplicate Global Event Listeners
impact: LOW
impactDescription: single listener for N components
tags: client, event-listeners, subscription, deduplication
---

## Deduplicate Global Event Listeners

Use a module-level registry to share global `window` or `document` event listeners across component instances, avoiding duplicate subscriptions without adding third-party subscription libraries.

**Incorrect (N instances = N listeners):**

```tsx
function useKeyboardShortcut(key: string, callback: () => void) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.metaKey && event.key === key) {
        callback();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [key, callback]);
}
```

**Correct (N instances = 1 listener):**

```tsx
// module-level Map to track callbacks per key
const keyCallbacks = new Map<string, Set<() => void>>();
let isListenerAttached = false;

function globalKeydownHandler(event: KeyboardEvent) {
  if (event.metaKey && keyCallbacks.has(event.key)) {
    keyCallbacks.get(event.key)?.forEach((cb) => cb());
  }
}

function useKeyboardShortcut(key: string, callback: () => void) {
  useEffect(() => {
    let set = keyCallbacks.get(key);
    if (!set) {
      set = new Set();
      keyCallbacks.set(key, set);
    }
    set.add(callback);

    if (!isListenerAttached) {
      window.addEventListener('keydown', globalKeydownHandler);
      isListenerAttached = true;
    }

    return () => {
      const current = keyCallbacks.get(key);
      if (current) {
        current.delete(callback);
        if (current.size === 0) {
          keyCallbacks.delete(key);
        }
      }

      if (keyCallbacks.size === 0) {
        window.removeEventListener('keydown', globalKeydownHandler);
        isListenerAttached = false;
      }
    };
  }, [key, callback]);
}
```

- When a component only exists once on screen (such as the top-level `MagicBox` shortcut listener), keep a single `useEffect` with a ref (`latestKeyboardState` or `useEffectEvent`) so the listener is not torn down and re-attached on every state change.
