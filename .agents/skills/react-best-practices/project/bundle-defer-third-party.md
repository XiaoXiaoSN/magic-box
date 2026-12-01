---
title: Defer Telemetry and Optional SDKs Behind Idle and Privacy Gates
impact: MEDIUM-HIGH
impactDescription: keeps Firebase, Sentry, and AI/cloud SDKs off first paint and private inputs
tags: bundle, third-party, analytics, privacy, idle
---

## Defer Telemetry and Optional SDKs Behind Idle and Privacy Gates

Analytics, error reporting, Firebase Auth/Firestore, and Local AI runtimes are not needed for first paint. Defer them until browser idle time or explicit user interaction, and always respect the privacy gates (`isPrivateInputMode`, `activateLocalAIPrivacy`, `whenAnalyticsAllowed`).

**Incorrect (eagerly imports Firebase in the entry bundle and ignores `::secret`):**

```ts
import './firebaseConfig';
import * as Sentry from '@sentry/react';

Sentry.init({ dsn: env.SENTRY_DSN });
```

**Correct (checks privacy before SDK init and defers analytics to idle time):**

```ts
import {
  activateLocalAIPrivacy,
  isPrivateInputMode,
  subscribeLocalAIPrivacy,
} from './functions/localAIPrivacy';
import { whenAnalyticsAllowed } from './functions/runtimePrefs';
import { closeSentry, startSentryWhenAllowed } from './functions/sentry';

if (isPrivateInputMode(window.location.search)) activateLocalAIPrivacy();

const loadFirebase = () => {
  whenAnalyticsAllowed(() => {
    import('./firebaseConfig').catch(() => {
      // analytics is best-effort
    });
  });
};

if (typeof window.requestIdleCallback === 'function') {
  window.requestIdleCallback(loadFirebase, { timeout: 4000 });
} else {
  setTimeout(loadFirebase, 2000);
}

startSentryWhenAllowed();
subscribeLocalAIPrivacy(closeSentry);
```

**Correct (loads account/cloud SDKs only when the user opens the feature):**

```tsx
const openCloud = async () => {
  setCloudLoad('loading');
  try {
    const module = await import('../features/cloud-settings/CloudSettings');
    setCloudSettings(() => module.default);
  } catch {
    setCloudLoad('error');
  }
};
```

- Check `isPrivateInputMode` before constructing any telemetry client so a shared `::secret` link never initializes analytics or error reporting.
- Keep optional heavy runtimes (Firebase Auth/Firestore in `CloudSettings`, `@huggingface/transformers` in the Local AI worker) behind explicit user actions rather than startup effects.
