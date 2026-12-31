// Animal companions (fc82.56; Player Core pp. 206-211), a second build from the owner's. The horse and scorpion are written to the
// parser's schema (PFSRD2-Parser-remx) with made-up ids, until the published records are in pfsrd2-data.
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
const attack = (weapon, die, damage_type, traits = [], more = []) => ({ type: 'stat_block_section', subtype: 'attack', name: 'Melee', attack_type: 'melee', weapon, traits: traits.map((name) => ({ type: 'trait', name })), damage: [{ type: 'stat_block_section', subtype: 'attack_damage', formula: die, damage_type }, ...more] });
const type = (n, name, page, c) => ({ type: 'animal_companion', name, aonid: n, 'game-obj': 'AnimalCompanions', 'game-id': String(n).padStart(32, '0'), 'entry-id': `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, edition: 'remastered',
  sources: [{ type: 'source', name: 'Player Core', page }], animal_companion: { type: 'stat_block_section', subtype: 'animal_companion', name, traits: ['Animal', 'Minion'].map((t) => ({ type: 'trait', name: t })), int: -4, wis: 1, cha: 0, ...c } });
const speed = (movement_type, value) => ({ type: 'stat_block_section', subtype: 'speeds', movement: [{ type: 'stat_block_section', subtype: 'speed', name: `${value} feet`, movement_type, value }] });
const sense = (name, more) => ({ type: 'stat_block_section', subtype: 'ability', ability_type: 'special_sense', name, ...more });
const HORSE = type(76, 'Horse', 209, { sizes: ['Medium', 'Large'], attacks: [attack('hoof', '1d6', 'bludgeoning', ['Agile'])], str: 3, dex: 2, con: 2, hit_points: 8, skills: [{ name: 'Survival' }],
  senses: [sense('low-light vision'), sense('scent', { modifiers: [{ name: 'imprecise' }], range: { range: 30, unit: 'feet', text: '30 feet' } })], speed: speed('walk', 40), mount: { type: 'stat_block_section', subtype: 'companion_mount' }, support_benefit: { text: 'Until the start of your next turn…' } });
const SCORPION = type(78, 'Scorpion', 210, { sizes: ['Small'], attacks: [attack('stinger', '1d6', 'piercing', [], [{ joiner: 'plus', effect: 'poison', notes: 'see Special' }]), attack('pincer', '1d6', 'slashing', ['Agile'])], str: 3, dex: 3, con: 1, hit_points: 6, skills: [{ name: 'Stealth' }],
  senses: [sense('darkvision')], speed: speed('walk', 30), special: [{ text: "The scorpion's stinger attack deals an additional 1d4 poison damage." }], support_benefit: { text: 'Your scorpion drips poison…' } });
const COMPANION = read('feats/player_core/animal_companion');
const MATURE = read('feats/player_core/mature_animal_companion_druid');
const HUMAN = read('ancestries/player_core/human');
const published = new Map([read('weapons/player_core/fist'), COMPANION, MATURE, HUMAN, HORSE, SCORPION].map((p) => [p['entry-id'], p]));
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

test('a second Animal Companion is marked, and stands beside the first', () => {
  const r = hero(1, horse, give(30, COMPANION), choice(31, `${id(30)}/companion/type`, refOf(SCORPION)));
  assert.deepEqual([companions(r).map((c) => c.name), r.marks.filter((m) => m.code === 'repeated').map((m) => m.record)], [['Horse', 'Scorpion'], [COMPANION['entry-id'], 'pf2e:companion']]);
});
