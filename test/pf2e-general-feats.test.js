// The general and skill feats up to 5th level (fc82.39 PR 2a), each on the level 1 example Fighter, given with its real
// overlay at a chosen character level: Str +4, Dex +1, Con +2, Int +0, Wis +1; trained in Intimidation and Athletics.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { characterDocument, play } from '../pf2e/character.js';
import { checkUserRecord } from '../src/user.js';
import { NO_RULES, OVERLAYS } from '../pf2e/records/index.js';
import feats from '../pf2e/records/feat/general_and_skill.js';
import { mergeOverlay, overlayFor } from '../pf2e/records.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { MODULES, RECORDS } from './fixtures/character/pf2e-records.js';

const F1 = JSON.parse(readFileSync(new URL('../schemas/examples/pf2e-fighter-1.json', import.meta.url), 'utf8'));
const byKey = new Map(RECORDS.map((r) => [r.source?.game_id ?? r.id, r]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: [...COMMON_LANGUAGES, 'aklo', 'necril', 'wildsong'] };
const G = (n) => `01JG4ZG00000000000000000${String(n).padStart(2, '0')}`;
const id = (start) => { const o = OVERLAYS.find((x) => x.entry_id?.startsWith(start)); assert.ok(o, start); return o.entry_id; };
const record = (entry_id, name = 'F') => mergeOverlay({ name, type: 'feat', 'entry-id': entry_id, feat: { level: 1, text: '', traits: [{ name: 'General' }] } }, overlayFor({ entry_id }));
// picks: { choice id: value or values }; more: further steps.
const on = (start, level, picks = {}, more = []) => {
  const entry_id = id(start);
  const steps = [...F1.steps.map((s) => (s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: level } } } : s)),
    { kind: 'give', id: G(1), v: 1, params: { record: { entry_id }, level: 1 } },
    ...Object.entries(picks).flatMap(([c, v]) => [v].flat().map((value) => [c, value])).map(([c, value], i) => ({ kind: 'choice', id: G(10 + i), v: 1, params: { slot: `${G(1)}/${c}`, pick: { value } } })), ...more];
  const r = build(byKey.get('pf2e:rules:character'), steps, (ref) => (ref.entry_id && !ref.game_id ? record(ref.entry_id) : byKey.get(ref.game_id ?? ref.id)), { registry: REGISTRY, lists: LISTS });
  return Object.assign(r, { n: (x) => r.graph.resolve(x), own: r.marks.filter((m) => m.code !== 'given').map((m) => [m.code, m.kind, m.reason]),
    when: (label, x) => r.graph.view([label]).resolve(x) - r.graph.resolve(x) });
};

test('every one builds with no fault, at 1st and 20th level, and writes a document', () => {
  for (const o of feats) for (const level of [1, 20]) {
    const r = on(o.entry_id, level);
    assert.deepEqual(r.marks.filter((m) => m.kind === 'fault'), [], o.entry_id);
    characterDocument(r, { name: 'X' });
  }
  const ids = [...NO_RULES, ...OVERLAYS.filter((o) => o.entry_id)].map((o) => o.entry_id);
  assert.equal(new Set(ids).size, ids.length, 'a feat is reviewed once: an overlay or the needs-nothing list');
});

test('Canny Acumen: each option has its own effects; expert, master from 17th; a value off the list changes nothing and says so', () => {
  const c = 'proficiency';
  for (const [pick, node] of [['will', 'rank.saves.will'], ['fortitude', 'rank.saves.fortitude'], ['reflex', 'rank.saves.reflex'], ['perception', 'rank.perception']]) {
    const mine = (l) => on('10da', l, { [c]: pick }).graph.explain(node).modifiers.filter((m) => String(m.source).endsWith(G(10))).map((m) => m.value);
    assert.deepEqual([mine(16), mine(17)], [[2], [2, 3]], pick);
  }
  assert.equal(on('10da', 1, { [c]: 'will' }).n('rank.saves.will'), 2);
  assert.deepEqual(on('10da', 1, { [c]: 'arcana' }).own, [['off_list', 'rule', 'not in options; it changes nothing']]);
});

test('Specialty Crafting and Terrain Expertise: only the picked option\'s switch, +2 from master', () => {
  const wood = { situation: 'to Craft wooden goods and structures' };
  const r = on('2d09', 1, { specialty: 'woodworking' });
  assert.deepEqual([r.when(wood, 'skills.crafting'), r.graph.switches(['skills.crafting']).length], [1, 1]);
  const master = r.graph.copy();
  master.addModifier({ source: 'x', target: 'rank.skills.crafting', op: 'rank', value: 3, level: 1 });
  assert.equal(master.view([wood]).resolve('skills.crafting') - master.resolve('skills.crafting'), 2);
  assert.equal(on('4696', 1, { terrain: 'forest' }).when({ situation: 'in forest terrain' }, 'skills.survival'), 1);
  assert.deepEqual(on('4696', 1, { terrain: 'jungle' }).own, [['off_list', 'rule', 'not in options; it changes nothing']]);
});

test('Untrained Improvisation: level - 2, - 1 from 5th, the level from 7th, only while a skill is untrained', () => {
  const arcana = (l) => on('396a', l).n('skills.arcana') - on('594b', l).n('skills.arcana');
  assert.deepEqual([3, 4, 5, 6, 7, 20].map(arcana), [1, 2, 4, 5, 7, 20]);
  assert.equal(on('396a', 7).n('skills.intimidation'), on('594b', 7).n('skills.intimidation'), 'a trained skill is as it was');
});

