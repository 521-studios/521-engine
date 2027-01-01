// Animal companions (fc82.56; Player Core pp. 206-211), a second build from the owner's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { characterDocument, play } from '../pf2e/character.js';
import { atStage, companionBuilds } from '../pf2e/companion.js';
import { COMMON_LANGUAGES, RECALL_PREY, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { BARDING } from '../pf2e/barding.js';
import { HUNTED_PREY } from '../pf2e/strikes.js';
import { validate } from './helpers/json-schema.js';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const read = (p) => json(`./fixtures/character/published/${p}.json`);
// Published animal companions.
const type = (name) => read(`animal_companions/player_core/${name}`);
const TYPES = 'horse scorpion bat shark arboreal_sapling riding_drake snake bear'.split(' ').map(type);
const [HORSE, SCORPION, BAT, SHARK, SAPLING, DRAKE, SNAKE, BEAR] = TYPES;
const [DRUID, LEAF, ANIMAL] = ['classes/player_core/druid', 'subclasses/player_core/leaf', 'subclasses/player_core/animal'].map(read);
const COMPANION = read('feats/player_core/animal_companion');
const MATURE = read('feats/player_core/mature_animal_companion_druid');
const [LEGACY_COMPANION, LEGACY_MATURE_DRUID, LEGACY_MATURE_RANGER] = ['animal_companion', 'mature_animal_companion_druid', 'mature_animal_companion_ranger'].map((n) => read(`feats/core_rulebook/${n}`));
const RANGER = read('classes/player_core/ranger');
const EDGES = Object.fromEntries([...['flurry', 'precision', 'outwit'].flatMap((n) => [[n, `player_core/${n}`], [`${n}_legacy`, `core_rulebook/${n}`]]), ['vindication', 'war_of_immortals/vindication']].map(([n, p]) => [n, read(`subclasses/${p}`)]));
const ITEMS = Object.fromEntries(['player_core/barding', 'core_rulebook/barding', 'gm_core/barding_of_the_zephyr', 'core_rulebook/barding_of_the_zephyr', 'grand_bazaar/waverider_barding', 'draconic_codex/anti-dragon_barding', 'battlecry/barding_saddle', 'knights_of_lastwall/barding_saddle'].map((n) => [n, read(`equipment/${n}`)]));
const GROWN = Object.fromEntries('nimble savage ambusher bully daredevil racer tracker wrecker'.split(' ').map((n) => [n, read(`companion_advancements/player_core/${n}`)]));
const FEATS = Object.fromEntries(['player_core', 'core_rulebook'].flatMap((b) => ['incredible', 'specialized'].flatMap((n) => ['druid', 'ranger'].map((c) => [`${b} ${n} ${c}`, read(`feats/${b}/${n}_companion_${c}`)]))));
const HELP = Object.fromEntries([...['mature_animal_companion_ranger', 'companions_cry', 'side_by_side_druid', 'side_by_side_ranger', 'instinctive_support', 'initiate_warden', 'advanced_warden', 'primal_howl'].map((n) => [n, `player_core/${n}`]),
  ...['companions_cry', 'side_by_side_druid', 'side_by_side_ranger'].map((n) => [`${n}_legacy`, `core_rulebook/${n}`]), ['magic_hide', 'advanced_players_guide/magic_hide']].map(([n, p]) => [n, read(`feats/${p}`)]));
const SPELLS = Object.fromEntries(['heal_companion', 'magic_hide', 'enlarge_companion'].map((n) => [n, read(`spells/player_core/${n}`)]));
const LEGACY_ENLARGE = read('spells/advanced_players_guide/enlarge_companion');
const LONGSWORD = read('weapons/player_core/longsword');
const HUMAN = read('ancestries/player_core/human');
const published = new Map([LEGACY_ENLARGE, ...Object.values(HELP), ...Object.values(SPELLS), ...Object.values(GROWN), ...Object.values(FEATS), read('weapons/player_core/fist'), COMPANION, MATURE, HUMAN, DRUID, LEAF, ANIMAL, LEGACY_COMPANION, LEGACY_MATURE_DRUID, LEGACY_MATURE_RANGER, RANGER, ...Object.values(EDGES), ...Object.values(ITEMS), LONGSWORD, ...TYPES].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref), { variant: ref.variant }) : ownRecord(ref));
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
  strikes: b.offense.offensive_actions.filter((x) => x.attack).map(({ attack: a }) => [a.weapon, a.bonus.bonuses, a.damage.map((d) => `${d.formula} ${d.damage_type}`)]) });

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
  // A bat's support changes no number, so its owner's sheet is as it was; a horse's is a note on each melee Strike.
  const b = hero(1, choice(11, `${AT}/type`, refOf(BAT)));
  const { companions: _, feats: _f, given: _g, ...mine } = doc(b).json.character;
  const { feats: _f2, given: _g2, ...bare } = doc(hero(1)).json.character;
  assert.deepEqual([mine, doc(b).json.stat_block], [bare, doc(hero(1)).json.stat_block]);
  assert.equal(doc(r).json.stat_block.offense.offensive_actions[0].attack.damage[0].notes, '+2 circumstance while your companion supports you');
});

test('mature at 4th: two dice, a size up, expert saves and Perception, and a skill its type trained is expert', () => {
  const size = (v, ...more) => companions(hero(4, horse, choice(13, `${id(11)}/size`, { value: v }), ...more))[0].stat_block.creature_type.size;
  const [c] = companions(hero(4, horse, give(20, MATURE)));
  // Str 4, Dex 3, Con 3, Wis 2; trained 6, expert 8. HP 8 + (6 + 3) x 4.
  assert.deepEqual(numbers(c), { ac: 19, hp: 44, saves: [11, 11, 10], perception: 10, skills: { Acrobatics: 9, Arcana: -4, Athletics: 10, Intimidation: 6, Stealth: 9, Survival: 10 }, attributes: [4, 3, 3, -4, 2, 0], strikes: [['hoof', [10, 6, 2], ['2d6+4 bludgeoning']]] });
  assert.deepEqual([c.stage, c.stat_block.creature_type.size, size('medium', give(20, MATURE)), size('large', give(20, MATURE)), companions(hero(4, horse))[0].stat_block.creature_type.size], ['mature', 'Large', 'Large', 'Large', 'Medium or Large']);
});

