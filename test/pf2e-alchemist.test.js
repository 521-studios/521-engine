// The Alchemist: its features, research fields, formula book, daily items and versatile vials (Player Core 2 pp. 56-62, fc82.98.5), on the
// real root from copies of the published records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { validate } from './helpers/json-schema.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
const ALCHEMIST = read('classes/player_core_2/alchemist');
const FIELDS = Object.fromEntries(['bomber', 'chirurgeon', 'mutagenist', 'toxicologist'].map((n) => [n, read(`subclasses/player_core_2/${n}`)]));
const [FIRE, ELIXIR, MUTAGEN, ACID, ARSENIC, COATING] = ['gm_core/alchemists_fire', 'player_core_2/elixir_of_life', 'player_core_2/cognitive_mutagen', 'player_core_2/acid_flask', 'gm_core/arsenic', 'treasure_vault_remastered/colorful_coating'].map((p) => read(`equipment/${p}`));
const published = new Map([ALCHEMIST, read('weapons/player_core/fist'), read('feats/player_core/alchemical_crafting'), ...Object.values(FIELDS), FIRE, ELIXIR, MUTAGEN, ACID, ARSENIC, COATING].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p, variant) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page, ...(variant ? { variant } : {}) });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref), { variant: ref.variant }) : ownRecord(ref));
const id = (n) => `01JG4ZH000000000000000${String(n).padStart(4, '0')}`;
const at = (feature) => `${id(2)}/${feature}`;
const [BOOK, LATER, DAY] = ['formulas', 'later-formulas', 'prepared'].map((c) => at(`alchemy/${c}`));

// more: [slot, record or pick], from the fourth step on. book and day: items, or [item, grade].
function alchemist({ level = 1, field = 'bomber', book = [], day = [], more = [], steps = [] } = {}) {
  const items = (slot, xs) => xs.map((x) => [slot, refOf(...[x].flat())]);
  const picks = [['root/level', { number: level }], ['root/class', refOf(ALCHEMIST)], ...(field ? [[at('research-field/field'), refOf(FIELDS[field])]] : []), ...more, ...items(BOOK, book), ...items(DAY, day)];
  const r = withPrerequisites(build(ROOT, [...picks.map(([slot, pick], i) => ({ kind: 'choice', id: id(i + 1), v: 1, params: { slot, pick } })), ...steps], recordFor, { registry: REGISTRY, lists: LISTS }));
  return Object.assign(r, { n: (x, ...on) => r.graph.view(on.map((situation) => ({ situation }))).resolve(x), doc: () => characterDocument(r, { name: 'X' }) });
}
const wrong = (r) => r.marks.filter((m) => !['empty', 'unfilled', 'missing'].includes(m.code)).map((m) => `${m.code}: ${m.reason ?? ''}`);
const alchemy = (r) => r.doc().json.character?.alchemy ?? r.doc().character?.alchemy;
const strikes = (r) => r.doc().json.stat_block.offense.offensive_actions.filter((a) => a.attack && a.attack.weapon !== 'fist').map((a) => `${a.attack.weapon} ${a.attack.bonus.bonuses[0]} ${a.attack.damage.map((d) => `${d.formula} ${d.damage_type}`).join(', ')}`);

test('the class: every named feature at its printed level, and its ranks', () => {
  const own = overlayFor({ entry_id: ALCHEMIST['entry-id'] });
  const SHARED = ['ancestry and background', 'attribute boosts', 'initial proficiencies', 'skill feats', 'alchemist feats', 'general feats', 'skill increases', 'ancestry feats'];
  assert.deepEqual(own.grants.map((g) => `${ownRecord(g.ref).name} ${g.level}`.toLowerCase()).sort(), ALCHEMIST.class.features.filter((f) => !SHARED.includes(f.name.toLowerCase())).map((f) => `${f.name} ${f.level}`.toLowerCase()).sort());
  const ranks = (level) => { const r = alchemist({ level }); return ['saves.fortitude', 'saves.reflex', 'saves.will', 'perception', 'weapons.simple', 'weapon_groups.bomb', 'weapons.unarmed', 'weapons.martial', 'armor.light', 'armor.medium', 'armor.unarmored', 'class_dc'].map((n) => r.n(`rank.${n}`)).join(''); };
  assert.deepEqual([1, 7, 9, 11, 13, 15, 17, 19].map(ranks), ['221111101111', '222122201111', '222222201112', '322222202222'.replace('02222', '01112'), '322222202222', '332233302222', '332233302223', '332233303333']);
  const r = alchemist({ level: 20 });
  assert.deepEqual([wrong(r), r.not_encoded.flatMap((x) => x.rules)], [[], []]);
});

