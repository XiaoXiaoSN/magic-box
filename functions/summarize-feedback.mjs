import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { isFeedbackSample } from './schema.js';

const [path, ...extra] = process.argv.slice(2);
if (!path || extra.length > 0) {
  console.error('Usage: npm run summarize:feedback -- FILE.jsonl');
  process.exit(2);
}

const versions = new Map();
const seen = new Set();
let lineNumber = 0;

try {
  const lines = createInterface({
    input: createReadStream(path),
    crlfDelay: Infinity,
  });
  for await (const line of lines) {
    lineNumber += 1;
    if (line.trim() === '') continue;

    let sample;
    try {
      const { receivedAt, ...data } = JSON.parse(line);
      if (isFeedbackSample(data)) sample = data;
    } catch {
      // JSON parse errors can quote raw input. Report only the line number.
    }
    if (!sample)
      throw new Error(`Invalid feedback sample on line ${lineNumber}.`);

    const id = sample.id.toLowerCase();
    if (seen.has(id)) continue;
    seen.add(id);

    let summary = versions.get(sample.appVersion);
    if (!summary) {
      summary = {
        appVersion: sample.appVersion,
        samples: 0,
        selectionSamples: 0,
        expectationsWithoutCandidates: 0,
        expectationsWithCandidates: 0,
        selectionsByTool: new Map(),
      };
      versions.set(sample.appVersion, summary);
    }
    summary.samples += 1;
    if (sample.kind === 'selection') {
      const { sourceId } = sample.candidates.find(
        (candidate) => candidate.id === sample.selectedCandidateId,
      );
      const counts = summary.selectionsByTool;
      counts.set(sourceId, (counts.get(sourceId) ?? 0) + 1);
      summary.selectionSamples += 1;
    } else if (sample.candidates.length === 0) {
      summary.expectationsWithoutCandidates += 1;
    } else {
      summary.expectationsWithCandidates += 1;
    }
  }

  const byAppVersion = [...versions.keys()].sort().map((version) => {
    const { selectionsByTool, ...counts } = versions.get(version);
    return {
      ...counts,
      selectionsByTool: Object.fromEntries([...selectionsByTool].sort()),
    };
  });
  console.log(
    JSON.stringify({ voluntarySamples: seen.size, byAppVersion }, null, 2),
  );
} catch (error) {
  console.error(
    error.code
      ? `Could not read the feedback file (${error.code}).`
      : error.message,
  );
  process.exitCode = 1;
}
