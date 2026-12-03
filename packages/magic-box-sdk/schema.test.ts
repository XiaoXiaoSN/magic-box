import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePackage, parseResults } from './schema';
import { runWasm } from './wasm';

const raw = readFileSync(
  'public/examples/personal-boxes/unique-wasm.box.json',
  'utf8',
);
const pkg = parsePackage(raw);
describe('personal box v1', () => {
  it('reads the Rust example through the UTF-8 JSON ABI', async () => {
    const text = await runWasm(
      pkg.source,
      JSON.stringify({
        input: 'A\na\n世界',
        params: { ignoreCase: true },
        operation: 'unique',
      }),
    );
    expect(parseResults(pkg.manifest, text)).toEqual([
      {
        status: 'ok',
        card: 'lines',
        plaintextOutput: 'A\n世界',
        data: { count: 2, body: 'A\n世界' },
      },
    ]);
  });
  it('reports a field with the wrong type', () => {
    expect(() =>
      parseResults(
        pkg.manifest,
        JSON.stringify([
          {
            card: 'lines',
            status: 'ok',
            plaintextOutput: 'ok',
            data: { count: 'two', body: 'ok' },
          },
        ]),
      ),
    ).toThrow('count');
  });
  it('rejects conflicting directives on import', () => {
    const bad = JSON.parse(raw);
    bad.manifest.operations.push(bad.manifest.operations[0]);
    expect(() => parsePackage(JSON.stringify(bad))).toThrow('Duplicate');
  });
  it('restores saved parameter values while accepting packages without them', () => {
    const backup = JSON.stringify({ ...pkg, params: { ignoreCase: false } });
    expect(parsePackage(backup).params).toEqual({ ignoreCase: false });
    expect(parsePackage(raw).params).toBeUndefined();
    expect(() =>
      parsePackage(JSON.stringify({ ...pkg, params: { missing: true } })),
    ).toThrow('Unknown parameter: missing');
    expect(() =>
      parsePackage(JSON.stringify({ ...pkg, params: { ignoreCase: 'maybe' } })),
    ).toThrow('Invalid parameter: ignoreCase');
  });
  it('preserves independent error cards', () => {
    expect(
      parseResults(
        pkg.manifest,
        '[{"status":"error","card":"lines","message":"Invalid input"}]',
      )[0].status,
    ).toBe('error');
  });
});