test('an empty book still has a working sheet: the day\'s items, the vials and the vial\'s Strike at its type', () => {
  const r = alchemist();
  assert.deepEqual([wrong(r), alchemy(r)], [[], { formulas: [], items_per_day: 5, vials: { max: 3, regained: 2 } }]);
  assert.deepEqual([1, 4, 12, 18].map((level) => strikes(alchemist({ level }))), [['versatile vial 3 1d6 acid, 1 acid'], ['versatile vial 7 2d6 acid, 2 acid'], ['versatile vial 18 3d6 acid, 3 acid'], ['versatile vial 27 4d6+3 acid, 4 acid']]);
  assert.deepEqual([alchemy(alchemist({ level: 9 })).vials.regained, alchemy(alchemist({ level: 4 })).save_dc, alchemy(alchemist({ level: 5 })).save_dc], [3, undefined, 18]);
});

test('the formula book: a formula is only the entry, one covers every grade, and the slots open by level', () => {
  const r = alchemist({ book: [ARSENIC, FIRE] });
  assert.deepEqual([wrong(r), alchemy(r).formulas.map((f) => [f.name, f.level])], [[], [["Alchemist's Fire", 1], ['Arsenic', 1]]]);
  assert.deepEqual(strikes(r), ['versatile vial 3 1d6 acid, 1 acid'], 'knowing the bomb is not having it');
  assert.deepEqual(r.not_encoded.flatMap((x) => x.rules), []);
  assert.deepEqual(wrong(alchemist({ book: [FIRE, FIRE] })).map((m) => m.split(':')[0]), ['repeated']);
  const mild = { ...FIRE, name: 'Mild', 'entry-id': '00000000-0000-4000-8000-000000000001', stat_block: { ...FIRE.stat_block, level: 0, variants: [] } };
  published.set(mild['entry-id'], mild);
  assert.match(wrong(alchemist({ book: [mild] })).join(), /^off_list: level 0 is outside/);
  assert.deepEqual([2, 5, 20].map((level) => alchemist({ level }).n(`feat.${at('alchemy')}.formulas`)), [2, 8, 38]);
  assert.deepEqual(wrong(alchemist({ more: [[at('research-field/field/x'), refOf(FIRE)]] })), []);
  assert.deepEqual(wrong(alchemist({ more: [[`${id(3)}/formulas`, refOf(ARSENIC)]] })), ['off_list: lacks traits bomb'], "a Bomber's own two are bombs");
  assert.deepEqual(wrong(alchemist({ level: 3, more: [[LATER, refOf(COATING, 'Colorful Coating (Blue)')]], day: [[COATING, 'Colorful Coating (Blue)'], [COATING, 'Colorful Coating (Red)']] })), ['off_list: not in your formula book'], 'each color has its own formula');
});

