// Format 0.1 (labs.md §7, §13 step 3): the schema, and a hand-made fighter at levels 1 and 5 replayed through the DAG.
// The replay is the engine's build() (doc 14 §5, step 4 PR 3), over hand-written records in place of the host's
// loadRecord; each file's json is the character document pf2e/character.js writes from it (step 4 PR 4).
import { test } from 'node:test';
import { degreeOf } from '../pf2e/degrees.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Registry, build, refsOf } from '../src/index.js';
import { SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { SIZE_AT, characterDocument, gaining, play } from '../pf2e/character.js';
import { condition } from '../pf2e/conditions.js';
import { DAG } from '../src/dag.js';
import { LAUNCHED, mergeOverlay, overlayFor } from '../pf2e/records.js';
import { defaultStrikes, strikeRules } from '../pf2e/strikes.js';
import { bombMode } from '../pf2e/bombs.js';
import { PROPULSIVE, STRIKE_RANK } from '../pf2e/modules.js';
import { validate, checkKeywords } from './helpers/json-schema.js';
import { LONGSWORD, RECORDS, MODULES, REFS, HUMAN_OVERLAY } from './fixtures/character/pf2e-records.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const SCHEMA = read('../schemas/lab-record-0.1.schema.json');
const EXAMPLES = Object.fromEntries(['fighter-1', 'fighter-5', 'unfinished'].map((n) => [n, read(`../schemas/examples/pf2e-${n}.json`)]));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_');

const byKey = new Map(RECORDS.map((r) => [r.source?.game_id ?? r.id, r]));
const recordFor = (ref) => byKey.get(ref.game_id ?? ref.id);

// The engine's build() (doc 14 §5), with the hand-written records standing in for the host's loadRecord.
const ROOT = byKey.get('pf2e:rules:character');
const REGISTRY = new Registry();
for (const [id, fn] of Object.entries(MODULES)) REGISTRY.addModule(id, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: ['common', 'draconic', 'dwarven', 'elven', 'gnomish'] };

function replay(file) {
  const result = build(ROOT, file.steps, recordFor, { registry: REGISTRY, lists: LISTS });
  const waiting = file.steps.filter((s) => result.steps.find((r) => r.id === s.id).status === 'waiting');
  const doc = characterDocument(result, { name: file.json.name, license: file.json.license }).json;
  return { ...result, dag: result.graph, waiting, doc };
}

test('the schema uses only keywords the test validator knows', () => checkKeywords(SCHEMA));

test('every ref hashes to its game_id from its book, page and name', () => {
  for (const r of Object.values(REFS)) {
    assert.equal(createHash('md5').update(`${r.book}: ${r.page}: ${r.name}`).digest('hex'), r.game_id, r.name);
  }
});

for (const [L, file] of Object.entries(EXAMPLES)) {
  test(`${L}: the file matches the schema`, () => {
    assert.deepEqual(validate(SCHEMA, file), []);
  });

  test(`${L}: its steps all apply, in any order, and the engine gives back its numbers and its open choices`, () => {
    for (const steps of [file.steps, [...file.steps].reverse()]) {
      const { waiting, open, marks, status, doc } = replay({ ...file, steps });
      assert.deepEqual([status, marks], ['done', []]);
      assert.deepEqual(waiting.map((s) => s.params.slot), []);
      assert.deepEqual(doc, file.json);
      assert.deepEqual(open.sort(), file.open.map((o) => o.slot).sort());
    }
  });

  test(`${L}: proficiencies list every trained skill and weapon group, and only those; the sheet every skill`, () => {
    const { dag } = replay(file);
    const all = dag.resolveAll();
    const trained = (prefix) => Object.keys(all).filter((n) => n.startsWith(prefix) && all[n] > 0).map((n) => n.slice(prefix.length)).sort();
    const { proficiencies } = file.json.character;
    assert.deepEqual(Object.keys(proficiencies.skills).sort(), trained('rank.skills.'));
    assert.deepEqual(Object.keys(proficiencies.weapon_groups).sort(), trained('rank.weapon_groups.'));
    // The sheet lists every skill (fc82.30), and every trained one, Lores included.
    assert.deepEqual(file.json.stat_block.statistics.skills.map((s) => slug(s.name)).sort(), [...new Set([...Object.keys(SKILL_ATTRIBUTES), ...trained('rank.skills.')])].sort());
  });

  test(`${L}: every ref is its record's, and every Strike's damage is in the document`, () => {
    for (const s of file.steps) {
      const r = s.kind === 'equip' ? s.params.item : s.params.pick;
      if (r.game_id) assert.deepEqual(r, recordFor(r).source);
    }
    // A damage node has no pointer (doc 14 §1), so a Strike the writer misses would be silent: count them.
    const { dag, doc } = replay(file);
    const damage = new Set(dag.names().filter((n) => n.startsWith('strikes.')).map((n) => n.replace(/\.damage\..*$/, '')).filter((n) => !n.match(/\.(attack|map2|map3|rank|familiar|sneak_attack|sly_striker|critical_specialization)$/)));
    assert.equal(doc.stat_block.offense.offensive_actions.length, damage.size);
  });
}

test('the schema refuses a malformed slot, a value pick that is not a node name, and a ref without its book', () => {
  const file = structuredClone(EXAMPLES['fighter-1']);
  file.steps[1].params.slot = 'root/ancestry.x';
  file.steps[5].params.pick = { value: 'Str' };
  delete file.steps[2].params.pick.book;
  const errors = validate(SCHEMA, file);
  assert.ok(errors.some((e) => e.startsWith('/steps/1/params/slot')), errors.join('\n'));
  assert.ok(errors.some((e) => e.startsWith('/steps/5/params/pick')), errors.join('\n'));
  assert.ok(errors.some((e) => e.startsWith('/steps/2/params/pick')), errors.join('\n'));
});

test('the schema takes a user-written class and feat, and a group on a step', () => {
  const file = structuredClone(EXAMPLES['fighter-1']);
  const mine = { name: 'Duelist', lab: { type: 'class', id: 'lab-1' } };
  file.json.character.class = mine;
  file.json.character.feats[0].feat = mine;
  file.steps[4].params.pick = { json: { name: 'Duelist' }, lab: mine.lab };
  file.steps[5].group = file.steps[6].group = '01JG4ZB0000000000000000001';
  assert.deepEqual(validate(SCHEMA, file), []);
});

// The writer's own rules (step 4 PR 4, 521-architect), on variations of the level 1 fighter.
const write = (steps, swap = {}) => {
  const load = (ref) => swap[ref.game_id ?? ref.lab?.id ?? ref.id] ?? recordFor(ref);
  const result = build(ROOT, steps, load, { registry: REGISTRY, lists: LISTS });
  assert.deepEqual([result.status, result.marks], ['done', []]);
  return characterDocument(result, { name: 'X' }).json;
};
const F1 = EXAMPLES['fighter-1'];

test("an uncommon ancestry: its rarity isn't a trait of the character, who stays Common", () => {
  const human = byKey.get(REFS.human.game_id);
  const rare = structuredClone(human);
  rare.json.ancestry.traits = [{ name: 'Uncommon', type: 'trait' }, ...rare.json.ancestry.traits];
  const ct = write(F1.steps, { [REFS.human.game_id]: rare }).stat_block.creature_type;
  assert.deepEqual([ct.rarity, ct.traits.map((t) => t.name), ct.creature_types], ['Common', ['Human', 'Humanoid'], ['Human', 'Humanoid']]);
});

test("a user-written class is listed by its { name, lab } ref", () => {
  const lab = { type: 'class', id: 'lab-1' };
  const steps = structuredClone(F1.steps);
  steps.find((s) => s.params.slot === 'root/class').params.pick = { json: { name: 'Duelist' }, lab };
  // A user record is declarative (checkUserRecord): the class trait a feat slot reads, and no compute.
  const mine = { id: 'user:lab-1', name: 'Duelist', type: 'class', json: { name: 'Duelist' }, nodes: { 'class.trait': { base: 0, data: { value: 'fighter' } } } };
  // A user-written record isn't in the book: marked homemade, red until a GM approves it (fc82.19 c).
  const result = build(ROOT, steps, (ref) => (ref.lab?.id === 'lab-1' ? mine : recordFor(ref)), { registry: REGISTRY, lists: LISTS });
  const step = steps.find((s) => s.params.slot === 'root/class').id;
  assert.deepEqual(result.marks, [{ code: 'homemade', app: step, kind: 'rule' }]);
  assert.deepEqual(characterDocument(result, { name: 'X' }).json.character.class, { name: 'Duelist', lab });
});

test('two equipped longswords are two Strikes and two gear entries, in step order', () => {
  const steps = structuredClone(F1.steps);
  const sword = steps.find((s) => s.params.item?.game_id === REFS.longsword.game_id);
  steps.push({ ...structuredClone(sword), id: '01JG4ZA0000000000000000099' });
  const sb = write(steps).stat_block;
  assert.deepEqual(sb.offense.offensive_actions.map((a) => [a.attack.weapon, a.attack.bonus.bonuses, a.attack.damage[0].formula]), [['longsword', [9, 4, -1], '1d8+4'], ['longsword', [9, 4, -1], '1d8+4'], ['fist', [9, 5, 1], '1d4+4']], 'the root\'s Fist last: root/fist sorts after the step ids');
  assert.deepEqual(sb.gear.map((g) => g.name), ['scale mail', 'longsword', 'steel shield', 'longsword']);
});

// 521-architect's and the review's cases on #98.
const SWORD = REFS.longsword.game_id;
const equip = (id, ref) => ({ kind: 'equip', id, v: 1, params: { item: ref } });

test("an appended damage component keeps its other fields, as applyTo keeps them", () => {
  const sword = byKey.get(SWORD);
  const step = F1.steps.find((s) => s.params.item?.game_id === SWORD).id;
  const flaming = { ...sword, effects: [...sword.effects, { target: 'strikes.{app}.melee.damage', op: 'append', value: { count: 1, die: 6, flat: 0, type: 'fire', persistent: true, notes: 'x' } }] };
  const damage = write(F1.steps, { [SWORD]: flaming }).stat_block.offense.offensive_actions[0].attack.damage;
  assert.equal(damage.length, 2, step);
  assert.deepEqual(damage[1], { persistent: true, notes: 'x', formula: '1d6', damage_type: 'fire', subtype: 'attack_damage', type: 'stat_block_section' });
});

// fc82.21: the document is the default state, every switch off. Runes aren't in 0.1, so fixture records stand in.
test('a keyed component is a note on the first printed one, never in the damage list; a keyed count is its component\'s formula in that situation', () => {
  const sword = byKey.get(SWORD);
  const t = 'strikes.{app}.melee.damage';
  const runed = { ...sword, effects: [...sword.effects,
    { target: t, op: 'append', against: 'undead', value: { count: 1, die: 6, type: 'vitality', persistent: true } },
    { target: t, op: 'append', value: { count: 1, die: 4, type: 'spirit' } },
    { target: `${t}.${sword.id}@{app}.count`, value: 1, against: 'unholy targets' },
    { target: `${t}.0.die`, value: 2, situation: 'while raging' },
    { target: `${t}.0.flat`, value: 2, situation: 'while raging' },
    { target: `${t}.0.flat`, value: 1, against: 'giants' }] };
  // The vitality append and the spirit one share a source, so the spirit one goes on a second record.
  const holy = { ...runed, effects: runed.effects.filter((e) => e.value?.type !== 'spirit') };
  const damage = write(F1.steps, { [SWORD]: holy }).stat_block.offense.offensive_actions[0].attack.damage;
  assert.deepEqual(damage.map((d) => [d.formula, d.damage_type, d.notes]),
    [['1d8+4', 'slashing', '1d10+6 while raging, +1 vs. giants, +1d6 persistent vitality vs. undead, +2d6 persistent vitality vs. undead, vs. unholy targets']],
    'die and flat in one situation are one formula; the holy count line here lands on the vitality component, so it is a note of both');
  const spirit = { ...runed, effects: runed.effects.filter((e) => e.against !== 'undead') };
  const both = write(F1.steps, { [SWORD]: spirit }).stat_block.offense.offensive_actions[0].attack.damage;
  assert.deepEqual(both.map((d) => [d.formula, d.damage_type, d.notes]), [['1d8+4', 'slashing', '1d10+6 while raging, +1 vs. giants'], ['1d4', 'spirit', '2d4 vs. unholy targets']]);
});

// 521-Architect on #132: nothing a keyed component carries is lost from the document.
test('a keyed component keeps splash and its notes; a keyed flat on an appended component is printed; a second switch on a keyed component is a note of both', () => {
  const sword = byKey.get(SWORD);
  const t = 'strikes.{app}.melee.damage';
  const c = `${t}.${sword.id}@{app}`;
  const strike = (effects) => write(F1.steps, { [SWORD]: { ...sword, effects: [...sword.effects, ...effects] } }).stat_block.offense.offensive_actions[0].attack.damage;
  const lit = strike([{ target: t, op: 'append', against: 'undead', value: { count: 1, die: 6, type: 'fire', splash: true, notes: 'only while lit' } }]);
  assert.deepEqual(lit.map((d) => d.notes), ['+1d6 splash fire vs. undead (only while lit)']);
  const flat = strike([{ target: t, op: 'append', value: { count: 1, die: 6, type: 'fire' } }, { target: `${c}.flat`, value: 2, against: 'undead' }]);
  assert.deepEqual(flat.map((d) => [d.formula, d.notes]), [['1d8+4', undefined], ['1d6', '+2 vs. undead']]);
  const forests = strike([{ target: t, op: 'append', against: 'undead', value: { count: 1, die: 6, type: 'fire' } }, { target: `${c}.count`, value: 1, situation: 'in forests' }]);
  assert.deepEqual(forests.map((d) => d.notes), ['+1d6 fire vs. undead, +2d6 fire vs. undead, in forests']);
});

test('plain gear is listed: everything equipped that has a published record', () => {
  const backpack = { id: 'pf2e:equipment:backpack', name: 'Backpack', type: 'equipment', json: { name: 'Backpack', aonid: 2, 'game-obj': 'Equipment', stat_block: {} } };
  const sb = write([...F1.steps, equip('01JG4ZA0000000000000000098', { id: backpack.id })], { [backpack.id]: backpack }).stat_block;
  assert.deepEqual(sb.gear.map((g) => g.name), ['scale mail', 'longsword', 'steel shield', 'backpack']);
});

test("a Strike whose weapon mode the published weapon lacks is the overlay's mistake: it throws", () => {
  const ranged = { ...byKey.get(SWORD), strikes: { melee: { mode: 'ranged' } } };
  assert.throws(() => write(F1.steps, { [SWORD]: ranged }), /pf2e:weapon:longsword: Strike melee uses weapon mode "ranged", which Longsword lacks/);
});

test('a granted weapon is a Strike too, and not gear; a rank node outside the schema stays out', () => {
  const sword = byKey.get(SWORD);
  const fighter = byKey.get(REFS.fighter.game_id);
  const clawed = { ...fighter, grants: [...fighter.grants, { id: 'claws', level: 1, ref: { id: 'pf2e:test:claws' } }],
    nodes: { ...fighter.nodes, 'rank.foo': { base: 1, data: { fold: 'rank' } }, 'rank.weapons.sword': { base: 1, data: { fold: 'rank' } } } };
  const claws = { ...sword, id: 'pf2e:test:claws', name: 'Claws', json: { ...sword.json, name: 'Claws' } };
  const doc = write(F1.steps, { [REFS.fighter.game_id]: clawed, 'pf2e:test:claws': claws });
  assert.deepEqual(doc.stat_block.offense.offensive_actions.map((a) => a.attack.weapon), ['claws', 'longsword', 'fist'], "by path: the class's grant (step 5) before the longsword (step 25), then the root's Fist");
  assert.deepEqual(doc.stat_block.gear.map((g) => g.name), ['scale mail', 'longsword', 'steel shield']);
  assert.deepEqual([doc.character.proficiencies.foo, Object.keys(doc.character.proficiencies.weapons)], [undefined, ['unarmed', 'simple', 'martial', 'advanced']]);
});

// Size (Devon, #98): an ancestry that prints several sizes offers them as a choice, with no default (none is printed).
test('a size the ancestry prints several of is a choice: open and shown as printed until answered', () => {
  const human = byKey.get(REFS.human.game_id);
  const sized = (sizes, choices = [{ id: 'size', level: 1, at: SIZE_AT, options: sizes.map((s) => s.toLowerCase()) }]) => {
    const r = structuredClone(human);
    r.json.ancestry.sizes = sizes;
    r.choices = [...human.choices, ...choices];
    return { [REFS.human.game_id]: r };
  };
  const ancestry = F1.steps.find((s) => s.params.slot === 'root/ancestry').id;
  const pick = (value) => ({ kind: 'choice', id: '01JG4ZA0000000000000000097', v: 1, params: { slot: `${ancestry}/size`, pick: { value } } });
  const run = (steps, swap) => {
    const result = build(ROOT, steps, (ref) => swap[ref.game_id] ?? recordFor(ref), { registry: REGISTRY, lists: LISTS });
    return { result, size: characterDocument(result, { name: 'X' }).json.stat_block.creature_type.size };
  };
  const open = run(F1.steps, sized(['Medium', 'Small']));
  assert.deepEqual([open.size, open.result.open], ['Medium or Small', [`${ancestry}/size`]], 'Automaton, Fleshwarp');
  assert.equal(run(F1.steps, sized(['Tiny', 'Small', 'Medium', 'Large'])).size, 'Tiny, Small, Medium, or Large', 'Awakened Animal');
  const small = run([...F1.steps, pick('small')], sized(['Medium', 'Small']));
  assert.deepEqual([small.size, small.result.open, small.result.marks], ['Small', [], []]);
  const huge = run([...F1.steps, pick('huge')], sized(['Medium', 'Small']));
  assert.deepEqual([huge.size, huge.result.marks.map((m) => m.code)], ['Huge', ['off_list']], 'a size not printed stays applied, and marked');
  const odd = run([...F1.steps, pick('enormous')], sized(['Medium', 'Small']));
  assert.deepEqual([odd.size, odd.result.marks.map((m) => m.code)], ['Medium or Small', ['off_list']], 'not a size at all: the printed alternatives');
  assert.throws(() => run(F1.steps, sized(['Medium', 'Small'], [])), /pf2e:ancestry:human: Human prints 2 sizes, so its overlay needs a choice at \/stat_block\/creature_type\/size/);
});

// fc82.3: an ancestry whose Hit Points depend on its size (Awakened Animal: Tiny or Small 6, Medium 8, Large 10, its
// published hit_points_by_size) needs no engine code (521-architect). Its overlay declares a node per printed size,
// plus base 0 for the sizes it doesn't print, so an off-list pick stays applied (§5); the size choice adds the picked
// size's node to hp_max. Until it's answered, the ancestry gives no Hit Points.
test('fc82.3: a size choice sets the ancestry Hit Points the record prints for that size', () => {
  const human = byKey.get(REFS.human.game_id);
  const animal = structuredClone(human);
  animal.json.ancestry.sizes = ['Tiny', 'Small', 'Medium', 'Large'];
  animal.json.ancestry.hit_points_by_size = [{ hit_points: 6, sizes: ['Tiny', 'Small'] }, { hit_points: 8, sizes: ['Medium'] }, { hit_points: 10, sizes: ['Large'] }];
  animal.nodes = { ...human.nodes, 'ancestry.{app}.hp.huge': { base: 0 }, 'ancestry.{app}.hp.gargantuan': { base: 0 },
    ...Object.fromEntries(animal.json.ancestry.hit_points_by_size.flatMap(({ hit_points, sizes }) => sizes.map((size) => [`ancestry.{app}.hp.${size.toLowerCase()}`, { base: hit_points }]))) };
  animal.effects = human.effects.filter((e) => e.target !== 'hp_max');
  animal.choices = [...human.choices, { id: 'size', level: 1, at: SIZE_AT, options: ['tiny', 'small', 'medium', 'large'],
    effects: [{ target: 'hp_max', from: 'ancestry.{app}.hp.{pick}' }] }];
  const ancestry = F1.steps.find((s) => s.params.slot === 'root/ancestry').id;
  const pick = (value) => ({ kind: 'choice', id: '01JG4ZA0000000000000000097', v: 1, params: { slot: `${ancestry}/size`, pick: { value } } });
  const run = (steps, swap = {}) => {
    const result = build(ROOT, steps, (ref) => swap[ref.game_id] ?? recordFor(ref), { registry: REGISTRY, lists: LISTS });
    const sb = characterDocument(result, { name: 'X' }).json.stat_block;
    return { result, size: sb.creature_type.size, hp: sb.defense.hitpoints[0].hp };
  };
  const swap = { [REFS.human.game_id]: animal };
  const human8 = run(F1.steps).hp;
  assert.deepEqual([run(F1.steps, swap).hp, run(F1.steps, swap).result.open], [human8 - 8, [`${ancestry}/size`]], 'open: no ancestry Hit Points');
  for (const [size, hp] of [['tiny', 6], ['small', 6], ['medium', 8], ['large', 10]]) {
    const r = run([...F1.steps, pick(size)], swap);
    assert.deepEqual([r.size, r.hp, r.result.marks], [size[0].toUpperCase() + size.slice(1), human8 - 8 + hp, []], size);
  }
  const huge = run([...F1.steps, pick('huge')], swap);
  assert.deepEqual([huge.size, huge.hp, huge.result.open, huge.result.marks.map((m) => m.code), huge.result.steps.at(-1).status],
    ['Huge', human8 - 8, [], ['off_list'], 'applied'], 'a size not printed stays applied and marked, with no ancestry Hit Points');
  const odd = run([...F1.steps, pick('enormous')], swap).result;
  assert.deepEqual([odd.open, odd.steps.at(-1)], [[`${ancestry}/size`], { id: '01JG4ZA0000000000000000097', status: 'waiting', reason: `no node ancestry.${ancestry}.hp.enormous` }], 'not a size at all: waits');
});

// fc82.1: a list entry may be { id, name }, for a printed name the id can't give; the pick carries it to the document.
test('fc82.1: a language list entry may carry its printed name, and the document uses it', () => {
  const lists = { ...LISTS, languages: [...LISTS.languages, { id: 'mi_go', name: 'Mi-Go' }, { id: 'dziriak', name: "D'ziriak" }] };
  const slot = '01JG4ZA0000000000000000002/languages';
  const steps = F1.steps.map((s) => (s.params.slot === slot ? { ...s, params: { ...s.params, pick: { value: 'mi_go' } } } : s));
  assert.notDeepEqual(steps, F1.steps, 'the fixture has a language pick to swap');
  const result = build(ROOT, steps, recordFor, { registry: REGISTRY, lists });
  // Mi-Go isn't a common language, so a Human may take it only with access (fc82.6): applied, and marked for the GM.
  assert.deepEqual([result.marks.map((m) => [m.code, m.reason]), result.picks.find((p) => p.slot === slot).name], [[['off_list', 'needs access, ask your GM']], 'Mi-Go']);
  assert.deepEqual(characterDocument(result, { name: 'X' }).json.stat_block.statistics.languages.languages.map((l) => l.name), ['Common', 'Mi-Go']);
  const both = build(ROOT, [...steps.filter((s) => s.params.slot !== slot), ...steps.filter((s) => s.params.slot === slot).map((s) => ({ ...s, params: { ...s.params, pick: { value: 'dziriak' } } }))], recordFor, { registry: REGISTRY, lists });
  assert.deepEqual(characterDocument(both, { name: 'X' }).json.stat_block.statistics.languages.languages.map((l) => l.name), ['Common', "D'ziriak"]);
  const plain = build(ROOT, F1.steps, recordFor, { registry: REGISTRY, lists });
  assert.equal(plain.picks.find((p) => p.slot === slot).name, undefined, 'a bare id carries no name; the writer title-cases it');
  assert.equal(build(ROOT, steps, recordFor, { registry: REGISTRY, lists: LISTS }).marks[0]?.code, 'off_list', 'not on the list');
  const junk = build(ROOT, steps, recordFor, { registry: REGISTRY, lists: { ...LISTS, languages: [null, 5, {}, { name: 'Mi-Go' }, ...LISTS.languages] } });
  assert.deepEqual(junk.marks.map((m) => [m.code, m.reason]), [['off_list', 'not on list languages']], 'malformed entries match nothing');
});

// fc82.2: a character's languages, traits and senses are lists the build holds. A pick that adds what a grant, or an
// earlier pick (smaller step id), already gave is marked already_has and stays applied, whatever the steps' order.
test('fc82.2: a language the character already has is marked on the pick, whatever the order', () => {
  const human = byKey.get(REFS.human.game_id);
  // change edits the published ancestry, and may return a change to the merged record.
  const variant = (change) => {
    const json = structuredClone(human.json);
    const after = change(json.ancestry);
    const record = mergeOverlay(json, structuredClone(HUMAN_OVERLAY));
    if (typeof after === 'function') after(record);
    return { [REFS.human.game_id]: record };
  };
  const ANC = '01JG4ZA0000000000000000002';
  const LANG = '01JG4ZA0000000000000000027';
  const pick = (id, slot, value) => ({ kind: 'choice', id, v: 1, params: { slot: `${ANC}/${slot}`, pick: { value } } });
  const steps = (value) => F1.steps.map((s) => (s.id === LANG ? pick(LANG, 'languages', value) : s));
  const run = (st, swap = {}, lists = LISTS) => {
    const both = [st, [...st].reverse()].map((order) => build(ROOT, order, (ref) => swap[ref.game_id] ?? recordFor(ref), { registry: REGISTRY, lists }));
    assert.deepEqual(both[1].marks, both[0].marks, 'the same marks in either order');
    assert.deepEqual(both[1].held, both[0].held);
    return both[0];
  };
  const ids = (r, list) => r.held[list].map((e) => e.id);
  const docLanguages = (r) => characterDocument(r, { name: 'X' }).json.stat_block.statistics.languages.languages.map((l) => l.name);

  const plain = run(F1.steps);
  assert.deepEqual([plain.marks, ids(plain, 'languages'), ids(plain, 'traits'), plain.held.senses], [[], ['common', 'dwarven'], ['human', 'humanoid'], []]);
  assert.deepEqual(plain.held.languages[0], { id: 'common', name: 'Common', sources: [`pf2e:ancestry:human@${ANC}`] });

  const common = run(steps('common'));
  assert.deepEqual(common.marks, [{ code: 'already_has', step: LANG, slot: `${ANC}/languages`, list: 'languages', entry: 'common', by: [`pf2e:ancestry:human@${ANC}`], kind: 'info' }]);
  assert.deepEqual([common.steps.find((s) => s.id === LANG).status, docLanguages(common)], ['applied', ['Common']], 'Common on a Human: applied, listed once, marked');

  const granted = run(F1.steps, variant((a) => { a.languages.granted.push({ name: 'Dwarven' }); }));
  assert.deepEqual(granted.marks.map((m) => [m.code, m.step, m.entry]), [['already_has', LANG, 'dwarven']], 'picked, then granted by a changed ancestry');

  const twoSlots = variant(() => (o) => o.choices.push({ ...o.choices.find((c) => c.id === 'languages'), id: 'languages_b', count: 1 }));
  const second = run([...F1.steps, pick('01JG4ZA0000000000000000098', 'languages_b', 'dwarven')], twoSlots);
  assert.deepEqual(second.marks.map((m) => [m.code, m.step, m.by]), [['already_has', '01JG4ZA0000000000000000098', [`pf2e:ancestry:human@${LANG}`]]], 'two slots: the larger step id');

  const roomy = variant(() => (o) => { o.choices.find((c) => c.id === 'languages').count = 2; });
  const sameSteps = [...F1.steps, pick('01JG4ZA0000000000000000098', 'languages', 'dwarven')];
  for (const order of [sameSteps, [...sameSteps].reverse()]) {
    const same = run(order, roomy);
    assert.deepEqual(same.marks.map((m) => [m.code, m.step]), [['not_distinct', '01JG4ZA0000000000000000098']], 'one mark for one mistake: twice in one distinct slot, on the larger step id, in either stored order');
  }

  const taldane = run(steps('common'), {}, { ...LISTS, languages: ['dwarven', { id: 'common', name: 'Taldane' }] });
  assert.deepEqual(taldane.marks.map((m) => [m.code, m.field]), [['list_conflict', 'name'], ['already_has', undefined]]);
  assert.deepEqual(docLanguages(taldane), ['Common'], 'the first source in load order gives the name');

  const counted = run(F1.steps, variant(() => (o) => { o.choices.find((c) => c.id === 'languages').count = { node: 'languages' }; }));
  assert.deepEqual(counted.marks.map((m) => [m.code, m.node]), [['bad_reference', 'languages']], 'a count can\'t read a list');
});

test('fc82.2: a Cavern Elf shows only Darkvision, and held keeps Low-Light Vision too', () => {
  const human = byKey.get(REFS.human.game_id);
  const heritage = byKey.get(REFS.skilled_human.game_id);
  const json = structuredClone(human.json);
  json.ancestry.senses = [{ name: 'Low-Light Vision' }];
  const swap = {
    [REFS.human.game_id]: mergeOverlay(json, HUMAN_OVERLAY),
    [REFS.skilled_human.game_id]: { ...heritage, effects: [...(heritage.effects ?? []), { target: 'senses', op: 'add', entry: { id: 'darkvision', name: 'Darkvision' } }] },
  };
  const result = build(ROOT, F1.steps, (ref) => swap[ref.game_id] ?? recordFor(ref), { registry: REGISTRY, lists: LISTS });
  assert.deepEqual([result.marks, result.held.senses.map((e) => e.id), result.held['ancestry.senses'].map((e) => e.id)], [[], ['darkvision', 'low_light_vision'], ['low_light_vision']]);
  assert.deepEqual(characterDocument(result, { name: 'X' }).json.stat_block.senses.special_senses.map((s) => s.name), ['Darkvision']);
});

test("fc82.2: a sense's acuity and range are written as a monster's are (Sensate Gnome's imprecise scent 30 feet)", () => {
  const heritage = byKey.get(REFS.skilled_human.game_id);
  const scent = { id: 'scent', name: 'Scent', acuity: 'imprecise', range: 30 };
  const swap = { [REFS.skilled_human.game_id]: { ...heritage, effects: [...(heritage.effects ?? []), { target: 'senses', op: 'add', entry: scent }] } };
  const result = build(ROOT, F1.steps, (ref) => swap[ref.game_id] ?? recordFor(ref), { registry: REGISTRY, lists: LISTS });
  assert.deepEqual(result.held.senses.find((e) => e.id === 'scent'), { ...scent, sources: result.held.senses.find((e) => e.id === 'scent').sources });
  assert.deepEqual(characterDocument(result, { name: 'X' }).json.stat_block.senses.special_senses.find((s) => s.name === 'Scent'), {
    name: 'Scent', ability_type: 'special_sense',
    modifiers: [{ name: 'imprecise', subtype: 'modifier', type: 'stat_block_section' }],
    range: { range: 30, text: '30 feet', unit: 'feet', subtype: 'range', type: 'stat_block_section' },
    subtype: 'ability', type: 'stat_block_section',
  });
});

test('a waiting answer: a level 5 choice in a level 1 build does not apply', () => {
  const file = structuredClone(EXAMPLES['fighter-5']);
  file.steps[0].params.pick = { number: 1 };
  assert.ok(replay(file).waiting.some((s) => s.params.slot.endsWith('/fighter-feat-4')));
});

// A Monster Lab creature (labs.md §13 step 3): Ogre Warrior made Elite, AC +1, Rare, and Chain Mail in place of its
// Hide Armor, exported by monster-lab (b0e3440, staging's rules data) and its refs given their book and page.
// Monster Lab's replay made its json; this checks the file, its refs, and that the json shows each step.
const CREATURE = read('../schemas/examples/pf2e-creature.json');
const md5 = (s) => createHash('md5').update(s).digest('hex');

const equipOf = (file) => file.steps.find((s) => s.kind === 'equip').params;

test('creature: the file matches the schema, and it starts from a published creature unless built from scratch', () => {
  assert.deepEqual(validate(SCHEMA, CREATURE), []);
  const nobase = { ...structuredClone(CREATURE), base: null };
  assert.notDeepEqual(validate(SCHEMA, nobase), [], 'a creature with no roadmap needs its base');
  const scratch = { ...structuredClone(CREATURE), base: null };
  scratch.steps = [{ kind: 'roadmap', id: '01MATMCWZ6R4H7C6V00H2QJXM5', v: 1, params: { road_map: 'brute', level: 2 } }];
  assert.deepEqual(validate(SCHEMA, scratch), [], 'a from-scratch creature starts with roadmap and no base');
  assert.notDeepEqual(validate(SCHEMA, { ...scratch, base: CREATURE.base }), [], 'a roadmap creature has no base');
  const old = structuredClone(CREATURE);
  equipOf(old).item = { name: 'Chain Mail' };
  assert.notDeepEqual(validate(SCHEMA, old), [], 'an equip names its item by ref');
  const untyped = structuredClone(CREATURE);
  delete untyped.steps[0].params.type;
  assert.notDeepEqual(validate(SCHEMA, untyped), [], 'a template step says whether it is a template or a family');
  const nested = structuredClone(CREATURE);
  const { type, ...ref } = nested.steps[0].params;
  nested.steps[0].params = { template: ref, type };
  assert.notDeepEqual(validate(SCHEMA, nested), [], "a template step's ref is flat in its params");
  const orphan = structuredClone(CREATURE);
  delete equipOf(orphan).replaced;
  assert.notDeepEqual(validate(SCHEMA, orphan), [], 'an armor swap comes with the ref of what it replaces');
  const swap = structuredClone(CREATURE);
  const { item } = equipOf(swap);
  swap.steps.find((s) => s.kind === 'equip').params = { item, replaces: 'base.strike.club.0' };
  assert.deepEqual(validate(SCHEMA, swap), [], 'a weapon swap names the Strike it replaces, with no replaced or slot');
  const worn = structuredClone(CREATURE);
  equipOf(worn).worn = { 'base.leather-armor.1': CREATURE.base };
  assert.deepEqual(validate(SCHEMA, worn), [], "an equip may list the creature's other armor");
  equipOf(worn).worn['base.leather-armor.1'] = { name: 'Leather Armor' };
  assert.notDeepEqual(validate(SCHEMA, worn), [], 'worn holds refs');
});

test("creature: every creature and item ref hashes to its game_id; the template's entry_id is its record's", () => {
  const refs = [CREATURE.base, ...CREATURE.steps.flatMap((s) => [s.params.item, s.params.replaced])].filter((r) => r?.entry_id);
  assert.equal(refs.length, 3);
  for (const r of refs) assert.equal(md5(`${r.book}: ${r.page}: ${r.name}`), r.game_id, r.name);
  // Template and family game ids don't hash from book, page and name yet (PFSRD2-Parser-9ouk, bd_521Studios-290b),
  // so entry_id is the stable reference: Elite's, as pfsrd2-data has it.
  const elite = read('./fixtures/template-parity/data/monster_templates/monster_core/elite.json');
  const t = CREATURE.steps[0].params;
  assert.deepEqual([t.name, t.entry_id, t.book, t.page], [elite.name, elite['entry-id'], elite.sources[0].name, elite.sources[0].page]);
});

test('creature: its json shows each step on the Ogre Warrior (level 3, AC 17, Common, Hide Armor)', () => {
  const sb = CREATURE.json.stat_block;
  assert.deepEqual(CREATURE.steps.map((s) => s.kind), ['template', 'bonus', 'add', 'equip']);
  assert.equal(CREATURE.json.name, CREATURE.name);
  assert.equal(CREATURE.json.sources[0].page, CREATURE.base.page);
  assert.equal(sb.defense.hitpoints[0].hp, 65, 'Elite at level 4: 50 + 15');
  assert.equal(sb.creature_type.level, 4, 'Elite: one level up');
  assert.equal(sb.creature_type.rarity, 'Rare');
  assert.ok(sb.creature_type.traits.some((t) => t.name === 'Rare'));
  assert.equal(sb.defense.ac.value, 21, '17, +2 Elite, +1 the bonus, +1 Chain Mail (4) over Hide Armor (3)');
  const gear = JSON.stringify(sb).toLowerCase();
  assert.ok(gear.includes('chain mail') && !gear.includes('hide armor'));
});

test('fc82.2: a published feat with no overlay keeps its id, type, level and traits, so a build marks nothing', () => {
  const plain = { sudden_charge: [1, ['Fighter', 'Flourish']], reactive_shield: [1, ['Fighter']], swipe: [4, ['Fighter', 'Flourish']],
    cooperative_nature: [1, ['Human']], intimidating_glare: [1, ['General', 'Skill']] };
  const swap = Object.fromEntries(Object.entries(plain).map(([k, [level, traits]], i) => [REFS[k].game_id, mergeOverlay({
    name: REFS[k].name, type: 'feat', 'game-id': REFS[k].game_id, ...(k === 'reactive_shield' ? {} : { 'entry-id': REFS[k].entry_id }),
    feat: { name: REFS[k].name, level, traits: traits.map((name) => ({ name, type: 'trait' })) },
  }, i % 2 ? null : undefined)]));
  const merged = swap[REFS.swipe.game_id];
  assert.deepEqual([merged.id, merged.name, merged.type, merged.level, merged.traits], [REFS.swipe.entry_id, 'Swipe', 'feat', 4, ['fighter', 'flourish']]);
  assert.equal(swap[REFS.reactive_shield.game_id].id, REFS.reactive_shield.game_id, 'no entry-id: the game id');
  const F5 = EXAMPLES['fighter-5'];
  const base = build(ROOT, F5.steps, recordFor, { registry: REGISTRY, lists: LISTS });
  const bare = build(ROOT, F5.steps, (ref) => swap[ref.game_id] ?? recordFor(ref), { registry: REGISTRY, lists: LISTS });
  assert.deepEqual(base.marks, []);
  assert.deepEqual(bare.marks, []);
});

test('a boost past +4 is a partial boost: two raise the modifier by 1 (Player Core p. 19)', () => {
  // fighter-5 has Str +4 from four boosts. At level 20, each later boost slot adds one more to Str.
  const file = EXAMPLES['fighter-5'];
  const steps = file.steps.map((s) => (s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: 20 } } } : s));
  const str = (n) => {
    const more = ['boosts-10', 'boosts-15', 'boosts-20'].slice(0, n)
      .map((slot) => ({ kind: 'choice', id: `test-${slot}`, v: 1, params: { slot: `root/${slot}`, pick: { value: 'str' } } }));
    const { graph, marks } = build(ROOT, [...steps, ...more], recordFor, { registry: REGISTRY, lists: LISTS });
    assert.deepEqual(marks, []);
    return [graph.resolve('boosts.str'), graph.resolve('attributes.str')];
  };
  assert.deepEqual([0, 1, 2, 3].map(str), [[4, 4], [5, 4], [6, 5], [7, 5]]);
});

