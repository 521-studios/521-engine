// Animal companions (fc82.56; Player Core pp. 206-211), a second build from the owner's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { characterDocument, play } from '../pf2e/character.js';
import { companionBuilds } from '../pf2e/companion.js';
import { COMMON_LANGUAGES, RECALL_PREY, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { HUNTED_PREY } from '../pf2e/strikes.js';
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
const [LEGACY_COMPANION, LEGACY_MATURE_DRUID, LEGACY_MATURE_RANGER] = ['animal_companion', 'mature_animal_companion_druid', 'mature_animal_companion_ranger'].map((n) => read(`feats/core_rulebook/${n}`));
const RANGER = read('classes/player_core/ranger');
const EDGES = Object.fromEntries([...['flurry', 'precision', 'outwit'].flatMap((n) => [[n, `player_core/${n}`], [`${n}_legacy`, `core_rulebook/${n}`]]), ['vindication', 'war_of_immortals/vindication']].map(([n, p]) => [n, read(`subclasses/${p}`)]));
const HUMAN = read('ancestries/player_core/human');
const published = new Map([read('weapons/player_core/fist'), COMPANION, MATURE, HUMAN, DRUID, LEAF, ANIMAL, LEGACY_COMPANION, LEGACY_MATURE_DRUID, LEGACY_MATURE_RANGER, RANGER, ...Object.values(EDGES), ...TYPES].map((p) => [p['entry-id'], p]));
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

test("the legacy Mature Animal Companion feats, the Druid's and the Ranger's, give the stage", () => {
  const mature = companions(hero(6, horse, give(20, MATURE)));
  for (const p of [LEGACY_MATURE_DRUID, LEGACY_MATURE_RANGER]) assert.deepEqual(companions(hero(6, horse, give(20, p))), mature, p['entry-id']);
  assert.equal(mature[0].stage, 'mature');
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
