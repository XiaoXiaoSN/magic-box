---
title: Lazy-Load Heavy UI and BoxSources Within the Bundle Budget
impact: CRITICAL
impactDescription: protects HTML entry gzip size and PWA install precache
tags: bundle, dynamic-import, code-splitting, vite, pwa, lazy
---

## Lazy-Load Heavy UI and BoxSources Within the Bundle Budget

`magic-box` is a Vite SPA/PWA with strict entry and precache limits enforced by `scripts/check-bundle-budget.mjs` (`htmlEntryGzipBytes`, `precacheEntries`, `precacheBytes`, `jsFiles`). Never use `next/dynamic`; split heavy React UI with `retryableLazy` and register tools through `createLazyBoxSource`.

### Heavy routes, templates, and panels

**Incorrect (pulls syntax highlighting or scanner dependencies into the initial shell):**

```tsx
import QRCodeReader from '@components/QRCodeReader';
import CodeBoxTemplate from './CodeBoxTemplate';
```

**Correct (`retryableLazy` paired with `<ErrorBoundary>` and `<Suspense>`):**

```tsx
import ErrorBoundary, { retryableLazy } from '@components/ErrorBoundary';
import { Suspense } from 'react';

const CodeBoxTemplate = retryableLazy(() => import('./CodeBoxTemplate'));
const QRCodeReader = retryableLazy(() => import('@components/QRCodeReader'));

function ResultView({ box }: { box: Box }) {
  return (
    <ErrorBoundary resetKey={box}>
      <Suspense fallback={null}>
        <CodeBoxTemplate {...box.props} />
      </Suspense>
    </ErrorBoundary>
  );
}
```

- Prefer `retryableLazy` over bare `React.lazy` so transient chunk failures expose retry/reload actions through `ErrorBoundary`, while failed Vite CSS preloads force a clean reload instead of rendering unstyled UI.
- Keep `vite.config.ts`'s `criticalPrecacheTransform` boundary intact: only the initial shell and home route loader belong in the install-time precache; secondary routes (`/boxes`, `/settings`), heavy `BoxTemplate`s, and optional panels (`FeedbackPanel`, `LocalAIBoxSettings`, `CloudSettings`) stay runtime-cached on first use.

### BoxSource implementations and WASM

**Incorrect (imports a heavy parser or WASM package in the source registry):**

```ts
import { evaluate } from 'math-box';
import MathExpressionBoxSource from './MathExpressionBoxSource';
```

**Correct (cheap synchronous `canHandle` in the registry, dynamic `load` on match):**

```ts
{
  id: 'math-expression',
  name: 'Math Expression',
  description: 'Evaluate mathematical expressions with standard operators.',
  defaultInput: '1 + 2 * (3 + 4) / 5',
  tag: '=',
  kind: 'Compute',
  optionKeys: ['math'],
  headless: true,
  workerSafe: true,
  canHandle: mathCanHandle,
  load: () =>
    import('./MathExpressionBoxSource').then((module) => module.default),
}
```

- Keep `canHandle` pure, synchronous, and dependency-free in `src/modules/boxSources/index.ts` so non-matching or disabled tools never download their chunk or local WASM (`base64-box`, `math-box`).
- Keep registry metadata (`id`, `name`, `description`, `defaultInput`, `optionKeys`) statically analyzable for `scripts/generate-tool-docs.mjs`.
