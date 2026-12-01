import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { sample } from './fixtures.mjs';

const script = fileURLToPath(
  new URL('../summarize-feedback.mjs', import.meta.url),
);

function withExport(context, content) {
  const dir = mkdtempSync(join(tmpdir(), 'magic-box-feedback-'));
  context.after(() => rmSync(dir, { recursive: true }));
  const path = join(dir, 'feedback.jsonl');
  writeFileSync(path, content);
  return path;
}

test('summarizes voluntary samples by app version without exposing sample text', (context) => {
  const selected = {
    ...sample(),
    input: 'private input',
    comment: 'private comment',
    receivedAt: '2026-10-29T08:00:01.000Z',
  };
  const expectation = {
    ...selected,
    kind: 'expectation',
    selectedCandidateId: null,
    expectedOutput: 'private expected output',
  };
  const samples = [
    selected,
    selected,
    {
      ...expectation,
      id: '8f984c03-0d3c-4ca4-a3ab-2875014a280d',
      candidates: [],
    },
    { ...expectation, id: '8f984c03-0d3c-4ca4-a3ab-2875014a280e' },
    {
      ...selected,
      appVersion: '0.3.0-test',
      id: '8f984c03-0d3c-4ca4-a3ab-2875014a280f',
    },
  ];
  const path = withExport(
    context,
    samples.map((row) => JSON.stringify(row)).join('\n'),
  );
  const output = execFileSync(process.execPath, [script, path], {
    encoding: 'utf8',
  });
  assert.deepEqual(JSON.parse(output), {
    voluntarySamples: 4,
    byAppVersion: [
      {
        appVersion: '0.2.0-test',
        samples: 3,
        selectionSamples: 1,
        expectationsWithoutCandidates: 1,
        expectationsWithCandidates: 1,
        selectionsByTool: { math: 1 },
      },
      {
        appVersion: '0.3.0-test',
        samples: 1,
        selectionSamples: 1,
        expectationsWithoutCandidates: 0,
        expectationsWithCandidates: 0,
        selectionsByTool: { math: 1 },
      },
    ],
  });
});

test('reports empty exports and omits raw data from parse errors', (context) => {
  const path = withExport(context, '');
  const output = execFileSync(process.execPath, [script, path], {
    encoding: 'utf8',
  });
  assert.deepEqual(JSON.parse(output), {
    voluntarySamples: 0,
    byAppVersion: [],
  });

  writeFileSync(path, '\nprivate invalid input');
  const result = spawnSync(process.execPath, [script, path], {
    encoding: 'utf8',
  });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, 'Invalid feedback sample on line 2.\n');
});
