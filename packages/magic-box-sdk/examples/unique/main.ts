import { defineBox } from '../../index.ts';

export default defineBox<{ ignoreCase: boolean }>({
  run({ input, params }) {
    const seen = new Set<string>();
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
