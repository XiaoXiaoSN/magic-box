import { deepStrictEqual } from 'node:assert';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { parsePackage } from './schema';

const [command, path, out] = process.argv.slice(2);
if (command === 'validate' && path) {
  parsePackage(await readFile(path, 'utf8'));
} else if (command === 'test' && path && out) {
  const pkg = parsePackage(await readFile(path, 'utf8'));
  const fixture = JSON.parse(await readFile(out, 'utf8'));
  const worker = new Worker(
    new URL('./personal.worker.ts', import.meta.url).href,
  );
  try {
    const actual = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Worker timed out')), 8000);
      worker.onmessage = ({ data }) => {
        clearTimeout(timer);
        if (data.error !== undefined) reject(Error(data.error));
        else resolve(data.results);
      };
      worker.onerror = () => {
        clearTimeout(timer);
        reject(Error('Worker failed'));
      };
      worker.postMessage({ pkg, request: fixture.request });
    });
    deepStrictEqual(actual, fixture.expected);
  } finally {
    worker.terminate();
  }
} else if (command === 'pack' && path && out) {
  const manifest = JSON.parse(await readFile(path, 'utf8'));
  if (
    typeof manifest.entry !== 'string' ||
    manifest.entry !== basename(manifest.entry) ||
    ['.', '..'].includes(manifest.entry)
  )
    throw Error('Entry must be a filename');
  const content = await readFile(join(dirname(path), manifest.entry));
  const pkg = {
    manifest,
    source: content.toString(manifest.runtime === 'wasm' ? 'base64' : 'utf8'),
  };
  const json = `${JSON.stringify(pkg, null, 2)}\n`;
  parsePackage(json);
  await writeFile(out, json);
} else if (command === 'types' && path && out) {
  const manifest = JSON.parse(await readFile(path, 'utf8'));
  parsePackage(JSON.stringify({ manifest, source: 'placeholder' }));
  await writeFile(
    out,
    'export declare const manifest: ' +
      JSON.stringify(manifest, null, 2) +
      ';\n',
  );
} else
  throw Error(
    'Usage: bun run sdk pack manifest.json output.box.json | validate file.box.json | test file.box.json fixture.json | types manifest.json output.d.ts',
  );
