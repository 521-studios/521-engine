import { test } from 'node:test';
import assert from 'node:assert/strict';
import { degreeOf } from '../pf2e/degrees.js';

const at = (total, die, adjustments, traits) => degreeOf({ total, dc: 20, die, adjustments, traits });
const BRAVERY = { id: 'bravery', from: 'success', to: 'critical_success', traits: ['fear'] };
const HARDENED = { id: 'battle-hardened', from: 'success', to: 'critical_success' };

test('degreeOf: the boundaries at DC, DC-1, DC+10, DC-10 and DC-9 (Player Core p. 401)', () => {
  assert.deepEqual([30, 29, 20, 19, 11, 10].map((t) => at(t)), ['critical_success', 'success', 'success', 'failure', 'failure', 'critical_failure']);
});

test('degreeOf: a natural 20 or 1 is a step at each degree, never past either end; no die, no step', () => {
  assert.deepEqual([30, 20, 19, 10].map((t) => at(t, 20)), ['critical_success', 'critical_success', 'success', 'failure']);
  assert.deepEqual([30, 20, 19, 10].map((t) => at(t, 1)), ['success', 'failure', 'critical_failure', 'critical_failure']);
  assert.deepEqual([30, 20, 19, 10].map((t) => at(t, 10)), ['critical_success', 'success', 'failure', 'critical_failure']);
});

test('degreeOf: an entry applies to the degree after the natural step, once, the best to winning; traits must all be there', () => {
  assert.equal(at(19, 20, [HARDENED]), 'critical_success', 'a natural 20 makes a failure a success, which Battle Hardened makes critical');
  assert.deepEqual([at(25, 10, [BRAVERY], ['fear', 'mental']), at(25, 10, [BRAVERY], ['mental']), at(25, 10, [BRAVERY])], ['critical_success', 'success', 'success']);
  assert.equal(at(15, 10, [{ from: 'failure', to: 'success' }, HARDENED]), 'success', 'never chained');
  assert.equal(at(15, 10, [{ from: 'failure', to: 'success' }, { from: 'failure', to: 'critical_success' }]), 'critical_success', 'the best to');
  assert.equal(at(25, 10, [HARDENED, { ...HARDENED, id: 'other' }]), 'critical_success', 'the same upgrade twice gives it once');
  assert.equal(at(25, 10, [{ from: 'success', to: 'failure' }]), 'failure', 'an entry may lower');
  assert.equal(at(25, 10, [{ from: 'success', to: 'success', traits: ['disease', 'poison'] }, { from: 'success', to: 'critical_success', traits: ['disease', 'poison'] }], ['poison']), 'success', 'all of its traits');
});
