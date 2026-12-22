import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { calculatedLevel } from '../pf2e/level.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), 'utf8'));

// Values from monster-lab's prototype/lvl.py on the same files (the JS matches it on every creature).
test('calculated_level of the fixtures matches the reference implementation', () => {
  assert.ok(Math.abs(calculatedLevel(fixture('wolf')).exact - 1.2199411614089493) < 1e-9);
  assert.ok(Math.abs(calculatedLevel(fixture('ancient_red_dragon')).exact - 20.123073484838695) < 1e-9);
});

const corpus = new URL('../../pfsrd2-data/monsters/', import.meta.url);
test('calculated_level matches the printed level on published creatures', { skip: !existsSync(corpus) && 'pfsrd2-data not checked out beside 521-engine' }, () => {
  const seen = new Set();
  let n = 0, exact = 0, within1 = 0;
  for (const file of readdirSync(corpus, { recursive: true }).filter((f) => f.endsWith('.json')).sort()) {
    const doc = JSON.parse(readFileSync(new URL(file, corpus), 'utf8'));
    const d = doc.stat_block.defense;
    const key = JSON.stringify([doc.name, doc.stat_block.creature_type.level, d.ac.value, d.hitpoints[0].hp]);
    if (seen.has(key)) continue; // reprints count once
    seen.add(key);
    const diff = Math.abs(calculatedLevel(doc).level - doc.stat_block.creature_type.level);
    n += 1; exact += diff === 0; within1 += diff <= 1;
  }
  assert.ok(n > 3000, `${n} creatures`);
  assert.ok(exact / n > 0.75, `exact ${exact}/${n}`);
  assert.ok(within1 / n > 0.98, `within 1 ${within1}/${n}`);
});