test("two attacks keep print's order, and the dice a Special line gives one are on it", () => {
  const [c] = companions(hero(1, choice(11, `${AT}/type`, refOf(SCORPION))));
  assert.deepEqual([numbers(c).strikes, c.special, c.name], [[['stinger', [6, 1, -4], ['1d6+3 piercing', '1d4 poison']], ['pincer', [6, 2, -2], ['1d6+3 slashing']]], ["The scorpion's stinger attack deals an additional 1d4 poison damage."], 'Scorpion']);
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
  // The feat that gave it, too (fc82.80): the Mature feat's stage, the first feat's companion.
  assert.deepEqual([after(`${id(20)}/mature`), after(id(20)), after(id(11)), after(AT), after(id(10))], [['young'], ['young'], undefined, undefined, undefined]);
  assert.deepEqual([hero(4, ...steps, cross(50, id(10))).applications.filter((a) => a.ended).map((a) => a.path).sort(), hero(4, ...steps).applications.some((a) => a.ended)], [[AT, id(11)].sort(), false]);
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

test('a homemade advancement is skipped and reported; a Special entry with no words does not throw', () => {
  const steps = [choice(1, 'root/level', { number: 8 }), give(10, COMPANION), choice(11, `${AT}/type`, refOf(HORSE)), give(20, MATURE), give(21, INCREDIBLE), choice(22, `${id(21)}/advancement`, { lab: 'abc', name: 'Swift' })];
  const r = build(ROOT, steps, (ref) => (ref.lab ? { id: 'user:t', name: 'Swift', type: 'companion_advancement' } : recordFor(ref)), { registry: REGISTRY });
  assert.deepEqual([companions(r)[0].stage, companions(r)[0].advancements, doc(r).skipped], ['mature', undefined, [{ list: 'companions', id: id(22), why: 'a homemade companion advancement' }]]);
  assert.equal(atStage(undefined, {}), undefined);
});

test('a grant of a grade print does not have is marked, and not applied', () => {
  const r = build(ROOT, [{ kind: 'give', id: id(10), v: 1, params: { record: { json: { name: 'Mine', grants: [{ id: 'g', ref: { id: 'x' } }] } } } }], (ref) => (ref.id === 'x' ? { id: 'x', waits: 'no such grade' } : recordFor(ref)), { registry: REGISTRY });
  assert.deepEqual([r.marks.filter((m) => m.code === 'bad_record').map((m) => m.message), r.applications.some((a) => a.record.id === 'x')], [['no such grade'], false]);
});

test('a second Animal Companion is marked, and stands beside the first', () => {
  const r = hero(1, horse, give(30, COMPANION), choice(31, `${id(30)}/companion/type`, refOf(SCORPION)));
  assert.deepEqual([companions(r).map((c) => c.name), r.marks.filter((m) => m.code === 'repeated').map((m) => m.record)], [['Horse', 'Scorpion'], [COMPANION['entry-id'], 'pf2e:companion']]);
});

test("the legacy Mature Animal Companion feats, the Druid's and the Ranger's, give the stage", () => {
  const worded = (p) => companions(hero(6, horse, give(20, p))).map(({ abilities, ...c }) => c); // each feat's own words aside
  const mature = worded(MATURE);
  for (const p of [LEGACY_MATURE_DRUID, LEGACY_MATURE_RANGER]) assert.deepEqual(worded(p), mature, p['entry-id']);
  assert.equal(mature[0].stage, 'mature');
});

// Past mature (fc82.74; Player Core p. 211).
const INCREDIBLE = FEATS['player_core incredible druid'];
const SPECIALIZED = FEATS['player_core specialized druid'];
const became = (n, name, feat = INCREDIBLE) => [give(n, feat), choice(n + 1, `${id(n)}/${['nimble', 'savage'].includes(name) ? 'advancement' : 'specialization'}`, refOf(GROWN[name]))];
const grown = (level, ...more) => hero(level, horse, choice(13, `${id(11)}/size`, { value: 'medium' }), give(20, MATURE), ...more);
const special = (n, name) => became(n, name, SPECIALIZED);
const codes = (r) => r.marks.filter((m) => ['not_distinct', 'over_max', 'off_list', 'repeated'].includes(m.code)).map((m) => m.code);

test('nimble and savage at 8th: their attributes, one expert skill, 2 or 3 more damage, and the advanced maneuver', () => {
  const [n] = companions(grown(8, ...became(21, 'nimble')));
  // Trained 10, expert 12. HP 8 + (6 + 4) x 8.
  assert.deepEqual(numbers(n), { ac: 25, hp: 88, saves: [16, 17, 15], perception: 15,
    skills: { Acrobatics: 17, Arcana: -4, Athletics: 15, Intimidation: 10, Stealth: 15, Survival: 15 }, attributes: [5, 5, 4, -4, 3, 0], strikes: [['hoof', [15, 11, 7], ['2d6+7 bludgeoning']]] });
  const { name, ability } = n.stat_block.offense.offensive_actions[1];
  assert.deepEqual([n.stage, n.advancements.map((a) => [a.name, a.kind]), n.stat_block.offense.offensive_actions.length, name, ability.action_type.name], ['nimble', [['Nimble', 'advanced']], 2, 'Gallop', 'Two Actions']);
  assert.match(n.advancements[0].text, /become magical/);
  const [s] = companions(grown(8, ...became(21, 'savage')));
  assert.deepEqual(numbers(s), { ac: 24, hp: 88, saves: [16, 16, 15], perception: 15,
    skills: { Acrobatics: 14, Arcana: -4, Athletics: 18, Intimidation: 10, Stealth: 14, Survival: 15 }, attributes: [6, 4, 4, -4, 3, 0], strikes: [['hoof', [16, 12, 8], ['2d6+9 bludgeoning']]] });
  assert.deepEqual([s.stage, s.stat_block.creature_type.size], ['savage', 'Large']);
  assert.equal(companions(hero(8, choice(11, `${AT}/type`, refOf(BAT)), give(20, MATURE), ...became(21, 'savage')))[0].stat_block.creature_type.size, 'Large', 'a Small bat grows twice, to Large');
  const none = grown(8, give(21, INCREDIBLE));
  assert.deepEqual([companions(none)[0].stage, companions(none)[0].advancements, none.open.includes(`${id(21)}/advancement`)], ['mature', undefined, true]);
});

test('specialized at 14th: three dice, the added damage doubles, master saves; a second specialization adds only its own', () => {
  const [b] = companions(grown(14, ...became(21, 'savage'), ...special(23, 'bully')));
  // Trained 16, expert 18, master 20. HP 8 + (6 + 4) x 14.
  assert.deepEqual(numbers(b), { ac: 31, hp: 148, saves: [24, 25, 23], perception: 23,
    skills: { Acrobatics: 21, Arcana: -2, Athletics: 25, Intimidation: 21, Stealth: 21, Survival: 21 }, attributes: [7, 5, 4, -2, 3, 3], strikes: [['hoof', [25, 21, 17], ['3d6+13 bludgeoning']]] });
  assert.deepEqual([b.stage, b.advancements.map((a) => a.name)], ['specialized', ['Savage', 'Bully']]);
  const two = grown(14, ...became(21, 'savage'), ...special(23, 'bully'), ...special(25, 'tracker'));
  const [t] = companions(two);
  assert.deepEqual([t.stat_block.offense.offensive_actions[0].attack.damage[0].formula, ['str', 'dex', 'int', 'wis'].map((a) => t.stat_block.statistics[a]), numbers(t).skills.Survival, codes(two)], ['3d6+13', [7, 5, -2, 4], 24, []], 'Survival: expert from its type, so master');
  const same = grown(14, ...became(21, 'savage'), ...special(23, 'bully'), ...special(25, 'bully'));
  assert.deepEqual([companions(same), codes(same)], [[b], ['repeated', 'not_distinct']], 'the same one twice is marked, and counts once');
  // Ranks: the graph of each specialization beside nimble. [Acrobatics, Athletics, Stealth, Survival, Intimidation, unarmored, barding, Fortitude].
  const ranks = (name) => { const g = own(grown(14, ...became(21, 'nimble'), ...special(23, name))); return ['skills.acrobatics', 'skills.athletics', 'skills.stealth', 'skills.survival', 'skills.intimidation', 'armor.unarmored', 'armor.barding', 'saves.fortitude'].map((n) => g.resolve(`rank.${n}`)); };
  assert.deepEqual(Object.fromEntries(['ambusher', 'bully', 'daredevil', 'racer', 'tracker', 'wrecker'].map((n) => [n, ranks(n).join('')])),
    { ambusher: '21221213', bully: '22122113', daredevil: '31121213', racer: '21121114', tracker: '21131113', wrecker: '23121113' });
});

test("the Racer's Speed: +10 feet to the one picked, and a line for a Speed it doesn't have", () => {
  const racer = (type, value) => companions(hero(14, choice(11, `${AT}/type`, refOf(type)), give(20, MATURE), ...became(21, 'nimble'), ...special(23, 'racer'), ...(value ? [choice(25, `${id(24)}/speed`, { value })] : [])))[0];
  const speeds = (c) => c.stat_block.offense.speed.movement.map((m) => m.name);
  assert.deepEqual([speeds(racer(HORSE)), speeds(racer(HORSE, 'speed')), racer(HORSE, 'speed').notes], [['40 feet'], ['50 feet'], undefined]);
  assert.deepEqual([speeds(racer(HORSE, 'fly')), racer(HORSE, 'fly').notes], [['40 feet'], ['Racer: your companion has no fly Speed']]);
  assert.deepEqual(racer(SHARK, 'speed').notes, ['Racer: your companion has no land Speed']);
  assert.deepEqual(speeds(racer(BAT, 'fly')).at(-1), `fly ${BAT.animal_companion.speed.movement.find((m) => m.movement_type === 'fly').value + 10} feet`);
});

test('both nimble and savage are marked and both count; one from two feats counts once; every edition of the feats gives them', () => {
  const both = grown(10, ...became(21, 'nimble'), ...became(23, 'savage', FEATS['player_core incredible ranger']));
  assert.deepEqual([companions(both)[0].advancements.map((a) => a.name), codes(both)], [['Nimble', 'Savage'], ['over_max']]);
  // Str 3 + 1 + 1 + 2; 2 + 3 more damage, each once, and specialized doubles it.
  const dice = (r) => companions(r)[0].stat_block.offense.offensive_actions[0].attack.damage[0].formula;
  assert.deepEqual([dice(both), dice(grown(14, ...became(21, 'nimble'), ...became(23, 'savage', FEATS['player_core incredible ranger']), ...special(25, 'tracker')))], ['2d6+12', '3d6+17']);
  const nimble = companions(grown(10, ...became(21, 'nimble')));
  const twice = grown(10, ...became(21, 'nimble'), ...became(23, 'nimble', FEATS['player_core incredible ranger']));
  assert.deepEqual([companions(twice)[0].stat_block, codes(twice).includes('over_max')], [nimble[0].stat_block, false]);
  for (const [k, p] of Object.entries(FEATS)) {
    const r = k.includes('incredible') ? grown(16, ...became(21, 'nimble', p)) : grown(16, ...became(21, 'nimble'), ...became(23, 'racer', p));
    assert.deepEqual([companions(r)[0].stage, codes(r), r.not_encoded.filter((x) => [id(21), id(23)].includes(x.app))], [k.includes('incredible') ? 'nimble' : 'specialized', [], []], k);
  }
  const wrong = grown(8, give(21, INCREDIBLE), choice(22, `${id(21)}/advancement`, refOf(GROWN.bully)));
  assert.deepEqual(codes(wrong), ['off_list']);
});

test('of two feats that give one stage, the one with no red mark is the one that counts', () => {
  const r = grown(8, ...became(21, 'nimble'), ...became(23, 'nimble', FEATS['player_core incredible ranger']));
  r.marks = [{ code: 'homemade', kind: 'rule', app: id(21) }];
  const { paths } = doc(r);
  assert.deepEqual(paths['/character/companions/0/advancements/0'].app, [id(24)]);
});

test("crossing the pick out takes the stage off, and a maneuver's place names what taught it", () => {
  const r = grown(8, ...became(21, 'nimble'));
  assert.deepEqual(doc(r).paths['/character/companions/0/stat_block/offense/offensive_actions/1'].app, [id(22)]);
  assert.deepEqual(companions(grown(8, ...became(21, 'nimble'), cross(30, id(22)))), companions(grown(8)));
});

test("a type's words show the number for its stage", () => {
  const at = (type, level, ...more) => companions(hero(level, choice(11, `${AT}/type`, refOf(type)), give(20, MATURE), ...more))[0];
  const [nimble, special14] = [became(21, 'nimble'), [...became(21, 'nimble'), ...special(23, 'tracker')]];
  const maneuver = (c) => c.stat_block.offense.offensive_actions.at(-1).ability.text;
  assert.match(at(BEAR, 4).support_benefit, /takes 1d8 slashing damage from the bear\.$/);
  assert.match(at(BEAR, 8, ...nimble).support_benefit, /takes 2d8 slashing damage from the bear\.$/);
  assert.match(at(SCORPION, 14, ...special14).support_benefit, /deal 2d6 persistent poison damage\.$/);
  assert.deepEqual([at(SCORPION, 8, ...nimble).special, at(SCORPION, 14, ...special14).special], [["The scorpion's stinger attack deals an additional 1d4 poison damage."], ["The scorpion's stinger attack deals an additional 2d4 poison damage."]]);
  assert.deepEqual([maneuver(at(SAPLING, 8, ...nimble)), maneuver(at(SAPLING, 14, ...special14))].map((t) => /deals ([^.]*) damage with/.exec(t)[1]), ['2d6 bludgeoning', '3d6 bludgeoning']);
  assert.deepEqual([maneuver(at(SHARK, 8, ...nimble)), maneuver(at(SHARK, 14, ...special14))].map((t) => t.split('. ').at(-1)), ['The target of the shark’s Strike takes 2d8 slashing damage.', 'The target of the shark’s Strike takes 3d8 slashing damage.']);
  assert.deepEqual([maneuver(at(SNAKE, 8, ...nimble)), maneuver(at(SNAKE, 14, ...special14))], [12, 20].map((n) => `The snake deals ${n} bludgeoning damage to the grabbed creature; the creature must attempt a basic Fortitude save against your class DC.`));
  assert.equal(atStage('No numbers here.', { advanced: true, specialized: true }), 'No numbers here.');
});

test("the scorpion's stinger: 1d4 poison, two dice only once it's specialized", () => {
  const sting = (...more) => companions(hero(14, choice(11, `${AT}/type`, refOf(SCORPION)), ...more))[0].stat_block.offense.offensive_actions.slice(0, 2).map((x) => x.attack.damage.map((d) => d.formula.replace(/[+-]\d+$/, '') + ' ' + d.damage_type));
  assert.deepEqual(sting(give(20, MATURE), ...became(21, 'nimble')), [['2d6 piercing', '1d4 poison'], ['2d6 slashing']]);
  assert.deepEqual(sting(give(20, MATURE), ...became(21, 'nimble'), ...special(23, 'tracker'), ...special(25, 'bully')), [['3d6 piercing', '2d4 poison'], ['3d6 slashing']]);
});

// The support benefit on the owner's Strikes (fc82.76).
const SUPPORT = { situation: 'while your companion supports you' };
const supported = (r, on = [SUPPORT]) => play(r, { on }).drawn.stat_block.offense.offensive_actions.map((x) => x.attack.damage.map((d) => [d.formula, d.damage_type, ...(d.persistent ? ['persistent'] : []), ...(d.notes ? [d.notes] : [])]));

test("a companion's support adds its dice to every Strike of its owner's while the switch is on, one more if nimble or savage", () => {
  const with_ = (type, ...more) => hero(14, choice(11, `${AT}/type`, refOf(type)), ...more);
  const extra = (r) => supported(r).map((d) => d.slice(1));
  assert.deepEqual(extra(with_(BEAR)), [[['1d8', 'slashing', 'from your bear']]]);
  assert.deepEqual(extra(with_(BEAR, give(20, MATURE), ...became(21, 'savage'), ...special(23, 'bully'))), [[['2d8', 'slashing', 'from your bear']]]);
  assert.deepEqual(extra(with_(BEAR, give(20, MATURE), ...became(21, 'savage'), ...became(23, 'nimble', FEATS['player_core incredible ranger']))), [[['2d8', 'slashing', 'from your bear']]], 'both: still one die more');
  assert.deepEqual(extra(with_(SCORPION)), [[['1d6', 'poison', 'persistent']]]);
  assert.deepEqual(extra(with_(DRAKE, give(20, MATURE), ...became(21, 'nimble'))), [[['2d4', 'fire', 'from your drake']]]);
  assert.deepEqual(doc(with_(BEAR)).json.stat_block.offense.offensive_actions.map((x) => x.attack.damage.map((d) => [d.formula, d.notes])), [[['1d4', '+1d8 slashing while your companion supports you (from your bear)']]], 'off: a note on the Strike');
  assert.deepEqual(play(with_(BEAR)).switches.situations.filter((s) => s.situation === SUPPORT.situation).map((s) => s.on), [false]);
  assert.deepEqual(play(with_(BAT)).switches.situations.filter((s) => s.situation === SUPPORT.situation), [], 'a benefit that changes no number has no switch');
  assert.equal(companions(with_(BEAR))[0].stat_block.offense.offensive_actions[0].attack.damage.length, 1, "never on the companion's own");
});

test('no companion, no support: crossing out the companion or its type takes the switch off the owner', () => {
  for (const [type, on] of [[BEAR, 2], [HORSE, 1]]) {
    const r = (...more) => hero(14, choice(11, `${AT}/type`, refOf(type)), ...more);
    const switches = (x) => play(x).switches.situations.filter((s) => s.situation === SUPPORT.situation).length;
    assert.deepEqual([supported(r())[0].length, switches(r())], [on, 1]);
    for (const app of [AT, id(11), id(10)]) {
      const gone = r(cross(50, app));
      assert.deepEqual([companions(gone), supported(gone), switches(gone)], [undefined, supported(hero(14), []), 0], `${type.name} ${app}`);
    }
  }
});

test("the horse's support: twice the weapon's dice on a melee Strike, three times with jousting", () => {
  const flat = (r, on) => supported(r, on).map(([d]) => d[0]);
  const sword = hero(14, horse, equip(40, LONGSWORD));
  const [off, on] = [flat(sword, []), flat(sword)].map((x) => x.map((f) => Number(/\+(\d+)$/.exec(f)?.[1] ?? 0)));
  assert.deepEqual(on.map((x, i) => x - off[i]), off.map(() => 2), 'one die each: the longsword and the fist');
  const striking = JSON.parse(JSON.stringify(LONGSWORD));
  for (const m of striking.stat_block.offense.weapon_modes) { m.damage[0].dice_count = 2; m.damage[0].formula = m.damage[0].formula.replace(/^1/, '2'); m.traits = [...(m.traits ?? []), { name: 'Jousting d6' }]; }
  const r = build(ROOT, [choice(1, 'root/level', { number: 14 }), choice(2, 'root/ancestry', refOf(HUMAN)), give(10, COMPANION), horse, equip(40, LONGSWORD)], (ref) => (ref.entry_id === LONGSWORD['entry-id'] ? mergeOverlay(striking, overlayFor(ref)) : recordFor(ref)), { registry: REGISTRY });
  const at = (x) => play(r, { on: x }).drawn.stat_block.offense.offensive_actions.find((a) => a.attack.weapon === 'longsword').attack.damage[0].formula;
  assert.deepEqual([at([]), at([SUPPORT])], ['2d8', '2d8+6']);
});

// What your feats and spells do for it (fc82.78, fc82.79).
const names = (r) => companions(r)[0].abilities?.map((a) => a.name);

test("Mature Animal Companion's Stride or Strike without a command is on the companion, in the words of the feat you have", () => {
  const text = (p) => companions(hero(6, horse, give(20, p)))[0].abilities.map((a) => a.text);
  assert.deepEqual([companions(hero(6, horse))[0].abilities, text(MATURE)], [undefined, [MATURE.feat.text]]);
  assert.match(text(LEGACY_MATURE_RANGER)[0], /Stride toward or Strike your prey/);
  const r = hero(6, horse, give(20, MATURE));
  assert.deepEqual(doc(r).paths['/character/companions/0/abilities/0'].app, [id(20)]);
  assert.equal(companions(hero(6, horse, give(20, MATURE), cross(30, id(20))))[0].abilities, undefined, 'crossed out');
});

test("Companion's Cry, Side by Side and Instinctive Support are said on the companion, and nowhere as unread", () => {
  for (const n of ['companions_cry', 'companions_cry_legacy', 'side_by_side_druid', 'side_by_side_ranger', 'side_by_side_druid_legacy', 'side_by_side_ranger_legacy', 'instinctive_support']) {
    const r = hero(12, horse, give(20, HELP[n]));
    assert.deepEqual([companions(r)[0].abilities, r.not_encoded.filter((x) => x.app === id(20)), companions(r)[0].stat_block], [[{ name: HELP[n].feat.name, text: HELP[n].feat.text }], [], companions(hero(12, horse))[0].stat_block], n);
  }
});

test('Heal Companion, Magic Hide and Enlarge Companion, whatever feat gave the spell', () => {
  const warden = (level, feat, spell) => hunter('flurry', { level, more: [give(20, HELP[feat]), choice(21, `${id(20)}/spell`, refOf(SPELLS[spell]))] });
  const said = (r) => companions(r)[0].abilities;
  assert.deepEqual([1, 5, 20].map((level) => said(warden(level, 'initiate_warden', 'heal_companion'))), [[1, 8], [3, 24], [10, 80]].map(([d, n]) => [{ name: 'Heal Companion', text: `1 action, touch: ${d}d10 Hit Points. 2 actions, 30 feet: ${d}d10+${n} Hit Points.` }]));
  const on = (r, situation) => { const p = play(r, { companions: [{ on: [{ situation }] }] }); const b = p.drawn.character.companions[0].stat_block; return [b.defense.ac.value, b.offense.offensive_actions[0].attack.damage[0].formula, p.switches.companions[0].situations.filter((s) => s.situation === situation).length]; };
  const [ac, dice] = on(hunter('flurry', { level: 5 }), 'x');
  for (const r of [warden(5, 'initiate_warden', 'magic_hide'), hunter('flurry', { level: 5, more: [give(20, HELP.magic_hide)] })]) {
    assert.deepEqual([on(r, 'with Magic Hide'), names(r)], [[ac + 1, dice, 1], ['Magic Hide']]);
    assert.deepEqual(companions(r)[0].stat_block.defense.ac.value, ac, 'off: as before');
  }
  const flat = (f) => Number(/\+(\d+)$/.exec(f)[1]);
  const [five, seven] = [5, 7].map((level) => warden(level, 'advanced_warden', 'enlarge_companion'));
  assert.deepEqual([five, seven].map((r) => flat(on(r, 'with Enlarge Companion')[1]) - flat(on(r, 'x')[1])), [2, 4]);
  assert.deepEqual([five, seven].map((r) => /it's (\w+):/.exec(said(r)[0].text)[1]), ['Large', 'Huge']);
  assert.deepEqual(doc(five).paths['/character/companions/0/abilities/0'].app.length, 1);
  // Already too big: a horse picked as Large, or a Medium one that matured, at 5th; at 7th it can still be Huge.
  const big = (level, ...more) => hunter('flurry', { level, more: [give(20, HELP.advanced_warden), choice(21, `${id(20)}/spell`, refOf(SPELLS.enlarge_companion)), ...more] });
  const size = (value) => choice(13, `${id(11)}/size`, { value });
  assert.deepEqual([big(5, size('medium')), big(5, size('large')), big(5, size('medium'), give(30, MATURE)), big(7, size('large'))].map((r) => [on(r, 'with Enlarge Companion')[2], names(r).at(-1)]), [1, 0, 0, 1].map((n) => [n, 'Enlarge Companion']));
  const legacy = hunter('flurry', { level: 5, more: [give(20, HELP.advanced_warden), choice(21, `${id(20)}/spell`, refOf(LEGACY_ENLARGE))] });
  assert.match(said(legacy)[0].text, /it's Huge: .* \+4 status/);
  const mine = build(ROOT, [choice(1, 'root/level', { number: 5 }), choice(4, 'root/class', refOf(RANGER)), give(10, COMPANION), horse, give(20, HELP.initiate_warden), choice(21, `${id(20)}/spell`, { lab: 'abc', name: 'Magic Hide' })], (ref) => (ref.lab ? { id: 'user:t', name: 'Magic Hide', type: 'spell' } : recordFor(ref)), { registry: REGISTRY });
  assert.equal(said(mine), undefined, 'a homemade spell of the name');
});

// A Ranger with an edge and a companion from the feat, remastered or legacy.
const PREY = [{ against: HUNTED_PREY }];
const hit = (n) => [{ against: `${HUNTED_PREY}, ${n} hit in a round` }];
const hunter = (edge, { level = 1, p = HORSE, feat = COMPANION, more = [] } = {}) => build(ROOT, [choice(1, 'root/level', { number: level }), choice(2, 'root/ancestry', refOf(HUMAN)), choice(4, 'root/class', refOf(RANGER)),
  ...(edge ? [choice(5, `${id(4)}/hunters-edge/edge`, refOf(EDGES[edge]))] : []), give(10, feat), choice(11, `${AT}/type`, refOf(p)), ...more], recordFor, { registry: REGISTRY, lists: { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES } });
// The companion's graph: what a node gains with switches on, and its first Strike's nodes.
const beast = (r) => {
  const { result: own } = companionBuilds(r)[0];
  assert.deepEqual(own.marks.filter((m) => m.code === 'bad_record'), []);
  const strike = own.graph.names().find((n) => /^strikes\..*\.attack$/.test(n) && !n.includes('fist')).replace(/\.attack$/, '');
  const at = (n, on = []) => own.graph.view(on).resolve(n);
  return { gain: (n, on) => at(n, on) - at(n), map: (on) => ['map2', 'map3'].map((m) => at(`${strike}.${m}`, on) - at(`${strike}.attack`, on)),
    dice: (on) => /(\d+d8) precision/.exec(own.graph.view(on).explain(`${strike}.damage`).formula)?.[1], abilities: Object.fromEntries((companions(r)[0].stat_block.defense.automatic_abilities ?? []).map((a) => [a.name, a.text])) };
};
const EDITIONS = ['', '_legacy'].flatMap((e) => [COMPANION, LEGACY_COMPANION].map((feat) => [e, feat]));

test("a Ranger's companion gains Hunt Prey: +2 to Seek and Track, still +2 when Masterful Hunter gives the Ranger +4", () => {
  for (const level of [1, 17, 20]) for (const feat of [COMPANION, LEGACY_COMPANION]) {
    const b = beast(hunter(undefined, { level, feat }));
    assert.deepEqual([b.gain('perception', [{ situation: 'to Seek your hunted prey' }]), b.gain('skills.survival', [{ situation: 'to Track your hunted prey' }]), Object.keys(b.abilities)], [2, 2, ['Hunt Prey']], `${level}`);
  }
});

test("Flurry on a companion: the edge's penalties at every level, a horse's agile hoof and a shark's jaws", () => {
  for (const [e, feat] of EDITIONS) for (const level of [1, 20]) {
    const b = beast(hunter(`flurry${e}`, { level, feat })); // a hoof is agile
    assert.deepEqual([b.map([]), b.map(PREY)], [[-4, -8], [-2, -4]]);
    const s = beast(hunter(`flurry${e}`, { level, feat, p: SHARK }));
    assert.deepEqual([s.map([]), s.map(PREY)], [[-5, -10], [-3, -6]]);
  }
});

test("Precision on a companion: its own 11th and 19th level dice, and never Masterful Hunter's second or third hit", () => {
  for (const [e, feat] of EDITIONS) {
    const dice = (level) => { const b = beast(hunter(`precision${e}`, { level, feat })); return ['first', 'second', 'third'].map((n) => b.dice(hit(n))); };
    assert.deepEqual([1, 10, 11, 17, 19].map(dice), ['1d8', '1d8', '2d8', '2d8', '3d8'].map((d) => [d, undefined, undefined]));
  }
});

test('Outwit on a companion: +1 AC, +2 to three skills and to Recall Knowledge, at 20th too', () => {
  for (const [e, feat] of EDITIONS) for (const level of [1, 20]) {
    const b = beast(hunter(`outwit${e}`, { level, feat }));
    const gains = (on) => Object.fromEntries(Object.keys(SKILL_ATTRIBUTES).map((s) => [s, b.gain(`skills.${s}`, on)]).filter(([, v]) => v));
    assert.deepEqual([b.gain('ac', PREY), gains(PREY), gains([{ situation: RECALL_PREY }])],
      [1, { deception: 2, intimidation: 2, stealth: 2 }, { arcana: 2, crafting: 2, medicine: 2, nature: 2, occultism: 2, religion: 2, society: 2 }]);
  }
});

test("Vindication on a companion: the edge's benefit, with no warden spells and no 17th-level part", () => {
  for (const level of [1, 20]) {
    const r = hunter('vindication', { level });
    assert.deepEqual(beast(r).abilities.Vindication, 'Your hunted prey takes a –1 status penalty to its saving throws against divine spells you cast.');
    assert.deepEqual(companions(r)[0].stat_block.offense.offensive_actions.filter((a) => a.spells), []);
    const mine = doc(r).json.stat_block.defense.automatic_abilities.filter((a) => a.name === 'Vindication').map((a) => a.text);
    assert.deepEqual(mine, [`Your hunted prey takes a –${level === 20 ? 2 : 1} status penalty to its saving throws against divine spells you cast.`]);
  }
});

test("without the feat's Ranger line there is none: a Druid's companion, and an edge crossed out", () => {
  const druid = hero(1, choice(3, 'root/class', refOf(DRUID)), horse);
  assert.deepEqual(beast(druid).abilities, {});
  const crossed = beast(hunter('flurry', { more: [cross(50, id(5))] }));
  assert.deepEqual([crossed.map(PREY), Object.keys(crossed.abilities)], [[-4, -8], ['Hunt Prey']]);
});

test('play: your hunted prey is one switch for both; every other is each creature\'s own', () => {
  const r = hunter('outwit');
  const ac = (s) => [s.drawn.stat_block.defense.ac.value, s.drawn.character.companions[0].stat_block.defense.ac.value];
  const [off, on] = [play(r), play(r, { on: PREY })];
  assert.deepEqual(ac(on).map((v, i) => v - ac(off)[i]), [1, 1]);
  const labels = (s) => s.situations.map((x) => x.against ?? x.situation);
  assert.deepEqual([labels(on.switches).filter((x) => x === HUNTED_PREY), labels(on.switches.companions[0]).includes(HUNTED_PREY), labels(on.switches.companions[0]).includes('to Seek your hunted prey')], [[HUNTED_PREY], false, true]);
  const sources = on.switches.situations.find((x) => x.against === HUNTED_PREY).sources;
  assert.deepEqual([new Set(sources).size, sources.length > 0], [sources.length, true]);
  // The place of each number is its own creature's: neither one's change shows on the other.
  assert.deepEqual([on.paths['/stat_block/defense/ac/value'].play.from, on.paths['/character/companions/0/stat_block/defense/ac/value'].play.from], ac(off));

  // Precision's first hit: the companion's only, then the owner's only.
  const p = hunter('precision');
  const dice = (s) => [s.drawn.stat_block, s.drawn.character.companions[0].stat_block].map((b, i) => { const at = i ? '/character/companions/0' : ''; return b.offense.offensive_actions.flatMap((a, j) => (a.attack?.damage ?? []).map((d, k) => [d, s.paths[`${at}/stat_block/offense/offensive_actions/${j}/attack/damage/${k}/formula`]])).filter(([d]) => d.damage_type === 'precision').map(([, x]) => x.off === undefined); });
  const [first] = hit('first');
  assert.deepEqual([dice(play(p)), dice(play(p, { companions: [{ on: [first] }] })), dice(play(p, { on: [first] }))], [[[false], [false]], [[false], [true]], [[true], [false]]]);
  // One in a companion's own list is ignored, and unused never names the shared one for a reader that has it.
  const own = play(r, { companions: [{ on: PREY }] });
  assert.deepEqual([ac(own), own.switches.companions[0].unused, on.switches.unused, on.switches.companions[0].unused], [ac(off), [], [], []]);
});

test("play: a companion's damage types and conditions are its own; a bad companions list throws", () => {
  const r = hunter('flurry');
  const s = play(r, { companions: [{ off: ['bludgeoning'], conditions: [{ name: 'frightened', value: 1 }] }] });
  const base = play(r);
  assert.deepEqual([s.drawn.stat_block, s.switches.damage_types.every((t) => t.on), s.switches.companions[0].damage_types], [base.drawn.stat_block, true, [{ type: 'bludgeoning', on: false }]]);
  assert.equal(s.drawn.character.companions[0].stat_block.defense.ac.value, base.drawn.character.companions[0].stat_block.defense.ac.value - 1);
  for (const companions of [{}, [null], [3], [{ on: 'x' }], [{ off: 'x' }], [{ conditions: 5 }]]) for (const x of [r, hero(1)]) assert.throws(() => play(x, { companions }), /companions/);
  assert.throws(() => play(r, { companions: [{ on: [{}] }] }), /a switch is/);
  assert.equal(play(hero(1)).switches.companions, undefined);
});

test("the owner's own marks stay off a companion's numbers: a homemade +1 AC reddens only the owner's", () => {
  const { paths } = doc(hero(1, horse, { kind: 'give', id: id(40), v: 1, params: { record: { json: { name: 'Mine', effects: [{ target: 'ac', value: 1 }] } } } }));
  assert.deepEqual([paths['/stat_block/defense/ac/value'].rule?.length, paths['/character/companions/0/stat_block/defense/ac/value'].rule], [1, undefined]);
});

test("a homemade hunter's edge is the owner's only, and reported", () => {
  const r = build(ROOT, [choice(1, 'root/level', { number: 1 }), choice(4, 'root/class', refOf(RANGER)), choice(5, `${id(4)}/hunters-edge/edge`, { lab: 'abc', name: 'Stalk' }), give(10, COMPANION), horse],
    (ref) => (ref.lab ? { id: 'user:e', name: 'Stalk', type: 'subclass', effects: [{ target: 'ac', value: 1 }] } : recordFor(ref)), { registry: REGISTRY });
  assert.deepEqual([companions(r)[0].stat_block.defense.ac.value, doc(r).skipped], [15, [{ list: 'companions', id: id(5), why: "a homemade hunter's edge, for the companion" }]]);
});

test("play: two companions each have their own switches, and the owner's conditions and damage types reach neither", () => {
  const r = hunter('outwit', { feat: LEGACY_COMPANION, more: [give(30, COMPANION), choice(31, `${id(30)}/companion/type`, refOf(SCORPION))] });
  const look = (s) => s.drawn.character.companions.map((c) => [c.name, c.stat_block.defense.ac.value, c.stat_block.senses.perception.value]);
  const seek = { situation: 'to Seek your hunted prey' };
  const base = look(play(r));
  const s = play(r, { on: PREY, companions: [{}, { on: [seek] }] });
  assert.deepEqual(look(s), base.map(([name, ac, perception], i) => [name, ac + 1, perception + (i === 1 ? 2 : 0)]));
  assert.deepEqual(s.switches.companions.map((c) => c.situations.find((x) => x.situation === seek.situation).on), [false, true]);
  assert.deepEqual(look(play(r, { off: ['bludgeoning'], conditions: [{ name: 'frightened', value: 2 }] })), base);
  assert.deepEqual(play(r, { off: ['bludgeoning'] }).switches.companions.map((c) => c.damage_types.every((t) => t.on)), [true, true]);
});

test("play: the prey switch is offered when only the companion reads it", () => {
  const r = hunter('flurry', { more: [cross(50, 'root/fist')] });
  const { situations } = play(r).switches;
  assert.deepEqual(situations.filter((x) => x.against === HUNTED_PREY).map((x) => [x.on, x.sources.length > 0]), [[false, true]]);
  assert.deepEqual(play(r, { on: PREY }).switches.unused, []);
});

// Barding (fc82.75; Player Core p. 206, Table 6-18).
const equip = (n, p, params = {}) => ({ kind: 'equip', id: id(n), v: 1, params: { item: refOf(p), ...params } });
const PLAIN = ITEMS['player_core/barding'];
const light = { variant: 'Barding (Light; Small or Medium)', for: AT };
const heavy = { variant: 'Barding (Heavy; Large)', for: AT };
const [ZEPHYR, WAVERIDER, SPIKES, SADDLE] = ['gm_core/barding_of_the_zephyr', 'grand_bazaar/waverider_barding', 'draconic_codex/anti-dragon_barding', 'battlecry/barding_saddle'].map((n) => ITEMS[n]);
const stepOf = (r, n) => { const { status, reason } = r.steps.find((s) => s.id === id(n)); return [status, reason]; };
const [medium, large] = ['medium', 'large'].map((value) => choice(13, `${id(11)}/size`, { value }));
const own = (r) => companionBuilds(r)[0].result.graph;
const linesOf = (r, n) => r.not_encoded.find((x) => x.app === id(n))?.rules ?? [];

test('the barding numbers are the published table\'s, in both editions', () => {
  for (const n of ['player_core/barding', 'core_rulebook/barding']) {
    const rows = ITEMS[n].stat_block.sections[0].text.split('\n').filter((l) => /^\| (Light|Heavy) /.test(l)).map((l) => l.split('|').slice(1, -1).map((x) => x.trim()));
    assert.equal(rows.length, 4);
    for (const [weight, size, , ...rest] of rows) {
      const [ac, cap, check, speed, , strength] = rest.map((x) => parseInt(x, 10));
      assert.deepEqual({ ac, cap, check, speed, strength }, BARDING[weight.toLowerCase()], `${n} ${weight} ${size}`);
      assert.ok(ITEMS[n].stat_block.variants.some((v) => v.name === `Barding (${weight}; ${size.replace(/ \(.*/, '')})`));
    }
  }
});

test('light and heavy barding on a horse: AC, Dex cap, check and Speed penalties by its Strength modifier; the owner has none', () => {
  const at = (...more) => { const [c] = companions(hero(1, horse, ...more)); const n = numbers(c); return [n.ac, c.stat_block.offense.speed.movement[0].value, n.skills.Athletics, n.skills.Acrobatics, n.skills.Survival]; };
  // Strength +3 meets light's; heavy asks for +5.
  assert.deepEqual([at(), at(equip(40, PLAIN, light)), at(equip(40, PLAIN, heavy)), at(equip(40, ITEMS['core_rulebook/barding'], heavy))], [[15, 40, 6, 5, 4], [16, 40, 6, 5, 4], [18, 30, 3, 2, 4], [18, 30, 3, 2, 4]]);
  // A drake's Strength is +2, so light slows it too.
  const drake = companions(hero(1, choice(11, `${AT}/type`, refOf(DRAKE)), equip(40, PLAIN, { ...light, variant: 'Barding (Light; Large)' })))[0];
  assert.deepEqual([drake.stat_block.offense.speed.movement[0].value, drake.stat_block.defense.ac.value], [40, 10 + 1 + 3 + 1]);
  const r = hero(1, horse, equip(40, PLAIN, heavy));
  const [mine, bare] = [r, hero(1, horse)].map((x) => doc(x).json.stat_block);
  assert.deepEqual(mine, bare);
  assert.deepEqual([companions(r)[0].stat_block.gear.map((g) => g.name), doc(r).paths['/character/companions/0/stat_block/gear/0']], [['barding (heavy; large)'], { app: id(40) }]);
  assert.deepEqual(validate(SCHEMA.$defs.equip_params, equip(40, PLAIN, heavy).params, SCHEMA), []);
});

test("barding goes by its own rank, not unarmored defense's", () => {
  const g = own(hero(1, horse, equip(40, PLAIN, light)));
  assert.deepEqual([g.resolve('rank.armor.barding'), g.explain('ac').modifiers.some((m) => m.args?.rank === 'rank.armor.barding')], [1, true]);
  assert.equal(hero(1, horse).graph.names().includes('rank.armor.barding'), false);
});

test('barding of another size keeps its numbers and says so; a size not picked yet that could fit does not', () => {
  const at = (level, ...more) => { const [c] = companions(hero(level, horse, equip(40, PLAIN, light), ...more)); return [c.stat_block.defense.ac.value, c.notes]; };
  const note = ['Barding (Light; Small or Medium): your companion is Large'];
  assert.deepEqual([at(1, medium), at(1), at(1, large)], [[16, undefined], [16, undefined], [16, note]]);
  assert.deepEqual(at(4, medium, give(20, MATURE))[1], note);
});

test('without for it is only carried; with no grade it has no numbers; a wrong for or grade waits', () => {
  const carried = hero(1, horse, equip(40, PLAIN, { variant: light.variant }));
  assert.deepEqual([stepOf(carried, 40), doc(carried).json.stat_block.gear.map((g) => g.name), companions(carried)[0].stat_block.gear, companions(carried)[0].stat_block.defense.ac.value, doc(carried).json.stat_block.defense.ac.value],
    [['applied', undefined], ['barding (light; small or medium)'], [], 15, doc(hero(1)).json.stat_block.defense.ac.value]);
  assert.ok(linesOf(carried, 40).some((l) => l.startsWith('Nobody wears this')));
  assert.deepEqual(carried.marks.filter((m) => m.code === 'bad_reference' || m.code === 'bad_record'), []);
  const bare = hero(1, horse, equip(40, PLAIN, { for: AT }));
  assert.deepEqual([companions(bare)[0].stat_block.defense.ac.value, companions(bare)[0].stat_block.gear.length, linesOf(bare, 40)], [15, 1, ['Choose a grade: no numbers until one is named']]);
  const waits = (p, params) => stepOf(hero(1, horse, equip(40, p, params)), 40);
  assert.deepEqual([waits(PLAIN, { ...light, for: `${id(99)}/companion` }), waits(PLAIN, { ...light, for: id(11) }), waits(PLAIN, { ...light, for: '' }), waits(LONGSWORD, { for: AT }), waits(PLAIN, { ...light, variant: 'Barding (Pink)' })].map(([s, why]) => [s, why]),
    [['waiting', 'no such companion'], ['waiting', 'no such companion'], ['waiting', 'malformed step'], ['waiting', 'for is not supported yet for this item'], ['waiting', 'Barding has no grade "Barding (Pink)"']]);
});

test('barding for a companion that is not built stays applied, and is reported', () => {
  for (const r of [hero(1, equip(40, PLAIN, light)), hero(1, horse, equip(40, PLAIN, light), cross(50, id(11)))]) {
    assert.deepEqual([stepOf(r, 40)[0], companions(r), doc(r).json.stat_block.gear, doc(r).skipped], ['applied', undefined, [], [{ list: 'companions', id: id(40), why: 'barding for a companion that has no type yet, or is crossed out' }]]);
  }
});

test("the Animal order's own companion wears it by its longer path, and of two companions only the one named", () => {
  const path = `${id(4)}/feat/companion`;
  const r = hero(1, choice(3, 'root/class', refOf(DRUID)), choice(4, `${id(3)}/druidic-order/order`, refOf(ANIMAL)), choice(11, `${path}/type`, refOf(HORSE)), choice(12, `${AT}/type`, refOf(HORSE)), equip(40, PLAIN, { ...light, for: path }));
  const found = companionBuilds(r).map((c) => [c.base.path, c.worn.length, c.result.graph.resolve('ac')]).sort();
  assert.deepEqual(found, [[path, 1, 16], [AT, 0, 15]].sort());
});

test('item bonuses on a companion: only Speed and AC, at most +3 to AC, and explain says why', () => {
  const graph = own(hero(1, horse)).copy();
  graph.load({ id: 'x', effects: [{ target: 'ac', value: 5, bonus_type: 'item' }, { target: 'speed', value: 10, bonus_type: 'item' }, { target: 'speed.swim', value: 10, bonus_type: 'item' }, { target: 'saves.will', value: 2, bonus_type: 'item' }, { target: 'saves.will', value: 1, bonus_type: 'status' }, { target: 'perception', value: -1, bonus_type: 'item' }] });
  const g = own(hero(1, horse));
  assert.deepEqual(['ac', 'speed', 'speed.swim', 'saves.will', 'perception'].map((n) => graph.resolve(n) - g.resolve(n)), [3, 10, 10, 1, -1]);
  const [ac, will] = ['ac', 'saves.will'].map((n) => graph.explain(n).modifiers.find((m) => m.source === 'x' && m.bonus_type === 'item'));
  assert.deepEqual([ac.kept, ac.value, ac.limited_from, will.kept, will.reason], [true, 3, 5, false, 'a companion benefits from item bonuses only to Speed and AC, at most +3 to AC']);
});

test('magic barding: light numbers, a fly Speed, and a swim Speed or +10 feet to one', () => {
  const on = (s) => play(s.r, { companions: [{ on: [{ situation: s.label }] }] }).drawn.character.companions[0].stat_block.offense.speed.movement.map((m) => m.name);
  const fly = 'with Barding of the Zephyr activated';
  const swim = 'with Waverider Barding activated';
  for (const p of [ZEPHYR, ITEMS['core_rulebook/barding_of_the_zephyr']]) {
    const r = hero(1, horse, equip(40, p, { for: AT }));
    assert.deepEqual([companions(r)[0].stat_block.defense.ac.value, companions(r)[0].stat_block.offense.speed.movement.length, on({ r, label: fly })], [16, 1, ['40 feet', 'fly 30 feet']]);
  }
  const shark = hero(1, choice(11, `${AT}/type`, refOf(SHARK)), equip(40, WAVERIDER, { for: AT }));
  assert.deepEqual([on({ r: hero(1, horse, equip(40, WAVERIDER, { for: AT })), label: swim }), on({ r: shark, label: swim })], [['40 feet', 'swim 30 feet'], ['swim 50 feet']]);
});

test("Anti-Dragon Barding: its own item bonus to two saves' DCs beats the limit, by grade", () => {
  const label = 'to its DC against attempts to Grapple, Reposition, Shove, or Trip it';
  const at = (variant) => {
    const r = hero(1, horse, equip(40, SPIKES, { for: AT, ...(variant ? { variant } : {}) }));
    const v = own(r).view([{ situation: label }]);
    return [...['fortitude', 'reflex', 'will'].map((s) => v.resolve(`saves.${s}`) - own(r).resolve(`saves.${s}`)), own(r).resolve('ac'), /\d+d\d+/.exec(JSON.stringify(companions(r)[0].stat_block.defense.automatic_abilities ?? null))?.[0]];
  };
  assert.deepEqual([at(), at('Anti-Dragon Barding'), at('Greater Anti-Dragon Barding')], [[0, 0, 0, 15, undefined], [2, 2, 0, 16, '1d4'], [4, 4, 0, 16, '3d4']]);
});

test('Barding Saddle: heavy barding once unfolded, and nothing over other barding', () => {
  const unfold = choice(41, `${id(40)}/form`, { value: 'barding' });
  const ac = (...more) => own(hero(1, horse, ...more)).resolve('ac');
  for (const p of [SADDLE, ITEMS['knights_of_lastwall/barding_saddle']]) {
    const s = equip(40, p, { for: AT });
    const r = hero(1, horse, s, unfold);
    assert.deepEqual([ac(s), own(r).resolve('ac'), ac(s, unfold, equip(42, PLAIN, light)), hero(1, horse, s).open.some((x) => x.startsWith(id(40)))], [15, 18, 16, false]);
    assert.deepEqual(hero(1, horse, s, unfold, equip(42, PLAIN, light)).marks.filter((m) => m.code === 'over_max'), []);
  }
  // Two saddles: one folded first doesn't stop the other, and two unfolded are one barding.
  const [a, b] = [equip(40, SADDLE, { for: AT }), equip(42, SADDLE, { for: AT })];
  const second = choice(43, `${id(42)}/form`, { value: 'barding' });
  assert.deepEqual([ac(a, b, second), ac(a, b, unfold, second)], [18, 18]);
});

test("two bardings, or a third invested item, are marked on the owner's steps", () => {
  const over = (r) => r.marks.filter((m) => m.code === 'over_max').map((m) => [m.kind, m.node, m.value, m.max, m.apps]);
  const z = (n, p = ZEPHYR) => equip(n, p, { for: AT });
  assert.deepEqual(over(hero(1, horse, equip(40, PLAIN, light), equip(41, PLAIN, light))), [['rule', `companions.${AT}.barding`, 2, 1, [id(40), id(41)]]]);
  assert.deepEqual(over(hero(1, horse, z(40), z(41, SADDLE))), []);
  assert.deepEqual(over(hero(1, horse, z(40), z(41, SADDLE), z(42, ITEMS['knights_of_lastwall/barding_saddle']))), [['rule', `companions.${AT}.invested`, 3, 2, [id(40), id(41), id(42)]]]);
  assert.deepEqual(over(hero(1, horse, equip(40, PLAIN, light), equip(41, PLAIN, { variant: light.variant }))), [], 'a spare is only carried');
});

test('of two bardings the first is the armor, and the second adds only its own magic', () => {
  const at = (...more) => { const g = own(hero(1, horse, ...more)); return [g.resolve('ac'), g.view([{ situation: 'with Barding of the Zephyr activated' }]).resolve('speed.fly')]; };
  assert.deepEqual([at(equip(40, PLAIN, heavy), equip(41, PLAIN, light)), at(equip(40, PLAIN, light), equip(41, PLAIN, heavy)), at(equip(40, PLAIN, heavy), equip(41, ZEPHYR, { for: AT })), at(equip(40, PLAIN, { for: AT }), equip(41, PLAIN, light))],
    [[18, 0], [16, 0], [18, 20], [16, 0]]);
});

test('barding on a mature horse: AC, and Speed until its Strength meets heavy barding\'s', () => {
  const at = (level, params) => { const [c] = companions(hero(level, horse, give(20, MATURE), equip(40, PLAIN, params))); return [c.stat_block.defense.ac.value, c.stat_block.offense.speed.movement[0].value]; };
  // 10 + Dex 3 + trained; Strength is +4.
  assert.deepEqual([at(4, light), at(4, heavy), at(8, heavy)], [[20, 40], [22, 30], [26, 30]]);
});

test('a companion in a battle form (fc82.62): its size, its numbers and what the form allows, and nothing on its owner', () => {
  const pest = read('spells/player_core/pest_form');
  const r = hero(1, horse);
  const sheet = play(r, { companions: [{ active: [{ id: 'p', ref: refOf(pest) }] }], recordFor: (ref) => (ref.entry_id === pest['entry-id'] ? mergeOverlay(pest, overlayFor(ref)) : recordFor(ref)) });
  const [c] = sheet.drawn.character.companions;
  assert.deepEqual([c.form.name, c.stat_block.creature_type.size, c.stat_block.defense.ac.value], ['Pest', 'Tiny', 16]);
  assert.deepEqual({ ...sheet.drawn, character: { ...sheet.drawn.character, companions: [] } }, { ...play(r).drawn, character: { ...play(r).drawn.character, companions: [] } });
  assert.ok(!('form' in play(r).drawn.character.companions[0]));
});

test('Primal Howl is on the companion with the maneuver it prints, its actions and how often (fc82.99)', () => {
  const r = hero(10, horse, give(20, HELP.primal_howl));
  const { text, abilities: [howl] } = HELP.primal_howl.feat;
  assert.deepEqual([companions(r)[0].abilities, r.not_encoded.filter((x) => x.app === id(20))], [[{ name: 'Primal Howl', text: `${text} Primal Howl (Two Actions, once per hour): ${howl.effect}` }], []]);
});
