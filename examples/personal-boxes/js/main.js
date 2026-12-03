export default {
  run({ input, params }, box) {
    const seen = new Set();
    const lines = input.split(/\r?\n/).filter((line) => {
      if (!line) return false;
      const key = params.ignoreCase
        ? line.replace(/[A-Z]/g, (c) => c.toLowerCase())
        : line;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const body = lines.join('\n');
    return [box.result('lines', body, { data: { count: lines.length, body } })];
  },
};
