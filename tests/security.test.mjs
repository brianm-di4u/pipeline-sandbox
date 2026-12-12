import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {evaluateGate} from '../.pipeline/lib/gate-core.mjs';
import {freshnessOf, cleanFreshness} from '../.pipeline/lib/freshness.mjs';

const text = (p) => fs.readFileSync(p, 'utf8').replace(/^ *#.*$/gm, '');
const config = JSON.parse(text('pipeline.config.json'));
const path = 'src/math.js';
const check = (verify, opts = {}) => evaluateGate({
  config, pr: { author: config.admins[0], base: 'main', body: '', draft: false },
  changes: [{ path, status: 'M' }], hash: 'a'.repeat(64), cleanRevert: true, verify, ...opts,
});

test('a verified clean revert still needs successful checks', () => {
  assert.notEqual(check('success', { pr: { author: 'external-test-user', base: 'main', body: '' } }).conclusion, 'success');
  assert.equal(check('success').conclusion, 'success');
  for (const s of ['failure','skipped','missing','pending']) {
    assert.notEqual(check(s).conclusion, 'success');
  }
  assert.notEqual(check('success', { cleanRevert: false }).conclusion, 'success');
});

test('overlapping changes make an old verification stale', () => {
  const freshness = freshnessOf(cleanFreshness(config.freshness), [path], [path]);
  assert.equal(freshness.stale, true);
  assert.notEqual(check('success', { freshness }).conclusion, 'success');
});

test('fork code runs without publish credentials and the gate uses the trusted base', () => {
  const ci = text('.github/workflows/ci.yml');
  const gate = text('.github/workflows/gate.yml');
  assert.match(ci, /^  pull_request:/m);
  assert.doesNotMatch(ci, /pull_request_target:|: write\b|secrets\./);
  assert.match(gate, /ref: .*github\.event\.repository\.default_branch/);
  assert.match(gate, /persist-credentials: false/);
  assert.doesNotMatch(gate, /ref: .*pull_request\.head/);
  const release = text('.github/workflows/release.yml');
  assert.doesNotMatch(release, /pull_request.*:|secrets\./);
  assert.match(release, /--verify-tag/);
});
