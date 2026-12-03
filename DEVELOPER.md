# Developer guide

For using Magic Box, start with the [README](README.md). This guide covers
working on the application and maintaining its documentation.

## Local setup

Install Node.js 26 for documentation and benchmark tooling, Bun 1.3.14 (the
`packageManager` version in `package.json`), a current stable Rust toolchain
with the `wasm32-unknown-unknown` target, and wasm-pack 0.15.0. Bun runs the
development scripts.

### Intel Mac with macOS Ventura

Use macOS Ventura 13.5 or later for the Node.js 26 x64 binary. With `nvm`,
`rustup`, and the Xcode Command Line Tools installed, run these commands in
your shell.

```sh
nvm install 26
nvm use 26
npm install --global bun@1.3.14 wasm-pack@0.15.0
rustup target add wasm32-unknown-unknown
node -p 'process.version + " " + process.arch'
bun --version
wasm-pack --version
```

Node should report `v26` and architecture `x64`. Run `nvm use 26` in new
shells if your default Node version differs.

### Build and run

From the repository root, build both local WASM packages before installing
root dependencies:

```sh
bun run build:wasm
bun install --frozen-lockfile
bun run start
```

The development server runs at <http://localhost:3000>. `base64-box` and
`math-box` are local `file:` dependencies backed by `wasmModules/*/pkg`.
Rebuild them when their Rust source changes.

## Commands

| Command | Purpose |
| --- | --- |
| `bun run build:wasm` | Build both local WASM packages |
| `bun run start` | Start the development server |
| `bun run build` | Type-check and build the production site into `build/` |
| `bun run test` | Run Vitest in watch mode |
| `bun run test --run` | Run the unit tests once |
| `bun run test:ui` | Open the Vitest UI |
| `bun run lint` | Check source formatting and lint rules with Biome |
| `bun run lint:fix` | Apply Biome fixes |
| `bun run test:e2e` | Run Cypress E2E tests |
| `bun run cypress` | Open Cypress |
| `bun run docs:generate` | Regenerate the tool reference and llms.txt |
| `bun run docs:check` | Run generator tests and check for documentation drift |
| `bun run test:math-box-compare` | Verify generated comparison reports preserve the canonical math benchmark |

The [terminal guide](docs/terminal-ui.md) covers interactive mode and
`bun run tui`. All headless sources without network side effects are included
in the TUI (run `bun run tui --list` for the current inventory). Build a standalone
`magic-box-tui` binary with `bun run tui:build`, then install it with
`bun run tui:install -- --bin-dir "$HOME/.local/bin"`. The binary embeds Bun,
the TUI and both WASM packages, so build it on each target host; runtime proof
in this repository currently covers macOS arm64.

## Validation

Vitest uses jsdom for the application tests. Cypress uses the custom commands
in `cypress/support/`; CI also runs component tests with `component: true`.
Run `bun run test --run` and `bun run build` to verify a fresh setup. Run the
relevant tests and `bun run build` when changing application code. If Cypress
reports a missing binary, run `bunx cypress install` before running its tests.

For math-box changes:

```sh
cargo test --manifest-path wasmModules/math-box/Cargo.toml
```

See the [math-box README](wasmModules/math-box/README.md) for the implemented
syntax and test coverage, and its [benchmark report](wasmModules/math-box/BENCHMARK.md)
for validated measurements. `compare.mjs --write` emits a separate generated
report under `wasmModules/math-box/bench/COMPARISON.md`; it never replaces the
canonical benchmark. Use `--output <path>` for a temporary report.

## Documentation

- `README.md`: introduction, input syntax, keyboard shortcuts and selected
  usage examples, each in the original `<details>` / `<summary>` format.
- `docs/tools.md`: complete generated tool reference.
- `docs/`: focused user guides, including Local AI, terminal usage and settings.
- `DEVELOPER.md`: setup, commands, validation and maintenance.
- `wasmModules/math-box/README.md` and `BENCHMARK.md`: evaluator-specific
  behavior, limits and measurements.
- `public/llms.txt`: generated text reference, served at `/llms.txt`.

### Updating tools

`sourceManifest` in `src/modules/boxSources/index.ts` is also the
source for the interactive `/boxes` page, TUI source selection and generated
documentation. After adding a source or changing its metadata/options, run:

```sh
bun run docs:generate
bun run docs:check
```

Commit `docs/tools.md` and `public/llms.txt` with the source change. The
`static-checks` CI job checks both outputs on every PR without rewriting them.
The README stays hand-edited: add useful screenshots or usage tips inside a
matching `<details>` block, and link to the reference for the full inventory.

The generator reads only the static registry metadata with TypeScript syntax;
it does not load source implementations or execute browser components, WASM,
AI or network requests. Unsupported metadata/option expressions fail with the
expression to handle in `scripts/generate-tool-docs.mjs`.
Sources that delegate option parsing to a shared helper can expose
`optionKeys` referencing the same constant, as JSON Tools does.

The generator uses a pinned TypeScript 5.x parser under the `typescript-docs`
alias because TypeScript 7 no longer exports that parser API. The application
compiler remains TypeScript 7.

## Feedback collection

The optional central feedback receiver uses Firebase Functions and Firestore.
See [deployment, schema and JSONL export](docs/feedback-collection.md).
It requires separate backend deployment and App Check configuration.

## Deployment

The Firebase Hosting workflow deploys `main` after its quality jobs succeed.
The hosting configuration is in `firebase.json`; `.firebaserc` selects the
`magic-box-b8bdc` project.

To publish a preview, open **Actions → Deploy Firebase preview → Run workflow**
and select a branch that contains the preview workflow. It builds and tests the
selected branch, then updates the shared `manual-preview` channel. The preview
URL appears in the run summary and expires seven days after the last deployment.

For a manual deployment with access to that project, build the site first,
then use the Firebase CLI:

```sh
bun run build
npm install -g firebase-tools
firebase login
firebase deploy --only hosting
```

The repository already includes its Firebase configuration. `firebase init`
is only needed when configuring a different project, not for normal setup.

### Cloud settings

In the Magic Box Firebase project, enable the Google provider in Authentication
and add the site's hostname to Authorized domains. Deploy the owner-only backup
rules with `firebase deploy --only firestore:rules` before releasing the UI.
The Hosting workflow deploys the frontend separately.

Under Settings → Cloud settings, sign in and save a backup. Open the same account
in a second browser profile and apply the backup. To exercise conflict handling,
open the backup in both profiles, change and save it in one, then attempt to
replace it in the other. The second save should show the updated backup and
require a new choice. Restoring defaults and clearing local data affect only the
browser until the user explicitly saves again.

Run the access-rule and concurrent-save test against a local emulator with
`firebase emulators:exec --project demo-magic-box --only firestore 'bun run test --run src/features/cloud-settings/account.emulator.test.ts'`.
