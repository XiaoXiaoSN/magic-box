# Personal Box SDK v1 contract

Personal Boxes run code selected by the user in their browser profile. The
[SDK types](../packages/magic-box-sdk/index.ts) define the author contract
used by the browser runtime and the bundled examples.

## Manifest and execution

A package pairs an `apiVersion: 1` manifest with an entry file. The manifest
declares its operations, parameters, named templates, and cards. Each operation
has a primary directive and can declare aliases. The host runs matching
operations in manifest order, at most once per operation. Operation and
parameter directives use the lowercase `my-` prefix and must be unique.

The host resolves parameter values from the explicit directive value, the saved
form value, then the manifest default. A parameter without a default must be
required. When an operation declares `valueParam`, its directive can supply that
parameter value. A bare operation directive only selects the operation.

JS and TS entry modules export an object with `run(request, box)`. The request
includes the directive-stripped input, operation ID, validated parameters, and
the host's time, locale, timezone, and preview context. Return zero or more
results, synchronously or from a Promise that settles in the runtime.

## Cards and results

Each card declares its title and presentation as text, code, or a named template.
Templates declare named data fields and bind blocks to those fields. The host
validates the selected card and its data before rendering.

Use `box.result(card, plaintextOutput, options)` for a successful card and
`box.error(card, message, options)` for a diagnostic. Successful template cards
include the declared `data` fields. Multiple results with the same card ID in
one operation require distinct instance keys. Clipboard, paste-back, and
expansion belong to the host.

The [Base32 example](../examples/personal-boxes/base32/main.ts) declares separate
encode and decode operations. Given `1890` and the directives `::my-base32`,
`::my-base32encode`, and `::my-base32decode`, the two encode aliases produce
one success card and decode produces one error card.

## WASM ABI and host boundary

WASM uses the same UTF-8 JSON request and result shapes. Each call creates a new
instance with no imports. Exports are `memory`, `alloc(i32) -> i32`, and
`run(ptr: i32, len: i32) -> i64`. The return value packs the output pointer in
the high 32 bits and its byte length in the low 32 bits. The host checks ranges
before accessing memory, reads the response, and drops the instance. Modules
declare one wasm32 memory with a maximum of 256 pages and may declare one
funcref table with a maximum of 4096 elements.

Importing and editing validates data. Only a deliberate trial run or explicit
dispatch executes code. JS and TS use a dedicated QuickJS worker with memory
and execution limits. WASM runs in a worker that the host can terminate.
Keep personal scripts, parameters, inputs, and results in the browser profile.

## Verify the contract

```sh
node --test packages/magic-box-sdk/contract.test.mjs
bunx --no-install tsc -p examples/personal-boxes/ts/tsconfig.json
```

The fixture checks identical JavaScript and TypeScript deduplication results and
the Base32 alias and partial-error case.
