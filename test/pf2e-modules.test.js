import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { MODULES } from '../pf2e/modules.js';

test('each module id is the hash of its source', () => {
  for (const [id, fn] of Object.entries(MODULES)) {
    assert.equal(id, `cmp:${createHash('sha256').update(fn.toString()).digest('hex').slice(0, 12)}`);
  }
});
