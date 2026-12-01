---
name: react-best-practices
description: React 19, Vite SPA/PWA, and web-platform UI rules (bundle budget, lazy loading, re-renders, focus, modals, forms, live regions, motion, IME). Use when writing, reviewing, or refactoring React components, hooks, pages, contexts, templates, or Vite code-splitting in src/. Do not use for headless BoxSource parsers/transforms without React UI, Rust/WASM crates (wasmModules/), worker compute internals, Firebase Functions (functions/), scripts, tests, or lint/format questions.
---

# React Best Practices

Rules are grouped by filename prefix and live one per file. This file is the index: pick the categories that match the task, read only those files, then check the finished code against them.

- `rules/` holds the Vercel Engineering rule set, unmodified.
- `project/` holds the rules written for `magic-box`. When the same id exists in both folders, `project/` wins.

## How to Use

1. Pick the categories that match the change. Work from the top of the priority table; an initial-shell bundle leak or an async waterfall outweighs any amount of micro-memoization.
2. Read only the matching rule files. Do not load the whole folder.
3. After writing the code, re-read each rule you applied and confirm the code matches its correct example, not just its title.
4. In a review, cite the rule id next to each finding.

## Precedence

1. `AGENTS.md`, `DEVELOPER.md`, `scripts/bundle-budget.json`, and existing shared UI primitives (`@components/Controls`, `ModalShell`, `@mui/material/Dialog`, `CustomizedSnackbar`, `src/global/styles.css`) override anything here. Never introduce a second control set, modal wrapper, toast system, or CSS framework.
2. `project/` overrides `rules/`.
3. Biome (`bun run lint`) and TypeScript (`bun run typecheck`) are authoritative for anything they report. Do not restate lint findings as review comments, and do not apply a rule in a way the linter rejects.

## Project Conventions

Check these before applying a rule, because they decide how upstream examples translate to this repository:

- **Client-only Vite SPA + PWA (no Next.js, RSC, or SSR)**: `server-*`, `async-api-routes`, and `rendering-hydration-*` do not apply and are omitted below. Seed pre-paint DOM state (theme, density) synchronously in `src/index.tsx` before `createRoot().render(...)`, not in `useEffect` (which flashes) or `dangerouslySetInnerHTML` inline `<script>` tags.
- **Bundle budget & lazy loading**: `scripts/check-bundle-budget.mjs` enforces limits on HTML entry gzip bytes, Workbox precache entries/bytes, and JS chunk count. Split routes, heavy `BoxTemplate`s, and secondary panels with `retryableLazy` (`@components/ErrorBoundary`), and register `BoxSource`s via `createLazyBoxSource` with synchronous `canHandle` matchers (`project/bundle-dynamic-imports.md`). Keep static metadata literals analyzable for `scripts/generate-tool-docs.mjs`.
- **Direct MUI imports (`bundle-barrel-imports`)**: Vite has no Next.js `optimizePackageImports`. Import `@mui/material/*` and `@mui/icons-material/*` from concrete subpaths (e.g., `@mui/material/Dialog`, `@mui/icons-material/Close`), not package barrel roots. Keep internal path aliases (`@components`, `@functions`, `@modules`, `@pages`, `@global`) as configured in `vite.config.ts`.
- **State, async cancellation, and storage (no SWR / React Query / external store)**: Shared state lives in focused React contexts (`src/contexts/*`) and component-local state stays in `useState`. Ignore SWR examples in `rules/`; guard async/worker runs with `AbortController` and sequence counters (`runIdRef`, `copySequence`). Route all `localStorage` reads, writes, validation, and cross-tab sync through `src/functions/storage.ts`, and never persist `isPrivateInput` (`::secret`) content (`project/client-localstorage-schema.md`).
- **Styling & shared UI (plain CSS + CSS variables, no Tailwind)**: Translate any Tailwind utility in `rules/` to plain CSS classes and custom properties in `src/global/styles.css` or co-located `.css` files. Reuse `Field`, `Toggle`, `Select`, and `Dropdown` from `@components/Controls`, `ModalShell` / `@mui/material/Dialog` for modals, and `CustomizedSnackbar` for transient copy/action feedback.
- **React Compiler**: Check `@vitejs/plugin-react` in `vite.config.ts`. While `babel-plugin-react-compiler` is absent, manual memoization rules (`rerender-memo`, `rerender-functional-setstate`, `rendering-hoist-jsx`, and the like) apply as written.
- **Ink TUI (`src/tui/`)**: Ink renders with React 19 in Bun/terminal rather than the DOM. Only pure React hook/re-render and JavaScript rules (`rerender-*`, `js-*`, `advanced-*`) apply in `src/tui/`; skip DOM, CSS, bundle-precache, and `platform-*` rules.

