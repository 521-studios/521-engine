// The Cleric (Player Core p. 108) and its deity (fc82.54), as pf2e-bard.test.js. Every deity comes from print.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord, printedRules } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { validate } from './helpers/json-schema.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
const CLERIC = read('classes/player_core/cleric');
const [FIST, LONGSWORD, CROSSBOW] = ['fist', 'longsword', 'crossbow'].map((n) => read(`weapons/player_core/${n}`));
const DEITIES = Object.fromEntries(Object.entries({
  sarenrae: 'player_core/sarenrae_the_dawnflower', shelyn: 'player_core/shelyn_the_eternal_rose', urgathoa: 'player_core/urgathoa_the_pallid_princess',
  gozreh: 'player_core/gozreh_the_wind_and_the_waves', abadar: 'player_core/abadar_master_of_the_first_vault', atheism: 'player_core/atheism',
  jezelda: 'divine_mysteries/jezelda_mistress_of_the_hungry_moon', razmir: 'divine_mysteries/razmir_the_living_god', malthus: 'divine_mysteries/malthus_the_five-beaked', legacy: 'core_rulebook/sarenrae_the_dawnflower',
}).map(([k, p]) => [k, read(`deities/${p}`)]));
const GUARD = read('backgrounds/player_core/guard');
const published = new Map([CLERIC, FIST, LONGSWORD, CROSSBOW, GUARD, ...Object.values(DEITIES)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH000000000000000${String(n).padStart(4, '0')}`;
const CLASS = id(2);
const DEITY = id(3);

function cleric(deity, { level = 1, more = [], gear, steps: extra = [] } = {}) {
  const picks = [['root/level', { number: level }], ['root/class', CLERIC], ...(deity ? [[`${CLASS}/deity/deity`, DEITIES[deity]]] : []), ...more];
  const steps = picks.map(([slot, p], i) => ({ kind: 'choice', id: id(i + 1), v: 1, params: { slot, pick: p.sources ? refOf(p) : p } }));
  if (gear) steps.push({ kind: 'equip', id: id(50), v: 1, params: { item: refOf(gear) } });
  const r = build(ROOT, [...steps, ...extra], recordFor, { registry: REGISTRY, lists: LISTS });
  return Object.assign(r, { n: (x) => r.graph.resolve(x), doc: () => characterDocument(r, { name: 'X' }).json });
}
let made = 0;
function changed(p, benefits) {
  const copy = JSON.parse(JSON.stringify(p));
  copy['entry-id'] = `00000000-0000-4000-8000-00000000000${made++}`;
  Object.assign(copy.deity.devotee_benefits, benefits);
  published.set(copy['entry-id'], copy);
  return copy;
}
const marks = (r) => r.marks.map((m) => [m.code, m.kind, m.text ?? m.reason]);
const lines = (r) => r.not_encoded.flatMap((x) => x.rules);
const traits = (r) => r.held.traits.map((e) => e.name);
const autos = (r) => Object.fromEntries((r.doc().stat_block.defense.automatic_abilities ?? []).map((a) => [a.name, a.text]));

test('the class: every named feature is granted or named as not read, and its lines a deity gives are gone', () => {
  const granted = overlayFor({ entry_id: CLERIC['entry-id'] }).grants.map((g) => g.feature);
  const names = printedRules(CLERIC).features.map((f) => f.name.toLowerCase());
  assert.ok(granted.every((g) => names.includes(g)));
  for (const g of overlayFor({ entry_id: CLERIC['entry-id'] }).grants) assert.equal(g.level, printedRules(CLERIC).features.find((f) => f.name.toLowerCase() === g.feature).level, g.id);
  const own = lines(cleric('sarenrae', { level: 20 }));
  for (const n of names.filter((x) => !granted.includes(x))) assert.ok(own.some((l) => l.toLowerCase().startsWith(`${n} (level`)), n);
  assert.ok(!own.some((l) => /favored weapon of your deity|choice of deity/.test(l)));
});

test('its numbers from print: saves, perception and unarmored defense by level', () => {
  const at = (level) => { const r = cleric('sarenrae', { level }); return ['perception', 'saves.will', 'saves.reflex', 'saves.fortitude', 'armor.unarmored', 'weapons.simple'].map((n) => r.n(`rank.${n}`)); };
  assert.deepEqual([1, 5, 9, 11, 13].map(at), [[1, 2, 1, 1, 1, 1], [2, 2, 1, 1, 1, 1], [2, 3, 1, 1, 1, 1], [2, 3, 2, 1, 1, 1], [2, 3, 2, 1, 2, 1]]);
});

test('the deity: one record picked on the class, on the document, with no mark', () => {
  const r = cleric('sarenrae');
  assert.deepEqual(marks(r), []);
  assert.deepEqual(r.doc().character.deities, [{ level: 1, slot: `${CLASS}/deity/deity`, deity: refOf(DEITIES.sarenrae) }]);
  assert.ok(r.open.includes(`${CLASS}/skills`));
  assert.ok(cleric(undefined).open.includes(`${CLASS}/deity/deity`));
  assert.equal(autos(r).Anathema, DEITIES.sarenrae.deity.anathema);
  for (const k of Object.keys(DEITIES)) assert.deepEqual(validate(schema.$defs.pf2e_character_section, cleric(k).doc().character, schema), [], k);
  assert.ok(validate(schema.$defs.pf2e_character_section, { ...r.doc().character, deities: [{ nonsense: true }] }, schema).length > 0, 'the check can fail');
});

test('sanctification: must gives the trait, can offers it, none gives nothing', () => {
  assert.deepEqual([traits(cleric('urgathoa')).includes('Unholy'), traits(cleric('gozreh')).includes('Holy'), traits(cleric('sarenrae')).includes('Holy')], [true, false, false]);
  const slot = `${DEITY}/sanctification`;
  const pick = (d, value) => cleric(d, { more: [[slot, { value }]] });
  assert.ok(traits(pick('sarenrae', 'holy')).includes('Holy'));
  assert.match(autos(pick('sarenrae', 'holy')).Sanctification, /atone/);
  assert.equal(autos(cleric('sarenrae')).Sanctification, undefined);
  assert.deepEqual(marks(pick('sarenrae', 'unholy')).map((m) => m[0]), ['off_list']);
  assert.deepEqual(marks(pick('abadar', 'unholy')), []);
  assert.ok(!cleric('sarenrae').open.includes(slot), 'you may take neither');
});

test('the divine skill is a class skill: one you had already gives another pick; two listed are a pick of one', () => {
  const slots = (r) => r.n(`class.${CLASS}.skill_slots`);
  const r = cleric('sarenrae');
  assert.deepEqual([r.n('rank.skills.medicine'), r.n('rank.skills.religion'), slots(r)], [1, 1, 2]);
  // Guard trains Intimidation; a deity of Intimidation then gives a third pick.
  DEITIES.stern = changed(DEITIES.sarenrae, { divine_skill: [{ name: 'Intimidation' }] });
  const guard = (d) => slots(cleric(d, { more: [['root/background', GUARD], [`${id(4)}/skill`, { value: 'intimidation' }]] }));
  assert.deepEqual([guard('sarenrae'), guard('stern')], [2, 3]);
  // The class trains Religion itself, so a deity of Religion gives another pick, and a background that trains it one more.
  DEITIES.pious = changed(DEITIES.sarenrae, { divine_skill: [{ name: 'Religion' }] });
  const acolyte = { kind: 'give', id: id(60), v: 1, params: { record: { json: { name: 'Acolyte', effects: [{ target: 'skills.before_class.religion', op: 'rank', value: 1 }] } } } };
  assert.deepEqual([slots(cleric('pious')), slots(cleric('pious', { steps: [acolyte] })), slots(cleric('sarenrae', { steps: [acolyte] }))], [3, 4, 3]);
  // "Lore, Performance" (the Enlightened Scholar's Path): Performance is offered, never forced, and the Lore is a line.
  DEITIES.scholar = changed(DEITIES.sarenrae, { divine_skill: [{ name: 'Lore' }, { name: 'Performance' }] });
  const scholar = cleric('scholar');
  assert.deepEqual([scholar.n('rank.skills.performance'), scholar.open.includes(`${DEITY}/divine-skill`), lines(scholar).some((l) => /divine skill Lore: ask your GM/.test(l))], [0, true, true]);
  const s = cleric('shelyn', { more: [[`${DEITY}/divine-skill`, { value: 'performance' }]] });
  assert.deepEqual([s.n('rank.skills.performance'), s.n('rank.skills.crafting'), marks(s)], [1, 0, []]);
  assert.ok(cleric('shelyn').open.includes(`${DEITY}/divine-skill`));
});

test('the favored weapon: a Strike with it takes the better rank, by its printed name', () => {
  const rank = (d, gear) => cleric(d, { gear }).n(`strikes.${id(50)}.${gear === CROSSBOW ? 'ranged' : 'melee'}.rank`);
  DEITIES.sword = changed(DEITIES.sarenrae, { favored_weapon: [{ name: 'longsword', aonid: 0 }] });
  assert.deepEqual([rank('sword', LONGSWORD), rank('sarenrae', LONGSWORD)], [1, 0]);
  assert.deepEqual([rank('malthus', CROSSBOW), rank('jezelda', LONGSWORD)], [1, 0], 'the better of two trained ranks, never the sum');
  assert.ok(lines(cleric('jezelda')).some((l) => /two favored weapons \(claw, scimitar\)/.test(l)));
  const wheres = printedRules(DEITIES.jezelda).effects.filter((e) => e.where).map((e) => e.where.weapon);
  assert.deepEqual(wheres, ['claw', 'claws', 'scimitar']);
  assert.deepEqual(printedRules(DEITIES.malthus).effects.filter((e) => e.where).map((e) => e.where.weapon), ['crossbow'], 'printed as Light Crossbow');
});
test('odd homemade names are read as names, never as object keys', () => {
  const odd = changed(DEITIES.sarenrae, { favored_weapon: [{ name: 'constructor', aonid: 0 }], divine_skill: [{ name: 'constructor' }] });
  DEITIES.odd = odd;
  assert.deepEqual(printedRules(odd).effects.filter((e) => e.where).map((e) => e.where.weapon), ['constructor']);
  assert.deepEqual(marks(cleric('odd')), []);
  assert.ok(lines(cleric('odd')).some((l) => /divine skill constructor: ask your GM/.test(l)));
});

test('a deity with nothing for a cleric is marked and stays; what one leaves out or asks for is a line', () => {
  const r = cleric('atheism');
  assert.deepEqual(marks(r), [['off_book', 'rule', 'Atheism prints no granted spells, divine font, domains or favored weapon']]);
  assert.equal(r.doc().character.deities.length, 1);
  assert.ok(lines(cleric('razmir')).some((l) => /Razmiran priest archetype/.test(l)));
  const part = JSON.parse(JSON.stringify(DEITIES.legacy));
  delete part.deity.devotee_benefits.domains;
  assert.deepEqual(printedRules(part).not_encoded.filter((l) => /prints no/.test(l)), [`${part.name}: it prints no domains`]);
  assert.deepEqual(marks(cleric('legacy')), []);
  assert.ok(lines(cleric('legacy')).some((l) => /its divine sanctification: "Generated per Remaster/.test(l)), 'a legacy deity prints none');
});
