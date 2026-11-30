import assert from 'node:assert/strict';
import test from 'node:test';
import js from './main.js';
import ts from './main.ts';
import fixture from './manifest.json' with { type: 'json' };

for (const { name, request, expected } of fixture.tests) {
  test(`JS and TS match the manifest fixture for ${name}`, () => {
    assert.deepEqual(js.run(request), expected);
    assert.deepEqual(ts.run(request), expected);
  });
}
