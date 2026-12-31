// Animal companions (fc82.56; Player Core pp. 206-211), a second build from the owner's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { companionBuilds } from '../pf2e/companion.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { validate } from './helpers/json-schema.js';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const read = (p) => json(`./fixtures/character/published/${p}.json`);
// Published records from the parser (PFSRD2-Parser #458), which have no entry-id until pfsrd2-data gives them one: a made-up one here.
const type = (name) => { const p = read(`animal_companions/player_core/${name}`); return { ...p, 'entry-id': p['entry-id'] ?? `00000000-0000-4000-8000-${String(p.aonid).padStart(12, '0')}` }; };
const TYPES = 'horse scorpion bat shark arboreal_sapling riding_drake'.split(' ').map(type);
const [HORSE, SCORPION, BAT, SHARK, SAPLING, DRAKE] = TYPES;
const [DRUID, LEAF, ANIMAL] = ['classes/player_core/druid', 'subclasses/player_core/leaf', 'subclasses/player_core/animal'].map(read);
const COMPANION = read('feats/player_core/animal_companion');
const MATURE = read('feats/player_core/mature_animal_companion_druid');
const HUMAN = read('ancestries/player_core/human');
const published = new Map([read('weapons/player_core/fist'), COMPANION, MATURE, HUMAN, DRUID, LEAF, ANIMAL, ...TYPES].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH00000000000000000${String(n).padStart(2, '0')}`;
const choice = (n, slot, pick) => ({ kind: 'choice', id: id(n), v: 1, params: { slot, pick } });
const give = (n, p) => ({ kind: 'give', id: id(n), v: 1, params: { record: refOf(p) } });
const cross = (n, app) => ({ kind: 'cross', id: id(n), v: 1, params: { on: { app } } });
const AT = `${id(10)}/companion`;
const hero = (level, ...more) => build(ROOT, [choice(1, 'root/level', { number: level }), choice(2, 'root/ancestry', refOf(HUMAN)), give(10, COMPANION), ...more], recordFor, { registry: REGISTRY, lists: { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES } });
const horse = choice(11, `${AT}/type`, refOf(HORSE));
const doc = (r) => characterDocument(r, { name: 'X' });
const SCHEMA = json('../schemas/lab-record-0.1.schema.json');
const companions = (r) => {
  const c = doc(r).json.character.companions;
  if (c) assert.deepEqual(validate(SCHEMA.$defs.pf2e_character_section.properties.companions, c, SCHEMA), []);
  return c;
};
const TRAINED = ['Acrobatics', 'Arcana', 'Athletics', 'Intimidation', 'Stealth', 'Survival'];
const numbers = ({ stat_block: b }) => ({ ac: b.defense.ac.value, hp: b.defense.hitpoints[0].hp, saves: ['fort', 'ref', 'will'].map((s) => b.defense.saves[s].value), perception: b.senses.perception.value,
  skills: Object.fromEntries(b.statistics.skills.filter((s) => TRAINED.includes(s.name)).map((s) => [s.name, s.value])), attributes: ['str', 'dex', 'con', 'int', 'wis', 'cha'].map((a) => b.statistics[a]),
  strikes: b.offense.offensive_actions.map(({ attack: a }) => [a.weapon, a.bonus.bonuses, a.damage.map((d) => `${d.formula} ${d.damage_type}`)]) });

test('the feat asks for a type; with none there is no companion, and a character without the feat has no section', () => {
  const r = hero(1);
  assert.deepEqual([r.open.filter((s) => s.startsWith(AT)), companions(r)], [[`${AT}/type`], undefined]);
});

test("a young horse at 1st: its own numbers, trained as p. 206 lists, and the owner's sheet unchanged", () => {
  const r = hero(1, horse, choice(12, `${AT}/name`, { value: 'name', name: 'Clover' }), choice(13, `${id(11)}/size`, { value: 'large' }));
  const [c] = companions(r);
  // AC 10 + Dex 2 + 3; HP 8 + (6 + 2) x 1; trained is level + 2.
  assert.deepEqual(numbers(c), { ac: 15, hp: 16, saves: [5, 5, 4], perception: 4, skills: { Acrobatics: 5, Arcana: -4, Athletics: 6, Intimidation: 0, Stealth: 2, Survival: 4 }, attributes: [3, 2, 2, -4, 1, 0], strikes: [['hoof', [6, 2, -2], ['1d6+3 bludgeoning']]] });
  assert.deepEqual([c.name, c.stage, c.mount, c.type, c.stat_block.creature_type.size, c.stat_block.creature_type.level, c.stat_block.creature_type.creature_types, c.stat_block.offense.speed.movement.map((m) => m.name)],
    ['Clover', 'young', true, refOf(HORSE), 'Large', 1, ['Animal', 'Minion'], ['40 feet']]);
  assert.deepEqual(c.stat_block.senses.special_senses.map((s) => [s.name, s.modifiers?.[0].name, s.range?.range]), [['low-light vision', undefined, undefined], ['scent', 'imprecise', 30]]);
  const { companions: _, feats: _f, given: _g, ...mine } = doc(r).json.character;
  const { feats: _f2, given: _g2, ...bare } = doc(hero(1)).json.character;
  assert.deepEqual([mine, doc(r).json.stat_block], [bare, doc(hero(1)).json.stat_block]);
});

test('mature at 4th: two dice, a size up, expert saves and Perception, and a skill its type trained is expert', () => {
  const size = (v, ...more) => companions(hero(4, horse, choice(13, `${id(11)}/size`, { value: v }), ...more))[0].stat_block.creature_type.size;
  const [c] = companions(hero(4, horse, give(20, MATURE)));
  // Str 4, Dex 3, Con 3, Wis 2; trained 6, expert 8. HP 8 + (6 + 3) x 4.
  assert.deepEqual(numbers(c), { ac: 19, hp: 44, saves: [11, 11, 10], perception: 10, skills: { Acrobatics: 9, Arcana: -4, Athletics: 10, Intimidation: 6, Stealth: 9, Survival: 10 }, attributes: [4, 3, 3, -4, 2, 0], strikes: [['hoof', [10, 6, 2], ['2d6+4 bludgeoning']]] });
  assert.deepEqual([c.stage, c.stat_block.creature_type.size, size('medium', give(20, MATURE)), size('large', give(20, MATURE)), companions(hero(4, horse))[0].stat_block.creature_type.size], ['mature', 'Large', 'Large', 'Large', 'Medium or Large']);
});

test("two attacks keep print's order, and a rider that prints no dice stays in the special line", () => {
  const [c] = companions(hero(1, choice(11, `${AT}/type`, refOf(SCORPION))));
  assert.deepEqual([numbers(c).strikes, c.special, c.name], [[['stinger', [6, 1, -4], ['1d6+3 piercing']], ['pincer', [6, 2, -2], ['1d6+3 slashing']]], [SCORPION.animal_companion.special[0].text], 'Scorpion']);
});

test("a part's place names the owner's application and the companion's node, so the owner's marks color it", () => {
  const r = hero(4, horse, give(20, MATURE));
  const { paths } = doc(r);
  const at = '/character/companions/0';
  assert.deepEqual([paths[at], paths[`${at}/type`], paths[`${at}/stat_block/defense/ac/value`]], [{ app: [AT] }, { app: [id(11)] }, { node: 'ac', companion: 0 }]);
  const [{ result }] = companionBuilds(r);
  assert.equal(result, companionBuilds(r)[0].result, 'built once');
  const sources = result.graph.explain('attributes.str').modifiers.map((m) => m.source.slice(m.source.indexOf('@') + 1));
  assert.deepEqual(sources.filter((s) => s !== 'root').sort(), [id(11), `${id(20)}/mature`]);
  // The given feat is red until approved, by the owner's own mark on the application that brought the part.
  assert.ok(r.marks.some((m) => m.code === 'given' && m.app === id(20)));
  assert.deepEqual(result.missing, []);
});

test('crossed out: the mature stage goes back to young, and without its type or base there is no companion', () => {
  const steps = [horse, give(20, MATURE)];
  const after = (app) => companions(hero(4, ...steps, cross(50, app)))?.map((c) => c.stage);
  assert.deepEqual([after(`${id(20)}/mature`), after(id(11)), after(AT)], [['young'], undefined, undefined]);
});

test('an uncommon type asks the GM, except the sapling for a member of the leaf order', () => {
  const asks = (r) => r.marks.filter((m) => m.code === 'off_list' && m.step === id(11)).map((m) => [m.kind, m.reason]);
  const of = (p, ...more) => hero(1, choice(11, `${AT}/type`, refOf(p)), ...more);
  const order = (p) => [choice(3, 'root/class', refOf(DRUID)), choice(4, `${id(3)}/druidic-order/order`, refOf(p))];
  const ASK = [['ask', 'needs access, ask your GM: uncommon']];
  assert.deepEqual([of(HORSE), of(DRAKE), of(SAPLING), of(SAPLING, ...order(LEAF)), of(SAPLING, ...order(ANIMAL)), of(DRAKE, ...order(LEAF))].map(asks), [[], ASK, ASK, [], ASK, ASK]);
  assert.deepEqual([HORSE, DRAKE].map((p) => companions(of(p))[0].stat_block.creature_type.rarity), ['Common', 'Uncommon']);
});

test("the Animal order's own feat gives one", () => {
  const r = hero(1, choice(3, 'root/class', refOf(DRUID)), choice(4, `${id(3)}/druidic-order/order`, refOf(ANIMAL)), choice(11, `${id(4)}/feat/companion/type`, refOf(BAT)));
  assert.deepEqual(companions(r).map((c) => c.name), ['Bat']); // the given feat's has no type yet, so isn't listed
});

test("the bat's precise echolocation, and a shark with only a swim Speed and two scents", () => {
  const [bat, shark] = [BAT, SHARK].map((p) => companions(hero(1, choice(11, `${AT}/type`, refOf(p))))[0].stat_block);
  const senses = (b) => b.senses.special_senses.map((s) => [s.name, s.modifiers?.[0].name, s.range?.range]);
  assert.deepEqual(senses(bat), [['echolocation', 'precise', 20], ['low-light vision', undefined, undefined]]);
  assert.deepEqual([senses(shark), shark.offense.speed.movement.map((m) => m.name)], [[['blood scent', undefined, undefined], ['scent', 'imprecise', 60]], ['swim 40 feet']]);
});

test('one stage from two feats counts once, and goes to the companion that has a type', () => {
  const once = companions(hero(4, horse, give(20, MATURE)));
  assert.deepEqual(companions(hero(4, horse, give(20, MATURE), give(21, MATURE))), once);
  const later = hero(4, give(20, MATURE), give(30, COMPANION), choice(31, `${id(30)}/companion/type`, refOf(SCORPION)));
  assert.deepEqual(companions(later).map((c) => [c.name, c.stage, c.stat_block.creature_type.size]), [['Scorpion', 'mature', 'Medium']]);
});

test('a homemade type is skipped and reported, never thrown', () => {
  for (const json of [undefined, {}, { animal_companion: null }, { animal_companion: { name: 'Dog' } }]) {
    const lab = { lab: 'abc', name: 'Dog' };
    const r = build(ROOT, [choice(1, 'root/level', { number: 1 }), give(10, COMPANION), choice(11, `${AT}/type`, lab)], (ref) => (ref.lab ? { id: 'user:t', name: 'Dog', type: 'animal_companion', ...(json ? { json } : {}) } : recordFor(ref)), { registry: REGISTRY });
    assert.deepEqual([companions(r), doc(r).skipped], [undefined, [{ list: 'companions', id: id(11), why: 'a homemade companion type' }]]);
  }
});

test('a grant of a grade print does not have is marked, and not applied', () => {
  const r = build(ROOT, [{ kind: 'give', id: id(10), v: 1, params: { record: { json: { name: 'Mine', grants: [{ id: 'g', ref: { id: 'x' } }] } } } }], (ref) => (ref.id === 'x' ? { id: 'x', waits: 'no such grade' } : recordFor(ref)), { registry: REGISTRY });
  assert.deepEqual([r.marks.filter((m) => m.code === 'bad_record').map((m) => m.message), r.applications.some((a) => a.record.id === 'x')], [['no such grade'], false]);
});

test('a second Animal Companion is marked, and stands beside the first', () => {
  const r = hero(1, horse, give(30, COMPANION), choice(31, `${id(30)}/companion/type`, refOf(SCORPION)));
  assert.deepEqual([companions(r).map((c) => c.name), r.marks.filter((m) => m.code === 'repeated').map((m) => m.record)], [['Horse', 'Scorpion'], [COMPANION['entry-id'], 'pf2e:companion']]);
});