test('Additional Lore: trained, and its own increase at 3rd, 7th and 15th', () => {
  assert.deepEqual([1, 3, 7, 15].map((l) => on('63c7', l, { lore: 'legal_lore' }).n('rank.skills.legal_lore')), [1, 2, 3, 4]);
  assert.deepEqual([on('63c7', 1, { lore: 'legal_lore' }).own, on('63c7', 8, { lore: 'athletics' }).own], [[], [['off_list', 'rule', 'not a new skill']]], 'a core skill is no Lore');
});

test('Multilingual: two languages, a third at Society master; common and uncommon are on its list, others ask the GM', () => {
  assert.deepEqual(on('c31c', 1, { languages: ['aklo', 'necril'] }).own, []);
  assert.deepEqual(on('c31c', 1, { languages: ['aklo', 'necril', 'fey'] }).own, [['over_count', 'rule', undefined]]);
  assert.deepEqual(on('c31c', 1, { languages: ['wildsong', 'aklo'] }).own, [['off_list', 'ask', 'needs access, ask your GM']]);
  const g = on('c31c', 1).graph.copy();
  const node = `feat.${G(1)}.languages`;
  const at = (value) => { g.addModifier({ source: `s${value}`, target: 'rank.skills.society', op: 'rank', value, level: 1 }); return g.resolve(node); };
  assert.deepEqual([g.resolve(node), at(2), at(3), at(4)], [2, 2, 3, 4]);
});

test('Armor and Weapon Proficiency: a type out of turn is marked; expert from 13th and 11th', () => {
  assert.deepEqual(on('6897', 1, { armor: 'heavy' }).own, [], 'the Fighter has medium');
  const heavy = (l) => on('6897', l, { armor: 'heavy' }).graph.explain('rank.armor.heavy').modifiers.filter((m) => String(m.source).endsWith(G(10))).map((m) => m.value);
  assert.deepEqual([heavy(12), heavy(13)], [[1], [1, 2]]);
  const r = on('9aef', 1, { weapons: 'advanced_weapon' });
  assert.deepEqual([r.own, r.n('rank.weapons.advanced')], [[], on('594b', 1).n('rank.weapons.advanced')], 'one weapon, never the category');
  assert.match(r.not_encoded.find((x) => x.app === G(1)).rules[0], /still shows as untrained/);
});

test('switches: Incredible Initiative shares Battlefield Surveyor\'s label and doesn\'t stack; Intimidating Prowess, Breath Control, Wary Disarmament', () => {
  const init = { situation: 'for initiative' };
  assert.deepEqual([on('033d', 1).when(init, 'perception'), on('033d', 7).when(init, 'perception')], [2, 2]);
  const menace = { situation: 'to Coerce or Demoralize a target you can physically menace' };
  const g = on('a541', 1).graph.copy();
  const add = () => g.view([menace]).resolve('skills.intimidation') - g.resolve('skills.intimidation');
  const got = [add()];
  g.addModifier({ source: 'm', target: 'rank.skills.intimidation', op: 'rank', value: 3, level: 1 }); got.push(add());
  g.addModifier({ source: 's', target: 'attributes.str', value: 5 - g.resolve('attributes.str') }); got.push(add());
  assert.deepEqual(got, [1, 1, 2], 'master alone isn\'t enough; Strength +5 too');
  const breath = on('ccda', 1);
  assert.equal(breath.when({ against: 'inhaled threats' }, 'saves.fortitude'), 1);
  assert.ok(breath.held['degrees.saves.reflex'].some((e) => e.id === 'breath-control'));
  assert.equal(on('ece5', 1).when({ situation: 'against a device or trap you trigger while disarming it' }, 'ac'), 2);
  for (const n of ['ac', 'saves.will']) assert.equal(on('30fe', 1).when({ situation: 'against a spell you critically succeeded at recognizing' }, n), 1);
  assert.equal(on('b866', 1).when({ situation: 'against a disease or poison successfully treated on you' }, 'saves.fortitude'), 4);
  assert.equal(play(breath, { on: [{ against: 'inhaled threats' }] }).switches.unused?.length ?? 0, 0);
});

test('Fleet, Adopted Ancestry, Automatic Knowledge', () => {
  assert.equal(on('594b', 1).n('speed') - on('de0c', 1).n('speed'), 5);
  const r = on('8c34', 1, { ancestry: 'dwarf' });
  assert.ok(r.held['ancestry.feat_traits'].some((e) => e.id === 'dwarf' && e.name === 'Dwarf'));
  assert.deepEqual(on('8aff', 1, { 'pet-abilities': ['scent', 'speech'] }).own, [['off_list', 'ask', 'needs access, ask your GM']]);
  assert.deepEqual(on('8c34', 1, { ancestry: 'kholo' }).own, [['off_list', 'ask', 'needs access, ask your GM']]);
  assert.deepEqual(on('a2f2', 1, { skill: 'athletics' }).own, [['off_list', 'rule', 'not in options']]);
  assert.deepEqual(on('a2f2', 1, { skill: 'arcana' }).own, [['off_list', 'rule', 'not in options']], 'not an expert');
});

test('a user record\'s option can\'t carry effects', () => {
  const { ok, errors } = checkUserRecord({ name: 'x', choices: [{ id: 'c', options: [{ id: 'a', effects: [{ target: 'ac', value: 1 }] }] }] });
  assert.deepEqual([ok, errors], [false, ["choices/0: an option can't carry effects; use the choice's"]]);
});
