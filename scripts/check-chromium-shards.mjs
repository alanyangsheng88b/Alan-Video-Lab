// Fail closed if sharding silently loses or duplicates a browser acceptance case.
// Inputs are native Playwright JSON reports; --list provides the full expected
// selection without starting a browser. Blob merge restores the original aggregate.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const paths = process.argv.slice(2);
assert.equal(paths.length, 4, 'expected: full-list shard-1 shard-2 merged-report');
const reports = paths.map(p => JSON.parse(readFileSync(p, 'utf8')));

function collect(report) {
  const records = new Map(), files = new Set();
  function walk(suite) {
    for (const spec of suite.specs ?? []) {
      assert.ok(spec.id && spec.file && Number.isInteger(spec.line), 'invalid case identity');
      files.add(spec.file);
      for (const test of spec.tests ?? []) {
        assert.equal(test.projectName, 'chromium');
        const key = JSON.stringify([spec.id, test.projectName]);
        assert.ok(!records.has(key), 'duplicate case: ' + key);
        records.set(key, JSON.stringify([spec.file, spec.line, spec.column, spec.title]));
      }
    }
    for (const child of suite.suites ?? []) walk(child);
  }
  for (const root of report.suites ?? []) walk(root);
  assert.ok(records.size > 0, 'empty Playwright selection');
  return {records, files};
}
const [expected, first, second, merged] = reports.map(collect);
for (const f of first.files) assert.ok(!second.files.has(f), 'spec overlaps two shards: ' + f);
for (const k of first.records.keys()) assert.ok(!second.records.has(k), 'case overlaps two shards: ' + k);
const union = new Map([...first.records, ...second.records]);
function sameCases(actual, label) {
  assert.equal(actual.size, expected.records.size, label + ': case count');
  for (const [k, record] of expected.records)
    assert.equal(actual.get(k), record, label + ': changed/missing identity ' + record);
}
sameCases(union, 'shard coverage');
sameCases(merged.records, 'native merge');
assert.ok([...union.values()].some(v => JSON.parse(v)[0].endsWith('browser-audio.spec.ts')), 'missing actual audio probe cases');
console.log(JSON.stringify({
  expected: expected.records.size, first: first.records.size, second: second.records.size,
  merged: merged.records.size, disjointFiles: true,
}, null, 2));