test('slots past 5th: a level 10 build lists the 9th-level ancestry feat and the 10th-level boosts as open', () => {
  const file = EXAMPLES['fighter-5'];
  const steps = file.steps.map((s) => (s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: 10 } } } : s));
  const { open } = build(ROOT, steps, recordFor, { registry: REGISTRY, lists: LISTS });
  const root = open.filter((o) => o.startsWith('root/'));
  assert.deepEqual(root.sort(), ['root/ancestry-feat-9', 'root/boosts-10']);
});

test('unarmored AC: Dex and unarmored defense while no armor is worn; armor replaces them', () => {
  const armor = F1.steps.find((s) => s.params.item?.game_id === REFS.scale_mail.game_id);
  const bare = build(ROOT, F1.steps.filter((s) => s !== armor), recordFor, { registry: REGISTRY, lists: LISTS });
  const dex = bare.graph.resolve('attributes.dex');
  // Trained unarmored defense at level 1: 2 + 1.
  assert.equal(bare.graph.resolve('ac'), 10 + dex + 3);
  const parts = bare.graph.explain('ac').modifiers.map((m) => m.value);
  assert.ok(parts.includes(dex) && parts.includes(3), 'explain() shows the two parts');
  const worn = build(ROOT, F1.steps, recordFor, { registry: REGISTRY, lists: LISTS });
  assert.equal(worn.graph.resolve('armor.unarmored_bonus'), 3);
  assert.equal(worn.graph.resolve('ac'), F1.json.stat_block.defense.ac.value, 'in scale mail: the example\'s AC, unchanged');
  // Scale mail's check penalty (-2, Strength +2) is on the graph, and the Fighter's Strength +4 meets it (fc82.16).
  const athletics = worn.graph.explain('skills.athletics').modifiers.map((m) => m.value);
  assert.equal(worn.graph.resolve('skills.athletics'), bare.graph.resolve('skills.athletics'));
  assert.equal(athletics.length, bare.graph.explain('skills.athletics').modifiers.length + 1, 'explain() shows the penalty, at 0');
});

test('build() lists each application\'s not_encoded rules: the armor\'s attack-trait line; Reactive Strike is on the sheet (fc82.13), Bravery\'s frightened in gaining() (fc82.29)', () => {
  const at = (n) => build(ROOT, F1.steps.map((s) => (s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: n } } } : s)), recordFor, { registry: REGISTRY, lists: LISTS }).not_encoded;
  const SCALE = REFS.scale_mail.entry_id; // its check penalty's attack-trait exception (fc82.16)
  assert.deepEqual(at(1).map((x) => x.record).sort(), [SCALE]);
  assert.deepEqual(at(3).map((x) => x.record).sort(), [SCALE]);
});

