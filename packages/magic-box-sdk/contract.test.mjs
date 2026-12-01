import assert from 'node:assert/strict';
import test from 'node:test';
import base32 from '../../examples/personal-boxes/base32/main.ts';
import base32Manifest from '../../examples/personal-boxes/base32/manifest.json' with {
  type: 'json',
};
import uniqueJs from '../../examples/personal-boxes/js/main.js';
import uniqueTs from '../../examples/personal-boxes/ts/main.ts';
import uniqueFixture from '../../examples/personal-boxes/unique.test.json' with {
  type: 'json',
};

const box = {
  result: (card, plaintextOutput, options) => ({
    ...options,
    status: 'ok',
    card,
    plaintextOutput,
  }),
  error: (card, message, options) => ({
    ...options,
    status: 'error',
    card,
    message,
  }),
};

test('JS and TS agree on the unique-lines request and results', async () => {
  const { request, expected } = uniqueFixture;
  assert.deepEqual(await uniqueJs.run(request, box), expected);
  assert.deepEqual(await uniqueTs.run(request, box), expected);
});

test('Base32 aliases dispatch once and decode failure preserves encode', async () => {
  const directives = new Set([
    'my-base32',
    'my-base32encode',
    'my-base32decode',
  ]);
  const results = [];
  for (const { id, directive, aliases = [] } of base32Manifest.operations) {
    if (![directive, ...aliases].some((key) => directives.has(key))) continue;
    results.push(
      ...(await base32.run(
        { ...uniqueFixture.request, input: '1890', operation: id, params: {} },
        box,
      )),
    );
  }

  assert.deepEqual(results, [
    { status: 'ok', card: 'encoded', plaintextOutput: 'GE4DSMA=' },
    { status: 'error', card: 'decoded', message: 'invalid Base32 character' },
  ]);
});
