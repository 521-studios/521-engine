// Every template and family file on six creatures, and each of their options once, give the results recorded in
// test/fixtures/template-results (qn7m4). goja/main.go checks the same hashes, since production runs the engine there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyStep } from '../pf2e/apply.js';
import { scaledDamageAt } from '../pf2e/level.js';
import { applyTemplate, applyTemplateResult } from '../pf2e/templates.js';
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

// fn(object, path) for each object in v, an embedded family's left out.
const objects = (v, fn, path = '') => {
  if (typeof v !== 'object' || v === null || path === '/creature_type/family') return;
  if (!Array.isArray(v)) fn(v, path);
  for (const [k, x] of Object.entries(v)) objects(x, fn, `${path}/${k}`);
};

test("a level step gives a template's damage what the template itself gives at that level (srfy3)", () => {
  const damage = (creature, level) => { const all = []; objects(creature.stat_block, (x, path) => { if (x.level_scaling && scaledDamageAt(x.level_scaling, level)) all.push([path, x.formula]); }); return all; };
  const at = (creature, level) => ({ ...creature, stat_block: { ...creature.stat_block, creature_type: { ...creature.stat_block.creature_type, level } } });
  let compared = 0;
  run((creature, template, selections, options) => {
    const r = applyTemplateResult(creature, template, selections, options);
    const from = r.creature.stat_block.creature_type.level;
    const [base, scaled] = [creature.stat_block.creature_type.level, JSON.stringify(r.creature.stat_block.offense ?? '').includes('level_scaling') || JSON.stringify(r.creature.stat_block.defense ?? '').includes('level_scaling')];
    if (scaled) for (const to of [-1, 1, 2, 3, 5, 6, 8, 9, 12, 15, 20]) {
      if (to === from) continue;
      const stepped = applyStep(r.creature, { kind: 'level', id: 'l', on: true, v: 1, params: { by: to - from, mode: 'keep' } }).doc;
      const want = damage(applyTemplate(at(creature, base + to - from), template, selections, options), to);
      assert.deepEqual(damage(stepped, to), want, `${template.name} on ${creature.name}, ${from} to ${to}`);
      compared += want.length;
    }
    return r;
  });
  assert.ok(compared > 1000, `${compared} formulas compared`);
});

test("the licence marks on a template's pieces and the creature's survive, and so do its other_licenses (521-architect #222)", () => {
  const marked = new Map();
  const mark = (doc, licence) => {
    if (!marked.has(doc)) { const c = JSON.parse(JSON.stringify(doc)); objects(c, (x) => { if (typeof x.name === 'string') x.licensed_under = licence; }); marked.set(doc, c); }
    return marked.get(doc);
  };
  const plain = (v) => JSON.stringify(v, (k, x) => (k === 'licensed_under' || k === 'other_licenses' ? undefined : x));
  const other_licenses = [{ name: 'Other' }];
  let theirs = 0;
  run((creature, template, selections, options) => {
    const r = applyTemplateResult(creature, template, selections, options);
    const on = applyTemplate({ ...mark(creature, 'ORC'), other_licenses }, mark(template, 'OGL'), selections, options);
    assert.deepEqual(on.other_licenses, other_licenses);
    assert.equal(plain(on), plain(r.creature), `${template.name}: a mark changes nothing else`);
    // What has words is somebody's: each ability keeps its mark.
    objects(on.stat_block, (x, path) => { if (x.subtype === 'ability' && typeof x.text === 'string') { assert.ok(x.licensed_under, `${template.name}: ${path} ${x.name}`); theirs += x.licensed_under === 'OGL' ? 1 : 0; } });
    return r;
  });
  assert.ok(theirs > 2000, `${theirs} of the templates' own`);
});
