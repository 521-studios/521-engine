// Format 0.1 (labs.md §7, §13 step 3): the schema, and a hand-made fighter at levels 1 and 5 replayed through the DAG.
// The replay is the engine's build() (doc 14 §5, step 4 PR 3), over hand-written records in place of the host's
// loadRecord.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Registry, build } from '../src/index.js';
import { SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { validate, checkKeywords } from './helpers/json-schema.js';
import { RECORDS, MODULES, REFS } from './fixtures/character/pf2e-records.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const SCHEMA = read('../schemas/lab-record-0.1.schema.json');
const EXAMPLES = Object.fromEntries(['fighter-1', 'fighter-5', 'unfinished'].map((n) => [n, read(`../schemas/examples/pf2e-${n}.json`)]));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_');

const byKey = new Map(RECORDS.map((r) => [r.source?.game_id ?? r.id, r]));
const recordFor = (ref) => byKey.get(ref.game_id ?? ref.id);

// The engine's build() (doc 14 §5), with the hand-written records standing in for the host's loadRecord.
const ROOT = byKey.get('pf2e:rules:character');
const byId = new Map(RECORDS.map((r) => [r.id, r]));
const REGISTRY = new Registry();
for (const [id, fn] of Object.entries(MODULES)) REGISTRY.addModule(id, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES) };

function replay(file) {
  const result = build(ROOT, file.steps, recordFor, { registry: REGISTRY, lists: LISTS });
  const apps = new Map(result.applications.map((a) => [a.path, { record: byId.get(a.record), level: a.level }]));
  const picks = result.picks.map((p) => {
    const at = p.slot.lastIndexOf('/');
    return { ...p, choice: apps.get(p.slot.slice(0, at)).record.choices.find((c) => c.id === p.slot.slice(at + 1)) };
  });
  const waiting = file.steps.filter((s) => result.steps.find((r) => r.id === s.id).status === 'waiting');
  return { ...result, dag: result.graph, apps, picks, waiting };
}

// A skill's and a rank's place in the file: the character document (step 4 PR 4) will write them; here they're read.
function listed(file, dag) {
  const json = file.json;
  const out = {};
  json.stat_block.statistics.skills.forEach((s) => (out[`skills.${slug(s.name)}`] = [s.value, dag.resolve(`skills.${slug(s.name)}`)]));
  const walk = (o, prefix) => Object.entries(o).forEach(([k, v]) => (typeof v === 'object' ? walk(v, `${prefix}.${k}`) : (out[`${prefix}.${k}`] = [v, dag.resolve(`${prefix}.${k}`)])));
  walk(json.character.proficiencies, 'rank');
  return out;
}

const sorted = (list) => list.map((x) => JSON.stringify(x)).sort();
// Feat kind by the choice or grant that brought it: the fighter's table names them.
const KIND = [[/^ancestry-feat/, 'ancestry'], [/^(fighter-feat|class-feat)/, 'class'], [/^(skill-feat|quick-coercion)/, 'skill'], [/^(general-feat|shield-block)/, 'general']];
const kindOf = (slot) => KIND.find(([re]) => re.test(slot.split('/').at(-1)))[1];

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
      const { dag, waiting, open, marks, status } = replay({ ...file, steps });
      assert.deepEqual([status, marks], ['done', []]);
      assert.deepEqual(waiting.map((s) => s.params.slot), []);
      assert.deepEqual(dag.applyTo(file.json), file.json);
      for (const [name, [want, got]] of Object.entries(listed(file, dag))) assert.equal(got, want, name);
      assert.deepEqual(open.sort(), file.open.map((o) => o.slot).sort());
    }
  });

  test(`${L}: it lists every trained skill and weapon group, and only those`, () => {
    const { dag } = replay(file);
    const all = dag.resolveAll();
    const trained = (prefix) => Object.keys(all).filter((n) => n.startsWith(prefix) && all[n] > 0).map((n) => n.slice(prefix.length)).sort();
    const { proficiencies } = file.json.character;
    assert.deepEqual(Object.keys(proficiencies.skills).sort(), trained('rank.skills.'));
    assert.deepEqual(Object.keys(proficiencies.weapon_groups).sort(), trained('rank.weapon_groups.'));
    assert.deepEqual(file.json.stat_block.statistics.skills.map((s) => slug(s.name)).sort(), trained('rank.skills.'));
  });

  test(`${L}: its character section is what its steps chose, and every ref is its record's`, () => {
    const { apps, picks } = replay(file);
    const c = file.json.character;
    for (const s of file.steps) {
      const r = s.kind === 'equip' ? s.params.item : s.params.pick;
      if (r.game_id) assert.deepEqual(r, recordFor(r).source);
    }
    const top = (choice) => file.steps.find((s) => s.params.slot === `root/${choice}`)?.params.pick ?? null;
    assert.deepEqual([c.ancestry, c.heritage, c.background, c.class], ['ancestry', 'heritage', 'background', 'class'].map(top));
    const boosts = picks.filter((p) => (p.choice.effects ?? []).some((e) => e.target === 'attributes.{pick}'))
      .map((p) => ({ level: p.level, slot: p.slot, attribute: p.value }));
    assert.deepEqual(sorted(c.attribute_boosts), sorted(boosts));
    assert.equal(c.key_attribute, picks.find((p) => p.choice.id === 'key-attribute')?.value ?? null);
    const feats = [...apps].filter(([, a]) => a.record.type === 'feat').map(([path, a]) => {
      const slot = file.steps.find((s) => s.id === path)?.params.slot ?? path;
      return { level: a.level, kind: kindOf(slot), slot, feat: a.record.source };
    });
    assert.deepEqual(sorted(c.feats), sorted(feats));
    const features = [...apps].filter(([, a]) => a.record.type === 'class_feature').map(([slot, a]) => ({ level: a.level, slot, name: a.record.name }));
    assert.deepEqual(sorted(c.class_features), sorted(features));
    const ac = file.json.stat_block.defense.ac;
    const shield = file.steps.some((s) => s.kind === 'equip' && s.params.item.game_id === REFS.steel_shield.game_id);
    assert.deepEqual(ac.modifiers?.map((m) => m.name), shield ? [`${ac.value + 2} with shield raised`] : undefined);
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