test('save degree entries (fc82.11): a 9th-level Fighter holds Bravery on Will and Battle Hardened on Fortitude, with sources; Tempered Reflexes from 15th', () => {
  const F5 = EXAMPLES['fighter-5'];
  const held = (n) => build(ROOT, F5.steps.map((s) => (s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: n } } } : s)), recordFor, { registry: REGISTRY, lists: LISTS }).held;
  const saves = (h) => ['fortitude', 'reflex', 'will'].map((s) => (h[`degrees.saves.${s}`] ?? []).map((e) => [e.id, e.from, e.to, e.traits, /^When you roll a success (at|on) a \w+ save/.test(e.text), e.sources.length]));
  const one = (id, traits) => [[id, 'success', 'critical_success', traits, true, 1]];
  assert.deepEqual(saves(held(9)), [one('battle-hardened'), [], one('bravery', ['fear'])]);
  assert.deepEqual(saves(held(15)), [one('battle-hardened'), one('tempered-reflexes'), one('bravery', ['fear'])]);
  assert.deepEqual(saves(held(2)), [[], [], []]);
  // held's entries feed degreeOf as they are: a Will success against fear is critical, against anything else not.
  const will = held(9)['degrees.saves.will'];
  assert.deepEqual([['fear'], []].map((traits) => degreeOf({ total: 25, dc: 20, die: 10, adjustments: will, traits })), ['critical_success', 'success']);
});

test('weapon specialization: by each Strike\'s own rank from 7th level, greater from 15th, on the Longsword and the Fist', () => {
  const F5 = EXAMPLES['fighter-5'];
  const flat = (n) => {
    const g = build(ROOT, F5.steps.map((s) => (s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: n } } } : s)), recordFor, { registry: REGISTRY, lists: LISTS }).graph;
    const strike = (re) => g.resolve(g.names().find((x) => re.test(x)));
    return [strike(/^strikes\.root\/fist\.melee\.damage\.0\.flat$/), strike(/^strikes\.(?!root).*\.melee\.damage\.0\.flat$/)];
  };
  // Str +4. The Fist is expert (unarmed) until Weapon Legend makes it master at 13th; the Longsword is master from 5th
  // (Fighter Weapon Mastery, swords).
  assert.deepEqual([flat(5), flat(7), flat(15)], [[4, 4], [4 + 2, 4 + 3], [4 + 6, 4 + 6]]);
});

test('critical specialization (fc82.17): Weapon Mastery from 5th covers a master Strike; below master the node is 0, its text still in data', () => {
  const F5 = EXAMPLES['fighter-5'];
  const at = (n, swap = (r) => r) => build(ROOT, F5.steps.map((s) => (s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: n } } } : s)),
    (ref) => swap(recordFor(ref)), { registry: REGISTRY, lists: LISTS }).graph;
  const crit = (g) => ['fist', 'sword'].map((w) => {
    const node = g.names().find((x) => (w === 'fist' ? /^strikes\.root\/fist\.melee\.critical_specialization$/ : /^strikes\.(?!root).*\.melee\.critical_specialization$/).test(x));
    const { data } = g.explain(node);
    return [g.resolve(node), data.group, /^The target /.test(data.text)];
  });
  // The hand-written Longsword in the fixtures matches print, so these builds mean what print does.
  const printed = strikeRules(read('./fixtures/character/published/weapons/player_core/longsword.json'), { melee: { mode: 'melee' } });
  // Every node and damage component, the Strike's data included (fc82.19), and the critical specialization effect.
  const fromPrint = (r) => [r.nodes, r.damage, r.effects.find((e) => e.target.endsWith('.critical_specialization'))];
  assert.deepEqual(fromPrint(LONGSWORD), fromPrint(printed));
  // The Longsword is master from 5th (swords); the Fist is expert until Weapon Legend makes it master at 13th.
  assert.deepEqual([crit(at(4)), crit(at(5)), crit(at(13))], [
    [[0, 'brawling', true], [0, 'sword', true]], [[0, 'brawling', true], [1, 'sword', true]], [[1, 'brawling', true], [1, 'sword', true]]]);
  // An advanced sword is only expert at 5th (Weapon Mastery: "expert with the advanced weapons in that group") and
  // still at 13th; Versatile Legend makes advanced weapons master at 19th.
  const saber = strikeRules(read('./fixtures/character/published/weapons/player_core/sawtooth_saber.json'), { melee: { mode: 'melee' } });
  const [effect, rank] = ['critical_specialization', 'rank'].map((n) => saber.effects.find((e) => e.target.endsWith(`.${n}`)));
  assert.deepEqual([at(5), at(13), at(19)].map((g) => MODULES[effect.compute]({ graph: { resolve: (n) => (n === effect.args.rank
    ? MODULES[STRIKE_RANK]({ graph: { resolve: (x) => (x === rank.args.familiar.node ? 0 : g.resolve(x)) }, args: rank.args }) : g.resolve(n)) }, args: effect.args })), [0, 0, 1]);
  // A grant by group needs no module: a wildcard with where on the node's data.
  const brawler = (r) => (r.id === 'pf2e:shield:steel-shield' ? { ...r, effects: [...(r.effects ?? []), { target: 'strikes.*.*.critical_specialization', value: 1, where: { group: 'brawling' } }] } : r);
  assert.deepEqual(crit(at(4, brawler)).map(([v]) => v), [1, 0]);
  // Master in swords without Weapon Mastery grants nothing: the grant's node, not the rank alone.
  const master = (r) => (r.id === 'pf2e:shield:steel-shield' ? { ...r, effects: [...(r.effects ?? []), { target: 'rank.weapon_groups.sword', op: 'rank', value: 3 }] } : r);
  const g4 = at(4, master);
  assert.deepEqual([g4.resolve('rank.weapon_groups.sword'), crit(g4).map(([v]) => v)], [3, [0, 0]]);
});

// Armor from print (fc82.15), on the level 1 fighter: Str +4, Dex +1, trained in every armor, Speed 25.
const armorAs = (file, steps = F1.steps, change = (r) => r) => {
  const json = JSON.parse(readFileSync(new URL(`./fixtures/character/published/armor/player_core/${file}.json`, import.meta.url), 'utf8'));
  const swapped = change(mergeOverlay(json, null));
  return build(ROOT, steps, (ref) => (ref.game_id === REFS.scale_mail.game_id ? swapped : recordFor(ref)), { registry: REGISTRY, lists: LISTS });
};

test('armor from print: Full Plate gives its AC, Dex cap 0 and heavy proficiency; meeting Str +4 takes 5 feet off its -10', () => {
  const r = armorAs('full_plate');
  assert.deepEqual(r.marks, []);
  // 10 + item 6 + Dex min(1, 0) + trained 2 + level 1.
  assert.equal(r.graph.resolve('ac'), 10 + 6 + 0 + 3);
  assert.equal(r.graph.resolve('speed'), 25 - 5);
  // Str below the value: the whole -10.
  const weak = armorAs('full_plate', F1.steps, (rec) => ({ ...rec, effects: rec.effects.map((e) => (e.compute && e.args?.strength === 4 ? { ...e, args: { ...e.args, strength: 5 } } : e)) }));
  assert.equal(weak.graph.resolve('speed'), 25 - 10);
  // Its proficiency is heavy armor's: expert in heavy armor adds 2, expert in light armor nothing.
  const expert = (cat) => armorAs('full_plate', F1.steps, (rec) => ({ ...rec, effects: [...rec.effects, { target: `rank.armor.${cat}`, op: 'rank', value: 2 }] })).graph.resolve('ac');
  assert.deepEqual([expert('heavy'), expert('light')], [10 + 6 + 0 + 5, 10 + 6 + 0 + 3]);
});

test('armor\'s Speed penalty reaches every Speed, never below 5 feet, and a Speed of 0 stays 0', () => {
  const graph = armorAs('full_plate', F1.steps, (rec) => ({ ...rec, effects: [...rec.effects.map((e) => (e.args?.strength ? { ...e, args: { ...e.args, strength: 9 } } : e)),
    { target: 'speed.climb', value: 10, bonus_type: 'speed' }, { target: 'speed.swim', value: 20, bonus_type: 'speed' }] })).graph;
  assert.deepEqual(['speed', 'speed.climb', 'speed.swim', 'speed.fly'].map((n) => graph.resolve(n)), [15, 5, 10, 0]);
});

test('Explorer\'s Clothing is armor of category unarmored: unarmored defense, its own Dex cap, and no unarmored numbers twice', () => {
  const r = armorAs('explorers_clothing');
  assert.deepEqual(r.marks, []);
  // 10 + Dex 1 (cap 5) + trained unarmored 3; no item bonus.
  assert.equal(r.graph.resolve('ac'), 10 + 1 + 3);
  assert.equal(r.graph.resolve('armor.worn'), 1);
});

test('two suits of armor are marked over_max on armor.worn (fc82.8), and the build still finishes', () => {
  const armor = F1.steps.find((s) => s.params.item?.game_id === REFS.scale_mail.game_id);
  const r = build(ROOT, [...F1.steps, { ...armor, id: '01JG4ZA00000000000000000ZZ' }], recordFor, { registry: REGISTRY, lists: LISTS });
  assert.deepEqual(r.marks, [{ code: 'over_max', node: 'armor.worn', max: 1, value: 2, apps: [armor.id, '01JG4ZA00000000000000000ZZ'], kind: 'rule' }]);
  assert.equal(r.status, 'done');
});

test('armor specialization: from Armor Expertise (11th), Full Plate gives slashing resistance 2 and Scale Mail piercing 1; none before', () => {
  const atLevel = (n) => F1.steps.map((s) => (s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: n } } } : s));
  assert.deepEqual([5, 11].map((n) => armorAs('full_plate', atLevel(n)).graph.resolve('resistances.slashing')), [0, 2]);
  // The example's Scale Mail is medium composite armor: piercing 1.
  assert.equal(armorAs('scale_mail', atLevel(11)).graph.resolve('resistances.piercing'), 1);
});

// The Strike's data (fc82.19, 521-Architect): { group, weapon, category, traits, kind } on attack, map2, map3 and each
// damage component, for where. Fire Poi (Pathfinder #151) prints two damage components.
const FIRE_POI_JSON = read('./fixtures/character/published/weapons/pathfinder_151_the_show_must_go_on/fire_poi.json');
const FIRE_POI = { ...mergeOverlay(FIRE_POI_JSON, { id: 'pf2e:weapon:fire-poi', type: 'weapon', strikes: { melee: { mode: 'melee' } } }), source: { game_id: FIRE_POI_JSON['game-id'] } };
const POI_DATA = { group: 'flail', weapon: 'fire_poi', category: 'advanced', traits: ['agile', 'backswing', 'finesse', 'twin'], agile: true, stratagem: 'usual', precise: 'melee', kind: 'melee' };
// pfsrd2's attack_damage (creature.schema.json, additionalProperties false; PFSRD2-Parser bf16497).
const ATTACK_DAMAGE = ['damage_type', 'damage_word', 'effect', 'formula', 'joiner', 'level_scaling', 'links', 'notes', 'persistent', 'splash', 'subtype', 'type'];

test('a Strike from print carries its data on attack, map2, map3 and every damage component; trait ids from the name alone', () => {
  const rules = strikeRules(FIRE_POI_JSON, { melee: { mode: 'melee' } });
  assert.deepEqual(['attack', 'map2', 'map3'].map((k) => rules.nodes[`strikes.{app}.melee.${k}`].data), [POI_DATA, POI_DATA, POI_DATA]);
  assert.deepEqual(rules.damage['strikes.{app}.melee.damage'].components, [
    { count: 1, die: 4, flat: 0, type: 'bludgeoning', ...POI_DATA, main: true, printed_die: 4, attribute: 'finesse' }, { count: 1, die: 4, flat: 0, type: 'fire', ...POI_DATA },
    { count: 0, die: 6, flat: 0, type: 'precision', against: 'off-guard creatures', needs: 'strikes.{app}.melee.sneak_attack', ...POI_DATA },
    { count: 0, die: 6, flat: 0, type: 'precision', against: "creatures that aren't off-guard", needs: 'strikes.{app}.melee.sly_striker', ...POI_DATA }]);
  // 'Deadly d8' is deadly, 'Thrown 20 ft.' thrown; a Strike the overlay uses as ranged is ranged, and attacks with Dex (fc82.32).
  const odd = { name: 'Odd Knife', stat_block: { traits: [{ name: 'Rare' }, { name: 'Deadly d8' }], statistics: { category: 'Simple' },
    offense: { weapon_modes: [{ subtype: 'melee', traits: [{ name: 'Thrown 20 ft.' }, { name: 'Deadly', value: 'd8' }], weapon_group: { name: 'Knife' }, damage: [{ damage_type: 'piercing', dice_count: 1, die_size: 4, formula: '1d4' }] }] } } };
  assert.deepEqual(strikeRules(odd, { thrown: { mode: 'melee', kind: 'ranged' } }).nodes['strikes.{app}.thrown.attack'].data,
    { group: 'knife', weapon: 'odd_knife', category: 'simple', traits: ['deadly', 'thrown'], agile: false, kind: 'ranged', attribute: 'dex' });
});

test('a bonus by where on Strike data: damage.0 takes a damage bonus once; an attack bonus lands once and flows into map2 and map3', () => {
  const shield = byKey.get(REFS.steel_shield.game_id);
  const granted = { ...shield, effects: [...(shield.effects ?? []),
    { target: 'strikes.*.*.damage.0.flat', value: 2, where: { group: 'flail' } },
    { target: 'strikes.*.*.attack', value: 1, bonus_type: 'circumstance', where: { traits: 'agile' } }] };
  const steps = structuredClone(F1.steps);
  const result = build(ROOT, steps, (ref) => ({ [SWORD]: FIRE_POI, [REFS.steel_shield.game_id]: granted })[ref.game_id] ?? recordFor(ref), { registry: REGISTRY, lists: LISTS });
  assert.deepEqual([result.status, result.marks], ['done', []]);
  const g = result.graph;
  const poi = `strikes.${steps.find((s) => s.params.item?.game_id === SWORD).id}.melee`;
  const fist = 'strikes.root/fist.melee';
  // Without the grant: the same build, the shield as it was.
  const plain = build(ROOT, steps, (ref) => (ref.game_id === SWORD ? FIRE_POI : recordFor(ref)), { registry: REGISTRY, lists: LISTS }).graph;
  const diff = (n) => g.resolve(n) - plain.resolve(n);
  assert.deepEqual([`${poi}.damage.0.flat`, `${poi}.damage.1.flat`, `${fist}.damage.0.flat`].map(diff), [2, 0, 0], 'the flail only, its first component only');
  assert.deepEqual([poi, fist].flatMap((s) => ['attack', 'map2', 'map3'].map((k) => diff(`${s}.${k}`))), [1, 1, 1, 1, 1, 1], 'both are agile');
  assert.equal(g.explain(`${poi}.attack`).modifiers.filter((m) => m.where).length, 1);
  assert.equal(g.explain(`${poi}.map2`).modifiers.filter((m) => m.where).length, 0, 'map2 gets it through attack, not again');
  const doc = characterDocument(result, { name: 'X' }).json;
  const strike = doc.stat_block.offense.offensive_actions.find((a) => a.attack.weapon === 'fire poi').attack;
  assert.deepEqual(strike.damage.map((d) => d.formula), [`1d4+${plain.resolve(`${poi}.damage.0.flat`) + 2}`, '1d4']);
});

test('no attack_damage in a character document holds a key outside pfsrd2\'s schema', () => {
  const docs = [...Object.values(EXAMPLES).map((f) => replay(f).doc), write(F1.steps, { [SWORD]: FIRE_POI })];
  const damage = docs.flatMap((d) => d.stat_block.offense.offensive_actions.flatMap((a) => a.attack?.damage ?? []));
  assert.ok(damage.length > 4);
  for (const d of damage) assert.deepEqual(Object.keys(d).filter((k) => !ATTACK_DAMAGE.includes(k)), [], JSON.stringify(d));
});

test("applications say how each came (root, picked, granted, equipped), the application it answers and the step's why", () => {
  const steps = structuredClone(F1.steps);
  const S = (n) => `01JG4ZA00000000000000000${String(n).padStart(2, '0')}`;
  steps.find((s) => s.id === S(5)).params.why = 'the GM rolled it';
  steps.find((s) => s.id === S(25)).params.why = 'from the armory';
  const result = build(ROOT, steps, recordFor, { registry: REGISTRY, lists: LISTS });
  const app = (path) => (({ how, parent, why }) => ({ how, parent, why }))(result.applications.find((a) => a.path === path));
  assert.deepEqual(app('root'), { how: 'root', parent: undefined, why: undefined });
  assert.deepEqual(app('root/fist'), { how: 'granted', parent: 'root', why: undefined });
  assert.deepEqual(app(S(5)), { how: 'picked', parent: 'root', why: 'the GM rolled it' });
  assert.deepEqual(app(S(22)), { how: 'picked', parent: S(21), why: undefined });
  assert.deepEqual(app(S(25)), { how: 'equipped', parent: undefined, why: 'from the armory' });
  const granted = result.applications.filter((a) => a.path.startsWith(`${S(5)}/`));
  assert.ok(granted.length > 0);
  // A grant has no why of its own: a reason on the class pick isn't on every class feature; a host walks parent.
  for (const a of granted) assert.deepEqual([a.how, a.parent, 'why' in a], ['granted', S(5), false], a.path);
  // No undefined fields: a host can test with 'in'.
  assert.ok(!('why' in result.applications.find((a) => a.path === 'root')));
});

test('situational lines (against) are written as pfsrd2 prints a creature\'s: saves, skills, Perception, AC and Strikes', () => {
  const shield = byKey.get(REFS.steel_shield.game_id);
  const sword = { where: { group: 'sword' }, against: 'undead' };
  const blessed = { ...shield, effects: [...(shield.effects ?? []),
    { target: 'saves.*', value: 2, bonus_type: 'status', against: 'emotion' },
    { target: 'saves.will', value: 4, bonus_type: 'status', against: 'mental' },
    { target: 'skills.athletics', value: 1, against: 'grapple' },
    { target: 'perception', value: 2, bonus_type: 'circumstance', against: 'ambushes' },
    { target: 'ac', value: 1, bonus_type: 'circumstance', against: 'ranged attacks' },
    { target: 'strikes.*.*.attack', value: 2, bonus_type: 'circumstance', ...sword },
    { target: 'strikes.*.*.damage.0.flat', value: 2, bonus_type: 'status', ...sword }] };
  const { json: { stat_block: sb } } = (() => {
    const result = build(ROOT, F1.steps, (ref) => (ref.game_id === REFS.steel_shield.game_id ? blessed : recordFor(ref)), { registry: REGISTRY, lists: LISTS });
    assert.deepEqual(result.marks, []);
    return characterDocument(result, { name: 'X' });
  })();
  const names = (x) => x?.modifiers?.map((m) => m.name);
  const plain = write(F1.steps).stat_block;
  assert.deepEqual(names(sb.defense.saves), ['+2 status to all saves vs. emotion']);
  assert.deepEqual([names(sb.defense.saves.fort), names(sb.defense.saves.ref), names(sb.defense.saves.will)], [undefined, undefined, ['+4 status vs. mental']]);
  assert.deepEqual(names(sb.statistics.skills.find((s) => s.name === 'Athletics')), ['+1 vs. grapple']);
  assert.deepEqual(names(sb.senses.perception), ['+2 circumstance vs. ambushes']);
  assert.deepEqual(names(sb.defense.ac), ['+1 circumstance vs. ranged attacks', plain.defense.ac.modifiers[0].name]);
  const [longsword, fist] = sb.offense.offensive_actions.map((a) => a.attack);
  assert.deepEqual([names(longsword.bonus), longsword.damage[0].notes], [['+2 circumstance vs. undead'], '+2 status vs. undead']);
  assert.deepEqual([fist.bonus.modifiers, fist.damage[0].notes], [undefined, undefined], 'the fist is no sword');
  // Never in the numbers.
  assert.deepEqual([sb.defense.saves.will.value, longsword.bonus.bonuses, sb.defense.ac.value], [plain.defense.saves.will.value, plain.offense.offensive_actions[0].attack.bonus.bonuses, plain.defense.ac.value]);
  // Over an always-on bonus of the same type the line adds only the difference, and prints no type (521-Architect).
  const over = { ...blessed, effects: [...blessed.effects, { target: 'saves.will', value: 1, bonus_type: 'status' }] };
  const w = write(F1.steps, { [REFS.steel_shield.game_id]: over }).stat_block.defense.saves;
  // So Will's emotion line differs from Fortitude's and Reflex's, and none is "to all saves".
  assert.deepEqual([w.will.value, names(w), names(w.fort), names(w.ref), names(w.will)],
    [plain.defense.saves.will.value + 1, undefined, ['+2 status vs. emotion'], ['+2 status vs. emotion'], ['+1 vs. emotion', '+3 vs. mental']]);
  // Two sources, or values that differ, aren't "to all saves".
  const split = { ...blessed, effects: [...(shield.effects ?? []), { target: 'saves.fortitude', value: 1, bonus_type: 'status', against: 'poison' }, { target: 'saves.reflex', value: 1, bonus_type: 'status', against: 'poison' }, { target: 'saves.will', value: 2, bonus_type: 'status', against: 'poison' }] };
  const s2 = write(F1.steps, { [REFS.steel_shield.game_id]: split }).stat_block.defense.saves;
  assert.deepEqual([s2.modifiers, names(s2.fort), names(s2.will)], [undefined, ['+1 status vs. poison'], ['+2 status vs. poison']]);
  // An outstacked line spelled "Emotion" on one save is the same switch: still "to all saves" (521-Architect on #132).
  const spelled = { ...blessed, effects: [...blessed.effects, { target: 'saves.reflex', value: 1, bonus_type: 'status', against: 'Emotion' }] };
  assert.deepEqual(names(write(F1.steps, { [REFS.steel_shield.game_id]: spelled }).stat_block.defense.saves), ['+2 status to all saves vs. emotion']);
});

