import variant from '@jitl/quickjs-singlefile-browser-release-sync';
import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core';
import { transform } from 'sucrase';
import { type Package, parseResults } from './schema';
import { runWasm } from './wasm';

const engine = () => newQuickJSWASMModuleFromVariant(variant);
let modulePromise: ReturnType<typeof engine> | undefined;
export async function execute(pkg: Package, request: unknown) {
  const json = JSON.stringify(request);
  if (pkg.manifest.runtime === 'wasm')
    return parseResults(pkg.manifest, await runWasm(pkg.source, json));
  const { code } = transform(pkg.source, {
    transforms:
      pkg.manifest.runtime === 'ts' ? ['typescript', 'imports'] : ['imports'],
    filePath: pkg.manifest.entry,
  });
  modulePromise ??= engine();
  const wasm = await modulePromise;
  const vm = wasm.newContext();
  const deadline = Date.now() + 1500;
  vm.runtime.setMemoryLimit(16 * 1024 * 1024);
  vm.runtime.setMaxStackSize(512 * 1024);
  vm.runtime.setInterruptHandler(() => Date.now() > deadline);
  try {
    const script = [
      'const exports = {}; const module = {exports};',
      'const box={result:(card,plaintextOutput,extra={})=>({...extra,status:"ok",card,plaintextOutput}),error:(card,message,extra={})=>({...extra,status:"error",card,message})};',
      'function require(id){if(id==="magic-box-sdk")return {defineManifest:m=>m,defineTemplate:(fields,blocks)=>({fields,blocks})};throw Error("Unsupported import: "+id)}',
      '(function(module, exports, require){',
      code,
      '})(module, exports, require);',
      'const entry=module.exports.default??module.exports;',
      'let output;let failure;',
      'Promise.resolve(entry.run(JSON.parse(' +
        JSON.stringify(json) +
        '),box)).then(value=>{output=JSON.stringify(value)},err=>{failure=String(err)});',
    ].join('\n');
    function evaluate(source: string) {
      const evaluated = vm.evalCode(source, pkg.manifest.entry, {
        type: 'global',
      });
      if (evaluated.error) {
        if (vm.typeof(evaluated.error) !== 'object') {
          evaluated.error.dispose();
          throw Error('Script failed');
        }
        const message = vm.getProp(evaluated.error, 'message');
        try {
          throw Error(
            vm.typeof(message) === 'string'
              ? vm.getString(message).slice(0, 512)
              : 'Script failed',
          );
        } finally {
          message.dispose();
          evaluated.error.dispose();
        }
      }
      return evaluated.value;
    }
    evaluate(script).dispose();
    while (vm.runtime.hasPendingJob()) {
      if (Date.now() > deadline) throw Error('Script timed out');
      const jobs = vm.runtime.executePendingJobs(32);
      if (jobs.error) {
        jobs.error.dispose();
        throw Error('Script job failed');
      }
    }
    const value = evaluate(
      'if(failure!==undefined)throw Error(failure);if(typeof output!=="string"||output.length>262144)throw Error("Missing or oversized output");output',
    );
    try {
      return parseResults(pkg.manifest, vm.getString(value));
    } finally {
      value.dispose();
    }
  } finally {
    vm.dispose();
  }
}
