// Each invocation owns one instance and drops its entire memory on completion.
export async function runWasm(
  source: string,
  request: string,
): Promise<string> {
  if (source.length > 1_000_000) throw Error('WASM module too large');
  const bytes = Uint8Array.from(atob(source), (c) => c.charCodeAt(0));
  // Check declared allocation limits before instantiation (including the start function).
  // V1 accepts a single wasm32 memory and MVP funcref tables.
  let i = 8;
  function uint() {
    let n = 0;
    for (let shift = 0; shift < 35; shift += 7) {
      const b = bytes[i++];
      if (b === undefined) break;
      n += (b & 127) * 2 ** shift;
      if (b < 128) return n;
    }
    throw Error('Invalid WASM integer');
  }
  function limits(cap: number) {
    if (uint() !== 1) throw Error('Declare a WASM maximum');
    const min = uint(),
      max = uint();
    if (min > max || max > cap) throw Error('WASM allocation limit exceeded');
  }
  while (i < bytes.length) {
    const section = bytes[i++];
    const size = uint();
    const end = i + size;
    if (end > bytes.length) throw Error('Invalid WASM section');
    if (section === 2 && uint() !== 0) throw Error('WASM imports are disabled');
    if (section === 4) {
      const n = uint();
      if (n > 1) throw Error('Too many tables');
      if (n) {
        if (bytes[i++] !== 0x70) throw Error('Expected funcref');
        limits(4096);
      }
    }
    if (section === 5) {
      if (uint() !== 1) throw Error('Expected one memory');
      limits(256);
    }
    if (i > end) throw Error('Invalid WASM section');
    i = end;
  }
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const { memory, alloc, run } = instance.exports;
  if (
    !(memory instanceof WebAssembly.Memory) ||
    typeof alloc !== 'function' ||
    typeof run !== 'function'
  )
    throw Error('Expected memory, alloc and run exports');
  const input = new TextEncoder().encode(request);
  const ptr = alloc(input.length) >>> 0;
  new Uint8Array(memory.buffer, ptr, input.length).set(input);
  const packed = run(ptr, input.length);
  if (typeof packed !== 'bigint') throw Error('Expected i64 result');
  const start = Number(BigInt.asUintN(64, packed) >> 32n),
    size = Number(packed & 0xffffffffn);
  if (size > 262144) throw Error('WASM output exceeds limit');
  return new TextDecoder('utf-8', { fatal: true }).decode(
    new Uint8Array(memory.buffer, start, size),
  );
}