test('paths: each number by its pointer, with its node; each entry with the application it came from; none in json', () => {
  const result = build(ROOT, F1.steps, recordFor, { registry: REGISTRY, lists: LISTS });
  const { json, paths } = characterDocument(result, { name: 'X' });
  const S = (n) => `01JG4ZA00000000000000000${String(n).padStart(2, '0')}`;
  assert.deepEqual(paths['/stat_block/defense/ac/value'], { node: 'ac' });
  assert.deepEqual(paths['/stat_block/offense/offensive_actions/0'], { app: S(25) });
  assert.deepEqual(paths['/stat_block/offense/offensive_actions/0/attack/bonus/bonuses/1'], { app: S(25), node: `strikes.${S(25)}.melee.map2` });
  assert.deepEqual(paths['/stat_block/offense/offensive_actions/0/attack/damage/0/formula'], { app: S(25), node: `strikes.${S(25)}.melee.damage` });
  assert.deepEqual(paths['/stat_block/gear/1'], { app: S(25) });
  assert.deepEqual(paths['/character/class'], { app: S(5) });
  assert.deepEqual(paths['/character/feats/0'], { app: S(21) });
  assert.deepEqual(paths['/character/proficiencies/perception'], { node: 'rank.perception' });
  assert.deepEqual(paths['/stat_block/statistics/skills/0/value'], { node: `skills.${json.stat_block.statistics.skills[0].name.toLowerCase()}` });
  assert.ok(Array.isArray(paths['/stat_block/statistics/languages/languages/0'].app) || typeof paths['/stat_block/statistics/languages/languages/0'].app === 'string');
  // Every pointer is in json, every node in the graph, every app an application or a pick's step.
  const get = (p) => p.split('/').slice(1).reduce((o, k) => o?.[k], json);
  const apps = new Set([...result.applications.map((a) => a.path), ...F1.steps.map((s) => s.id)]);
  const nodes = new Set([...result.graph.names(), ...[...result.graph.names()].map((n) => n.replace(/\.\d+\.(count|die|flat)$/, ''))]);
  for (const [p, { app, node }] of Object.entries(paths)) {
    assert.notEqual(get(p), undefined, p);
    if (node !== undefined) assert.ok(nodes.has(node), `${p}: ${node}`);
    for (const a of [app ?? []].flat()) assert.ok(apps.has(a), `${p}: ${a}`);
  }
  assert.ok(!JSON.stringify(json).includes('"paths"'));
});

// give (fc82.19 c): a record put on the character without a slot.
const give = (id, record, params = {}) => ({ kind: 'give', id, v: 1, params: { record, ...params } });
const G = (n) => `01JG4ZG00000000000000000${String(n).padStart(2, '0')}`;
const giveBuild = (extra, swap = {}) => build(ROOT, [...F1.steps, ...extra], (ref) => swap[ref.game_id ?? ref.lab?.id ?? ref.id] ?? recordFor(ref), { registry: REGISTRY, lists: LISTS });

test('a give of a published feat applies without a slot, is marked given (a rule mark, with its why), and is listed in given and in feats', () => {
  const r = giveBuild([give(G(1), REFS.toughness, { level: 1, why: 'In my game everyone is tough' })]);
  assert.deepEqual([r.status, r.marks], ['done', [{ code: 'given', app: G(1), kind: 'rule', why: 'In my game everyone is tough' }]]);
  const plain = giveBuild([]);
  assert.equal(r.graph.resolve('hp_max') - plain.graph.resolve('hp_max'), 1, 'Toughness: +level');
  const { json, paths } = characterDocument(r, { name: 'X', license: F1.json.license });
  assert.deepEqual(json.character.given, [{ level: 1, name: 'Toughness', why: 'In my game everyone is tough', ref: REFS.toughness }]);
  assert.deepEqual(json.character.feats.find((f) => f.feat.name === 'Toughness'), { level: 1, kind: 'bonus', feat: REFS.toughness });
  assert.deepEqual(paths['/character/given/0'], { app: G(1) });
  assert.deepEqual(validate(SCHEMA, { ...F1, steps: [...F1.steps, give(G(1), REFS.toughness, { level: 1, why: 'x' })], json }), []);
  assert.deepEqual(refsOf(ROOT, [give(G(1), REFS.toughness), give(G(2), { json: { name: 'x' } })]).filter((x) => x.game_id === REFS.toughness.game_id || x.json), [REFS.toughness]);
});

test('a give of a user-written record: "a god gave you fly 30" is a Speed, marked homemade, listed with its text and no ref', () => {
  const gift = { json: { name: 'Gift of the sky', text: 'A god gave you wings.', effects: [{ target: 'speed.fly', value: 30, bonus_type: 'speed' }] } };
  const plus = { json: { name: 'Windborne', effects: [{ target: 'speed.fly', value: 10 }] } };
  const r = giveBuild([give(G(1), gift, { why: 'Blessing from the temple' }), give(G(2), plus)]);
  assert.deepEqual(r.marks, [{ code: 'homemade', app: G(1), kind: 'rule', why: 'Blessing from the temple' }, { code: 'homemade', app: G(2), kind: 'rule' }]);
  // Typing over a number is an untyped add of the difference: "+10 to fly" stacks on Fly 30.
  assert.equal(r.graph.resolve('speed.fly'), 40);
  const { json } = characterDocument(r, { name: 'X' });
  assert.deepEqual(json.character.given, [{ level: 1, name: 'Gift of the sky', text: 'A god gave you wings.', why: 'Blessing from the temple' }, { level: 1, name: 'Windborne' }]);
  assert.ok(json.stat_block.offense.speed.movement.some((m) => m.name === 'fly 40 feet'));
});

test('a give waits when its record fails the user check, its level is above the character\'s, or it is a weapon or armor (use equip)', () => {
  const r = giveBuild([give(G(1), { json: { name: 'Bad', effects: [{ target: 'ac', compute: 'cmp:1' }] } }), give(G(2), REFS.toughness, { level: 3 }),
    give(G(3), REFS.longsword), give(G(4), REFS.scale_mail), { kind: 'give', id: G(5), v: 1, params: {} }]);
  const reason = (id) => r.steps.find((s) => s.id === id).reason;
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => reason(G(n))), ["not a valid user record: effects/0: compute isn't allowed in a user record",
    "given at level 3, above the character's 1", 'use equip', 'use equip', 'malformed step']);
});

test('situation: "+2 circumstance in forests" is printed as written, with no "vs."; an effect has against or situation, not both', () => {
  const r = giveBuild([give(G(1), { json: { name: 'Woodland eyes', effects: [{ target: 'perception', value: 2, bonus_type: 'circumstance', situation: 'in forests' }] } })]);
  assert.deepEqual(characterDocument(r, { name: 'X' }).json.stat_block.senses.perception.modifiers.map((m) => m.name), ['+2 circumstance in forests']);
  const both = giveBuild([give(G(1), { json: { name: 'Odd', effects: [{ target: 'perception', value: 2, against: 'x', situation: 'y' }] } })]);
  assert.match(both.steps.find((x) => x.id === G(1)).reason, /against or situation, not both/);
});

test('mark kinds: a pick off the list is rule, one that needs access is ask, a fault is fault; a mark on a step carries the step\'s why', () => {
  const steps = structuredClone(F1.steps);
  const lang = steps.find((s) => s.params.slot?.endsWith('/languages'));
  lang.params.pick = { value: 'sylvan' };
  lang.params.why = 'GM said yes';
  const r = build(ROOT, steps, recordFor, { registry: REGISTRY, lists: { ...LISTS, languages: [...LISTS.languages, 'sylvan'] } });
  assert.deepEqual(r.marks.map((m) => [m.code, m.kind, m.why]), [['off_list', 'ask', 'GM said yes']]);
});

test('review of #130: given entries sort the same in any stored order; an inline feat is named with its step and validates; level 0 waits; refsOf sees an inline give\'s grants', () => {
  // A given feat has no slot: it sorts before the slotted ones at its level and kind, whatever the order.
  const root = { ...ROOT, choices: [...ROOT.choices, { id: 'bf1', level: 1, from: { type: 'feat' } }, { id: 'bf2', level: 1, from: { type: 'feat' } }] };
  const extra = [{ kind: 'choice', id: G(9), v: 1, params: { slot: 'root/bf1', pick: REFS.natural_ambition } }, give(G(5), REFS.toughness),
    { kind: 'choice', id: G(1), v: 1, params: { slot: 'root/bf2', pick: REFS.cooperative_nature } }];
  const orders = [[0, 1, 2], [2, 1, 0], [1, 0, 2], [1, 2, 0], [0, 2, 1], [2, 0, 1]].map((o) => {
    const r = build(root, [...F1.steps, ...o.map((i) => extra[i])], recordFor, { registry: REGISTRY, lists: LISTS });
    return characterDocument(r, { name: 'X' }).json.character.feats.filter((f) => f.kind === 'bonus').map((f) => f.feat.name);
  });
  assert.deepEqual(new Set(orders.map(String)).size, 1);
  assert.deepEqual(orders[0], ['Toughness', 'Natural Ambition', 'Cooperative Nature']);
  // An inline feat has no ref: it's named, with the step that holds it, and the file validates.
  const inline = give(G(2), { json: { name: 'Lucky', type: 'feat', text: 't' } });
  const r = giveBuild([inline]);
  const json = characterDocument(r, { name: 'X', license: F1.json.license }).json;
  assert.deepEqual(json.character.feats.find((f) => f.feat.step), { level: 1, kind: 'bonus', feat: { name: 'Lucky', step: G(2) } });
  assert.deepEqual(validate(SCHEMA, { ...F1, steps: [...F1.steps, inline], json }), []);
  assert.equal(giveBuild([give(G(3), REFS.toughness, { level: 0 })]).steps.find((x) => x.id === G(3)).reason, 'malformed step');
  assert.deepEqual(refsOf(ROOT, [give(G(4), { json: { name: 'Pack', grants: [{ id: 'g', ref: REFS.toughness }] } })]).filter((x) => x.game_id === REFS.toughness.game_id), [REFS.toughness]);
});

test('review of #130: "+3 vs. in forests" and "+2 in forests" stay two lines', () => {
  const r = giveBuild([give(G(1), { json: { name: 'Woods', effects: [
    { target: 'perception', value: 2, bonus_type: 'circumstance', situation: 'in forests' },
    { target: 'perception', value: 3, bonus_type: 'circumstance', against: 'in forests' }] } })]);
  assert.deepEqual(characterDocument(r, { name: 'X' }).json.stat_block.senses.perception.modifiers.map((m) => m.name).sort(),
    ['+2 circumstance in forests', '+3 circumstance vs. in forests']);
});

// Notes and paths.rule (fc82.19, labs.md §3).
const note = (id, on, text = 'a note') => ({ kind: 'note', id, v: 1, params: { on, text } });

test('a note is about an application, a number or a list entry; it changes nothing, waits when its subject is gone, and is written in notes by step id', () => {
  const feat = F1.steps.find((s) => s.params.slot?.endsWith('/class-feat')) ?? F1.steps.find((s) => s.kind === 'choice' && s.params.pick?.game_id);
  const notes = [note(G(3), { node: 'ac' }, 'Shield usually up'), note(G(1), { app: feat.id }, 'GM said yes'), note(G(2), { list: 'languages', entry: 'common' }),
    note(G(4), { app: 'nowhere' }), note(G(5), { node: 'no.such' }), note(G(6), { list: 'languages', entry: 'sylvan' }), note(G(7), { app: 'x', node: 'ac' }), note(G(8), { node: 'ac' }, '')];
  const r = giveBuild(notes);
  const plain = giveBuild([]);
  assert.deepEqual(r.graph.resolveAll(), plain.graph.resolveAll(), 'a note changes no number');
  const reason = (n) => r.steps.find((s) => s.id === G(n)).reason;
  assert.deepEqual([4, 5, 6, 7, 8].map(reason), ['no application nowhere', 'no number no.such', 'no entry sylvan in languages', 'malformed step', 'malformed step']);
  assert.deepEqual(r.marks, []);
  const { json } = characterDocument(r, { name: 'X', license: F1.json.license });
  assert.deepEqual(json.character.notes, [{ step: G(1), on: { app: feat.id }, text: 'GM said yes' }, { step: G(2), on: { list: 'languages', entry: 'common' }, text: 'a note' },
    { step: G(3), on: { node: 'ac' }, text: 'Shield usually up' }]);
  assert.deepEqual(validate(SCHEMA, { ...F1, steps: [...F1.steps, ...notes.slice(0, 3)], json }), []);
});

test('paths.rule: a number names the rule-marked parts that count in it, directly; a Strike\'s later attacks follow the first; ranks name the app', () => {
  const pointerOf = (paths, node) => Object.entries(paths).find(([, p]) => p.node === node)?.[0];
  const r = giveBuild([
    give(G(1), { json: { name: 'Lucky', effects: [{ target: 'ac', value: 1, bonus_type: 'status' }, { target: 'ac', value: 2, bonus_type: 'status' }, { target: 'attributes.dex', value: 1 }] } }),
    give(G(2), REFS.toughness),
    give(G(3), { json: { name: 'Woods', effects: [{ target: 'perception', value: 2, bonus_type: 'circumstance', situation: 'in forests' }, { target: 'rank.skills.nature', op: 'rank', value: 1 }] } }),
    give(G(4), { json: { name: 'Sword hand', effects: [{ target: 'strikes.*.*.attack', where: { group: 'sword' }, value: 1, bonus_type: 'circumstance' }] } }),
  ]);
  const { paths } = characterDocument(r, { name: 'X' });
  // Only the part that counts: the +2 status, not the +1 it beats; the Dexterity it raises isn't followed into AC.
  assert.deepEqual(paths[pointerOf(paths, 'ac')].rule, [{ apps: [G(1)], value: 2 }]);
  assert.deepEqual(paths[pointerOf(paths, 'hp_max')]?.rule ?? paths['/stat_block/defense/hitpoints/0/hp']?.rule, [{ apps: [G(2)], value: 1 }]);
  assert.equal(paths[pointerOf(paths, 'perception')].rule, undefined, 'a situation counts only in its situation');
  assert.deepEqual(paths[pointerOf(paths, 'rank.skills.nature')]?.rule, [{ apps: [G(3)] }]);
  const sword = Object.entries(paths).filter(([, p]) => /\.(attack|map2|map3)$/.test(p.node ?? '') && p.node.includes(F1.steps.find((s) => s.params.item?.game_id === SWORD).id));
  assert.deepEqual(sword.map(([, p]) => p.rule), [[{ apps: [G(4)], value: 1 }], [{ apps: [G(4)], value: 1 }], [{ apps: [G(4)], value: 1 }]]);
  // Nothing rule-marked: no rule anywhere.
  assert.equal(Object.values(characterDocument(giveBuild([]), { name: 'X' }).paths).some((p) => p.rule), false);
});

test('paths.rule follows grants: what a homemade record grants is red under it', () => {
  const r = giveBuild([give(G(1), { json: { name: 'Pack', grants: [{ id: 'g', ref: REFS.toughness }] } })]);
  const { paths } = characterDocument(r, { name: 'X' });
  assert.deepEqual(Object.values(paths).filter((p) => p.rule).map((p) => [p.node, p.rule]), [['hp_max', [{ apps: [G(1)], value: 1 }]]]);
});

test('review of #131: a damage formula names only its own component\'s parts; map2 keeps its own; a set says so; a note can name a damage', () => {
  const sw = F1.steps.find((s) => s.params.item?.game_id === SWORD).id;
  const damageNode = (paths) => Object.entries(paths).filter(([, p]) => p.node?.startsWith(`strikes.${sw}.`) && p.node.endsWith('.damage'));
  const fire = giveBuild([give(G(1), { json: { name: 'Fire', effects: [{ target: `strikes.${sw}.melee.damage`, op: 'append', value: { count: 1, die: 6, flat: 0, type: 'fire' } },
    { target: 'strikes.*.*.map2', where: { group: 'sword' }, value: 1 }, { target: 'ac', op: 'set', value: 30 }] } }), note(G(2), { node: `strikes.${sw}.melee.damage` })]);
  const { paths, json } = characterDocument(fire, { name: 'X' });
  assert.deepEqual(damageNode(paths).map(([k, p]) => [k.split('/').at(-2), p.rule]), [['0', undefined], ['1', [{ apps: [G(1)] }]]]);
  const map2 = Object.values(paths).find((p) => p.node === `strikes.${sw}.melee.map2`);
  assert.deepEqual(map2.rule, [{ apps: [G(1)], value: 1 }]);
  assert.deepEqual(Object.values(paths).find((p) => p.node === 'ac').rule, [{ apps: [G(1)], value: 30, op: 'set' }]);
  assert.deepEqual(json.character.notes.map((n) => n.on), [{ node: `strikes.${sw}.melee.damage` }]);
});

test('paths.rule names every marked application on the way up, nearest first: a pick off the list of a homemade record\'s slot', () => {
  const steps = [give(G(1), { json: { name: 'Slotty', type: 'feat', choices: [{ id: 'f', level: 1, from: { type: 'feat', level: { max: 0 } } }] } }),
    { kind: 'choice', id: G(2), v: 1, params: { slot: `${G(1)}/f`, pick: REFS.toughness } }];
  const r = giveBuild(steps);
  assert.deepEqual(r.marks.map((m) => [m.code, m.step ?? m.app]), [['off_list', G(2)], ['homemade', G(1)]]);
  const { paths } = characterDocument(r, { name: 'X' });
  assert.deepEqual(Object.values(paths).filter((p) => p.rule).map((p) => [p.node, p.rule]), [['hp_max', [{ apps: [G(2), G(1)], value: 1 }]]]);
});

// Crossing out (fc82.20, labs.md §5 decision 3, 521-Architect's design on the bead).
const cross = (id, on, why) => ({ kind: 'cross', id, v: 1, params: { on, ...(why ? { why } : {}) } });
const CLASS = '01JG4ZA0000000000000000005';
const ANCESTRY = '01JG4ZA0000000000000000002';
const WILL = { target: 'rank.saves.will', op: 'rank', value: 1 };

test('cross: one line of a record stops counting, matched by content whatever its key order; the record stays and nothing else of it is red', () => {
  const plain = giveBuild([]);
  const r = giveBuild([cross(G(1), { app: CLASS, line: { value: 1, op: 'rank', target: 'rank.saves.will' } }, 'Cursed by a hag')]);
  assert.equal(plain.graph.resolve('rank.saves.will'), 1);
  assert.equal(r.graph.resolve('rank.saves.will'), 0);
  assert.equal(r.graph.resolve('rank.perception'), 2, 'the class\'s other lines still count');
  assert.deepEqual(r.marks, [{ code: 'crossed_out', step: G(1), app: CLASS, effects: [4], kind: 'rule', why: 'Cursed by a hag' }]);
  const { json, paths } = characterDocument(r, { name: 'X', license: F1.json.license });
  assert.deepEqual(json.character.crossed, [{ step: G(1), app: CLASS, why: 'Cursed by a hag', name: 'Fighter', line: { value: 1, op: 'rank', target: 'rank.saves.will' } }]);
  assert.equal(Object.values(paths).some((p) => p.rule || p.crossed), false, 'only the crossed-out line is red: the class\'s numbers aren\'t');
  assert.equal(characterDocument(plain, { name: 'X' }).json.character.crossed, undefined, 'left out when nothing is crossed out');
  assert.deepEqual(validate(SCHEMA, { ...F1, steps: [...F1.steps, cross(G(1), { app: CLASS, line: WILL }, 'x')], json }), []);
});

