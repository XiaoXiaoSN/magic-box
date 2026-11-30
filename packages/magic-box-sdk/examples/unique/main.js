import { defineBox } from '../../index.ts';

export default defineBox({
  run({ input, params }) {
    const seen = new Set();
    const unique = input.split(/\r?\n/).filter((line) => {
      if (!line) return false;
      const key = params.ignoreCase ? line.toLowerCase() : line;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const lines = unique.join('\n');
    return [
      {
        title: 'Unique lines',
        plaintextOutput: lines,
        templateId: 'summary',
        data: { count: unique.length, lines },
      },
    ];
  },
});
