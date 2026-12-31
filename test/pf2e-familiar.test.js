// The familiar (Player Core pp. 212-214, 259; bd_521Studios-jylja): a Wizard with the Familiar feat's record, on the real root.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord, shippedRecords } from '../pf2e/records.js';
import { characterDocument, play } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { validate } from './helpers/json-schema.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
const [WIZARD, WITCH, CLERIC] = ['wizard', 'witch', 'cleric'].map((n) => read(`classes/player_core/${n}`));
const PET_PRINT = read('feats/player_core/pet');
const published = new Map([WIZARD, WITCH, CLERIC, PET_PRINT, read('weapons/player_core/fist')].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH000000000000000${String(n).padStart(4, '0')}`;
const ALL = shippedRecords().filter((r) => r.type === 'familiar_ability' && !r.traits.includes('leshy_familiar')); // those are pf2e-druid.test.js's
const REF = Object.fromEntries(ALL.map((r) => [r.id.split(':').at(-1), r.ref]));
const CLASS = id(2);
const AT = `${CLASS}/familiar/familiar`; // the Witch's
const VALUE = { skilled: 'skill', resistance: 'types', damage_avoidance: 'save', speech: 'language', fast_movement: 'speed', elemental: 'element', spell_battery: 'rank' };

// abilities: names, or [name, ...values of its own choice]. Intelligence is the boosts' (1 each).
function witch({ level = 1, int = 1, abilities = [], more = [], steps = [] } = {}) {
  const picks = [['root/level', { number: level }], ['root/class', WITCH], ...Array.from({ length: int - 1 }, (_, i) => [`root/boosts-${i ? i * 5 : 1}`, { value: 'int' }])];
  abilities.forEach((a) => {
    const [name, ...values] = [a].flat();
    const step = id(picks.length + 1);
    picks.push([`${AT}/abilities`, REF[name]], ...values.map((value) => [`${step}/${VALUE[name]}`, { value }]));
  });
  picks.push(...more);
  const r = withPrerequisites(build(ROOT, [...picks.map(([slot, p], i) => ({ kind: 'choice', id: id(i + 1), v: 1, params: { slot, pick: p.sources ? refOf(p) : p } })), ...steps], recordFor, { registry: REGISTRY, lists: LISTS }));
  const doc = () => characterDocument(r, { name: 'X' }).json;
  return Object.assign(r, { n: (x) => r.graph.resolve(x), doc, familiar: () => doc().character.familiar });
}
const needs = (r) => r.marks.filter((m) => m.code === 'prerequisite').map((m) => m.text);
const speeds = (f) => f.speed.movement.map((m) => [m.movement_type, m.value]);
const hp = (f) => f.defense.hitpoints[0];
const traits = (f) => f.traits.map((t) => t.name);
const skills = (f) => Object.fromEntries(f.skills.map((s) => [s.name, s.value]));
const saves = (f) => ['fort', 'ref', 'will'].map((s) => f.defense.saves[s].value);
const give = (n, effects) => ({ kind: 'give', id: id(n), v: 1, params: { record: { json: { name: 'Gift', effects } } } });

test("Player Core's 41 abilities and other books' 23, each with its AoN id, page and printed text", () => {
  const all = ALL.map((r) => ownRecord(r.ref));
  const records = all.filter((r) => r.source.book === 'Player Core');
  assert.deepEqual([records.length, all.length, new Set(all.map((r) => r.aonid)).size, new Set(all.map((r) => r.id)).size], [41, 64, 64, 64]);
  assert.deepEqual(records.map((r) => r.aonid).sort((a, b) => a - b), Array.from({ length: 41 }, (_, i) => 108 + i));
  assert.deepEqual([records.filter((r) => r.kind === 'master').length, records.filter((r) => r.source.page === 259).length], [10, 10]);
  assert.ok(all.every((r) => r.text.length > 20 && ['familiar', 'master'].includes(r.kind) && Number.isInteger(r.source.page)));
});

test('a familiar at 1st level: its numbers are its own or yours, and no familiar is no section', () => {
  const r = witch();
  const f = r.familiar();
  assert.deepEqual([f.level, f.size, traits(f), f.senses.perception.value, skills(f), f.other_skills], [1, 'Tiny', ['Animal', 'Minion'], 4, { Acrobatics: 4, Stealth: 4 }, 1]);
  assert.deepEqual([f.defense.ac.value, saves(f)], [r.n('ac'), ['fortitude', 'reflex', 'will'].map((s) => r.n(`saves.${s}`))]);
  assert.deepEqual([hp(f).hp, speeds(f), f.senses.special_senses.map((s) => s.name), f.languages], [5, [['walk', 25]], ['Low-Light Vision'], undefined]);
  assert.deepEqual(validate(schema.$defs.pf2e_familiar, f, schema), []);
  const none = build(ROOT, [{ kind: 'choice', id: id(1), v: 1, params: { slot: 'root/class', pick: refOf(WIZARD) } }], recordFor, { registry: REGISTRY, lists: LISTS });
  assert.ok(!('familiar' in characterDocument(none, { name: 'X' }).json.character));
});

test('your spellcasting attribute instead of 3 only when it is higher', () => {
  assert.deepEqual([1, 5].map((int) => { const r = witch({ level: 20, int }); return r.familiar().senses.perception.value - Math.max(3, r.n('attributes.int')); }), [20, 20]);
  const r = witch({ level: 20, int: 5 });
  assert.ok(r.n('attributes.int') > 3);
  const low = witch({ abilities: [['skilled', 'arcana']] });
  assert.equal(skills(low.familiar()).Arcana, 1 + low.n('attributes.int'), 'Skilled has no floor of 3');
});

test("AC and saves leave out your circumstance and status bonuses and penalties, and keep an item bonus", () => {
  const plain = witch();
  const line = (bonus_type, value) => ['ac', 'saves.will'].map((target) => ({ target, value, bonus_type }));
  const r = witch({ steps: [give(50, [...line('status', 2), ...line('circumstance', 1), ...line('item', 1), ...line('status', -3)])] });
  assert.deepEqual([r.n('ac') - plain.n('ac'), r.familiar().defense.ac.value - plain.n('ac'), saves(r.familiar())[2] - saves(plain.familiar())[2]], [1, 1, 1]);
  const { drawn } = play(plain, { conditions: [{ name: 'frightened', value: 2 }, { name: 'off-guard' }] });
  assert.equal(drawn.character.familiar.defense.ac.value, plain.n('ac'));
  assert.ok(drawn.stat_block.defense.ac.value < plain.n('ac'));
});

test('abilities a day: 2, and the Witch 1 more at 1st, 6th, 12th and 18th; one too many is marked', () => {
  assert.deepEqual([1, 5, 6, 12, 18].map((level) => witch({ level }).familiar().abilities_per_day), [3, 3, 4, 5, 6]);
  assert.ok(witch().daily.includes(`${AT}/abilities`));
  const four = witch({ abilities: ['tough', 'flier', 'climber', 'scent'] });
  assert.ok(four.marks.some((m) => m.code === 'over_pool' && m.slot === `${AT}/abilities`), JSON.stringify(four.marks));
  assert.deepEqual(witch({ abilities: ['tough', 'flier', 'climber'] }).marks, []);
});

test('what each ability changes', () => {
  const f = (level, ...abilities) => { const r = witch({ level, abilities }); assert.deepEqual(validate(schema.$defs.pf2e_familiar, r.familiar(), schema), []); return r.familiar(); };
  assert.equal(hp(f(4, 'tough')).hp, 28);
  assert.deepEqual(speeds(f(1, 'flier', 'climber', 'burrower')), [['walk', 25], ['climb', 25], ['fly', 25], ['burrow', 5]]);
  assert.deepEqual(speeds(f(1, 'flier', ['fast_movement', 'fly'])), [['walk', 25], ['fly', 40]]);
  assert.deepEqual(speeds(f(1, 'amphibious')), [['walk', 25], ['swim', 25]]);
  assert.deepEqual(f(1, 'darkvision', 'echolocation', 'scent').senses.special_senses.map((s) => [s.name, s.modifiers?.[0].name, s.range?.range]), [['Darkvision', undefined, undefined], ['Echolocation', 'precise', 20], ['Scent', 'imprecise', 30]]);
  const elemental = f(1, ['resistance', 'cold', 'fire'], ['elemental', 'fire']);
  assert.deepEqual([traits(elemental), hp(elemental).immunities.map((x) => x.name), hp(elemental).resistances.map((x) => [x.name, x.value])], [['Elemental', 'Fire', 'Minion'], ['bleed', 'fire', 'paralyzed', 'poison', 'sleep'], [['cold', 1], ['fire', 1]]]);
  assert.deepEqual(hp(f(9, ['resistance', 'cold', 'fire'])).resistances.map((x) => x.value), [4, 4]);
  assert.deepEqual(hp(f(9, ['resistance', 'cold', 'fire'], 'major_resistance')).resistances.map((x) => x.value), [9, 9]);
  assert.deepEqual(f(1, ['speech', COMMON_LANGUAGES[1]]).languages.languages.length, 1);
  const [dodge] = f(1, ['damage_avoidance', 'reflex']).abilities.filter((a) => a.kind === 'familiar');
  assert.deepEqual([dodge.name, dodge.aonid, dodge.picks.save.map((p) => p.id)], ['Damage Avoidance', 110, ['reflex']]);
});

test('Cantrip Connection, Spell Battery and Accompanist are on your own sheet', () => {
  const [before, after] = [[], ['cantrip_connection', ['spell_battery', 'rank_1'], 'accompanist']].map((abilities) => witch({ level: 7, abilities }));
  const casting = (r) => { const c = r.doc().character.spellcasting[0]; return [c.cantrips, c.slots[1], c.slots[2]]; };
  const [a, b] = [casting(before), casting(after)];
  assert.deepEqual(b, [a[0] + 1, a[1] + 1, a[2]]);
  assert.deepEqual(after.marks, []);
  const near = { situation: 'with your familiar nearby to accompany you' };
  assert.equal(after.graph.view([near]).resolve('skills.performance') - after.n('skills.performance'), 1);
  // At 7th the highest rank is 4th, so only a 1st-rank slot.
  assert.ok(witch({ level: 7, abilities: [['spell_battery', 'rank_2']] }).marks.some((m) => m.code === 'off_list'));
});

test('what an ability needs is a rule mark when it is lacking, and nothing is refused', () => {
  const at = (level, ...abilities) => needs(witch({ level, abilities }));
  assert.deepEqual(at(1, 'construct'), ['tough']);
  assert.deepEqual(at(1, 'construct', 'tough'), []);
  assert.deepEqual(at(1, 'kinspeech'), ['6th level; speech']);
  const elven = { steps: [give(50, [{ target: 'languages', op: 'add', entry: { id: 'elven', name: 'Elven' } }])] };
  const talks = (...more) => needs(witch({ level: 6, abilities: ['kinspeech', ...more], ...elven }));
  assert.deepEqual([talks(['speech', 'elven']), talks('speech'), talks(['speech', 'draconic'])], [[], [], ['a language you know']]);
  assert.deepEqual(talks(['speech', 'elven'], 'dragon'), ['an animal']);
  assert.deepEqual(at(1, 'plant_form'), ['the plant trait']);
  assert.deepEqual(at(1, 'plant_form', 'plant'), []);
  assert.deepEqual(at(1, 'plant', 'fungus').length, 2, 'one creature trait at most');
  assert.deepEqual(at(6, 'spell_battery', 'spellcasting'), ['4th-rank spell slots', '6th-rank spell slots']);
  assert.deepEqual(at(11, 'spell_battery', 'spellcasting'), []);
  assert.deepEqual(at(1, 'masters_form', 'toolbearer'), ['manual dexterity; speech', 'manual dexterity']);
  assert.deepEqual(at(7, ['resistance', 'cold', 'fire'], 'major_resistance'), ['8th level']);
});

test('Skilled can be taken again with another skill, the others once; an aquatic one swims; a name and an animal are yours', () => {
  const codes = (...abilities) => witch({ abilities }).marks.map((m) => m.code);
  assert.deepEqual(codes(['skilled', 'arcana'], ['skilled', 'nature']), []);
  assert.ok(codes(['skilled', 'arcana'], ['skilled', 'arcana']).length > 0);
  assert.ok(codes('tough', 'tough').length > 0);
  const f = witch({ more: [[`${AT}/form`, { value: 'aquatic' }], [`${AT}/name`, { value: 'mo', name: 'Mo' }], [`${AT}/animal`, { value: 'eel', name: 'Eel' }]] }).familiar();
  // A name that isn't text falls back to the value's; Fast Movement can be on either of an amphibious one's Speeds.
  const odd = witch({ more: [[`${AT}/name`, { value: 'mo', name: {} }]] }).familiar();
  assert.equal(odd.name, 'Mo');
  for (const form of ['land', 'aquatic']) for (const fast of [undefined, 'land', 'swim']) {
    const r = witch({ abilities: ['amphibious', ...(fast ? [['fast_movement', fast]] : [])], more: [[`${AT}/form`, { value: form }]] });
    assert.deepEqual([r.marks, speeds(r.familiar())], [[], [['walk', fast ? 40 : 25], ['swim', fast ? 40 : 25]]], `${form} ${fast}`);
  }
  assert.deepEqual([f.name, f.animal, traits(f), speeds(f)], ['Mo', 'Eel', ['Animal', 'Aquatic', 'Minion'], [['swim', 25]]]);
});

test('from a class that casts no spells: level + 3, and Skilled is the level alone', () => {
  const steps = [give(50, []), { kind: 'choice', id: id(51), v: 1, params: { slot: 'root/level', pick: { number: 5 } } }];
  steps[0].params.record.json.grants = [{ id: 'familiar', level: 1, ref: { id: 'pf2e:familiar' } }];
  steps.push({ kind: 'choice', id: id(52), v: 1, params: { slot: `${id(50)}/familiar/abilities`, pick: REF.skilled } }, { kind: 'choice', id: id(53), v: 1, params: { slot: `${id(52)}/skill`, pick: { value: 'arcana' } } });
  const f = characterDocument(build(ROOT, steps, recordFor, { registry: REGISTRY, lists: LISTS }), { name: 'X' }).json.character.familiar;
  assert.deepEqual(skills(f), { Acrobatics: 8, Arcana: 5, Stealth: 8 });
});

// A second source: a gift that gives a familiar too.
const source = (n) => { const g = give(n, []); g.params.record.json.grants = [{ id: 'familiar', level: 1, ref: { id: 'pf2e:familiar' } }]; return g; };
const pickAt = (n, slot, pick) => ({ kind: 'choice', id: id(n), v: 1, params: { slot, pick } });

test('two sources are one familiar: their picks count together', () => {
  const second = ['scent', 'darkvision', 'burrower'].map((k, i) => pickAt(51 + i, `${id(50)}/familiar/abilities`, REF[k]));
  const over = (abilities, picks) => witch({ abilities, steps: [source(50), ...picks] }).marks.filter((m) => m.code === 'over_pool').map((m) => m.step);
  assert.equal(over(['tough', 'flier', 'climber'], second).length, 3);
  assert.deepEqual(over(['tough'], second.slice(0, 2)), []);
});

test("the attribute is the giving class's", () => {
  const boost = (n, t) => give(n, [{ target: `boosts.${t}`, value: 4 }]);
  const cleric = { kind: 'give', id: id(40), v: 1, params: { record: refOf(CLERIC) } };
  const keen = (steps) => witch({ steps }).familiar().senses.perception.value;
  assert.deepEqual([keen([cleric, boost(41, 'wis')]), keen([cleric, boost(41, 'int')])], [4, 1 + witch({ steps: [boost(41, 'int')] }).n('attributes.int')], "a Witch's is Intelligence, with a Cleric's too");
  assert.ok(witch({ steps: [cleric] }).doc().character.spellcasting.length === 2);
  const r = build(ROOT, [pickAt(1, 'root/level', { number: 1 }), pickAt(2, 'root/class', refOf(CLERIC)), source(50), boost(41, 'wis')], recordFor, { registry: REGISTRY, lists: LISTS });
  assert.ok(r.graph.resolve('attributes.wis') > 3);
  assert.equal(characterDocument(r, { name: 'X' }).json.character.familiar.senses.perception.value, 1 + r.graph.resolve('attributes.wis'));
});

test('crossing out what gives the familiar takes it off (fc82.80)', () => {
  for (const app of [`${CLASS}/familiar`, AT]) assert.equal(witch({ abilities: ['tough'], steps: [{ kind: 'cross', id: id(60), v: 1, params: { on: { app } } }] }).familiar(), undefined, app);
});

test('a crossed-out ability changes nothing', () => {
  const r = witch({ abilities: ['tough'], steps: [{ kind: 'cross', id: id(60), v: 1, params: { on: { app: id(3) } } }] });
  assert.deepEqual([hp(r.familiar()).hp, r.familiar().abilities.filter((a) => a.kind !== 'fixed')], [5, []]);
});

test("other books' abilities: what they change and what they need (fc82.60)", () => {
  const f = (level, ...abilities) => { const r = witch({ level, abilities }); assert.deepEqual(validate(schema.$defs.pf2e_familiar, r.familiar(), schema), []); return r.familiar(); };
  assert.deepEqual(f(1, 'tremorsense', 'wavesense').senses.special_senses.slice(1).map((s) => [s.name, s.modifiers[0].name, s.range.range]), [['Tremorsense', 'imprecise', 30], ['Wavesense', 'imprecise', 30]]);
  const resists = (level, ...more) => hp(f(level, ['resistance', 'cold', 'fire'], ...more)).resistances[0].value;
  assert.deepEqual([resists(1), resists(1, 'greater_resistance'), resists(9, 'greater_resistance'), resists(9, 'greater_resistance', 'major_resistance'), resists(20, 'greater_resistance')], [1, 3, 7, 9, 13]);
  const at = (level, ...abilities) => needs(witch({ level, abilities }));
  assert.deepEqual(at(1, 'greater_resistance', 'item_delivery', 'lab_assistant'), ['resistance', 'manual dexterity', 'manual dexterity']);
  assert.deepEqual(at(1, 'item_delivery', 'manual_dexterity'), []);
  const SHADOW = 'a shadow familiar, or to be a shadowcaster';
  assert.deepEqual(at(6, 'darkeater', 'shadow_step', 'poison_reservoir'), [SHADOW, `7th level; ${SHADOW}`, 'a homunculus familiar']);
  const caster = { kind: 'give', id: id(60), v: 1, params: { record: { json: { name: 'Shadowcaster Dedication', type: 'feat', effects: [] } } } };
  assert.deepEqual(needs(witch({ level: 7, abilities: ['darkeater', 'shadow_step'], steps: [caster] })), []);
  assert.deepEqual(at(1, 'versatile_form'), ['the construct trait; trained in Crafting']);
  const crafter = give(61, [{ target: 'rank.skills.crafting', op: 'rank', value: 1 }]);
  assert.deepEqual(needs(witch({ level: 1, abilities: ['tough', 'construct', 'versatile_form'], steps: [crafter] })), []);
});

test("the Pet feat: a pet of its own beside a familiar, with two abilities for good (Player Core p. 259)", () => {
  const F = id(70);
  const feat = { kind: 'give', id: F, v: 1, params: { record: refOf(PET_PRINT), level: 1 } };
  const pick = (n, slot, value) => ({ kind: 'choice', id: id(n), v: 1, params: { slot: `${F}/${slot}`, pick: { value } } });
  const make = (picks, more = {}) => { const r = witch({ level: 4, int: 1, ...more, steps: [feat, ...picks.map(([slot, value], i) => pick(71 + i, slot, value)), ...(more.steps ?? [])] }); return Object.assign(r, { pet: () => r.doc().character.pet }); };
  const r = make([['pet-abilities', 'tough'], ['pet-abilities', 'fast_movement'], ['fast-movement', 'land'], ['pet/name', 'Rex']], { abilities: ['flier'] });
  const pet = r.pet();
  assert.deepEqual(validate(schema.$defs.pf2e_character_section.properties.pet, pet, schema), []);
  assert.deepEqual([r.marks.filter((m) => m.code !== 'given'), r.not_encoded.filter((x) => x.app === F)], [[], []]);
  assert.deepEqual([pet.level, hp(pet).hp, speeds(pet), pet.senses.perception.value, pet.other_skills, 'abilities_per_day' in pet], [4, 28, [['walk', 40]], 7, 4, false]);
  assert.deepEqual(pet.abilities.map((a) => [a.name, a.kind]), [['Fast Movement', 'fixed'], ['Pet', 'fixed'], ['Tough', 'fixed']]);
  assert.ok(pet.abilities.every((a) => !/familiar/i.test(a.text)));
  // The familiar has its own numbers, and neither has the other's.
  assert.deepEqual([hp(r.familiar()).hp, speeds(r.familiar())], [20, [['walk', 25], ['fly', 25]]]);
  assert.deepEqual([make([['pet/form', 'aquatic'], ['pet-abilities', 'amphibious']]).pet().speed.movement.map((m) => [m.movement_type, m.value])], [[['walk', 25], ['swim', 25]]]);
  // Fast Movement's Speed is asked only with it, and one that isn't 25 feet is marked.
  assert.ok(!make([['pet-abilities', 'tough']]).open.some((o) => o.slot === `${F}/fast-movement`));
  assert.ok(make([['pet-abilities', 'fast_movement'], ['fast-movement', 'fly']]).marks.some((m) => m.code === 'off_list'));
  assert.ok(make([['pet-abilities', 'tough'], ['pet-abilities', 'scent'], ['pet-abilities', 'flier']]).marks.some((m) => m.slot === `${F}/pet-abilities`), 'two at most');
  // Your spellcasting attribute is a familiar's only, and the pet goes with its feat.
  const keen = make([], { level: 20, int: 5 });
  assert.deepEqual([keen.pet().senses.perception.value, keen.familiar().senses.perception.value > 23], [23, true]);
  assert.equal(make([], { steps: [{ kind: 'cross', id: id(90), v: 1, params: { on: { app: F } } }] }).pet(), undefined);
});