test('cross: a list add crossed out leaves the list; a source that also gives it keeps it; the step undoes by on: false', () => {
  const human = { target: 'traits', op: 'add', entry: { id: 'human', name: 'Human' } };
  const traits = (r) => r.held.traits.map((e) => e.id);
  assert.ok(!traits(giveBuild([cross(G(1), { app: ANCESTRY, line: human })])).includes('human'));
  assert.ok(traits(giveBuild([cross(G(1), { app: ANCESTRY, line: human }), give(G(2), { json: { name: 'Still human', effects: [human] } })])).includes('human'));
  const off = giveBuild([{ ...cross(G(1), { app: ANCESTRY, line: human }), on: false }]);
  assert.ok(traits(off).includes('human'));
  assert.deepEqual(off.marks, []);
});

test('cross: a whole application stops counting but stays listed, with paths.crossed; what it granted still counts', () => {
  const plain = giveBuild([]);
  const r = giveBuild([cross(G(1), { app: CLASS })]);
  assert.equal(r.graph.resolve('rank.perception'), 0);
  assert.ok(r.applications.some((a) => a.path === `${CLASS}/reactive-strike`), 'its grants still come');
  assert.deepEqual(r.marks.map((m) => m.code), ['crossed_out']);
  const { json, paths } = characterDocument(r, { name: 'X' });
  assert.deepEqual(json.character.class, characterDocument(plain, { name: 'X' }).json.character.class);
  assert.equal(paths['/character/class'].crossed, G(1));
  assert.equal(Object.values(paths).filter((p) => p.crossed).length, 1, 'nothing it granted is crossed');
  // A granted class feature crossed out stays in class_features, crossed.
  const f = giveBuild([cross(G(2), { app: `${CLASS}/reactive-strike` })]);
  const fd = characterDocument(f, { name: 'X' });
  const i = fd.json.character.class_features.findIndex((x) => x.name === 'Reactive Strike');
  assert.deepEqual(fd.paths[`/character/class_features/${i}`], { app: `${CLASS}/reactive-strike`, crossed: G(2) });
});

test('cross: what can\'t be crossed out waits with its reason; a step with no match waits; two on one subject, the smaller id counts', () => {
  const pick = F1.steps.find((s) => s.kind === 'choice' && 'value' in s.params.pick);
  const sw = F1.steps.find((s) => s.params.item?.game_id === SWORD).id;
  const r = giveBuild([cross(G(1), { app: 'root' }), cross(G(2), { app: pick.id }), cross(G(3), { app: sw }), cross(G(4), { app: 'nowhere' }),
    cross(G(5), { app: CLASS, line: { target: 'ac', value: 99 } }), cross(G(6), { app: CLASS, extra: 1 }), cross(G(7), { app: 'root/new:lore:x' })]);
  const reason = (n) => r.steps.find((s) => s.id === G(n)).reason;
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(reason), ["the rules' own arithmetic can't be crossed out", 'a value pick: change the pick', 'turn off its equip step',
    'nothing to cross out', 'nothing to cross out', 'malformed step', "the rules' own arithmetic can't be crossed out"]);
  assert.deepEqual(r.marks, []);
  const two = giveBuild([cross(G(9), { app: CLASS, line: WILL }), cross(G(8), { app: CLASS, line: { op: 'rank', value: 1, target: 'rank.saves.will' } })]);
  assert.deepEqual(two.marks.map((m) => [m.code, m.step, m.by]), [['crossed_out', G(8), undefined], ['superseded', G(9), G(8)]]);
});

test('cross: the result is the same in any stored order; a whole crossing and a line crossing of one app both apply, and undoing either leaves the other', () => {
  const steps = [cross(G(1), { app: CLASS }), cross(G(2), { app: CLASS, line: WILL }), give(G(3), REFS.toughness)];
  const docs = [[0, 1, 2], [2, 1, 0], [1, 2, 0]].map((o) => {
    const r = giveBuild(o.map((i) => steps[i]));
    return JSON.stringify([r.marks, r.graph.resolveAll(), characterDocument(r, { name: 'X' })]);
  });
  assert.equal(new Set(docs).size, 1);
  const both = giveBuild(steps);
  assert.deepEqual(both.marks.filter((m) => m.code === 'crossed_out').map((m) => m.step), [G(1), G(2)]);
  const wholeOff = giveBuild([{ ...steps[0], on: false }, steps[1]]);
  assert.deepEqual([wholeOff.graph.resolve('rank.saves.will'), wholeOff.graph.resolve('rank.perception')], [0, 2]);
  const lineOff = giveBuild([steps[0], { ...steps[1], on: false }]);
  assert.deepEqual([lineOff.graph.resolve('rank.saves.will'), lineOff.graph.resolve('rank.perception')], [0, 0]);
});

test('cross: an append line crossed out while another line targets its count: nothing throws, no bad_reference, the rest applies; caps skip crossed lines', () => {
  const sw = F1.steps.find((s) => s.params.item?.game_id === SWORD).id;
  const append = { target: `strikes.${sw}.melee.damage`, op: 'append', value: { count: 1, die: 6, flat: 0, type: 'fire' } };
  const gift = give(G(1), { json: { name: 'Flame', effects: [append, { target: `strikes.${sw}.melee.damage.user:give:${G(1)}@${G(1)}.count`, value: 1 }, { target: 'ac', value: 1, bonus_type: 'status' }] } });
  const lit = giveBuild([gift]);
  assert.equal(lit.graph.explain(`strikes.${sw}.melee.damage`).components.at(-1).formula, '2d6');
  const r = giveBuild([gift, cross(G(2), { app: G(1), line: append })]);
  assert.deepEqual(r.marks.map((m) => m.code).sort(), ['crossed_out', 'homemade']);
  assert.equal(r.graph.explain(`strikes.${sw}.melee.damage`).components.length, lit.graph.explain(`strikes.${sw}.melee.damage`).components.length - 1);
  assert.equal(r.graph.resolve('ac'), lit.graph.resolve('ac'));
  // A crossed-out line costs nothing against the user caps.
  const small = build(ROOT, [...F1.steps, gift, cross(G(2), { app: G(1), line: append })], recordFor, { registry: REGISTRY, lists: LISTS, userAppends: 0 });
  assert.ok(!small.marks.some((m) => m.code === 'too_many_user_effects'));
  const over = build(ROOT, [...F1.steps, gift], recordFor, { registry: REGISTRY, lists: LISTS, userAppends: 0 });
  assert.ok(over.marks.some((m) => m.code === 'too_many_user_effects'));
});

// Two appends from one record (fc82.25).
test('two appends: a homemade sword with 1d6 fire and 1d6 cold builds with both; a line or a switch on one; crossing one out leaves the other', () => {
  const sw = F1.steps.find((s) => s.params.item?.game_id === SWORD).id;
  const d = `strikes.${sw}.melee.damage`;
  const fire = { target: d, op: 'append', value: { count: 1, die: 6, type: 'fire' } };
  const cold = { target: d, op: 'append', id: 'cold', value: { count: 1, die: 6, type: 'cold' }, against: 'undead' };
  const src = `user:give:${G(1)}@${G(1)}`;
  const line = { target: `${d}.${src}#cold.count`, value: 1 };
  const r = giveBuild([give(G(1), { json: { name: 'Frostfire', effects: [fire, cold, line] } })]);
  assert.deepEqual(r.marks.map((m) => m.code), ['homemade']);
  const parts = r.graph.explain(d).components.slice(1).filter((c) => c.type !== 'precision'); // sneak attack's, on every Strike
  assert.deepEqual(parts.map((c) => [c.formula, c.type, c.id, c.off]), [['1d6', 'fire', undefined, undefined], ['2d6', 'cold', 'cold', true]]);
  assert.ok(r.graph.names().includes(`${d}.${src}.count`), 'the one without an id keeps its old names');
  const { json } = characterDocument(r, { name: 'X' });
  const strike = json.stat_block.offense.offensive_actions.find((a) => a.attack.damage.length > 1).attack;
  assert.deepEqual(strike.damage.map((x) => x.damage_type), ['slashing', 'fire']);
  assert.match(strike.damage[0].notes, /\+2d6 cold vs\. undead/);
  assert.ok(!JSON.stringify(json).includes('"id":"cold"'), 'the id stays out of the document');
  const vs = play(r, { on: [{ against: 'undead' }] });
  assert.deepEqual(Object.entries(vs.paths).filter(([, p]) => p.node === d).length, 3);
  // Crossing out the cold append orphans only its own line: no bad_reference, fire stays.
  const x = giveBuild([give(G(1), { json: { name: 'Frostfire', effects: [fire, cold, line] } }), cross(G(2), { app: G(1), line: cold })]);
  assert.deepEqual(x.marks.map((m) => m.code).sort(), ['crossed_out', 'homemade']);
  assert.deepEqual(x.graph.explain(d).components.slice(1).map((c) => c.type), ['precision', 'precision', 'fire']);
  // Without distinct ids the record waits with the reason.
  const w = giveBuild([give(G(1), { json: { name: 'Twice', effects: [fire, { ...fire, value: { count: 1, die: 6, type: 'cold' } }] } })]);
  assert.equal(w.steps.find((s) => s.id === G(1)).reason, 'not a valid user record: effects/1: two appends need distinct ids');
});

// Chain and wood armor specialization (fc82.18, 521-Architect's design on the bead): a number for when you're hit critically.
test('chain and wood specialization: an ability with its number (spec + potency) from Armor Expertise; none before; named for the effect when only a given bonus counts; crossing out the feature takes it away', () => {
  const atLevel = (n, more = []) => [...F1.steps.map((s) => (s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: n } } } : s)), ...more];
  const abilities = (r) => characterDocument(r, { name: 'X' }).json.stat_block.defense.automatic_abilities ?? [];
  const chain = armorAs('chain_mail', atLevel(11));
  const [a] = abilities(chain);
  assert.deepEqual([a.name, a.value, a.ability_type], ['Armor Specialization (chain)', 4, 'automatic']);
  assert.match(a.text, /^Reduce the damage from critical hits against you by 4\. This can't reduce the damage to less than the damage rolled for the hit before doubling/);
  const { paths } = characterDocument(chain, { name: 'X' });
  assert.equal(paths['/stat_block/defense/automatic_abilities/0/value'].node, 'armor_specialization.critical_reduction');
  assert.deepEqual(abilities(armorAs('chain_mail', atLevel(5))), [], 'none before Armor Expertise');
  assert.ok(!(mergeOverlay(JSON.parse(readFileSync(new URL('./fixtures/character/published/armor/player_core/chain_mail.json', import.meta.url), 'utf8')), null).not_encoded ?? []).some((t) => /specialization/i.test(t)), 'no not_encoded line');
  // Potency adds: heavy chain +2 is 6 + 2.
  const runed = armorAs('chain_mail', atLevel(11), (rec) => ({ ...rec, effects: rec.effects.map((e) => (e.target === 'armor_specialization.critical_reduction' ? { ...e, args: { ...e.args, value: 8 } } : e)) }));
  assert.equal(abilities(runed)[0].value, 8);
  // Wood (a wooden breastplate, medium): 3 piercing, both conditions printed.
  const wood = armorAs('../treasure_vault_remastered/wooden_breastplate', atLevel(11));
  const [w] = abilities(wood);
  assert.deepEqual([w.name, w.value, w.damage], ['Armor Specialization (wood)', 3, [{ formula: '3', damage_type: 'piercing', subtype: 'attack_damage', type: 'stat_block_section' }]]);
  // pfsrd2's ability and attack_damage (creature.schema 1.4, additionalProperties false).
  const ABILITY = ['ability_type', 'damage', 'name', 'subtype', 'text', 'type', 'value'];
  assert.ok(Object.keys(w).every((k) => ABILITY.includes(k)) && Object.keys(w.damage[0]).every((k) => ['damage_type', 'formula', 'subtype', 'type'].includes(k)));
  assert.match(w.text, /melee unarmed attack or critically hits you with any melee attack while adjacent to you, it takes 3 piercing damage/);
  // A given bonus with no chain armor on: the effect's name.
  const given = giveBuild([give(G(1), { json: { name: 'Charm', effects: [{ target: 'armor_specialization.critical_reduction', value: 2, bonus_type: 'armor_specialization' }] } })]);
  assert.deepEqual(abilities(given).map((x) => [x.name, x.value]), [['Critical damage reduction', 2]]);
  // An equal given bonus with chain on: still the armor's name, whichever line is kept.
  const tie = armorAs('chain_mail', atLevel(11, [give(G(1), { json: { name: 'Charm', effects: [{ target: 'armor_specialization.critical_reduction', value: 4, bonus_type: 'armor_specialization' }] } })]));
  assert.deepEqual(abilities(tie).map((x) => [x.name, x.value]), [['Armor Specialization (chain)', 4]]);
  // An untyped given bonus on top (typing over the number makes one): 4 + 2, still the armor's name.
  const over = armorAs('chain_mail', atLevel(11, [give(G(1), { json: { name: 'Typed over', effects: [{ target: 'armor_specialization.critical_reduction', value: 2 }] } })]));
  assert.deepEqual(abilities(over).map((x) => [x.name, x.value]), [['Armor Specialization (chain)', 6]]);
  // Crossing out Armor Expertise takes the ability away.
  const expertise = chain.applications.find((x) => x.record?.id === 'pf2e:class-feature:fighter:armor-expertise');
  assert.ok(expertise, 'Armor Expertise is applied at 11th');
  assert.deepEqual(abilities(armorAs('chain_mail', atLevel(11, [cross(G(9), { app: expertise.path })]))), []);
});

test('chain and wood specialization: a chain suit and a wood suit together show both, marked over_max', () => {
  const steps = F1.steps.map((s) => (s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: 11 } } } : s));
  const armor = F1.steps.find((s) => s.params.item?.game_id === REFS.scale_mail.game_id);
  const read = (p) => mergeOverlay(JSON.parse(readFileSync(new URL(`./fixtures/character/published/armor/${p}.json`, import.meta.url), 'utf8')), null);
  const WOOD = { game_id: 'wood-test', version: '1.0' };
  const r = build(ROOT, [...steps, { ...armor, id: '01JG4ZA00000000000000000ZZ', params: { item: WOOD } }],
    (ref) => (ref.game_id === REFS.scale_mail.game_id ? read('player_core/chain_mail') : ref.game_id === WOOD.game_id ? read('treasure_vault_remastered/wooden_breastplate') : recordFor(ref)), { registry: REGISTRY, lists: LISTS });
  assert.ok(r.marks.some((m) => m.code === 'over_max' && m.node === 'armor.worn'));
  assert.deepEqual(characterDocument(r, { name: 'X' }).json.stat_block.defense.automatic_abilities.map((x) => [x.name, x.value]), [['Armor Specialization (chain)', 4], ['Armor Specialization (wood)', 3]]);
});

test('Battlefield Surveyor (fc82.12): +2 circumstance for initiative, a switch; off, Perception is as before; no not_encoded line', () => {
  const at = (n) => build(ROOT, F1.steps.map((s) => (s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: n } } } : s)), recordFor, { registry: REGISTRY, lists: LISTS });
  const r = at(7);
  const { json } = characterDocument(r, { name: 'X' });
  assert.deepEqual(json.stat_block.senses.perception.modifiers.map((m) => m.name), ['+2 circumstance for initiative']);
  assert.equal(r.graph.view([{ situation: 'for initiative' }]).resolve('perception') - r.graph.resolve('perception'), 2);
  assert.equal(characterDocument(at(6), { name: 'X' }).json.stat_block.senses.perception.modifiers, undefined, 'none before 7th');
  assert.ok(!r.not_encoded.some((x) => x.record.endsWith('battlefield-surveyor')));
  const drawn = play(r, { on: [{ situation: 'for initiative' }] });
  assert.equal(drawn.drawn.stat_block.senses.perception.value, json.stat_block.senses.perception.value + 2);
});

test('every skill is on the sheet, trained or not (fc82.30): an untrained skill in armor shows its check penalty; proficiencies stay trained-only; a Lore when trained', () => {
  // Full Plate (-3 check penalty, Strength +4), its Strength made unmet: the example Fighter is untrained in Thievery.
  const r = armorAs('full_plate', F1.steps, (rec) => ({ ...rec, effects: rec.effects.map((e) => (e.args?.strength ? { ...e, args: { ...e.args, strength: 9 } } : e)) }));
  const { json, paths } = characterDocument(r, { name: 'X' });
  const skills = json.stat_block.statistics.skills;
  const id = (k) => k.name.toLowerCase().replace(/ /g, '_');
  assert.deepEqual(skills.filter((k) => !/ Lore$/.test(k.name)).map(id).sort(), Object.keys(SKILL_ATTRIBUTES).sort());
  for (const k of skills) assert.equal(k.value, r.graph.resolve(`skills.${id(k)}`), k.name);
  const trained = Object.keys(json.character.proficiencies.skills);
  assert.ok(!trained.includes('thievery') && trained.length < skills.length, 'proficiencies stay trained-only');
  const i = skills.findIndex((k) => k.name === 'Thievery');
  assert.equal(skills[i].value, r.graph.resolve('attributes.dex') - 3, 'untrained: Dex and the check penalty');
  assert.equal(paths[`/stat_block/statistics/skills/${i}/value`].node, 'skills.thievery');
  // A Lore when trained: its node exists only then, so a line on an untrained one is a bad_reference and nothing to list.
  const lores = (res) => characterDocument(res, { name: 'X' }).json.stat_block.statistics.skills.filter((k) => / Lore$/.test(k.name)).map(id);
  const given = build(ROOT, [...F1.steps, { kind: 'give', id: '01JG4ZG0000000000000000066', v: 1, params: { record: { json: { name: 'Charm', effects: [{ target: 'skills.warfare_lore', value: 1, bonus_type: 'item' }] } } } }], recordFor, { registry: REGISTRY, lists: LISTS });
  assert.deepEqual(lores(given), ['legal_lore']);
  assert.ok(given.marks.some((m) => m.code === 'bad_reference' && m.node === 'skills.warfare_lore'));
});

test('Reactive Strike (fc82.13): under reactive_abilities with its link, as a printed creature has it; a bad entry from a person\'s record is skipped and reported; crossing out the feature takes it', () => {
  const r = build(ROOT, F1.steps, recordFor, { registry: REGISTRY, lists: LISTS });
  const { json, skipped } = characterDocument(r, { name: 'X' });
  assert.deepEqual(json.stat_block.defense.reactive_abilities.slice(0, 1), [{ name: 'Reactive Strike', ability_type: 'reactive', action_type: { name: 'Reaction', subtype: 'action_type', type: 'stat_block_section' },
    links: [{ alt: 'Reactive Strike', aonid: 2256, 'game-obj': 'Actions', name: 'Reactive Strike', type: 'link' }], subtype: 'ability', type: 'stat_block_section' }]);
  assert.equal(skipped, undefined);
  const add = (entry) => ({ target: 'abilities.reactive', op: 'add', entry });
  const mine = build(ROOT, [...F1.steps, give(G(1), { json: { name: 'Mine', effects: [add({ id: 'evil', name: 'Evil', aonid: 1, game_obj: 'javascript:' }), add({ id: 'bang', name: '!!', aonid: 2, game_obj: 'Actions' }), add({ id: 'reactive_strike_2', name: 'Reactive Strike', aonid: 2256, game_obj: 'Actions' })] } })], recordFor, { registry: REGISTRY, lists: LISTS });
  const doc = characterDocument(mine, { name: 'X' });
  assert.deepEqual(doc.skipped, [{ list: 'abilities.reactive', id: 'bang', why: 'no name' }, { list: 'abilities.reactive', id: 'evil', why: 'no known game_obj' }]);
  assert.deepEqual(doc.json.stat_block.defense.reactive_abilities.map((a) => a.name), ['Reactive Strike', 'Reactive Shield', 'Shield Block'], 'one link, written once');
  const feature = r.applications.find((a) => a.record.id === 'pf2e:class-feature:fighter:reactive-strike');
  const crossed = build(ROOT, [...F1.steps, cross(G(2), { app: feature.path })], recordFor, { registry: REGISTRY, lists: LISTS });
  assert.deepEqual(characterDocument(crossed, { name: 'X' }).json.stat_block.defense.reactive_abilities.map((a) => a.name), ['Reactive Shield', 'Shield Block']);
  // A non-fighter (the unfinished example, no class yet) has none.
  assert.equal(EXAMPLES.unfinished.json.stat_block.defense.reactive_abilities, undefined);
});