## Rule Categories by Priority

| Priority | Category                       | Impact      | Prefix       | Folder     |
| -------- | ------------------------------ | ----------- | ------------ | ---------- |
| 1        | Eliminating Waterfalls         | CRITICAL    | `async-`     | `rules/`   |
| 2        | Bundle Size Optimization       | CRITICAL    | `bundle-`    | both       |
| 3        | Client-Side Events & Storage   | MEDIUM-HIGH | `client-`    | both       |
| 4        | Re-render Optimization         | MEDIUM      | `rerender-`  | `rules/`   |
| 5        | Rendering Performance          | MEDIUM      | `rendering-` | `rules/`   |
| 6        | JavaScript Performance         | LOW-MEDIUM  | `js-`        | `rules/`   |
| 7        | Advanced Patterns              | LOW         | `advanced-`  | `rules/`   |
| 8        | Web Platform                   | MEDIUM-HIGH | `platform-`  | `project/` |

## Quick Reference

### 1. Eliminating Waterfalls (CRITICAL)

- `async-cheap-condition-before-await` - Check cheap sync conditions (such as `canHandle`) before awaiting imports or async work
- `async-defer-await` - Move await into branches where actually used
- `async-parallel` - Use `Promise.all()` for independent operations
- `async-dependencies` - Start dependent async chains as early as possible
- `async-suspense-boundaries` - Wrap `retryableLazy` and `use(promise)` subtrees in `<Suspense>` so surrounding UI paints immediately

### 2. Bundle Size Optimization (CRITICAL)

- `bundle-barrel-imports` - Import `@mui/material/*` and `@mui/icons-material/*` directly from subpaths
- `bundle-analyzable-paths` - Keep `import()` targets and tool registry metadata statically analyzable
- `bundle-dynamic-imports` (`project/`) - Lazy-load heavy routes, `BoxTemplate`s, panels (`retryableLazy`), and `BoxSource`s (`createLazyBoxSource`) within the bundle budget
- `bundle-defer-third-party` (`project/`) - Defer Firebase, Sentry, and optional cloud/AI SDKs behind idle callbacks, user actions, and privacy gates
- `bundle-conditional` - Load heavy modules (WASM, `CloudSettings`, `transformers`, locales) only when activated
- `bundle-preload` - Preload on hover/focus when appropriate without adding to install-time PWA precache

### 3. Client-Side Events & Storage (MEDIUM-HIGH)

- `client-event-listeners` (`project/`) - Deduplicate global `window` event listeners with a module-level registry
- `client-passive-event-listeners` - Use passive listeners for touch and wheel events
- `client-localstorage-schema` (`project/`) - Route storage through `src/functions/storage.ts` with `mb:` keys, type guards, and `isPrivateInput` checks

### 4. Re-render Optimization (MEDIUM)

- `rerender-defer-reads` - Don't subscribe to state only used in callbacks
- `rerender-memo` - Extract expensive work into memoized components
- `rerender-memo-with-default-value` - Hoist default non-primitive props
- `rerender-dependencies` - Use primitive dependencies in effects
- `rerender-derived-state` - Subscribe to derived booleans, not raw values
- `rerender-derived-state-no-effect` - Derive state during render, not effects
- `rerender-functional-setstate` - Use functional `setState` for stable callbacks
- `rerender-lazy-state-init` - Pass function to `useState` for expensive initial values
- `rerender-simple-expression-in-memo` - Avoid `useMemo` for cheap primitive expressions
- `rerender-split-combined-hooks` - Split hooks with independent dependencies
- `rerender-move-effect-to-event` - Put interaction logic in event handlers
- `rerender-transitions` - Use `startTransition` for non-urgent updates
- `rerender-use-deferred-value` - Defer expensive renders to keep input responsive
- `rerender-use-ref-transient-values` - Use refs for transient frequent values
- `rerender-no-inline-components` - Don't define components inside components

