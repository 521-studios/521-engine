// Every template and family file on six creatures, and each of their options once, give the results recorded in
// test/fixtures/template-results (qn7m4). goja/main.go checks the same hashes, since production runs the engine there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyTemplateResult } from '../pf2e/templates.js';
import { changes, run } from '../tools/template-results.mjs';

const read = (name) => JSON.parse(readFileSync(new URL(`fixtures/template-results/${name}`, import.meta.url), 'utf8'));

test('every template, family and option gives its recorded result', () => {
  const recorded = read('results.json');
  const { results, idle } = run();
  const differ = [...new Set([...Object.keys(recorded), ...Object.keys(results)])].filter((k) => recorded[k] !== results[k]);
  assert.deepEqual(differ.slice(0, 10), [], `${differ.length} results differ: see node tools/template-results.mjs diff, then record`);
  assert.deepEqual(idle, Object.keys(read('index.json').unchanged), 'an option that changes nothing needs a creature it changes, or a reason');
});

test('a result that changes is caught, in the creature or only in its patches', () => {
  const recorded = read('results.json');
  const caught = (change) => Object.entries(run((...args) => { const r = applyTemplateResult(...args); change(r); return r; }).results).filter(([k, h]) => recorded[k] !== h).length;
  assert.ok(caught((r) => { r.creature.stat_block.defense.ac.value += 1; }) > 1000);
  assert.ok(caught((r) => { if (r.patch_doc.applied_patches) r.patch_doc.applied_patches[0].text = 'x'; }) > 500);
  assert.ok(Object.entries(run((c, t, s, o) => applyTemplateResult(c, t, s, { ...o, warn: () => {} })).results).some(([k, h]) => recorded[k] !== h), 'a warning that goes');
});

test("the diff a reviewer reads goes by name, and misses nothing", () => {
  const l = (...names) => ({ list: names.map((name) => ({ name, n: 1 })) });
  assert.deepEqual(changes(l('a', 'b', 'c'), l('b', 'c')), [['/list/*', 'removed', { name: 'a', n: 1 }, undefined]]);
  assert.deepEqual(changes(l('a', 'b'), l('b', 'a')).map((c) => c[1]), ['order']);
  assert.deepEqual(changes(l('a', 'a'), l('a')).map((c) => c[1]), ['removed'], 'two of one name: by place');
  assert.deepEqual(changes({ x: 1, y: [1, 2] }, { x: '1', y: [1, 3, 4] }), [['/x', 'text', 1, '1'], ['/y/*', 'number', 2, 3], ['/y/*', 'added', undefined, 4]]);
  assert.deepEqual(changes({ x: null }, { x: { n: 1 } }).map((c) => c[1]), ['changed']);
  assert.deepEqual(changes({ a: 1, b: 2 }, { b: 3, a: 1 }).map((c) => c[1]), ['number', 'order'], 'a reorder beside an edit');
  assert.deepEqual(changes({ list: [] }, l('constructor')).map((c) => c[1]), ['added']);
});

// A field the engine doesn't know stays on every list entry it keeps: Monster Lab finds its own edits again by lab_id
// (Go's TestApply_KeepsForeignFieldsOnItems). An id may go only if no entry of that name is left in that list.
test('a field the engine does not know stays on what every template and option keeps', () => {
  const entries = (v, path, fn) => {
    if (Array.isArray(v)) v.forEach((x) => { if (typeof x?.name === 'string') fn(x, `${path} ${x.name}`); entries(x, `${path}[${x?.name ?? ''}]`, fn); });
    else if (typeof v === 'object' && v !== null) for (const [k, x] of Object.entries(v)) entries(x, `${path}.${k}`, fn);
  };
  const stamped = new Map();
  const lost = new Set();
  let kept = 0;
  run((creature, template, selections, options) => {
    if (!stamped.has(creature)) {
      const doc = JSON.parse(JSON.stringify(creature));
      const at = new Map();
      entries(doc.stat_block, '', (x, key) => { x.lab_id = `lab-${at.size}`; at.set(x.lab_id, key); });
      stamped.set(creature, [doc, at]);
    }
    const [doc, at] = stamped.get(creature);
    const ids = new Set();
    const keys = new Set();
    // A spell swap puts another spell in the entry's place.
    if (!selections.some((s) => s.spell_swaps)) {
      entries(applyTemplateResult(doc, template, selections, options).creature.stat_block, '', (x, key) => { ids.add(x.lab_id); keys.add(key); });
      for (const [id, key] of at) if (ids.has(id)) kept += 1; else if (keys.has(key)) lost.add(`${template.name} on ${creature.name}: ${key}`);
    }
    return applyTemplateResult(creature, template, selections, options);
  });
  assert.ok(kept > 800000, `${kept} entries followed`);
  assert.deepEqual([...lost].slice(0, 10), []);
});