// Daily feats (fc82.13 b, 521-Architect): Combat Flexibility (9th) and Improved Flexibility (15th) each carry a fighter
// feat slot with daily: true.
test('Combat Flexibility: a daily fighter feat slot, 8th or lower; Improved Flexibility a second, 14th or lower; open but daily; the feat says daily; a changed pick takes the old one away; crossing out the feature leaves the choice', () => {
  const F5 = EXAMPLES['fighter-5'];
  const TENTH = { id: 'pf2e:feat:test-tenth', name: 'Tenth', type: 'feat', level: 10, traits: ['fighter'], effects: [{ target: 'hp_max', value: 7 }] };
  const load = (ref) => (ref?.id === TENTH.id ? TENTH : recordFor(ref));
  const at = (n, more = []) => build(ROOT, [...F5.steps.map((s) => (s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: n } } } : s)), ...more], load, { registry: REGISTRY, lists: LISTS });
  const flex = (r, id) => r.applications.find((a) => a.record.id === `pf2e:class-feature:fighter:${id}`)?.path;
  const nine = at(9);
  const slot = `${flex(nine, 'combat-flexibility')}/feat`;
  assert.ok(nine.open.includes(slot) && nine.daily.includes(slot), 'open, and daily');
  assert.equal(flex(nine, 'improved-flexibility'), undefined);
  const pick = (id, ref, s = slot) => ({ kind: 'choice', id, v: 1, params: { slot: s, pick: ref } });
  const SWIPE = REFS.swipe;
  const swiped = at(9, [pick('01JG4ZD0000000000000000001', SWIPE)]);
  assert.deepEqual([swiped.daily, swiped.marks.filter((m) => m.code === 'off_list')], [[], []]);
  const { json } = characterDocument(swiped, { name: F5.json.name, license: F5.json.license });
  const daily = json.character.feats.filter((f) => f.daily);
  assert.deepEqual(daily.map((f) => [f.feat.name, f.level, f.kind]), [['Swipe', 9, 'class']]);
  assert.deepEqual(validate(SCHEMA, { ...F5, steps: [...F5.steps, pick('01JG4ZD0000000000000000001', SWIPE)], json }), []);
  // A 10th-level feat doesn't fit the first slot.
  const tenth = at(9, [pick('01JG4ZD0000000000000000001', { id: TENTH.id })]);
  assert.ok(tenth.marks.some((m) => m.code === 'off_list' && m.slot === slot));
  // Changing the pick (a later step on the slot replaces it, as any pick) takes the old feat and what it gave away.
  const before = at(9).graph.resolve('hp_max');
  assert.equal(tenth.graph.resolve('hp_max'), before + 7, 'the first pick\'s line counts');
  const changed = at(9, [{ ...pick('01JG4ZD0000000000000000001', { id: TENTH.id }), params: { slot, pick: SWIPE } }]);
  assert.equal(changed.graph.resolve('hp_max'), before);
  assert.ok(!changed.applications.some((a) => a.record.id === TENTH.id));
  // 15th: both slots, the second 14th or lower.
  const fifteen = at(15);
  const second = `${flex(fifteen, 'improved-flexibility')}/feat`;
  assert.deepEqual([fifteen.daily.includes(slot), fifteen.daily.includes(second)], [true, true]);
  assert.ok(!at(15, [pick('01JG4ZD0000000000000000002', { id: TENTH.id }, second)]).marks.some((m) => m.code === 'off_list'));
  // Crossing out Combat Flexibility leaves the choice (fc82.20: a crossed-out record's choices stay).
  const crossed = at(9, [pick('01JG4ZD0000000000000000001', SWIPE), cross(G(3), { app: flex(nine, 'combat-flexibility') })]);
  assert.ok(crossed.applications.some((a) => a.record.name === 'Swipe'));
});

// Conditions on a character (fc82.29, 521-Architect): play() applies them to a copy; gaining() is Bravery's moment.
test('conditions in play(): every check and DC, Strikes through their first attack; prone, fatigued, unconscious by role; status penalties don\'t stack; build()\'s graph untouched', () => {
  const r = build(ROOT, F1.steps, recordFor, { registry: REGISTRY, lists: LISTS });
  const before = r.graph.resolveAll();
  const delta = (conds) => {
    const p = play(r, { conditions: conds });
    const d = {};
    for (const [ptr, x] of Object.entries(p.paths)) if (x.play && typeof x.play.from === 'number') d[x.node] = ptr.split('/').slice(1).reduce((o, k) => o?.[k.replaceAll('~1', '/').replaceAll('~0', '~')], p.drawn) - x.play.from;
    return [d, p];
  };
  const [fr, pf] = delta([{ name: 'frightened', value: 2 }]);
  for (const n of ['ac', 'perception', 'saves.fortitude', 'saves.reflex', 'saves.will', 'skills.athletics', 'class_dc']) assert.equal(fr[n], -2, n);
  const attacks = Object.keys(fr).filter((n) => n.startsWith('strikes.') && n.endsWith('.attack'));
  assert.ok(attacks.length >= 2 && attacks.every((n) => fr[n] === -2), 'every Strike\'s attack');
  // Its 2nd and 3rd attacks read the first, so they take the -2 through it, once.
  const bonuses = (p) => p.drawn.stat_block.offense.offensive_actions.map((a) => a.attack.bonus.bonuses);
  assert.deepEqual(bonuses(pf), bonuses(play(r)).map((b) => b.map((v) => v - 2)));
  const acPath = Object.values(pf.paths).find((x) => x.node === 'ac');
  assert.deepEqual(acPath.play.parts, [{ source: 'pf2e:condition:frightened', value: -2, condition: 'frightened' }]);
  assert.ok(Object.values(pf.paths).every((x) => !x.red), 'never red');
  const [prone] = delta([{ name: 'prone' }]);
  assert.equal(prone.ac, -2);
  assert.ok(Object.keys(prone).some((n) => n.startsWith('strikes.') && n.endsWith('.attack') && prone[n] === -2), 'prone lowers attacks too');
  const [fat] = delta([{ name: 'fatigued' }]);
  assert.deepEqual(['ac', 'saves.fortitude', 'saves.reflex', 'saves.will'].map((n) => fat[n]), [-1, -1, -1, -1]);
  const [unc] = delta([{ name: 'unconscious' }]);
  assert.equal(unc['saves.reflex'], -4);
  const [both] = delta([{ name: 'frightened', value: 1 }, { name: 'sickened', value: 2 }]);
  assert.equal(both.ac, -2, 'the worse status penalty, not -3');
  assert.throws(() => play(r, { conditions: [{ name: 'grumpy' }] }), /unknown condition/);
  // Off-guard to one creature is a switch.
  const og = play(r, { conditions: [{ name: 'off-guard', against: 'the flanker' }] });
  assert.ok(og.switches.situations.some((s) => s.against === 'the flanker'));
  assert.equal(Object.values(og.paths).find((x) => x.node === 'ac').play, undefined, 'off until switched on');
  // Read fresh: a node added and taken away clears the graph's memo, so this resolves again.
  r.graph.addNode('zz.memo', { base: 0 });
  r.graph.removeNode('zz.memo');
  assert.deepEqual(r.graph.resolveAll(), before, 'build()\'s graph is untouched');
  assert.throws(() => play(r, { conditions: [{ name: 'prone' }, { name: 'prone' }] }), /prone is listed twice/);
  assert.throws(() => play(r, { conditions: [{ name: 'frightened', value: 1 }, { name: 'frightened', value: 3 }] }), /listed twice/);
  assert.ok(play(r, { conditions: [{ name: 'off-guard', against: 'a' }, { name: 'off-guard', against: 'b' }, { name: 'off-guard' }] }));
  assert.throws(() => play(r, { conditions: [{ name: 'clumsy', value: -1 }] }), /whole number/);
  assert.throws(() => play(r, { conditions: [{ name: 'clumsy', value: 1, bogus: 1 }] }), /takes no option bogus/);
});

test('gaining(): Bravery reduces frightened by 1 from 3rd level, never below 0; others and conditions without a value as given; crossing out Bravery takes it', () => {
  const at = (n, more = []) => build(ROOT, [...F1.steps.map((s) => (s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: n } } } : s)), ...more], recordFor, { registry: REGISTRY, lists: LISTS });
  const three = at(3);
  assert.deepEqual(gaining(three, 'frightened', 2), { value: 1, changes: [{ source: three.applications.find((a) => a.record.id === 'pf2e:class-feature:fighter:bravery').path.replace(/^/, 'pf2e:class-feature:fighter:bravery@'), value: -1 }] });
  assert.equal(gaining(three, 'frightened', 1).value, 0);
  assert.equal(gaining(three, 'frightened', 0).value, 0);
  assert.deepEqual(gaining(at(1), 'frightened', 2), { value: 2, changes: [] });
  assert.deepEqual(gaining(three, 'sickened', 2), { value: 2, changes: [] });
  assert.deepEqual(gaining(three, 'prone'), { value: undefined, changes: [] });
  assert.throws(() => gaining(three, 'frightened', -1));
  assert.throws(() => gaining(three, 'grumpy', 1), /unknown condition/);
  const bravery = three.applications.find((a) => a.record.id === 'pf2e:class-feature:fighter:bravery');
  assert.equal(gaining(at(3, [cross(G(9), { app: bravery.path })]), 'frightened', 2).value, 2);
});

// The attribute conditions on a character (fc82.29 part 2, 521-Architect): data.attribute on its nodes, the class DC by
// its key attribute, and a finesse attack's own lines. The fighter: Str +4, Dex +1, key Str; a Longsword, and a Fist (finesse).
test('attribute conditions in play(): clumsy, enfeebled, stupefied, drained and encumbered reach the checks built on their attribute, class DC by key, damage component 0; parts name them', () => {
  const r = build(ROOT, F1.steps, recordFor, { registry: REGISTRY, lists: LISTS });
  const get = (p, ptr) => ptr.split('/').slice(1).reduce((o, k) => o?.[k.replaceAll('~1', '/').replaceAll('~0', '~')], p.drawn);
  const delta = (conds) => {
    const p = play(r, { conditions: conds });
    const d = {};
    for (const [ptr, x] of Object.entries(p.paths)) if (x.play && typeof x.play.from === 'number') d[x.node] = get(p, ptr) - x.play.from;
    return [d, p];
  };
  const why = (p, node) => Object.values(p.paths).find((x) => x.node === node)?.play?.parts.map((x) => x.condition);
  const sword = r.graph.names().find((n) => /^strikes\.(?!root).*\.melee\.attack$/.test(n));
  const fist = 'strikes.root/fist.melee.attack';
  const [cl, pc] = delta([{ name: 'clumsy', value: 2 }]);
  assert.deepEqual(['ac', 'saves.reflex', 'skills.acrobatics'].map((n) => cl[n]), [-2, -2, -2]);
  assert.deepEqual([cl['skills.athletics'], cl.class_dc, cl[sword], cl[fist]], [undefined, undefined, undefined, undefined], 'Str things, and a finesse Fist on Str +4');
  assert.deepEqual([why(pc, 'ac'), why(pc, 'skills.acrobatics')], [['clumsy'], ['clumsy']]);
  const [en, pe] = delta([{ name: 'enfeebled', value: 2 }]);
  assert.deepEqual(['skills.athletics', 'class_dc', sword, fist].map((n) => en[n]), [-2, -2, -2, -2], 'a finesse Fist uses Str +4 - 2 = 2 over Dex +1');
  assert.deepEqual([why(pe, 'class_dc'), why(pe, fist)], [['enfeebled'], ['enfeebled']]);
  assert.equal(delta([{ name: 'enfeebled', value: 4 }])[0][fist], -3, 'Dex +1 is better than Str 0');
  // The main damage drops by 2; its formula shows it.
  const formula = (p) => p.drawn.stat_block.offense.offensive_actions.map((a) => a.attack.damage[0].formula);
  const flat = (f) => Number(/([+-]\d+)$/.exec(f)?.[1] ?? 0);
  assert.deepEqual(formula(pe).map(flat), formula(play(r)).map((f) => flat(f) - 2));
  const [st, ps] = delta([{ name: 'stupefied', value: 1 }]);
  assert.deepEqual(['saves.will', 'perception', 'skills.legal_lore'].map((n) => st[n]), [-1, -1, -1]);
  assert.deepEqual([st.class_dc, st['saves.fortitude'], why(ps, 'skills.legal_lore')], [undefined, undefined, ['stupefied']]);
  const [dr] = delta([{ name: 'drained', value: 2 }]);
  assert.deepEqual([dr['saves.fortitude'], dr.hp_max], [-2, -2], 'max HP down by level 1 times 2');
  const four = build(ROOT, F1.steps.map((s) => (s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: 4 } } } : s)), recordFor, { registry: REGISTRY, lists: LISTS });
  const hp = Object.entries(play(four, { conditions: [{ name: 'drained', value: 2 }] }).paths).find(([, x]) => x.node === 'hp_max')[1].play;
  assert.deepEqual(hp.parts, [{ source: 'pf2e:condition:drained', value: -8, condition: 'drained' }], 'level 4 times 2');
  const [enc, pn] = delta([{ name: 'encumbered' }]);
  assert.deepEqual([enc.ac, enc.speed], [-1, -10]);
  assert.deepEqual(why(pn, 'ac'), ['encumbered']);
  assert.equal(delta([{ name: 'encumbered' }, { name: 'clumsy', value: 2 }])[0].ac, -2);
  assert.equal(delta([{ name: 'frightened', value: 1 }, { name: 'clumsy', value: 2 }])[0].ac, -2);
  assert.deepEqual(characterDocument(r, { name: F1.json.name, license: F1.json.license }).json, F1.json, 'the default document is unchanged');
});

test('a finesse attack under every mix of frightened, sickened, clumsy, enfeebled and encumbered is the book\'s: the better of Str and Dex after each one\'s penalties', () => {
  const reg = new Registry();
  for (const [id, fn] of Object.entries(MODULES)) reg.addModule(id, fn);
  const FIN = Object.keys(MODULES).find((id) => MODULES[id].toString().includes("Math.max(graph.resolve('attributes.str'), graph.resolve('attributes.dex'))"));
  const total = (str, dex, conds) => {
    const g = new DAG();
    g.load({ id: 'root', stacking: { status: 'highest' }, nodes: { 'attributes.str': { base: str }, 'attributes.dex': { base: dex }, class_dc: { base: 0 }, hp_max: { base: 0 }, level: { base: 1 },
      ...Object.fromEntries(['clumsy', 'frightened', 'sickened'].map((k) => [`condition_value.${k}`, { base: 0 }])), ...Object.fromEntries(['str', 'dex', 'con', 'int', 'wis', 'cha'].map((a) => [`key_attribute.${a}`, { base: 0 }])),
      'strikes.x.melee.attack': { base: 0, data: { traits: ['finesse'], kind: 'melee' } } },
    effects: [{ target: 'strikes.x.melee.attack', compute: FIN, bonus_type: 'ability' }] }, reg);
    for (const [name, value] of conds) g.load(condition(name, value, {}, { nodes: 'character' }), reg);
    return g.resolve('strikes.x.melee.attack');
  };
  const book = (str, dex, f, s, c, e, enc) => { const S = Math.max(f, s); const C = Math.max(c, enc ? 1 : 0); return Math.max(str - Math.max(S, e), dex - Math.max(S, C)); };
  assert.equal(total(3, 4, [['clumsy', 2], ['frightened', 1]]), 2);
  assert.equal(total(3, 4, [['clumsy', 2], ['frightened', 3]]), 1);
  assert.equal(total(3, 4, [['clumsy', 2], ['enfeebled', 2]]), 2);
  assert.equal(total(3, 4, [['encumbered'], ['clumsy', 2]]), total(3, 4, [['clumsy', 2]]));
  let n = 0;
  for (const [str, dex] of [[3, 4], [4, 3], [2, 2], [0, 4], [4, -1]]) for (let f = 0; f <= 2; f++) for (let s = 0; s <= 2; s++) for (let c = 0; c <= 3; c++) for (let e = 0; e <= 3; e++) for (const enc of [false, true]) {
    const conds = [...(f ? [['frightened', f]] : []), ...(s ? [['sickened', s]] : []), ...(c ? [['clumsy', c]] : []), ...(e ? [['enfeebled', e]] : []), ...(enc ? [['encumbered']] : [])];
    assert.equal(total(str, dex, conds), book(str, dex, f, s, c, e, enc), JSON.stringify([str, dex, conds]));
    n++;
  }
  assert.equal(n, 5 * 3 * 3 * 4 * 4 * 2);
});

test('enfeebled lowers only a Strike\'s main damage component: a property rune\'s stays', () => {
  const reg = new Registry();
  for (const [id, fn] of Object.entries(MODULES)) reg.addModule(id, fn);
  const rules = strikeRules(read('./fixtures/character/published/weapons/player_core/longsword.json'), { melee: { mode: 'melee' } });
  const g = new DAG();
  g.load({ id: 'root', stacking: { status: 'highest' }, nodes: { 'strikes.x.melee.damage.0.flat': { base: 0, data: { attribute: 'str' } }, 'strikes.x.melee.damage.1.flat': { base: 0, data: {} } } }, reg);
  g.load(condition('enfeebled', 2, {}, { nodes: 'character' }), reg);
  assert.deepEqual([g.resolve('strikes.x.melee.damage.0.flat'), g.resolve('strikes.x.melee.damage.1.flat')], [-2, 0]);
  assert.deepEqual(rules.damage['strikes.{app}.melee.damage'].components.map((c) => c.attribute), ['str', undefined, undefined]);
});

// Reactions from print (fc82.31, 521-Architect): a feat printed as a Reaction (or a triggered Free Action) linked, and
// the ones printed inside a feat, heritage or background copied whole; each row's paths name the applications.
test('reactions from print: Shield Block and Reactive Shield linked after Reactive Strike; inner ones from a feat, heritage and background copied; paths name the apps; once per reaction; a crossed-out feat and a person\'s record give none', () => {
  const r = build(ROOT, F1.steps, recordFor, { registry: REGISTRY, lists: LISTS });
  const { json, paths } = characterDocument(r, { name: 'X' });
  const rows = json.stat_block.defense.reactive_abilities;
  assert.deepEqual(rows.map((a) => [a.name, a.links?.[0]['game-obj'], a.links?.[0].aonid]), [['Reactive Strike', 'Actions', 2256], ['Reactive Shield', 'Feats', 4772], ['Shield Block', 'Feats', 5212]]);
  const app = (id) => r.applications.find((a) => a.record.id === id).path;
  assert.deepEqual([0, 1, 2].map((i) => paths[`/stat_block/defense/reactive_abilities/${i}`]?.app),
    [app('pf2e:class-feature:fighter:reactive-strike'), app('pf2e:feat:reactive-shield'), app('pf2e:feat:shield-block')]);
  // Printed inside a record: copied whole, as reactive.
  const pub = (p) => read(`./fixtures/character/published/${p}.json`);
  const ROLL = pub('feats/player_core_2/plummeting_roll');
  const ELFBANE = pub('heritages/player_core_2/elfbane_hobgoblin');
  const APOTHEOSIS = pub('backgrounds/myth-speakers_players_guide/student_of_apotheosis');
  const recs = Object.fromEntries([ROLL, ELFBANE, APOTHEOSIS].map((j) => [j['game-id'], { ...mergeOverlay(j, null), id: `pub:${j['game-id']}` }]));
  const ref = (j) => ({ game_id: j['game-id'] });
  const load = (x) => recs[x.game_id] ?? recordFor(x);
  const inner = build(ROOT, [...F1.steps, give(G(1), ref(ROLL)), give(G(2), ref(ELFBANE)), give(G(3), ref(APOTHEOSIS)), give(G(4), ref(ROLL))], load, { registry: REGISTRY, lists: LISTS });
  const doc = characterDocument(inner, { name: 'X' });
  const got = doc.json.stat_block.defense.reactive_abilities;
  const printed = [ROLL.feat.abilities[0], ELFBANE.heritage.abilities[0], ...APOTHEOSIS.background.abilities];
  for (const p of printed) assert.deepEqual(got.find((a) => a.name === p.name), { ...p, ability_type: 'reactive' }, p.name);
  assert.equal(got.filter((a) => a.name === 'Plummeting Roll').length, 1, 'the feat given twice: written once');
  const i = got.findIndex((a) => a.name === 'Plummeting Roll');
  assert.deepEqual(doc.paths[`/stat_block/defense/reactive_abilities/${i}`].app, [G(1), G(4)], 'both gives');
  // Crossing out Shield Block takes its row; its feat row stays, struck through.
  const crossed = build(ROOT, [...F1.steps, cross(G(5), { app: app('pf2e:feat:shield-block') })], recordFor, { registry: REGISTRY, lists: LISTS });
  assert.deepEqual(characterDocument(crossed, { name: 'X' }).json.stat_block.defense.reactive_abilities.map((a) => a.name), ['Reactive Strike', 'Reactive Shield']);
  // A person's record the host loads (a lab ref) passes the user check with a json of its own, as print's would look;
  // it's theirs, not print's, so it gives no reaction (the user guard in character.js is the only defense here).
  const MINE = { id: 'user:mine', name: 'Mine', type: 'feat', json: { name: 'Mine', type: 'feat', aonid: 9, 'game-obj': 'Feats',
    feat: { action_type: { name: 'Reaction' }, abilities: [{ name: 'Sneaky', action_type: { name: 'Reaction' }, trigger: 'x' }] } } };
  const mine = build(ROOT, [...F1.steps, give(G(6), { lab: { id: 'mine' }, name: 'Mine' })], (x) => (x.lab?.id === 'mine' ? MINE : recordFor(x)), { registry: REGISTRY, lists: LISTS });
  assert.ok(mine.applications.some((a) => a.record.id === 'user:mine' && a.user), 'applied, as a person\'s');
  assert.deepEqual(characterDocument(mine, { name: 'X' }).json.stat_block.defense.reactive_abilities.map((a) => a.name), ['Reactive Strike', 'Reactive Shield', 'Shield Block']);
  // A Free Action without a trigger isn't a reaction.
  for (const trigger of [undefined, '', '  ', 'You fall.']) {
    const free = { ...ROLL, feat: { ...ROLL.feat, abilities: [{ ...ROLL.feat.abilities[0], action_type: { name: 'Free Action' }, trigger }] } };
    const freeRec = { ...mergeOverlay(free, null), id: 'pub:free' };
    const b = build(ROOT, [...F1.steps, give(G(7), ref(ROLL))], (x) => (x.game_id === ROLL['game-id'] ? freeRec : recordFor(x)), { registry: REGISTRY, lists: LISTS });
    assert.equal(characterDocument(b, { name: 'X' }).json.stat_block.defense.reactive_abilities.some((a) => a.name === 'Plummeting Roll'), trigger === 'You fall.', JSON.stringify(trigger));
  }
});