### 5. Rendering Performance (MEDIUM)

- `rendering-animate-svg-wrapper` - Animate a wrapper element, not the `<svg>` node directly
- `rendering-content-visibility` - Use `content-visibility` for long off-screen sections (read `platform-content-visibility` with it)
- `rendering-hoist-jsx` - Extract static JSX outside components
- `rendering-svg-precision` - Reduce SVG coordinate precision
- `rendering-activity` - Use React 19.2 `<Activity>` for preserving state across show/hide
- `rendering-conditional-render` - Use explicit ternary (`? : null`), not `&&`, when conditions can be `0` or `''`
- `rendering-usetransition-loading` - Prefer `useTransition` for async transition pending state
- `rendering-resource-hints` - Use React DOM resource hints (`preload`, `preconnect`) when appropriate
- `rendering-script-defer-async` - Use `defer` or `async` on external `<script>` tags in `index.html`

### 6. JavaScript Performance (LOW-MEDIUM)

- `js-batch-dom-css` - Group CSS changes via classes or `cssText`
- `js-index-maps` - Build a `Map` for repeated lookups
- `js-cache-property-access` - Cache object properties in hot loops
- `js-cache-function-results` - Cache pure expensive results in a module-level `Map`
- `js-cache-storage` - Avoid repeated synchronous `localStorage` reads in hot paths
- `js-combine-iterations` - Combine chained `filter`/`map` passes when iterating large arrays
- `js-length-check-first` - Check array length before expensive element comparisons
- `js-early-exit` - Return early from functions
- `js-hoist-regexp` - Hoist `RegExp` creation outside loops and render bodies
- `js-min-max-loop` - Use a single loop for min/max instead of sorting
- `js-set-map-lookups` - Use `Set`/`Map` for O(1) membership lookups
- `js-tosorted-immutable` - Use `toSorted()` instead of mutating `sort()`
- `js-flatmap-filter` - Use `flatMap` to map and filter in one pass
- `js-request-idle-callback` - Defer non-critical background work to browser idle time

### 7. Advanced Patterns (LOW)

- `advanced-effect-event-deps` - Don't pass `useEffectEvent` functions in effect dependency arrays
- `advanced-event-handler-refs` - Store latest callbacks in refs when subscriptions must stay stable
- `advanced-init-once` - Run one-time app bootstrap once per page load, not inside remounting `useEffect`s
- `advanced-use-latest` - Keep stable callback refs when bridging imperative APIs

### 8. Web Platform (MEDIUM-HIGH)

All in `project/`. Adapted for React 19, plain CSS custom properties, and MUI from Modern Web Guidance; each file names its source guide.

- `platform-ime-safe-enter` - Ignore the IME-confirming Enter (`isComposing` / `229`) in custom key handlers
- `platform-focus-visible` - Never remove `:focus-visible` outlines without a high-contrast replacement
- `platform-modal-dialogs` - Use `ModalShell` or `@mui/material/Dialog` and keep `Escape`/focus handling scoped
- `platform-form-errors` - Allow free draft typing, validate at blur/submit, and wire `Field` + `aria-invalid` + `aria-describedby`
- `platform-live-regions` - Use `CustomizedSnackbar`, `role="status"`, and `role="alert"` without flooding screen readers
- `platform-reduced-motion` - Gate spatial/looping CSS, scroll, and canvas motion on `prefers-reduced-motion`
- `platform-content-visibility` - Pair `content-visibility: auto` with `contain-intrinsic-size` on below-the-fold sections only

## Rule File Format

Each rule file has frontmatter (`title`, `impact`, `tags`), a short explanation, an incorrect example, and a correct example. `rules/_sections.md` describes the upstream categories.
