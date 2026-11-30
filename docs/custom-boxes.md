# Personal Box SDK draft

Personal Boxes run code selected by the user in their browser profile.
This draft defines the first version of the data contract. The
[SDK types](../packages/magic-box-sdk/index.ts) and
[deduplication fixture](../packages/magic-box-sdk/examples/unique/manifest.json)
can be reviewed before the editor, runtime and packaging tools are implemented.

## Manifest and directives

A package pairs a JSON manifest with one entry file. `apiVersion` selects the
host contract and `version` identifies the author's revision. The host prefixes
the manifest's stable ID with `personal:` internally. The primary directive and
each alias use the existing directive grammar and must be unique across personal
and built-in tools after case folding. Parameter names keep their original
spelling in `params`. The host lowercases the name when composing directive keys
such as `my-unique-ignorecase` and checks those keys for collisions too.

The host resolves parameter values in order from the input directive to the
saved value to the manifest default. The editor and directive parser validate
against the same field definitions. Omit an optional parameter with no value.
Reject missing required parameters, non-finite numbers, values outside a
declared inclusive range, and choices outside the declared list.

## Execution and results

The host snapshots the time in milliseconds, locale and offset before each
run. It passes only the directive-stripped input, validated parameters and
that context. JS and TS export a `defineBox` definition whose synchronous
`run` returns an array of zero or more results.

Each result uses a declared template ID, a title, a plaintext copy value and
JSON data. The host reads own properties at literal path segments. A text or
key-value field accepts scalars. Code fields accept strings. Table rows are
an array of objects and column bindings start at each row. The host validates
the data and bindings before rendering. Clipboard, paste-back and expand
actions belong to the host.

For the WASM prototype, use a UTF-8 JSON request and response with the same
shapes as JS and TS. The proposed exports are `memory`, `alloc(length) → ptr`,
`run(ptr, length) → i64`, and `dealloc(ptr, length)`. The `run` result packs the
response pointer in the high 32 bits and the byte length in the low 32 bits.
The host allocates the request and the guest allocates a distinct response.
The host checks both ranges against current memory before access. It copies
the response out before freeing both allocations and terminates the run on
invalid output. The prototype will validate a bounded memory declaration and
an empty import list before instantiation.

## Host integration

Import and draft edits validate data. Only a deliberate trial run or user
dispatch of an enabled tool executes code. For JS and TS, prototype a dedicated
worker with a QuickJS runtime that exposes the SDK data interface, an engine
memory limit and interrupt handler. The worker lifetime enforces a deadline
even if the runtime fails to return. Measure engine and compiler startup and
choose package, input, output, result-count and memory limits before enabling
execution in the app. See the [QuickJS embedding API](https://bellard.org/quickjs/quickjs.html#QuickJS-C-API).

Keep scripts, parameter values and fixtures in IndexedDB scoped to the
browser profile. Keep personal tool contents, inputs and outputs out of cloud
settings, feedback and telemetry. Activate an updated package only after a
successful trial run, and keep the previous active version on failure.

## Check the draft fixture

```sh
node --test packages/magic-box-sdk/examples/unique/unique.test.mjs
```

The checked fixture runs the JavaScript and TypeScript examples with the same
request and expected result. The WASM runtime and its matching example are the
next additions to this contract.