// Ranged Strikes from print (fc82.32, 521-Architect), on the level 1 fighter (Str +4, Dex +1, expert in simple and
// martial weapons: +5), each weapon in the Longsword's place. Player Core weapons from pfsrd2-data.
const weaponAs = (file, strikes) => {
  const json = read(`./fixtures/character/published/weapons/player_core/${file}.json`);
  const rec = { ...mergeOverlay(json, { id: `pf2e:weapon:${file}`, type: 'weapon', strikes }), source: { game_id: json['game-id'] } };
  const result = build(ROOT, F1.steps, (ref) => (ref.game_id === SWORD ? rec : recordFor(ref)), { registry: REGISTRY, lists: LISTS });
  assert.deepEqual([result.status, result.marks], ['done', []]);
  const step = F1.steps.find((s) => s.params.item?.game_id === SWORD).id;
  const actions = characterDocument(result, { name: 'X' }).json.stat_block.offense.offensive_actions.filter((a) => a.attack.weapon !== 'fist');
  return { result, g: result.graph, n: (id) => `strikes.${step}.${id}`, actions };
};
const deltaOf = (r, conds) => {
  const p = play(r, { conditions: conds });
  const get = (ptr) => ptr.split('/').slice(1).reduce((o, k) => o?.[k.replaceAll('~1', '/').replaceAll('~0', '~')], p.drawn);
  const d = {};
  for (const [ptr, x] of Object.entries(p.paths)) if (x.play && typeof x.play.from === 'number') d[x.node] = get(ptr) - x.play.from;
  return d;
};

test('ranged Strikes: a shortbow attacks with Dex and adds no Str to damage; a composite shortbow adds half Str (propulsive); Range, and Reload only from 1', () => {
  const bow = weaponAs('shortbow', { ranged: { mode: 'ranged' } });
  assert.deepEqual(bow.actions.map((a) => [a.name, a.attack.bonus.bonuses, a.attack.damage.map((d) => d.formula)]), [['Ranged', [6, 1, -4], ['1d6']]]);
  assert.equal(bow.g.explain(bow.n('ranged.attack')).data.attribute, 'dex');
  assert.equal(bow.g.explain(bow.n('ranged.damage.0.flat')).data.attribute, undefined, 'no Str to damage, so enfeebled leaves it');
  assert.deepEqual(bow.actions[0].attack.traits.filter((t) => ['Range', 'Reload'].includes(t.name)).map((t) => [t.name, t.value]), [['Range', 'increment 60 feet']], 'reload 0 writes nothing');
  const comp = weaponAs('composite_shortbow', { ranged: { mode: 'ranged' } });
  assert.deepEqual(comp.actions[0].attack.damage.map((d) => d.formula), ['1d6+2']);
  assert.equal(comp.g.explain(comp.n('ranged.damage.0.flat')).data.attribute, 'str');
  // Negative Str: all of it.
  assert.deepEqual([-2, -1, 0, 1, 3, 4].map((s) => MODULES[PROPULSIVE]({ graph: { resolve: () => s } })), [-2, -1, 0, 0, 1, 2]);
  const xbow = weaponAs('crossbow', { ranged: { mode: 'ranged' } });
  // A Backpack Ballista reloads in a minute (yf4yg): the unit goes in the value.
  const ballista = bare('guns__gears/backpack_ballista');
  assert.deepEqual(characterDocument(ballista.result, { name: 'X' }).json.stat_block.offense.offensive_actions.find((a) => a.attack.weapon === 'backpack ballista').attack.traits.filter((t) => t.name === 'Reload').map((t) => t.value), ['1 minute']);
  assert.deepEqual(xbow.actions[0].attack.traits.filter((t) => ['Range', 'Reload'].includes(t.name)).map((t) => [t.name, t.value]), [['Range', 'increment 120 feet'], ['Reload', '1']]);
  // Enfeebled leaves the shortbow alone; clumsy lowers its attack.
  assert.deepEqual([deltaOf(bow.result, [{ name: 'enfeebled', value: 2 }])[bow.n('ranged.attack')], deltaOf(bow.result, [{ name: 'clumsy', value: 2 }])[bow.n('ranged.attack')]], [undefined, -2]);
});

test('a thrown dagger attacks with Dex (not finesse\'s better), adds full Str to damage; clumsy 2 is exactly -2 on it, enfeebled leaves its attack', () => {
  const d = weaponAs('dagger', { melee: { mode: 'melee' }, thrown: { mode: 'melee', kind: 'ranged' } });
  assert.deepEqual(d.actions.map((a) => [a.name, a.attack.bonus.bonuses, a.attack.damage[0].formula]), [['Melee', [9, 5, 1], '1d4+4'], ['Ranged', [6, 2, -2], '1d4+4']]);
  assert.deepEqual(['melee', 'thrown'].map((k) => d.g.explain(d.n(`${k}.attack`)).data.attribute), [undefined, 'dex']);
  const cl = deltaOf(d.result, [{ name: 'clumsy', value: 2 }]);
  assert.deepEqual([cl[d.n('thrown.attack')], cl[d.n('melee.attack')]], [-2, undefined], 'the finesse line selects melee only; Str +4 still wins in melee');
  const en = deltaOf(d.result, [{ name: 'enfeebled', value: 2 }]);
  assert.deepEqual([en[d.n('thrown.attack')], en[d.n('melee.attack')]], [undefined, -2]);
});

test('volley is a switch, off by default: -2 on the attack and both later attacks within 30 feet; an unreadable distance is not encoded', () => {
  const lb = weaponAs('longbow', { ranged: { mode: 'ranged' } });
  const keys = ['attack', 'map2', 'map3'].map((k) => lb.n(`ranged.${k}`));
  const off = keys.map((k) => lb.g.resolve(k));
  const view = lb.g.view([{ situation: 'target within 30 feet' }]);
  assert.deepEqual(keys.map((k, i) => view.resolve(k) - off[i]), [-2, -2, -2]);
  assert.deepEqual(lb.actions[0].attack.bonus.bonuses, off, 'the document is the default state');
  const json = read('./fixtures/character/published/weapons/player_core/longbow.json');
  json.stat_block.traits.find((t) => t.name === 'Volley').value = 'close';
  const rules = strikeRules(json, { ranged: { mode: 'ranged' } });
  assert.deepEqual([rules.not_encoded.filter((x) => x.startsWith('Volley')).length, rules.effects.some((e) => e.situation)], [1, false]);
});

// Default Strikes (fc82.33, 521-Architect): a published weapon with no overlay gets its Strikes from print.
const bare = (path) => {
  const json = read(`./fixtures/character/published/weapons/${path}.json`);
  const rec = { ...mergeOverlay(json, null), source: { game_id: json['game-id'] } };
  const result = build(ROOT, F1.steps, (ref) => (ref.game_id === SWORD ? rec : recordFor(ref)), { registry: REGISTRY, lists: LISTS });
  const actions = characterDocument(result, { name: 'X' }).json.stat_block.offense.offensive_actions.filter((a) => a.attack.weapon !== 'fist');
  return { rec, result, rows: actions.map((a) => [a.name, a.attack.bonus.bonuses, a.attack.damage.map((d) => d.formula)]) };
};

test('default Strikes: a shortbow and a dagger with no overlay match the hand overlays; a Javelin is one; a Dagger Pistol three; a Blowgun prints flat 1; an Alchemical Bomb and ammunition none', () => {
  assert.deepEqual(bare('player_core/shortbow').rows, weaponAs('shortbow', { ranged: { mode: 'ranged' } }).actions.map((a) => [a.name, a.attack.bonus.bonuses, a.attack.damage.map((d) => d.formula)]));
  const dagger = bare('player_core/dagger');
  assert.deepEqual(Object.keys(dagger.rec.strikes), ['melee', 'thrown']);
  assert.deepEqual(dagger.rows, weaponAs('dagger', { melee: { mode: 'melee' }, thrown: { mode: 'melee', kind: 'ranged' } }).actions.map((a) => [a.name, a.attack.bonus.bonuses, a.attack.damage.map((d) => d.formula)]));
  // A Javelin's ranged mode has Thrown: it is the thrown Strike, Dex to attack, full Str to damage.
  const jav = bare('player_core/javelin');
  assert.deepEqual([Object.keys(jav.rec.strikes), jav.rows], [['ranged'], [['Ranged', [3 + 3, 1, -4], ['1d6+4']]]]);
  const pistol = bare('guns__gears/dagger_pistol');
  assert.deepEqual(pistol.rows.map(([n]) => n), ['Melee', 'Ranged', 'Ranged']);
  assert.deepEqual(Object.keys(pistol.rec.strikes), ['melee', 'thrown', 'ranged']);
  // Flat damage: '1 piercing', no dice, no Str (not propulsive or thrown).
  const blowgun = bare('player_core/blowgun');
  assert.deepEqual(blowgun.rows.map(([n, , d]) => [n, d]), [['Ranged', ['1']]]);
  assert.equal(blowgun.result.graph.resolve(`strikes.${F1.steps.find((s) => s.params.item?.game_id === SWORD).id}.ranged.damage.0.count`), 0);
  const bomb = bare('player_core/alchemical_bomb');
  assert.deepEqual([bomb.rows, bomb.rec.strikes, bomb.rec.not_encoded], [[], undefined, ['Alchemical Bomb (ranged): no printed damage, so no Strike']]);
  // An overlay that lists only a mode with no damage lists no Strike either.
  const listed = mergeOverlay(read('./fixtures/character/published/weapons/player_core/alchemical_bomb.json'), { id: 'x', strikes: { ranged: { mode: 'ranged' } } });
  assert.deepEqual([listed.strikes, listed.not_encoded], [undefined, ['Alchemical Bomb (ranged): no printed damage, so no Strike']]);
  // The Fist's own overlay still wins.
  assert.deepEqual(RECORDS.filter((r) => r.json?.name === 'Fist').map((r) => r.strikes), [{ melee: { mode: 'melee' } }]);
  // Ammunition is fired, not Struck with.
  assert.deepEqual(defaultStrikes({ stat_block: { statistics: { category: 'Ammunition' }, offense: { weapon_modes: [{ subtype: 'ranged', damage: [] }] } } }), {});
});

test('default Strikes: a runed dagger with no overlay has its potency on both Strikes, and each not_encoded line once', () => {
  const json = read('./fixtures/character/published/weapons/player_core/dagger.json');
  const runes = read('./fixtures/character/published/composed/longsword_potency_striking_flaming.json').stat_block.runes;
  json.stat_block.runes = [...runes, { name: 'Grievous', form: 'property', slot: 'property' }];
  json.stat_block.offense.weapon_modes[0].modifiers = [{ bonus_type: 'item', bonus_value: 1, subtype: 'attack', type: 'bonus' }];
  const rec = mergeOverlay(json, null);
  const plain = mergeOverlay(read('./fixtures/character/published/weapons/player_core/dagger.json'), null);
  const potency = (r) => ['melee', 'thrown'].map((k) => r.effects.filter((e) => e.target === `strikes.{app}.${k}.attack` && e.bonus_type === 'item').map((e) => e.value));
  assert.deepEqual([potency(rec), potency(plain)], [[[1], [1]], [[], []]]);
  const lines = rec.not_encoded ?? [];
  assert.deepEqual(lines.filter((x) => /Grievous/i.test(x)).length, 1);
  assert.deepEqual(lines.length, new Set(lines).size);
});

// Shield Bash (fc82.35, 521-Architect): a published shield grants it from print, by edition; its Strike from print.
const PUB = (p) => read(`./fixtures/character/published/${p}.json`);
const pubRecord = (json) => ({ ...mergeOverlay(json, overlayFor({ entry_id: json['entry-id'] })), source: { game_id: json['game-id'] } });
const BASH = { remastered: PUB('weapons/player_core/shield_bash'), legacy: PUB('weapons/core_rulebook/shield_bash') };
const SHIELD_STEP = F1.steps.find((s) => s.params.item?.game_id === REFS.steel_shield.game_id);
// The level 1 fighter with the published shield (or another) in the hand-written one's place, and the bashes loadable.
const shielded = (shield = PUB('shields/player_core/steel_shield'), more = [], extra = {}) => {
  const load = (ref) => {
    if (ref.base) return extra.composed;
    const k = ref.game_id;
    if (k === REFS.steel_shield.game_id) return pubRecord(shield);
    const bash = Object.values(BASH).find((b) => b['game-id'] === k);
    return bash ? pubRecord(bash) : extra[k] ? pubRecord(extra[k]) : recordFor(ref);
  };
  const steps = [...F1.steps, ...more];
  const result = build(ROOT, steps, load, { registry: REGISTRY, lists: LISTS });
  const { json, paths } = characterDocument(result, { name: 'X' });
  const actions = json.stat_block.offense.offensive_actions;
  return { result, load, steps, paths, actions, rows: actions.filter((a) => a.attack).map((a) => [a.attack.weapon, a.attack.bonus.bonuses, a.attack.damage.map((d) => `${d.formula} ${d.damage_type}`)]) };
};

test('a published shield grants Shield Bash: its Strike from print, the path its own application under the shield; refsOf lists the bash once the shield is loaded', () => {
  const s = shielded();
  assert.deepEqual([s.result.status, s.result.marks], ['done', []]);
  assert.deepEqual(s.rows.find(([w]) => w === 'shield bash'), ['shield bash', [9, 4, -1], ['1d4+4 bludgeoning']], 'Str 4 + expert martial 5');
  const i = s.actions.findIndex((a) => a.attack?.weapon === 'shield bash');
  const app = s.result.applications.find((a) => a.path === s.paths[`/stat_block/offense/offensive_actions/${i}`].app);
  assert.deepEqual([app.path, app.parent, app.how], [`${SHIELD_STEP.id}/bash`, SHIELD_STEP.id, 'granted']);
  // refsOf sees the grant only once the shield is loaded; a host calls it again until it lists nothing new.
  const key = (r) => r.game_id;
  assert.ok(!refsOf(ROOT, F1.steps).some((r) => key(r) === BASH.remastered['game-id']));
  assert.deepEqual(refsOf(ROOT, F1.steps, s.load).filter((r) => key(r) === BASH.remastered['game-id']).map((r) => [r.book, r.page]), [['Player Core', 278]]);
  // Until the bash is loaded, the build isn't finished.
  const missing = build(ROOT, F1.steps, (ref) => (ref.game_id === BASH.remastered['game-id'] ? undefined : s.load(ref)), { registry: REGISTRY, lists: LISTS });
  assert.notEqual(missing.status, 'done');
  // A legacy shield grants the Core Rulebook's.
  assert.deepEqual(mergeOverlay(PUB('shields/core_rulebook/steel_shield'), null).grants.map((g) => [g.id, g.ref.book, g.ref.page]), [['bash', 'Core Rulebook', 281]]);
});

test('Shield Bash: with a Shield Boss, two Strikes; two shields, two bashes and no mark; turning the equip off takes it; crossing out the bash keeps its Strike, crossed; a reinforced shield grants it', () => {
  const BOSS = PUB('weapons/player_core/shield_boss');
  const boss = shielded(undefined, [equip('01JG4ZA0000000000000000097', { name: 'Shield Boss', entry_id: BOSS['entry-id'], game_id: BOSS['game-id'], version: '1.0' })], { [BOSS['game-id']]: BOSS });
  assert.deepEqual(boss.rows.filter(([w]) => /shield/.test(w)).map(([w, , d]) => [w, d]).sort(), [['shield bash', ['1d4+4 bludgeoning']], ['shield boss', ['1d6+4 bludgeoning']]]);
  const two = shielded(undefined, [{ ...structuredClone(SHIELD_STEP), id: '01JG4ZA0000000000000000098' }]);
  assert.deepEqual([two.result.marks, two.rows.filter(([w]) => w === 'shield bash').length], [[], 2]);
  const off = shielded(undefined, [], {});
  const offSteps = off.steps.map((x) => (x.id === SHIELD_STEP.id ? { ...x, on: false } : x));
  const offDoc = characterDocument(build(ROOT, offSteps, off.load, { registry: REGISTRY, lists: LISTS }), { name: 'X' }).json;
  assert.ok(!offDoc.stat_block.offense.offensive_actions.some((a) => a.attack?.weapon === 'shield bash'));
  const crossed = shielded(undefined, [cross('01JG4ZA0000000000000000096', { app: `${SHIELD_STEP.id}/bash` })]);
  const ci = crossed.actions.findIndex((a) => a.attack?.weapon === 'shield bash');
  assert.ok(ci >= 0);
  assert.equal(crossed.paths[`/stat_block/offense/offensive_actions/${ci}`].crossed, '01JG4ZA0000000000000000096');
  const composed = PUB('composed/steel_shield_reinforcing_minor');
  const ref = { base: { name: 'Steel Shield', game_id: composed['game-id'], version: '1.0' }, modifications: [{ effect_game_id: 'x', grade: 'minor', price_mode: 'full' }], json: {} };
  const reinforced = shielded(undefined, [], { composed: mergeOverlay(composed, null) });
  const rSteps = reinforced.steps.map((x) => (x.id === SHIELD_STEP.id ? { ...x, params: { item: ref } } : x));
  const rDoc = characterDocument(build(ROOT, rSteps, reinforced.load, { registry: REGISTRY, lists: LISTS }), { name: 'X' }).json;
  assert.ok(rDoc.stat_block.offense.offensive_actions.some((a) => a.attack?.weapon === 'shield bash'));
});