test("the day's items: from the book, at the grade named or the highest you can make, two lesser and one moderate at once", () => {
  const [LESSER, MODERATE] = ["Alchemist's Fire (Lesser)", "Alchemist's Fire (Moderate)"];
  const r = alchemist({ level: 3, book: [FIRE, ELIXIR], day: [[FIRE, LESSER], [FIRE, LESSER], [FIRE, MODERATE], ELIXIR] });
  assert.deepEqual(wrong(r), []);
  assert.deepEqual(alchemy(r).prepared.map((p) => [p.name, p.level, p.count]), [[LESSER, 1, 2], ['Elixir of Life (Minor)', 1, 1], [MODERATE, 3, 1]]);
  assert.deepEqual(strikes(r).filter((s) => s.startsWith('alch')), ["alchemist's fire (lesser) 5 1d8 fire, 1 fire, 1 fire", "alchemist's fire (moderate) 6 2d8 fire, 2 fire, 2 fire"]);
  assert.deepEqual([1, 3, 11].map((level) => alchemy(alchemist({ level, book: [FIRE], day: [FIRE] })).prepared[0].name), [LESSER, MODERATE, "Alchemist's Fire (Greater)"]);
  assert.deepEqual(alchemy(alchemist({ level: 3, book: [FIRE], day: [FIRE] })).prepared[0].ref, refOf(FIRE, MODERATE), 'the grade it took');
  const infused = (x) => x.doc().json.stat_block.offense.offensive_actions.filter((a) => a.attack?.traits.some((t) => t.name === 'Infused')).map((a) => a.attack.weapon);
  assert.deepEqual(infused(r).sort(), ["alchemist's fire (lesser)", "alchemist's fire (moderate)", 'versatile vial'], 'a bought bomb is not infused');
  assert.deepEqual(wrong(alchemist({ day: [FIRE] })), ['off_list: not in your formula book']);
  assert.match(wrong(alchemist({ book: [FIRE], day: [[FIRE, MODERATE]] })).join(), /^off_list: level 3 is outside/);
  assert.deepEqual(wrong(alchemist({ book: [FIRE], day: Array(6).fill(FIRE) })), ['over_count: ']);
  for (const x of [r, alchemist(), alchemist({ level: 5, field: 'mutagenist', book: [MUTAGEN], day: [MUTAGEN] })]) assert.deepEqual(validate(schema.$defs.pf2e_character_section, x.doc().json.character, schema), []);
});

test('the research fields', () => {
  const SPLASH = 'splash damage equal to your Intelligence modifier';
  const bomber = alchemist({ level: 5, book: [FIRE], day: [FIRE] });
  const fire = `strikes.${id(5)}.ranged.damage`;
  assert.deepEqual([bomber.n(`${fire}.2.flat`), bomber.n(`${fire}.2.flat`, SPLASH), bomber.n(`${fire}.1.flat`, SPLASH)], [2, 1, 2], 'instead of the normal amount, minimum 1, and only the splash');
  assert.equal(alchemist({ level: 4, book: [FIRE], day: [FIRE] }).n(`${fire}.2.flat`, SPLASH), 2, 'from 5th level');
  const dull = alchemist({ level: 5, book: [FIRE], day: [FIRE], steps: [{ kind: 'give', id: id(90), v: 1, params: { record: { json: { name: 'Dull', type: 'feat', effects: [{ target: 'attributes.int', value: -1, bonus_type: 'untyped' }] } } } }] });
  assert.deepEqual([dull.n('attributes.int'), dull.n(`${fire}.2.flat`, SPLASH)], [0, 1], 'minimum 1');
  const skill = (r, name) => r.doc().json.stat_block.statistics.skills.find((s) => s.name === name).value;
  const surgeon = alchemist({ field: 'chirurgeon' });
  assert.deepEqual([skill(surgeon, 'Medicine'), skill(alchemist(), 'Medicine')], [4, 0], 'Crafting in place of Medicine');
  assert.equal(alchemy(alchemist({ level: 6, field: 'mutagenist', book: [MUTAGEN] })).mutagen_temp_hp, 4);
  const toxic = alchemist({ level: 5, field: 'toxicologist' });
  assert.deepEqual([strikes(toxic), toxic.n('resistances.poison')], [['versatile vial 8 2d6 poison, 2 poison'], 2]);
  assert.deepEqual(strikes(alchemist({ level: 5, field: 'toxicologist', steps: [{ kind: 'cross', id: id(91), v: 1, params: { on: { app: id(3) } } }] })), ['versatile vial 8 2d6 acid, 2 acid'], 'the field crossed out');
  for (const field of Object.keys(FIELDS)) {
    const r = alchemist({ level: 13, field });
    assert.deepEqual([wrong(r), r.not_encoded.flatMap((x) => x.rules)], [[], []], field);
    assert.equal(r.doc().json.stat_block.defense.automatic_abilities.filter((a) => a.name.endsWith(`(${FIELDS[field].name})`)).length, 5, field);
  }
});
