import type { BoxModule } from 'magic-box-sdk';
import type { manifest } from './types';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

// reverse lookup: char → 5-bit value
const DECODE_MAP: Record<string, number> = {};
for (let i = 0; i < ALPHABET.length; i++) {
  DECODE_MAP[ALPHABET[i]] = i;
}

/** Encode arbitrary UTF-8 text to RFC 4648 Base32 with '=' padding. */
function base32Encode(input: string): string {
  const bytes = Array.from(
    encodeURIComponent(input.toWellFormed()).replace(
      /%([A-Fa-f0-9]{2})/g,
      (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)),
    ),
    (c) => c.charCodeAt(0),
  );
  let bits = 0;
  let accumulator = 0;
  let output = '';

  for (const byte of bytes) {
    accumulator = (accumulator << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      output += ALPHABET[(accumulator >> bits) & 0x1f];
    }
  }

  // flush remaining bits (left-aligned in the 5-bit window)
  if (bits > 0) {
    output += ALPHABET[(accumulator << (5 - bits)) & 0x1f];
  }

  // pad to a multiple of 8 per RFC 4648 §6
  while (output.length % 8 !== 0) {
    output += '=';
  }

  return output;
}

/** Decode RFC 4648 Base32 back to bytes, or throw on invalid input. */
function base32Decode(input: string): Uint8Array {
  // strip whitespace and validate RFC 4648 quantum length before decoding
  const compact = input.replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z2-7]*={0,6}$/.test(compact)) {
    throw new Error('invalid Base32 character');
  }
  const paddingMatch = /=+$/.exec(compact);
  const paddingLength = paddingMatch?.[0].length ?? 0;
  const normalised = paddingLength ? compact.slice(0, -paddingLength) : compact;
  const remainder = normalised.length % 8;
  if (remainder === 1 || remainder === 3 || remainder === 6) {
    throw new Error('invalid Base32 length');
  }
  const expectedPadding = (8 - remainder) % 8;
  if (paddingLength > 0 && paddingLength !== expectedPadding) {
    throw new Error('invalid Base32 length');
  }

  let bits = 0;
  let accumulator = 0;
  const bytes: number[] = [];

  for (const ch of normalised) {
    const val = DECODE_MAP[ch];
    if (val === undefined) {
      throw new Error(`invalid Base32 character: '${ch}'`);
    }
    accumulator = (accumulator << 5) | val;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((accumulator >> bits) & 0xff);
    }
  }

  return new Uint8Array(bytes);
}

function displayBytes(bytes: Uint8Array): string {
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
  try {
    const text = decodeURIComponent(hex.map((b) => `%${b}`).join(''));
    if (
      Array.from(text).every((c) => {
        const n = c.codePointAt(0)!;
        return [9, 10, 13].includes(n) || (n >= 32 && (n < 127 || n > 159));
      })
    )
      return text;
  } catch {
    /* Show the original bytes below. */
  }
  return `<binary ${bytes.length} bytes> (hex: ${hex.join('')})`;
}
export default {
  run({ input, operation }, box) {
    if (operation === 'encode')
      return [box.result('encoded', base32Encode(input))];
    try {
      return [box.result('decoded', displayBytes(base32Decode(input)))];
    } catch (e) {
      return [
        box.error('decoded', e instanceof Error ? e.message : 'Invalid Base32'),
      ];
    }
  },
} satisfies BoxModule<typeof manifest>;
