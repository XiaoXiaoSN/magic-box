# AGENTS.md

Project instructions and architectural invariants for coding agents working in `magic-box`. For setup prerequisites, deployment, and emulator workflows, read [DEVELOPER.md](DEVELOPER.md).

## Core Stack

- **Web App**: React 19 + TypeScript 7 (`"strict": true`) + Vite 8 SPA/PWA (`vite-plugin-pwa` / Workbox)
- **Styling & UI**: Plain CSS with CSS custom properties (`src/global/styles.css` and co-located `.css` files) plus targeted `@mui/material` and `@mui/icons-material` primitives (no Tailwind)
- **State**: Focused React contexts (`src/contexts/*`) and component-local `useState` (no external state store, no SWR or TanStack Query)
- **WASM**: Local Rust crates in `wasmModules/base64-box` and `wasmModules/math-box` (`file:` dependencies built via `wasm-pack`)
- **Terminal UI (`src/tui/`)**: React 19 + Ink CLI/TUI running on Bun (`bun run tui`)
- **Backend (`functions/`)**: Optional Firebase Functions (Node.js 24) + Firestore for voluntary feedback and owner-only Cloud Settings backups
- **Tooling**: Bun (`bun@1.3.14`) for package management and app scripts; Node.js 26 for `scripts/*.mjs` generators/checks; Biome for linting and formatting

## Commands

- **WASM Build** (required before install, dev, build, or tests when `wasmModules/*/pkg` is missing or Rust sources change):
  - `bun run build:wasm`
- **Dev & Production Build**:
  - `bun run start` (Vite dev server on port 3000)
  - `bun run build` (`tsc && vite build` into `build/`)
- **Lint & Typecheck**:
  - `bun run lint` (`biome ci src cypress *.config.ts`)
  - `bun run lint:fix` (`biome check --write src/ *.config.ts`)
  - `bun run typecheck` and `bun run typecheck:cypress`
- **Testing**:
  - `bun run test --run` (Vitest + jsdom single run; do not run bare `bun run test` in non-interactive shells because watch mode blocks)
  - `bun run test --run <path>` (prefer targeted unit test runs while iterating)
  - `bun run test:e2e` (Cypress E2E suite)
  - `cargo test --manifest-path wasmModules/math-box/Cargo.toml` (when modifying `math-box`, similarly for `base64-box`)
  - `bun run test:feedback` (when modifying `functions/`)
- **Generated Docs & Bundle Budget**:
  - `bun run docs:generate` and `bun run docs:check` (syncs and verifies `docs/tools.md` and `public/llms.txt`)
  - `bun run check:bundle-budget` and `bun run test:bundle-budget` (checks entry gzip, precache, and JS chunk limits against `scripts/bundle-budget.json` after `bun run build`)

Limit `lint:fix` and formatting writes to files touched by the current task, preserve unrelated working-tree changes, and fix lint/type errors at their root cause rather than silencing rules without justification.

## Architecture & Invariants

### Path Aliases

Configured in `vite.config.ts` and `tsconfig.json`:

- `@components` -> `src/components`
- `@functions` -> `src/functions`
- `@global` -> `src/global`
- `@modules` -> `src/modules`
- `@pages` -> `src/pages`

### Box System & Tool Registry (`src/modules/boxSources/`)

- Every tool is a `BoxSource` registered in `src/modules/boxSources/index.ts` via `createLazyBoxSource` (`sourceManifest` / `boxSources`). User input is split into main text and `::key=value` directives by `src/functions/parseOptions.ts`.
- **Keep `canHandle` cheap, pure, and synchronous** in `src/modules/boxSources/index.ts`: disabled or non-matching tools must never download their implementation chunk or local WASM package.
- **Static docs generation**: `scripts/generate-tool-docs.mjs` parses `src/modules/boxSources/index.ts` AST statically without executing modules. Keep `id`, `name`, `description`, `defaultInput`, and `optionKeys` statically analyzable. Whenever adding a tool or changing its metadata/options, run `bun run docs:generate && bun run docs:check` and commit `docs/tools.md` and `public/llms.txt`.
- **Execution targets**:
  - `headless: true` sources without network side effects are automatically included in the Ink TUI (`src/tui/`).
  - Mark `workerSafe: true` only when `generateBoxes` needs no DOM APIs and the source ID is registered in `src/modules/computeWorker/registry.ts`.

### Bundle Budget & Code Splitting

- `vite.config.ts` (`criticalPrecacheTransform`) and `scripts/check-bundle-budget.mjs` enforce strict caps on `htmlEntryGzipBytes`, `precacheEntries`, `precacheBytes`, and `jsFiles`. Only the app shell and home route loader belong in the install-time precache.
- Lazy-load secondary routes (`/boxes`, `/settings`), heavy `BoxTemplate`s (`CodeBoxTemplate`, `DiffBoxTemplate`, `DiceRollBoxTemplate`, `LocalAIBoxTemplate`, `QRCodeBoxTemplate`), and optional panels via `retryableLazy` from `@components/ErrorBoundary`.
- Import `@mui/material/*` and `@mui/icons-material/*` from concrete subpaths (e.g., `@mui/material/Dialog`), never from barrel roots.

### Privacy & Storage

- **Private inputs (`::secret`)**: Check `isPrivateInput` / `isPrivateInputMode` (`src/functions/localAIPrivacy.ts`). Private inputs must never be persisted to search history, saved inputs, share links, feedback payloads, or telemetry; activating privacy mode closes Sentry and blocks analytics.
- **Local storage**: Route all `localStorage` reads, writes, JSON validation, and cross-tab sync through `src/functions/storage.ts` using `mb:`-prefixed keys and explicit type guards.

### React & UI Guidelines

- Read `.agents/skills/react-best-practices/SKILL.md` before writing, reviewing, or refactoring React components, hooks, pages, contexts, templates, or Vite code-splitting in `src/`.
- Reuse shared UI primitives (`Field`, `Toggle`, `Select`, and `Dropdown` from `@components/Controls`, `ModalShell` and `@mui/material/Dialog` for modals, `CustomizedSnackbar` for transient copy/action feedback) and CSS custom properties in `src/global/styles.css`. Do not introduce parallel control sets, modal wrappers, or CSS frameworks.