// Treasure Vault's attacking shield traits (fc82.36, 521-Architect): modes on the shield's record, beside the bash. The
// level 1 fighter: Str 4, Dex 1, expert simple and martial +5.
test('shield traits: Klar integrated, Meteor Shield thrown, Razor Disc both, Dart Shield launching; only their own traits; the gear stays a shield', () => {
  const TV = (f) => PUB(`shields/treasure_vault_remastered/${f}`);
  const strikes = (s) => s.actions.filter((a) => a.attack && !['longsword', 'fist', 'shield bash'].includes(a.attack.weapon))
    .map(({ attack: a }) => [a.weapon, a.attack_type, a.bonus.bonuses, a.damage.map((d) => `${d.formula} ${d.damage_type}`), a.traits.map((t) => [t.name, t.value].filter(Boolean).join(' '))]);
  const klar = shielded(TV('klar'));
  assert.deepEqual([klar.result.status, klar.result.marks], ['done', []]);
  assert.deepEqual(strikes(klar), [['klar', 'melee', [9, 4, -1], ['1d6+4 slashing'], ['Versatile P']]]);
  assert.ok(klar.rows.some(([w]) => w === 'shield bash'), 'beside the bash');
  // Its gear entry is still a shield, with its modifiers, and AC still has its raised note.
  const doc = characterDocument(klar.result, { name: 'X' }).json;
  const gear = doc.stat_block.gear.find((g) => g.name === 'klar');
  assert.ok(gear.modifiers?.length);
  assert.match(JSON.stringify(doc.stat_block.defense.ac), /shield raised/);
  const meteor = shielded(TV('meteor_shield'));
  assert.deepEqual(strikes(meteor), [['meteor shield', 'ranged', [6, 1, -4], ['1d4+4 bludgeoning'], ['Thrown', 'Range increment 30 feet']]]);
  assert.deepEqual(mergeOverlay(TV('meteor_shield'), null).not_encoded, ["Shield Throw: throwing Meteor Shield to attack with an attached weapon instead isn't on the sheet"]);
  const disc = shielded(TV('razor_disc'));
  assert.deepEqual(strikes(disc), [
    ['razor disc', 'melee', [9, 4, -1], ['1d6+4 slashing'], []],
    ['razor disc (shield bash)', 'ranged', [6, 1, -4], ['1d4+4 bludgeoning'], ['Thrown', 'Range increment 20 feet']],
    ['razor disc', 'ranged', [6, 1, -4], ['1d6+4 slashing'], ['Thrown', 'Range increment 20 feet']]]);
  assert.equal(mergeOverlay(TV('razor_disc'), null).not_encoded, undefined);
  // The launched dart: no Str, not Thrown, Reload 1.
  const dart = shielded(TV('dart_shield'));
  assert.deepEqual(strikes(dart), [['launching dart', 'ranged', [6, 2, -2], ['1d4 piercing'], ['Agile', 'Range increment 20 feet', 'Reload 1']]]);
  // Two Klars: two sets, nothing marked; the equip off takes them all.
  const two = shielded(TV('klar'), [{ ...structuredClone(SHIELD_STEP), id: '01JG4ZA0000000000000000098' }]);
  assert.deepEqual([two.result.marks, two.rows.filter(([w]) => w === 'klar').length, two.rows.filter(([w]) => w === 'shield bash').length], [[], 2, 2]);
  const offSteps = klar.steps.map((x) => (x.id === SHIELD_STEP.id ? { ...x, on: false } : x));
  const off = characterDocument(build(ROOT, offSteps, klar.load, { registry: REGISTRY, lists: LISTS }), { name: 'X' }).json;
  assert.ok(!off.stat_block.offense.offensive_actions.some((a) => ['klar', 'shield bash'].includes(a.attack?.weapon)));
  // A composed Klar with runes says its integrated runes aren't read; an unread value is a line, no Strike.
  assert.deepEqual(mergeOverlay({ ...TV('klar'), stat_block: { ...TV('klar').stat_block, runes: [{ form: 'property', name: 'Flaming' }] } }, null).not_encoded,
    ["Integrated: runes on Klar's integrated weapon aren't read"]);
  // Its own reinforcing rune isn't the blade's (the data API's composed shield records it in runes too).
  const reinforcing = PUB('composed/steel_shield_reinforcing_minor').stat_block.runes;
  assert.equal(mergeOverlay({ ...TV('klar'), stat_block: { ...TV('klar').stat_block, runes: reinforcing } }, null).not_encoded, undefined);
  const odd = mergeOverlay({ ...TV('klar'), stat_block: { ...TV('klar').stat_block, traits: [{ name: 'Integrated', value: 'varies' }, { name: 'Launching', value: 'Bolt' }] } }, null);
  assert.deepEqual([odd.strikes, odd.not_encoded], [undefined, ["Integrated varies: its damage isn't read, so it has no Strike", "Launching Bolt: that weapon isn't read, so it has no Strike"]]);
});

test('shield traits: the bash and launched-dart tables match print', () => {
  const dart = PUB('weapons/player_core/dart');
  const m = dart.stat_block.offense.weapon_modes[0];
  const row = LAUNCHED.dart();
  assert.deepEqual([row.category, row.traits.map((t) => t.name), row.damage.map((d) => [d.formula, d.damage_type]), row.range.range, row.weapon_group],
    [dart.stat_block.statistics.category.toLowerCase(), dart.stat_block.traits.map((t) => t.name).filter((t) => t !== 'Thrown'), m.damage.map((d) => [d.formula, d.damage_type]), m.range.range, { name: m.weapon_group.name, text: m.weapon_group.text }]);
  const disc = mergeOverlay(PUB('shields/treasure_vault_remastered/razor_disc'), null).json.stat_block.offense.weapon_modes;
  for (const b of Object.values(BASH)) {
    const bm = b.stat_block.offense.weapon_modes[0];
    assert.deepEqual([disc[1].damage.map((d) => [d.formula, d.damage_type]), disc[1].weapon_group], [bm.damage.map((d) => [d.formula, d.damage_type]), { name: bm.weapon_group.name, text: bm.weapon_group.text }]);
  }
});

// Bombs (fc82.34, 521-Architect): an equip names the grade; a bomb's Strike from its variant's text. The level 1
// fighter: Dex +1, expert martial +5.
const bombRef = (json) => ({ name: json.name, entry_id: json['entry-id'], game_id: json['game-id'], version: '1.0' });
const bombed = (bombs) => {
  const byGame = new Map(bombs.map(([j]) => [j['game-id'], j]));
  const load = (ref) => (byGame.has(ref.game_id) ? { ...mergeOverlay(byGame.get(ref.game_id), null, { variant: ref.variant }), source: { game_id: ref.game_id } } : recordFor(ref));
  const steps = [...F1.steps, ...bombs.map(([j, variant], k) => ({ kind: 'equip', id: `01JG4ZB0000000000000000${String(k).padStart(3, '0')}`, v: 1, params: { item: bombRef(j), ...(variant ? { variant } : {}) } }))];
  const result = build(ROOT, steps, load, { registry: REGISTRY, lists: LISTS });
  const { json } = characterDocument(result, { name: 'X' });
  const strikes = json.stat_block.offense.offensive_actions.filter((a) => a.attack && !['longsword', 'fist'].includes(a.attack.weapon)).map((a) => a.attack);
  return { result, json, strikes, steps, load };
};
const BOMB = (p) => PUB(`equipment/${p}`);
const dmg = (a) => a.damage.map((d) => [d.formula, d.damage_type, ...(d.persistent ? ['persistent'] : []), ...(d.splash ? ['splash'] : [])]);

test('a bomb is a martial thrown weapon: its grade\'s attack bonus and damage, Dex, no Str (splash), range 20 feet, no Thrown printed; named by its grade in gear', () => {
  const FIRE = BOMB('gm_core/alchemists_fire');
  const b = bombed([[FIRE, "Alchemist's Fire (Moderate)"], [FIRE, "Alchemist's Fire (Lesser)"]]);
  assert.deepEqual([b.result.status, b.result.marks], ['done', []], 'two grades at once, no mark');
  assert.deepEqual(b.strikes.map((a) => [a.weapon, a.attack_type, a.bonus.bonuses, dmg(a)]), [
    ["alchemist's fire (moderate)", 'ranged', [7, 2, -3], [['2d8', 'fire'], ['2', 'fire', 'persistent'], ['2', 'fire', 'splash']]],
    ["alchemist's fire (lesser)", 'ranged', [6, 1, -4], [['1d8', 'fire'], ['1', 'fire', 'persistent'], ['1', 'fire', 'splash']]]]);
  const traits = b.strikes[0].traits.map((t) => [t.name, t.value]);
  assert.ok(traits.some(([n, v]) => n === 'Range' && v === 'increment 20 feet') && !traits.some(([n]) => /thrown/i.test(n)));
  const app = b.steps.at(-2).id;
  assert.ok(b.result.graph.explain(`strikes.${app}.ranged.attack`).data.traits.includes('thrown'), 'a bonus to thrown weapons reaches it');
  assert.ok(b.json.stat_block.gear.some((g) => g.name === "alchemist's fire (moderate)"));
  // Clumsy reaches it, enfeebled doesn't.
  const d = (c) => deltaOf(b.result, [c])[`strikes.${app}.ranged.attack`];
  assert.deepEqual([d({ name: 'clumsy', value: 2 }), d({ name: 'enfeebled', value: 2 })], [-2, undefined]);
});

test('bomb grades: none named of several is gear with no Strike and a line; an unknown one waits; one with no grades needs no name', () => {
  const FIRE = BOMB('gm_core/alchemists_fire');
  const none = bombed([[FIRE]]);
  assert.deepEqual([none.result.status, none.strikes.length], ['done', 0]);
  assert.ok(none.json.stat_block.gear.some((g) => g.name === "alchemist's fire"));
  assert.match(none.load(bombRef(FIRE)).not_encoded.join(), /^Choose a grade \(Alchemist's Fire \(Lesser\), /);
  const bad = bombed([[FIRE, 'Alchemist\'s Fire (Huge)']]);
  assert.deepEqual(bad.result.steps.find((s) => s.id === bad.steps.at(-1).id), { id: bad.steps.at(-1).id, status: 'waiting', reason: 'Alchemist\'s Fire has no grade "Alchemist\'s Fire (Huge)"' });
  // The grade is part of the ref's key: two grades are two fetches.
  assert.equal(refsOf(ROOT, bombed([[FIRE, "Alchemist's Fire (Lesser)"], [FIRE, "Alchemist's Fire (Moderate)"]]).steps).filter((r) => r.game_id === FIRE['game-id']).length, 2);
  // Blindpepper Bomb prints its own use, "thrown up to 30 feet" and a Reflex save: in gear, no Strike, the sentence quoted.
  const pepper = bombed([[BOMB('pathfinder_157_devil_at_the_dreaming_palace/blindpepper_bomb')]]);
  assert.deepEqual([pepper.result.status, pepper.strikes.length, pepper.json.stat_block.gear.some((g) => g.name === 'blindpepper bomb')], ['done', 0, true]);
  assert.deepEqual(pepper.load(bombRef(BOMB('pathfinder_157_devil_at_the_dreaming_palace/blindpepper_bomb'))).not_encoded,
    ['Blindpepper Bomb: "The bomb can be thrown up to 30 feet, causing it to explode, spraying the aerosolized pepper dust in a 15-foot-radius burst." No attack roll, so no Strike']);
  const glow = bombed([[BOMB('gatewalkers_hardcover/bioluminescence_bomb')]]);
  assert.deepEqual(glow.strikes.map((a) => [a.weapon, a.bonus.bonuses, a.damage]), [['bioluminescence bomb', [6, 1, -4], []]]);
});

test('every bomb is thrown with an attack: Acid Flask with the 1 acid damage of its main text, and weapon specialization on it; Glue Bomb no damage; Bottled Sunlight two main parts; Star Grenade unread, attack only', () => {
  const acid = bombed([[BOMB('gm_core/acid_flask'), 'Acid Flask (Lesser)']]);
  assert.deepEqual(acid.strikes.map(dmg), [[['1', 'acid'], ['1d6', 'acid', 'persistent'], ['1', 'acid', 'splash']]]);
  const flask = mergeOverlay(BOMB('gm_core/acid_flask'), null, { variant: 'Acid Flask (Lesser)' });
  assert.deepEqual(flask.not_encoded ?? [], []);
  // The other two whose main text states damage their grades don't (fc82.109): Blood Bomb and Crystal Shards.
  const texts = (text, grade) => bombMode({ stat_block: { text } }, { name: 'N', text: grade }).mode.damage.map((d) => `${d.formula} ${d.damage_type}${d.persistent ? ' persistent' : ''}${d.splash ? ' splash' : ''}`);
  assert.deepEqual(texts('It deals 1 slashing damage, the listed persistent bleed damage, and the listed slashing splash damage.', 'It deals 1d6 persistent bleed damage and 1 slashing splash damage.'), ['1 slashing', '1d6 bleed persistent', '1 slashing splash']);
  assert.deepEqual(texts('On a hit, the target takes 1 persistent bleed damage from the crystals embedded in its flesh.', 'The item bonus is +1. The bomb deals 2d4 piercing damage and 4 piercing splash damage.'), ['2d4 piercing', '4 piercing splash', '1 bleed persistent']);
  assert.deepEqual(bombMode({ stat_block: { text: 'It deals 1 acid damage, the listed acid splash damage.' } }, { name: 'N', text: 'It deals 1 acid damage, the listed acid splash damage.' }).mode.damage, [], 'one text is read once');
  const glue = bombed([[BOMB('gm_core/glue_bomb'), 'Glue Bomb (Moderate)']]);
  assert.deepEqual(glue.strikes.map((a) => [a.bonus.bonuses, a.damage]), [[[7, 2, -3], []]]);
  const sun = BOMB('book_of_the_dead/bottled_sunlight');
  const lit = bombed([[sun, sun.stat_block.variants[0].name]]);
  assert.deepEqual(lit.strikes.map(dmg), [[['1d4', 'positive'], ['1', 'positive', 'splash'], ['1d4', 'fire']]]);
  const star = BOMB('pathfinder_180_the_smoking_gun/star_grenade');
  const name = star.stat_block.variants[0].name;
  const s = bombed([[star, name]]);
  assert.deepEqual(s.strikes.map((a) => a.damage), [[]]);
  assert.match(mergeOverlay(star, null, { variant: name }).not_encoded[0], /^Star Grenade \(Lesser\): its damage isn't read \("/);
  // "+2 bonus to attack rolls" (Necrotic Bomb) is its item bonus; a bonus worded otherwise is a line, never dropped.
  assert.deepEqual([bombMode({}, { name: 'N', text: 'You gain a +2 bonus to attack rolls. The bomb deals 2d6 void damage.' }).mode.item_bonus,
    bombMode({}, { name: 'N', text: 'You gain a bonus to attack rolls equal to 1.' }).not_encoded.length], [2, 1]);
});

// Backgrounds from print (fc82.38, 521-Architect): the published Guard with no overlay gives the fixture's hand-written
// Guard's numbers and grants the remastered Quick Coercion from the generated feat table.
test('Guard from print: the same character as the hand-written Guard, Quick Coercion granted', () => {
  const json = read('./fixtures/character/published/backgrounds/player_core/guard.json');
  const printed = { ...mergeOverlay(json, null), source: REFS.guard };
  assert.equal(printed.not_encoded, undefined);
  const slots = { boost: 'boost-str-cha', skill: 'lore' };
  const steps = structuredClone(F1.steps).map((s) => {
    const [app, id] = String(s.params?.slot ?? '').split('/');
    return app === F1.steps[3].id && Object.values(slots).includes(id) ? { ...s, params: { ...s.params, slot: `${app}/${Object.keys(slots).find((k) => slots[k] === id)}` } } : s;
  });
  const strip = (doc) => JSON.parse(JSON.stringify(doc.stat_block));
  assert.deepEqual(strip({ stat_block: write(steps, { [REFS.guard.game_id]: printed }).stat_block }), strip({ stat_block: write(F1.steps).stat_block }));
  assert.deepEqual(printed.grants.map((g) => [g.id, g.ref.game_id, g.feat_kind]), [['quick_coercion', REFS.quick_coercion.game_id, 'skill']]);
  // The free boost goes to another attribute than the restricted one.
  const twice = steps.map((s) => (s.params?.slot === `${F1.steps[3].id}/boost-free` ? { ...s, params: { ...s.params, pick: { value: 'str' } } } : s));
  const result = build(ROOT, twice, (ref) => (ref.game_id === REFS.guard.game_id ? printed : recordFor(ref)), { registry: REGISTRY, lists: LISTS });
  assert.deepEqual(result.marks.map((m) => [m.code, m.slot, m.reason]), [['off_list', `${F1.steps[3].id}/boost-free`, 'not in options']]);
});

// Review of #162: a conditional entry isn't given, a count is a count, a note is said, a training sentence that also
// gains something is quoted.
test('backgrounds: conditional skills and feats are quoted not given; a skill count; a feat note; a training sentence with more is quoted', () => {
  const choice = (name, more = {}) => ({ name, ...more });
  const bg = (training, text) => ({ name: 'Odd', type: 'background', edition: 'remastered',
    background: { attribute_boosts: { attributes: [], free: 2, text: 'You gain two free attribute boosts.' }, benefits: { text, training } } });
  const r = mergeOverlay(bg({
    skills: [{ choices: [choice('Scouting Lore')], condition: 'If you have the Underdog persona trait' },
      { count: 2, choices: ['Abyss Lore', 'Axis Lore', 'Hell Lore'].map((n) => choice(n)) }],
    feats: [{ choices: [choice('Titan Swing', { link: { aonid: 5226 } })], condition: 'If you choose troll' },
      { choices: [choice('Quick Coercion', { link: { aonid: 822 } })], note: 'with Intimidation' }],
  }, "You're trained in two Lores. You're trained in Arcana and you gain resistance to fire equal to half your level."), null);
  assert.deepEqual(r.effects.filter((e) => /skills/.test(e.target)), []);
  assert.deepEqual(r.choices.filter((c) => c.id.startsWith('skill')).map((c) => [c.count, c.distinct, c.options]), [[2, true, ['abyss_lore', 'axis_lore', 'hell_lore']]]);
  assert.deepEqual(r.grants.map((g) => g.ref.name), ['Quick Coercion']);
  assert.deepEqual(r.not_encoded, [
    'Odd: Scouting Lore "If you have the Underdog persona trait": not on the sheet',
    'Odd: Titan Swing "If you choose troll": not on the sheet',
    'Odd: Quick Coercion "with Intimidation": not on the sheet',
    `Odd: "You're trained in Arcana and you gain resistance to fire equal to half your level."`]);
});

// Already trained (fc82.38 PR 2, 521-Architect; Player Core p. 92): the class's skills choice gains a pick for each
// skill the class trains that something before it trained. The level 1 fighter: Int 0 + 3 picks.
test('already trained: one more class skill pick per skill the class trains that was trained before', () => {
  const guard = read('./fixtures/character/published/backgrounds/player_core/guard.json');
  const [bgApp, heritageApp, classApp] = [F1.steps[3].id, F1.steps[2].id, F1.steps[4].id];
  const trainedIn = (skill) => { const j = structuredClone(guard); j.background.benefits.training.skills[0].choices[0].name = skill; return { ...mergeOverlay(j, null), source: REFS.guard }; };
  const slot = (s) => s.params?.slot;
  const steps = (edit = (x) => x) => structuredClone(F1.steps).map((s) => {
    const [app, id] = String(slot(s) ?? '').split('/');
    return edit(app === bgApp && id === 'boost-str-cha' ? { ...s, params: { ...s.params, slot: `${bgApp}/boost` } } : app === bgApp && id === 'lore' ? { ...s, params: { ...s.params, slot: `${bgApp}/skill` } } : s);
  });
  const picks = (bg, edit) => {
    const result = build(ROOT, steps(edit), (ref) => (ref.game_id === REFS.guard.game_id ? bg : recordFor(ref)), { registry: REGISTRY, lists: LISTS });
    return [result.graph.resolve(`class.${classApp}.skill_slots`), result.marks.map((m) => m.code)];
  };
  const pickAs = (who, id, value) => (s) => (slot(s) === `${who}/${id}` ? { ...s, params: { ...s.params, pick: { value } } } : s);
  assert.deepEqual(picks(trainedIn('Intimidation')), [3, []], 'Guard: the Fighter trains no Intimidation');
  assert.deepEqual(picks(trainedIn('Athletics')), [4, []], 'the background and the class-skill pick both Athletics');
  assert.deepEqual(picks(trainedIn('Acrobatics'), pickAs(classApp, 'class-skill', 'acrobatics'))[0], 4, 'Acrobatics both ways');
  // Skilled Human's pick counts; background, heritage and class all on one skill still give one.
  assert.deepEqual(picks(trainedIn('Intimidation'), pickAs(heritageApp, 'skill', 'athletics'))[0], 4, 'Skilled Human picks Athletics');
  assert.deepEqual(picks(trainedIn('Athletics'), pickAs(heritageApp, 'skill', 'athletics'))[0], 4, 'one extra, not two');
  // A Lore from the background is no class skill.
  assert.deepEqual(picks(trainedIn('Athletics Lore'))[0], 3);
  // The extra pick, then the background swapped back: over_count.
  const extra = { kind: 'choice', id: '01JG4ZA0000000000000000099', v: 1, params: { slot: `${classApp}/skills`, pick: { value: 'diplomacy' } } };
  const add = (list) => [...list, extra];
  const run = (bg) => build(ROOT, add(steps()), (ref) => (ref.game_id === REFS.guard.game_id ? bg : recordFor(ref)), { registry: REGISTRY, lists: LISTS });
  assert.deepEqual(run(trainedIn('Athletics')).marks, []);
  assert.deepEqual(run(trainedIn('Intimidation')).marks.map((m) => m.code), ['over_count']);
});
