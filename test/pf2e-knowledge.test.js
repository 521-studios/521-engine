// The Recall Knowledge line follows the creature's types (bd_521Studios-b7db9), after a template or family and after a GM's trait step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyStep, tagItems } from '../pf2e/apply.js';
import { moveKnowledgeTypes } from '../pf2e/level.js';
import { applyTemplateResult } from '../pf2e/templates.js';
import { applyOps } from '../src/index.js';

const T = '$.creature_type.traits';
const trait = (name, cls = 'creature_type') => ({ name, type: 'trait', classes: [cls] });
const known = (name, dc) => ({ type: 'stat_block_section', subtype: 'knowledge', name, dc, skills: [] });
// types: the traits. line: [[type, dc], …], or undefined for a creature with no line.
const creature = (types, line, { level = 3, edition = 'remastered' } = {}) => ({ name: 'X', edition, stat_block: { creature_type: { level, rarity: 'Common', creature_types: [...types], traits: types.map((t) => trait(t, ['Uncommon', 'Rare', 'Unique'].includes(t) ? t.toLowerCase() : 'creature_type')), ...(line ? { knowledge: line.map(([n, dc]) => known(n, dc)) } : {}) } } });
const lines = (doc) => doc.stat_block.creature_type.knowledge?.map((k) => [k.name, k.dc]);
const remove = (name) => ({ change_category: 'traits', text: 'r', effects: [{ operation: 'remove_item', target: T, name }] });
const add = (name) => ({ change_category: 'traits', text: 'a', effects: [{ operation: 'add_item', target: T, item: trait(name) }] });
const level = (by) => ({ change_category: 'level', text: 'l', effects: [{ operation: 'adjustment', target: '$.creature_type.level', value: by }] });
const family = (doc, ...changes) => applyTemplateResult(doc, { name: 'F', monster_family: { changes } });

// what, creature, changes, the line after.
const CASES = [
  ['Noble + Ghost: Humanoid goes in one change, Undead and Spirit come in others, by name', creature(['Human', 'Humanoid'], [['Humanoid', 18]]), [remove('Humanoid'), add('Undead'), add('Spirit')], [['Spirit', 18], ['Undead', 18]]],
  ['the DC is the one a level change has moved', creature(['Humanoid'], [['Humanoid', 18]]), [remove('Humanoid'), level(2), add('Undead')], [['Undead', 20]]],
  ['a hand-changed DC is kept', creature(['Humanoid'], [['Humanoid', 25]]), [remove('Humanoid'), add('Undead')], [['Undead', 25]]],
  ['one that stays stays, whatever its DC, and one already there isn\'t doubled', creature(['Animal'], [['Animal', 18], ['undead', 30]]), [add('Undead')], [['Animal', 18], ['undead', 30]]],
  ['others keep print\'s order', creature(['Undead', 'Spirit'], [['Undead', 19], ['Spirit', 19]]), [add('Fey')], [['Fey', 19], ['Undead', 19], ['Spirit', 19]]],
  ['an entry for something that is no type of the creature stays', creature(['Humanoid'], [['Humanoid', 18], ['Dragon', 18]]), [remove('Humanoid')], [['Dragon', 18]]],
  ['taken off and put back is no change', creature(['Humanoid'], [['Humanoid', 18]]), [remove('Humanoid'), add('Humanoid')], [['Humanoid', 18]]],
  ['a trait that is no type changes nothing', creature(['Humanoid', 'Human'], [['Humanoid', 18]]), [remove('Human'), add('Incorporeal')], [['Humanoid', 18]]],
  ['no line: none', creature(['Humanoid']), [remove('Humanoid'), add('Undead')], undefined],
  ['the last one gone leaves an empty line', creature(['Humanoid'], [['Humanoid', 18]]), [remove('Humanoid')], []],
  ['an empty line: the level\'s DC', creature(['Human'], []), [add('Undead')], [['Undead', 18]]],
  ...[['Uncommon', 20], ['Rare', 23], ['Unique', 28]].map(([r, dc]) => [`an empty line, ${r}`, creature([r], []), [add('Undead')], [['Undead', dc]]]),
  ['an empty line at level -1', creature([], [], { level: -1 }), [add('Undead')], [['Undead', 13]]],
  ['an empty line at level 25', creature([], [], { level: 25 }), [add('Undead')], [['Undead', 50]]],
  ...[26, -2, null, '3'].map((l) => [`an empty line at level ${JSON.stringify(l)}: none`, creature([], [], { level: l }), [add('Undead')], []]),
];

