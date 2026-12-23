import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyStep } from '../pf2e/apply.js';
import { defaultRank, proficiency } from '../pf2e/level.js';

// A level-1 Wolf-shaped creature (pfsrd2 schema 1.4), inline so the suite also runs under goja.
const wolf = (level = 1) => ({
  name: 'Wolf',
  stat_block: {
    creature_type: { level },
    statistics: { str: 2, dex: 4, con: 1, int: -4, wis: 1, cha: -2, skills: [{ name: 'Athletics', value: 6 }, { name: 'Stealth', value: 10 }] },
    senses: { perception: { value: 7 } },
  },
});
const train = (doc, params) => applyStep(doc, { v: 1, kind: 'training', id: 't', params });
const skill = (doc, name) => doc.stat_block.statistics.skills.find((s) => s.name === name);

test('Monster Core p. 7 defaults: skills trained, expert at 5, master at 9, legendary at 17; Perception expert, master at 7, legendary at 13', () => {
  assert.deepEqual([-1, 4, 5, 8, 9, 16, 17, 24].map((l) => defaultRank('skill', l)),
    ['trained', 'trained', 'expert', 'expert', 'master', 'master', 'legendary', 'legendary']);
  assert.deepEqual([-1, 6, 7, 12, 13, 24].map((l) => defaultRank('perception', l)),
    ['expert', 'expert', 'master', 'master', 'legendary', 'legendary']);
  assert.equal(defaultRank('skill', -5), 'trained', 'below the tables, the first rank');
  assert.deepEqual(['untrained', 'trained', 'expert', 'master', 'legendary'].map((r) => proficiency(r, 3)), [0, 5, 7, 9, 11]);
});

test('training a listed skill stores the rank and moves the number from the default rank', () => {
  const input = wolf();
  const r = train(input, { skill: 'stealth', rank: 'expert' });
  assert.equal(r.status, 'applied');
  assert.deepEqual(skill(r.doc, 'Stealth'), { name: 'Stealth', value: 12, rank: 'expert' }); // trained (default) -> expert: +2
  assert.deepEqual(skill(r.doc, 'Athletics'), { name: 'Athletics', value: 6 }, 'the default is never stored');
  assert.deepEqual(input, wolf(), 'the input is not changed');
  // From the stored rank, not the default: expert -> master is +2 more.
  assert.equal(skill(train(r.doc, { skill: 'Stealth', rank: 'master' }).doc, 'Stealth').value, 14);
  // At level 5 the default is expert, so expert is no change.
  assert.equal(skill(train(wolf(5), { skill: 'Stealth', rank: 'expert' }).doc, 'Stealth').value, 10);
});

test('untrained adds neither level nor proficiency, so trained <-> untrained moves level + 2', () => {
  assert.equal(skill(train(wolf(), { skill: 'Stealth', rank: 'untrained' }).doc, 'Stealth').value, 7);
  assert.equal(skill(train(wolf(4), { skill: 'Stealth', rank: 'untrained' }).doc, 'Stealth').value, 4);
});

test('Perception trains from expert by default', () => {
  const r = train(wolf(), { skill: 'Perception', rank: 'master' });
  assert.deepEqual(r.doc.stat_block.senses.perception, { value: 9, rank: 'master' });
  assert.equal(train(wolf(), { skill: 'perception', rank: 'trained' }).doc.stat_block.senses.perception.value, 5);
  assert.equal(train({ stat_block: { creature_type: { level: 1 } } }, { skill: 'Perception', rank: 'expert' }).status, 'waiting');
});