test('a template or family: the line follows the types it leaves, and the patch document has it as a step of its own', () => {
  for (const [what, doc, changes, want] of CASES) {
    const before = JSON.stringify(doc);
    const { creature: out, patch_doc } = family(doc, ...changes);
    assert.deepEqual(lines(out), want, what);
    assert.equal(JSON.stringify(doc), before, what);
    const groups = patch_doc.applied_patches ?? [];
    assert.deepEqual(applyOps(structuredClone(doc), groups.flatMap((g) => g.operations)), out, what);
    const own = groups.filter((g) => g.change_category === 'knowledge');
    const types = (d) => JSON.stringify((lines(d) ?? []).map(([n]) => n));
    assert.equal(own.length, types(doc) === types(out) ? 0 : 1, what);
    if (own.length) assert.deepEqual([groups.at(-1), own[0].description], [own[0], '- Change Recall Knowledge to match the creature\'s types.'], what);
  }
});

test('an entry is print\'s: its skills by type, its links by edition', () => {
  const SKILLS = { Arcana: [2, 35], Crafting: [4, 37], Nature: [10, 43], Occultism: [11, 44], Religion: [13, 46], Society: [14, 47] };
  const TYPES = { Aberration: 'Occultism', Animal: 'Nature', Astral: 'Occultism', Beast: 'Arcana Nature', Celestial: 'Religion', Construct: 'Arcana Crafting', Dragon: 'Arcana', Dream: 'Occultism', Elemental: 'Arcana Nature', Ethereal: 'Occultism', Fey: 'Nature',
    Fiend: 'Religion', Fungus: 'Nature', Humanoid: 'Society', Monitor: 'Religion', Ooze: 'Occultism', Petitioner: 'Religion', Plant: 'Nature', Shade: 'Religion', Spirit: 'Occultism', Time: 'Occultism', Undead: 'Religion' };
  const link = (name, aonid, obj) => ({ type: 'link', name, alt: name, 'game-obj': obj, aonid });
  for (const [i, edition] of ['legacy', 'remastered'].entries()) {
    const { creature: out } = family(creature([], [], { edition }), ...Object.keys(TYPES).reverse().map(add));
    assert.deepEqual(out.stat_block.creature_type.knowledge, Object.entries(TYPES).map(([name, skills]) => ({ type: 'stat_block_section', subtype: 'knowledge', name, dc: 18, link: link(`Recall Knowledge - ${name}`, 2638, 'Rules'),
      skills: skills.split(' ').map((s) => ({ type: 'stat_block_section', subtype: 'knowledge_skill', name: s, link: link(s, SKILLS[s][i], 'Skills') })) })), edition);
  }
});

test('a GM\'s trait steps: added, removed, set and replaced; a swap in two steps keeps the line', () => {
  const at = '/stat_block/creature_type/traits';
  const step = (kind, params, id = '01STEP') => ({ kind, id, on: true, v: 1, params });
  const run = (doc, ...steps) => steps.reduce((d, s) => { const r = applyStep(d, s); assert.equal(r.status, 'applied', r.reason); return r.doc; }, doc);
  const base = tagItems(creature(['Rare', 'Humanoid'], [['Humanoid', 21]]), 'base');
  const undead = (extra) => step('add', { section: at, item: trait('Undead'), ...extra }, '01ADD');
  const gone = step('remove', { target: `${at}/@base.humanoid.0` });
  assert.deepEqual(lines(run(base, undead())), [['Humanoid', 21], ['Undead', 21]]);
  assert.deepEqual(lines(run(base, undead({ replaces: 'base.humanoid.0' }))), [['Undead', 21]]);
  assert.deepEqual(lines(run(base, step('set', { target: `${at}/@base.humanoid.0`, value: trait('Fey') }))), [['Fey', 21]]);
  assert.deepEqual(lines(run(base, undead(), gone)), [['Undead', 21]]);
  assert.deepEqual([lines(run(base, gone)), lines(run(base, gone, undead()))], [[], [['Undead', 23]]]); // level 3, rare
  assert.deepEqual(lines(base), [['Humanoid', 21]]);
  // Only the new entry has the step's id; a step off the types leaves the line.
  assert.deepEqual(run(base, undead()).stat_block.creature_type.knowledge.map((k) => [k.lab_id, k.skills.map((s) => s.lab_id)]), [['base.humanoid.0', []], ['01ADD.undead.0', ['01ADD.religion.0']]]);
  assert.deepEqual(lines(run(base, step('add', { section: at, item: trait('Uncommon', 'uncommon') }))), [['Humanoid', 21]]);
});

test('odd shapes: a line that is no list, entries and traits that are no objects', () => {
  const sb = (knowledge, traits) => ({ creature_type: { level: 3, knowledge, traits } });
  const run = (knowledge, had, has) => { const out = sb(knowledge, has); moveKnowledgeTypes(sb(knowledge, had), out, 'remastered'); return out.creature_type.knowledge; };
  assert.equal(run('Humanoid', [], [trait('Undead')]), 'Humanoid');
  assert.deepEqual(run([null, 'x', { name: 3 }, { name: 'Humanoid', dc: 'high' }], [trait('Humanoid')], [null, 3, trait('UNDEAD')]).map((k) => k?.dc ?? k), [null, 'x', { name: 3 }, 18]);
  for (const bad of [undefined, null, {}, { creature_type: null }]) moveKnowledgeTypes(bad, bad, 'legacy');
});