test('an unlisted skill is added: attribute + level + proficiency, or the attribute alone untrained; Lore uses Int', () => {
  const survival = train(wolf(), { skill: 'survival', rank: 'trained' }).doc;
  assert.deepEqual(skill(survival, 'Survival'), { name: 'Survival', value: 4, rank: 'trained', subtype: 'skill', type: 'stat_block_section' }); // Wis 1 + 1 + 2
  assert.equal(skill(train(wolf(), { skill: 'Acrobatics', rank: 'master' }).doc, 'Acrobatics').value, 4 + 1 + 6);
  assert.equal(skill(train(wolf(), { skill: 'hunting lore', rank: 'untrained' }).doc, 'Hunting Lore').value, -4);
  assert.equal(skill(train(wolf(), { skill: 'Hunting Lore', rank: 'trained' }).doc, 'Hunting Lore').value, -4 + 1 + 2);
  assert.ok(skill(train(wolf(), { skill: "hunter's fortune-telling lore", rank: 'trained' }).doc, "Hunter's Fortune-Telling Lore"));
  const names = (doc) => doc.stat_block.statistics.skills.map((s) => s.name);
  assert.deepEqual(names(train(wolf(), { skill: 'sailing lore', rank: 'trained' }).doc), ['Athletics', 'Sailing Lore', 'Stealth'], 'in alphabetical place');
  assert.deepEqual(names(train(wolf(), { skill: 'acrobatics', rank: 'trained' }).doc), ['Acrobatics', 'Athletics', 'Stealth']);
  assert.deepEqual(names(train(wolf(), { skill: 'thievery', rank: 'trained' }).doc), ['Athletics', 'Stealth', 'Thievery']);
  const unsorted = wolf();
  unsorted.stat_block.statistics.skills.reverse();
  assert.deepEqual(names(train(unsorted, { skill: 'acrobatics', rank: 'trained' }).doc), ['Acrobatics', 'Stealth', 'Athletics'], 'skills already there keep their order');
  const lowerCase = wolf();
  lowerCase.stat_block.statistics.skills.forEach((s) => { s.name = s.name.toLowerCase(); });
  assert.deepEqual(names(train(lowerCase, { skill: 'sailing lore', rank: 'trained' }).doc), ['athletics', 'Sailing Lore', 'stealth'], 'case is ignored');
  const bare = { stat_block: { creature_type: { level: 1 } } };
  const r = train(bare, { skill: 'Arcana', rank: 'trained' });
  assert.equal(r.status, 'waiting');
  assert.match(r.reason, /Int modifier/);
  assert.equal(skill(train({ stat_block: { creature_type: { level: 2 }, statistics: { int: 3 } } }, { skill: 'Arcana', rank: 'trained' }).doc, 'Arcana').value, 7);
});

test('training fails on a bad skill or rank, and waits for a level', () => {
  for (const params of [{ skill: 'Swim', rank: 'trained' }, { skill: 'Folklore', rank: 'trained' }, { skill: 'Lore', rank: 'trained' }, { skill: '', rank: 'trained' }, { rank: 'trained' }, { skill: 'Stealth', rank: 'grandmaster' },
    { skill: 'Stealth' }, { skill: 'constructor', rank: 'trained' }]) {
    const r = train(wolf(), params);
    assert.equal(r.status, 'failed', JSON.stringify(params));
    assert.ok(r.reason);
  }
  assert.equal(applyStep(wolf(), { v: 1, kind: 'training', id: 't', params: null }).status, 'failed');
  assert.equal(train({ name: 'X' }, { skill: 'Stealth', rank: 'expert' }).status, 'waiting');
});

test('a level keep leaves a stored rank alone; only the default follows the level', () => {
  const trained = train(wolf(), { skill: 'Stealth', rank: 'master' }).doc;
  const kept = applyStep(trained, { v: 1, kind: 'level', id: 'l', params: { by: 8, mode: 'keep' } }).doc;
  assert.equal(skill(kept, 'Stealth').rank, 'master');
  assert.equal(skill(kept, 'Athletics').rank, undefined);
  assert.equal(defaultRank('skill', kept.stat_block.creature_type.level), 'master');
});

test('edge cases: a listed skill with no number fails; a fractional level waits; the name is trimmed; a stored rank that is no rank counts as the default', () => {
  const doc = wolf();
  doc.stat_block.statistics.skills.push({ name: 'Diplomacy' });
  assert.match(train(doc, { skill: 'Diplomacy', rank: 'expert' }).reason, /no number/);
  assert.equal(train(wolf(1.5), { skill: 'Stealth', rank: 'expert' }).status, 'waiting');
  assert.equal(skill(train(wolf(), { skill: '  Stealth ', rank: 'expert' }).doc, 'Stealth').value, 12);
  const odd = wolf();
  odd.stat_block.statistics.skills[1].rank = 'grandmaster';
  assert.equal(skill(train(odd, { skill: 'Stealth', rank: 'expert' }).doc, 'Stealth').value, 12);
});
