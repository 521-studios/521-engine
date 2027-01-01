// The Cleric (Player Core p. 108) and its deity (fc82.54), as pf2e-bard.test.js. Every deity comes from print.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord, printedRules } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { validate } from './helpers/json-schema.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
const CLERIC = read('classes/player_core/cleric');
const [FIST, LONGSWORD, CROSSBOW] = ['fist', 'longsword', 'crossbow'].map((n) => read(`weapons/player_core/${n}`));
const DEITIES = Object.fromEntries(Object.entries({
  sarenrae: 'player_core/sarenrae_the_dawnflower', shelyn: 'player_core/shelyn_the_eternal_rose', urgathoa: 'player_core/urgathoa_the_pallid_princess',
  gozreh: 'player_core/gozreh_the_wind_and_the_waves', abadar: 'player_core/abadar_master_of_the_first_vault', atheism: 'player_core/atheism',
  jezelda: 'divine_mysteries/jezelda_mistress_of_the_hungry_moon', razmir: 'divine_mysteries/razmir_the_living_god', malthus: 'divine_mysteries/malthus_the_five-beaked', legacy: 'core_rulebook/sarenrae_the_dawnflower', expanse: 'gods_of_the_expanse/sky_keepers',
}).map(([k, p]) => [k, read(`deities/${p}`)]));
const GUARD = read('backgrounds/player_core/guard');
const [CLOISTERED, WARPRIEST] = ['cloistered_cleric', 'warpriest'].map((n) => read(`subclasses/player_core/${n}`));
const [SUN, HEALING, DEATH] = ['sun', 'healing', 'death'].map((n) => read(`domains/player_core/${n}`));
const [DOMAIN_INITIATE, DEADLY_SIMPLICITY, SHIELD_BLOCK] = ['domain_initiate', 'deadly_simplicity', 'shield_block'].map((n) => read(`feats/player_core/${n}`));
const FEATS = Object.fromEntries('divine_castigation harming_hands healing_hands premonition_of_avoidance reach_spell cantrip_expansion communal_healing emblazon_armament panic_the_dead rapid_response sap_life versatile_font warpriests_armor channel_smite directed_channel divine_infusion raise_symbol restorative_strike sacred_ground'
  .split(' ').map((n) => [n, read(`feats/player_core/${n}`)]));
const SPELL = Object.fromEntries(['bane', 'breathe_fire', 'ring_of_truth', 'heal', 'shield', 'detect_magic', 'fireball', 'force_barrage'].map((n) => [n, read(`spells/player_core/${n}`)]));
const HIGHER = Object.fromEntries('divine_weapon advanced_domain emblazon_energy restorative_channel sanctify_armament castigating_weapon heroic_recovery replenishment_of_war shield_of_faith'.split(' ').map((n) => [n, read(`feats/player_core/${n}`)]));
for (const n of ['vital_luminance', 'eradicate_undeath']) SPELL[n] = read(`spells/player_core/${n}`);
SPELL.burning_hands = read('spells/core_rulebook/burning_hands');
const published = new Map([CLOISTERED, WARPRIEST, SUN, HEALING, DEATH, DOMAIN_INITIATE, DEADLY_SIMPLICITY, SHIELD_BLOCK, ...Object.values(FEATS), ...Object.values(HIGHER), ...Object.values(SPELL), CLERIC, FIST, LONGSWORD, CROSSBOW, GUARD, ...Object.values(DEITIES)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES,
  weapons: [['longsword', 'Martial'], ['crossbow', 'Simple'], ['scimitar', 'Martial'], ['scythe', 'Martial'], ['trident', 'Martial']].map(([w, category]) => ({ id: w, name: w, category })) };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH000000000000000${String(n).padStart(4, '0')}`;
const CLASS = id(2);
const DEITY = id(3);

function cleric(deity, { level = 1, more = [], gear, lists = LISTS, steps: extra = [] } = {}) {
  const picks = [['root/level', { number: level }], ['root/class', CLERIC], ...(deity ? [[`${CLASS}/deity/deity`, DEITIES[deity]]] : []), ...more];
  const steps = picks.map(([slot, p], i) => ({ kind: 'choice', id: id(i + 1), v: 1, params: { slot, pick: p.sources ? refOf(p) : p } }));
  if (gear) steps.push({ kind: 'equip', id: id(50), v: 1, params: { item: refOf(gear) } });
  const r = build(ROOT, [...steps, ...extra], recordFor, { registry: REGISTRY, lists });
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

test('the class: every named feature is granted, or a doctrine gives it, and its lines a deity gives are gone', () => {
  const granted = overlayFor({ entry_id: CLERIC['entry-id'] }).grants.map((g) => g.feature);
  const names = printedRules(CLERIC).features.map((f) => f.name.toLowerCase());
  assert.ok(granted.every((g) => names.includes(g)));
  for (const g of overlayFor({ entry_id: CLERIC['entry-id'] }).grants) assert.equal(g.level, printedRules(CLERIC).features.find((f) => f.name.toLowerCase() === g.feature).level, g.id);
  const own = lines(cleric('sarenrae', { level: 20 }));
  // Its doctrine's later parts are the doctrine's.
  assert.deepEqual(names.filter((x) => !granted.includes(x)), ['second doctrine', 'third doctrine', 'fourth doctrine', 'fifth doctrine', 'final doctrine']);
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
  const wheres = printedRules(DEITIES.jezelda).effects.filter((e) => e.where && e.target.endsWith('.rank')).map((e) => e.where.weapon);
  assert.deepEqual(wheres, ['claw', 'claws', 'scimitar']);
  assert.deepEqual(printedRules(DEITIES.malthus).effects.filter((e) => e.where && e.target.endsWith('.rank')).map((e) => e.where.weapon), ['crossbow'], 'printed as Light Crossbow');
});
test('odd homemade names are read as names, never as object keys', () => {
  const odd = changed(DEITIES.sarenrae, { favored_weapon: [{ name: 'constructor', aonid: 0 }], divine_skill: [{ name: 'constructor' }] });
  DEITIES.odd = odd;
  assert.deepEqual(printedRules(odd).effects.filter((e) => e.where && e.target.endsWith('.rank')).map((e) => e.where.weapon), ['constructor']);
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

const DOCTRINE = [`${CLASS}/doctrine/doctrine`];
const as = (doctrine, more = []) => ({ more: [[...DOCTRINE, doctrine], ...more] }); // the doctrine is id(4), its picks after it
const PREPARE = (r) => `${CLASS}/cleric-spellcasting/prepare-${r}`;
const spellLists = (r) => (r.doc().stat_block.offense.offensive_actions ?? []).filter((x) => x.spells?.name === 'Divine Prepared Spells').flatMap((x) => x.spells.spell_list)
  .map((l) => [l.cantrips ? 0 : l.level, l.spells.map((s) => `${s.name} x${s.count ?? 1}`)]);

test('prepared spells: the divine list, its deity\'s, one spell in two slots, and nothing else', () => {
  const r = cleric('sarenrae', { level: 5, more: [[PREPARE(1), SPELL.bane], [PREPARE(1), SPELL.bane], [PREPARE(1), SPELL.breathe_fire], [PREPARE(3), SPELL.fireball], [PREPARE('cantrips'), SPELL.shield], [PREPARE('cantrips'), SPELL.detect_magic]] });
  assert.deepEqual(marks(r), []);
  assert.deepEqual(spellLists(r), [[3, ['fireball x1', 'heal x5']], [1, ['bane x2', 'breathe fire x1']], [0, ['detect magic x1', 'shield x1']]].map(([l, n]) => [l, n]));
  // Not divine and not this deity's; a higher rank than the slot; a rank not reached yet.
  assert.deepEqual(marks(cleric('sarenrae', { level: 5, more: [[PREPARE(1), SPELL.force_barrage]] })).map((m) => m.slice(0, 2)), [['off_list', 'rule']]);
  assert.deepEqual(marks(cleric('shelyn', { level: 5, more: [[PREPARE(3), SPELL.fireball]] })).map((m) => m.slice(0, 2)), [['off_list', 'rule']]);
  assert.deepEqual(marks(cleric('sarenrae', { level: 5, more: [[PREPARE(1), SPELL.fireball]] })).map((m) => m.slice(0, 2)), [['off_list', 'rule']]);
  assert.equal(cleric('sarenrae', { level: 1, more: [[PREPARE(2), SPELL.breathe_fire]] }).steps.at(-1).status, 'waiting');
});

test('a granted spell counts by its other edition too: the remaster renamed Burning Hands', () => {
  assert.deepEqual(marks(cleric('sarenrae', { more: [[PREPARE(1), SPELL.burning_hands]] })), []);
  assert.equal(marks(cleric('shelyn', { more: [[PREPARE(1), SPELL.burning_hands]] })).length, 1);
});

test('an uncommon divine spell asks the GM until it is learned', () => {
  const ring = [PREPARE(3), SPELL.ring_of_truth];
  assert.deepEqual(marks(cleric('sarenrae', { level: 5, more: [ring] })).map((m) => m.slice(0, 2)), [['off_list', 'ask']]);
  assert.deepEqual(marks(cleric('sarenrae', { level: 5, more: [ring, [`${CLASS}/cleric-spellcasting/learned`, SPELL.ring_of_truth]] })), []);
});

test('an any filter with no filters in it holds nothing', () => {
  const pick = (any) => {
    const json = { name: 'House rule', choices: [{ id: 'x', level: 1, from: { type: 'spell', any } }] };
    const steps = [{ kind: 'give', id: id(60), v: 1, params: { record: { json } } }, { kind: 'choice', id: id(61), v: 1, params: { slot: `${id(60)}/x`, pick: refOf(SPELL.bane) } }];
    return marks(cleric('sarenrae', { steps })).filter((m) => m[0] === 'off_list').length;
  };
  assert.deepEqual([pick([]), pick([{ traits: ['divine'] }])], [1, 0]);
});

test('divine font: its slots by level, at the highest rank but never 10th, with one spell or a choice of two', () => {
  const font = (d, level, more) => cleric(d, { level, more }).doc().character.spellcasting[0].font;
  assert.deepEqual([1, 4, 5, 15, 19, 20].map((l) => { const f = font('sarenrae', l); return [f.slots, f.rank]; }), [[4, 1], [4, 2], [5, 3], [6, 8], [6, 9], [6, 9]]);
  assert.deepEqual([font('sarenrae', 1).spells, font('urgathoa', 1).spells], [['heal'], ['harm']]);
  const slot = `${CLASS}/divine-font/font`;
  assert.ok(cleric('abadar').open.includes(slot) && !cleric('sarenrae').open.includes(slot));
  assert.equal(font('abadar', 1), undefined);
  assert.deepEqual(font('abadar', 1, [[slot, { value: 'harm' }]]).spells, ['harm']);
  assert.deepEqual(marks(cleric('abadar', { more: [[slot, { value: 'harm' }]] })), []);
  assert.equal(font('atheism', 1), undefined);
  assert.deepEqual(spellLists(cleric('urgathoa')), [[1, ['harm x4']]]);
});

const ranksOf = (r, names) => names.map((n) => r.n(`rank.${n}`));
test('Cloistered Cleric: its parts by level, and a domain of its deity\'s', () => {
  const NAMES = ['saves.fortitude', 'spellcasting.cleric', 'weapons.favored', 'weapons.simple', 'weapons.martial', 'armor.light'];
  const at = (level) => ranksOf(cleric('sarenrae', { level, ...as(CLOISTERED) }), NAMES);
  assert.deepEqual([1, 3, 7, 11, 15, 19].map(at), [[1, 1, 1, 1, 0, 0], [2, 1, 1, 1, 0, 0], [2, 2, 1, 1, 0, 0], [2, 2, 2, 2, 0, 0], [2, 3, 2, 2, 0, 0], [2, 4, 2, 2, 0, 0]]);
  const slot = `${id(4)}/domain-initiate/domain`;
  assert.ok(cleric('sarenrae', as(CLOISTERED)).open.includes(slot));
  const r = cleric('sarenrae', as(CLOISTERED, [[slot, SUN]]));
  assert.deepEqual([marks(r), r.graph.resolve('spells.focus').map((e) => [e.name, e.aonid]), r.n('focus_points')], [[], [['dazzling flash', SUN.domain.domain_spell.aonid]], 1]);
  assert.ok(r.doc().stat_block.offense.offensive_actions.some((x) => x.name === 'Cleric Domain Spells'));
  assert.deepEqual(marks(cleric('sarenrae', as(CLOISTERED, [[slot, DEATH]]))), [['off_list', 'rule', "not one of your deity's domains"]]);
  // Taken again, a different domain each time.
  const again = (x) => cleric('sarenrae', { ...as(CLOISTERED, [[slot, SUN], [`${id(70)}/domain`, x]]), steps: [{ kind: 'give', id: id(70), v: 1, params: { record: refOf(DOMAIN_INITIATE) } }] });
  assert.deepEqual([HEALING, SUN].map((x) => marks(again(x)).map((m) => m[0]).sort()), [['given'], ['given', 'not_distinct', 'repeated']]);
});

test('Warpriest: its parts by level, and Deadly Simplicity only with a simple or unarmed favored weapon', () => {
  const NAMES = ['saves.fortitude', 'spellcasting.cleric', 'weapons.favored', 'weapons.simple', 'weapons.martial', 'armor.medium', 'armor.heavy'];
  const at = (level) => ranksOf(cleric('sarenrae', { level, ...as(WARPRIEST) }), NAMES);
  assert.deepEqual([1, 3, 7, 11, 13, 15, 19].map(at), [[2, 1, 1, 1, 0, 1, 0], [2, 1, 1, 1, 1, 1, 0], [2, 1, 2, 2, 2, 1, 0], [2, 2, 2, 2, 2, 1, 0], [2, 2, 2, 2, 2, 2, 0], [3, 2, 2, 2, 2, 2, 0], [3, 3, 3, 2, 2, 2, 0]]);
  DEITIES.fists = changed(DEITIES.sarenrae, { favored_weapon: [{ name: 'fist', aonid: 356 }] });
  const feats = (d, o) => cleric(d, { ...as(WARPRIEST), ...o }).doc().character.feats.map((f) => f.feat.name);
  assert.deepEqual(['sword', 'malthus', 'fists'].map((d) => feats(d).includes('Deadly Simplicity')), [false, true, true]);
  assert.ok(feats('sword').includes('Shield Block'));
  const die = (d, gear, mode) => cleric(d, { ...as(WARPRIEST), gear }).n(`strikes.${id(50)}.${mode}.damage.0.die`);
  assert.deepEqual([die('malthus', CROSSBOW, 'ranged'), die('sword', LONGSWORD, 'melee'), die('sword', CROSSBOW, 'ranged')], [10, 8, 8]);
  // Critical specialization with the favored weapon only: 7th for a Warpriest, 11th for a Cloistered Cleric.
  const crit = (doctrine, level, gear = LONGSWORD) => cleric('sword', { level, ...as(doctrine), gear }).n(`strikes.${id(50)}.${gear === CROSSBOW ? 'ranged' : 'melee'}.critical_specialization`);
  assert.deepEqual([crit(WARPRIEST, 6), crit(WARPRIEST, 7), crit(WARPRIEST, 7, CROSSBOW), crit(CLOISTERED, 10), crit(CLOISTERED, 11)], [0, 1, 0, 0, 1]);
  // Without the host's list the category isn't known, so it says so.
  const bare = { ...LISTS, weapons: undefined };
  assert.ok(!feats('malthus', { lists: bare }).includes('Deadly Simplicity'));
  assert.ok(lines(cleric('malthus', { ...as(WARPRIEST), lists: bare })).some((l) => /weapons list has no category for crossbow/.test(l)));
  assert.ok(!lines(cleric('malthus', as(WARPRIEST))).some((l) => /has no category/.test(l)));
});

test('the document: the favored weapon\'s rank and names, and page 0 for a source without pages', () => {
  const p = cleric('jezelda', { level: 7, ...as(WARPRIEST) }).doc().character;
  assert.deepEqual(p.proficiencies.favored_weapon, { rank: 2, weapons: ['claw', 'scimitar'] });
  assert.deepEqual(validate(schema.$defs.pf2e_character_section, p, schema), []);
  // The doctrine still raises the rank with the deity crossed out, but no weapon is favored then.
  const crossed = cleric('sword', { level: 7, ...as(WARPRIEST), steps: [{ kind: 'cross', id: id(80), v: 1, params: { on: { app: DEITY } } }] });
  assert.deepEqual([crossed.n('rank.weapons.favored'), crossed.doc().character.proficiencies.favored_weapon], [2, undefined]);
  const web = cleric('expanse', { more: [[...DOCTRINE, WARPRIEST], [PREPARE(1), SPELL.bane]] }).doc().character;
  assert.equal(web.deities[0].deity.page, 0);
  assert.deepEqual(validate(schema.$defs.pf2e_character_section, web, schema), []);
  web.deities[0].deity.page = -1;
  assert.ok(validate(schema.$defs.pf2e_character_section, web, schema).length > 0);
});

const FEAT = id(90);
const gives = (...feats) => feats.map((f, i) => ({ kind: 'give', id: id(90 + i), v: 1, params: { record: refOf(f) } }));

test('every Cleric feat up to 4th level is read, and none of them marks the character but as given', () => {
  assert.equal([...Object.values(FEATS), DEADLY_SIMPLICITY, DOMAIN_INITIATE].length, 21);
  for (const [k, f] of Object.entries(FEATS)) {
    assert.ok(f.feat.level <= 4 && f.feat.traits.some((t) => t.name === 'Cleric'), k);
    const r = cleric('sarenrae', { level: 5, steps: gives(f), gear: LONGSWORD });
    assert.deepEqual([k, marks(r).map((m) => m[0]), lines(r).filter((l) => /aren't read/.test(l))], [k, ['given'], []]);
  }
});

test('feats that change a number: saves, Strikes, armor and cantrips, each in its situation', () => {
  const on = (r, situation, node) => r.graph.view([{ situation }]).resolve(node) - r.n(node);
  const melee = `strikes.${id(50)}.melee`;
  const w = (f, o) => cleric('sarenrae', { steps: gives(FEATS[f]), gear: LONGSWORD, ...o });
  for (const s of ['fortitude', 'reflex', 'will']) {
    assert.equal(on(w('premonition_of_avoidance'), 'against a hazard, with Premonition of Avoidance', `saves.${s}`), 2);
    assert.equal(on(w('raise_symbol'), 'with your religious symbol raised', `saves.${s}`), 2);
    assert.ok(w('raise_symbol').held[`degrees.saves.${s}`].some((e) => e.id === 'raise-symbol'));
  }
  assert.equal(on(w('emblazon_armament'), 'with the weapon you emblazoned', `${melee}.damage.0.flat`), 1);
  assert.equal(on(w('emblazon_armament', { gear: CROSSBOW }), 'with the weapon you emblazoned', `strikes.${id(50)}.ranged.damage.0.flat`), 1);
  assert.equal(on(w('emblazon_armament'), 'with the weapon you emblazoned', 'strikes.root/fist.melee.damage.0.flat'), 0);
  assert.equal(on(w('restorative_strike'), "with Restorative Strike and your deity's favored weapon", `${melee}.attack`), 1);
  assert.equal(w('cantrip_expansion').n('spellcasting.cleric.cantrips'), 7);
  assert.deepEqual([12, 13].map((level) => cleric('sarenrae', { level, ...as(WARPRIEST), steps: gives(FEATS.warpriests_armor) }).n('rank.armor.heavy')), [1, 2]);
});

test('Versatile Font: both spells, and the day\'s picks say how many of each', () => {
  const slot = `${FEAT}/prepare-font`;
  const r = (values) => cleric('sarenrae', { steps: [...gives(FEATS.versatile_font), ...values.map((value, i) => ({ kind: 'choice', id: id(100 + i), v: 1, params: { slot, pick: { value } } }))] });
  assert.ok(r([]).open.includes(slot) && r([]).daily.includes(slot));
  assert.deepEqual([...r([]).doc().character.spellcasting[0].font.spells].sort(), ['harm', 'heal']);
  assert.deepEqual(spellLists(r([])), [], 'nothing is prepared yet');
  const day = r(['heal', 'harm', 'heal', 'heal']);
  assert.deepEqual([marks(day).map((m) => m[0]), day.doc().skipped], [['given'], undefined]);
  assert.deepEqual(spellLists(day).map(([l, n]) => [l, [...n].sort()]), [[1, ['harm x1', 'heal x3']]]);
  // By the book: a deity of both, one picked first, and then the feat. The pick isn't marked for it.
  for (const first of ['heal', 'harm']) {
    const more = [[`${CLASS}/divine-font/font`, { value: first }]];
    const both = cleric('abadar', { more, steps: [...gives(FEATS.versatile_font), ...['heal', 'harm', 'heal', 'harm'].map((value, i) => ({ kind: 'choice', id: id(100 + i), v: 1, params: { slot, pick: { value } } }))] });
    assert.deepEqual([marks(both).map((m) => m[0]), spellLists(both).map(([l, n]) => [l, [...n].sort()])], [['given'], [[1, ['harm x2', 'heal x2']]]]);
  }
  assert.ok(marks(r(['heal', 'harm', 'heal', 'heal', 'harm'])).some((m) => m[0] === 'over_pool'));
});

test('a grant that is hidden is no copy: Deadly Simplicity by hand is repeated only when the doctrine shows its own', () => {
  const by = (d) => marks(cleric(d, { ...as(WARPRIEST), steps: gives(DEADLY_SIMPLICITY) })).map((m) => m[0]).sort();
  assert.deepEqual([by('sword'), by('malthus')], [['given'], ['given', 'repeated']]);
});

test('a homemade rule that breaks the node a hidden grant reads is dropped and marked, and never throws', () => {
  const broken = (effects) => marks(cleric('sarenrae', { steps: [{ kind: 'give', id: id(60), v: 1, params: { record: { json: { name: 'Odd', effects } } } }] })).map((m) => m[0]);
  assert.ok(broken([{ target: 'unarmed.fist', from: 'unarmed.fist' }]).includes('cycle'));
  assert.ok(broken([{ target: 'unarmed.fist', from: 'nowhere.x' }]).includes('bad_reference'));
});

// The Battle Harbinger (Divine Mysteries p. 272, fc82.66), a Cleric's class archetype.
const [HARBINGER, CREED, HARBINGER_FEAT, ENHANCEMENT, ONSLAUGHT, REACTIVE, TOUGHNESS] = ['archetypes/divine_mysteries/battle_harbinger', 'subclasses/divine_mysteries/battle_creed', 'feats/divine_mysteries/battle_harbinger_dedication',
  'feats/divine_mysteries/aura_enhancement', 'feats/divine_mysteries/tandem_onslaught', 'feats/player_core_2/reactive_strike', 'feats/player_core/toughness'].map(read);
for (const p of [HARBINGER, CREED, HARBINGER_FEAT, ENHANCEMENT, ONSLAUGHT, REACTIVE, TOUGHNESS]) published.set(p['entry-id'], p);
const ARCH = id(4);
const DEDICATION = `${ARCH}/dedication`;
const harbinger = (deity, { more = [], ...o } = {}) => cleric(deity, { ...o, more: [[`${CLASS}/class-archetype`, HARBINGER], ...more] });
const font = (r) => r.doc().character.spellcasting[0].font;
const cut = (app) => ({ kind: 'cross', id: id(80), v: 1, params: { on: { app } } });
const day = (slot, ...values) => values.map((value, i) => ({ kind: 'choice', id: id(100 + i), v: 1, params: { slot, pick: { value } } }));

test('a Battle Harbinger: its printed slots at every level, and the battle font at the highest rank', () => {
  // The archetype's own table, as published.
  const table = HARBINGER.archetype.sections.find((s) => s.name === 'Battle Harbinger Spells Per Day').text.split('\n').slice(2).map((l) => l.split('|').slice(1, -1).map((x) => Number(x.trim()) || 0));
  assert.equal(table.length, 20);
  for (const [level, cantrips, ...slots] of table) {
    const c = harbinger('sarenrae', { level }).doc().character.spellcasting[0];
    assert.deepEqual([c.cantrips, c.slots], [cantrips, Object.fromEntries(slots.flatMap((n, i) => (n ? [[i + 1, n]] : [])))], `level ${level}`);
    assert.deepEqual([c.font.slots, c.font.rank, c.font.spells], [level >= 15 ? 6 : level >= 5 ? 5 : 4, Math.max(...Object.keys(c.slots)), ['bane', 'bless']], `level ${level}`);
  }
});

test('the battle creed: each part at its level, and no Resolute Faith or Miraculous Spell', () => {
  const NAMES = ['saves.fortitude', 'saves.will', 'class_dc', 'spellcasting.cleric', 'weapons.favored', 'weapons.martial', 'weapons.simple', 'weapons.unarmed', 'armor.light', 'armor.medium', 'armor.heavy', 'armor.unarmored'];
  const at = (level) => ranksOf(harbinger('sarenrae', { level }), NAMES).join('');
  assert.deepEqual([1, 4, 5, 10, 11, 12, 13, 14, 15, 18, 19].map(at), ['221111111101', '221111111101', '222122221101', '222122221101', '222222221101', '222222221101', '322232222202', '322232222202', '333232222202', '333232222202', '334232223303']);
  const r = harbinger('sarenrae', { level: 20 });
  assert.deepEqual([marks(r), r.held['degrees.saves.will'] ?? [], r.held['degrees.saves.fortitude'].map((e) => e.id), autos(r)['Miraculous Spell'], r.n('spellcasting.cleric.slots.10')], [[], [], ['battle_creed'], undefined, 0]);
  assert.match(autos(r)['Battle Font'], /use your class DC instead of your spell DC/);
  const { character, stat_block } = r.doc();
  assert.deepEqual(validate(schema.$defs.pf2e_character_section, character, schema), []);
  assert.deepEqual([character.subclasses.map((s) => s.subclass.name), character.class_archetype.replaced], [['Battle Creed'], ['Spell slots', 'Divine font', 'Resolute Faith', 'Miraculous Spell']]);
  assert.ok(JSON.stringify(stat_block).includes('Reactive Strike') && !lines(r).some((l) => /aren't read/.test(l)));
  const feats = (level, d = 'sarenrae') => harbinger(d, { level }).doc().character.feats.map((f) => f.feat.name);
  assert.deepEqual([feats(8).includes('Reactive Strike'), feats(9).includes('Reactive Strike'), feats(1), feats(1, 'abadar')], [false, true, [], ['Deadly Simplicity']]);
  const crit = (level) => harbinger('sword', { level, gear: LONGSWORD }).n(`strikes.${id(50)}.melee.critical_specialization`);
  assert.deepEqual([crit(4), crit(5)], [0, 1]);
});

test('the battle font: bane and bless whatever the deity, two more with Aura Enhancement, and a day\'s picks fill it', () => {
  const slot = `${ARCH}/prepare-font`;
  for (const d of ['sarenrae', 'urgathoa', 'abadar', 'atheism']) assert.deepEqual([font(harbinger(d)).spells, harbinger(d).open.includes(`${CLASS}/divine-font/font`)], [['bane', 'bless'], false], d);
  const filled = harbinger('sarenrae', { steps: day(slot, 'bane', 'bless', 'bless', 'bless') });
  assert.deepEqual([marks(filled), spellLists(filled).map(([l, n]) => [l, [...n].sort()]), filled.open.includes(slot), harbinger('sarenrae').daily.includes(slot)], [[], [[1, ['bane x1', 'bless x3']]], false, true]);
  assert.deepEqual(marks(harbinger('sarenrae', { steps: day(slot, 'bane', 'bane', 'bane', 'bane', 'bane') })).map((m) => m[0]), ['over_pool']);
  assert.deepEqual(marks(harbinger('sarenrae', { steps: day(slot, 'benediction') })), [['off_list', 'rule', 'only with Aura Enhancement']]);
  const more = harbinger('sarenrae', { level: 4, steps: [...gives(ENHANCEMENT), ...day(slot, 'benediction', 'malediction')] });
  assert.deepEqual([marks(more).map((m) => m[0]), font(more).spells.length, spellLists(more)[0][1].length], [['given'], 4, 2]);
  assert.ok(!lines(harbinger('sarenrae', { level: 4, steps: gives(ENHANCEMENT, ONSLAUGHT) })).some((l) => /aren't read/.test(l)));
  // On any other Cleric it adds nothing to the font.
  assert.deepEqual(font(cleric('sarenrae', { level: 4, steps: gives(ENHANCEMENT) })).spells, ['heal']);
  // Versatile Font shares the slots, and heal isn't a battle aura.
  const both = harbinger('sarenrae', { steps: [...gives(FEATS.versatile_font), ...day(`${FEAT}/prepare-font`, 'heal')] });
  assert.ok(marks(both).some((m) => m[2] === 'a battle font holds only battle auras'));
  const five = harbinger('sarenrae', { steps: [...gives(FEATS.versatile_font), ...day(slot, 'bane', 'bane', 'bane', 'bane')] });
  assert.ok(!five.open.some((s) => s.endsWith('/prepare-font')));
  // The font someone picked anyway stays, marked.
  assert.deepEqual(marks(harbinger('abadar', { more: [[`${CLASS}/divine-font/font`, { value: 'harm' }]] })), [['off_list', 'rule', 'Battle Harbinger replaces Divine font']]);
});

test('Battle Harbinger Dedication: Acrobatics or Athletics, or another skill with both; Toughness, or another general feat with it', () => {
  const opens = (r) => r.open.filter((s) => s.startsWith(`${DEDICATION}/`)).map((s) => s.slice(DEDICATION.length + 1));
  const two = (o) => harbinger('sarenrae', { level: 2, ...o });
  const hp = (r) => r.n('hp_max');
  assert.deepEqual([marks(two()), opens(two()), opens(harbinger('sarenrae'))], [[], ['skill'], []]);
  assert.equal(two({ more: [[`${DEDICATION}/skill`, { value: 'athletics' }]] }).n('rank.skills.athletics'), 1);
  const skills = (...s) => s.map((value) => [`${CLASS}/skills`, { value }]);
  assert.deepEqual([opens(two({ more: skills('athletics') })), opens(two({ more: skills('athletics', 'acrobatics') }))], [['skill'], ['other-skill']]);
  const other = two({ more: [...skills('athletics', 'acrobatics'), [`${DEDICATION}/other-skill`, { value: 'stealth' }]] });
  assert.deepEqual([other.n('rank.skills.stealth'), marks(other), opens(other)], [1, [], []]);
  // Toughness once, whoever gave it, and the general feat only with one there first.
  const tough = (level, o = {}) => ({ kind: 'give', id: id(90), v: 1, params: { record: refOf(TOUGHNESS), level }, ...o });
  const had = two({ steps: [tough(1)] });
  assert.deepEqual([opens(had), marks(had).map((m) => m[0]), hp(had) - hp(two()), had.doc().character.feats.filter((f) => f.feat.name === 'Toughness').length], [['skill', 'general-feat'], ['given'], 0, 1]);
  const pick = [`${DEDICATION}/general-feat`, SHIELD_BLOCK];
  assert.deepEqual(marks(two({ more: [pick], steps: [tough(1)] })).map((m) => m[0]), ['given']);
  assert.deepEqual(marks(two({ more: [pick] })), [['off_list', 'rule', 'only if you already have Toughness']]);
  // One taken later is the copy; one crossed out isn't there.
  const later = harbinger('sarenrae', { level: 3, steps: [tough(3)] });
  assert.deepEqual([marks(later).map((m) => m[0]).sort(), opens(later)], [['given', 'repeated'], ['skill']]);
  const crossed = two({ steps: [tough(1), cut(id(90))] });
  assert.deepEqual([opens(crossed), hp(crossed), marks(crossed).map((m) => m[0]).sort()], [['skill'], hp(two()), ['crossed_out', 'given']]);
  // Crossed out with the archetype, what was picked on the dedication goes too, and it asks for nothing.
  const gone = two({ more: [[`${DEDICATION}/skill`, { value: 'athletics' }], pick], steps: [tough(1), cut(ARCH)] });
  assert.deepEqual([gone.n('rank.skills.athletics'), opens(gone), gone.applications.find((a) => a.slot === `${DEDICATION}/general-feat`).ended, marks(gone).map((m) => m[0]).sort()], [0, [], true, ['crossed_out', 'given']]);
  // Nor is one that ended with the archetype a copy of the Toughness picked after it.
  const after = harbinger('sarenrae', { level: 3, more: [[`${CLASS}/general-feat-3`, TOUGHNESS]], steps: [cut(ARCH)] });
  assert.deepEqual(marks(after).map((m) => m[0]), ['crossed_out']);
  // Toughness picked in the closed slot doesn't open it.
  assert.deepEqual(marks(two({ more: [[`${DEDICATION}/general-feat`, TOUGHNESS]] })).map((m) => m[0]).sort(), ['off_list', 'repeated']);
});

test('the battle creed is only for Battle Harbingers, another doctrine is marked, and crossed out, the Cleric is as before', () => {
  assert.deepEqual(marks(cleric('sarenrae', as(CREED))), [['off_list', 'ask', 'for Battle Harbingers, ask your GM']]);
  assert.deepEqual(marks(harbinger('sarenrae', { more: [[...DOCTRINE, CREED]] })), []);
  assert.deepEqual(marks(harbinger('sarenrae', { more: [[...DOCTRINE, WARPRIEST]] })), [['off_list', 'rule', 'Battle Harbinger gives Battle Creed']]);
  const NAMES = ['saves.fortitude', 'saves.will', 'class_dc', 'spellcasting.cleric', 'weapons.martial', 'armor.medium'];
  const [plain, off] = [cleric('sarenrae', { level: 20 }), harbinger('sarenrae', { level: 20, steps: [cut(ARCH)] })];
  assert.deepEqual([ranksOf(off, NAMES), off.doc().character.spellcasting, off.n('hp_max')], [ranksOf(plain, NAMES), plain.doc().character.spellcasting, plain.n('hp_max')]);
  assert.ok(off.open.includes(`${CLASS}/doctrine/doctrine`) && off.open.includes(`${CLASS}/cleric-feat-2`));
});

test('a Battle Harbinger has its low ranks for what asks to cast them, with no slots there', () => {
  const battery = overlayFor({ id: 'pf2e:familiar-ability:spell_battery' });
  const lacks = (level, o = harbinger) => withPrerequisites(o('sarenrae', { level, steps: [{ kind: 'give', id: id(90), v: 1, params: { record: { id: battery.id }, level: 1 } }] })).marks.filter((m) => m.code === 'prerequisite').length;
  assert.deepEqual([lacks(6), lacks(7), lacks(20), lacks(6, cleric)], [1, 0, 0, 1]);
});

// Its later feats (fc82.93).
const LATER = Object.fromEntries(['aura_expertise', 'creed_magic', 'empowered_onslaught', 'exigent_aura', 'greater_armament', 'harbingers_armament', 'harbingers_protection', 'live_the_creed', 'tandem_auras'].map((n) => [n, read(`feats/divine_mysteries/${n}`)]));
LATER.wither_away = read('feats/war_of_immortals/wither_away');
const CREED_SPELL = Object.fromEntries(['resist_energy', 'see_the_unseen', 'sure_strike', 'water_breathing', 'haste', 'heroism', 'fly', 'unfettered_movement', 'fear'].map((n) => [n.replaceAll('_', ' '), read(`spells/player_core/${n}`)]));
for (const p of [...Object.values(LATER), ...Object.values(CREED_SPELL)]) published.set(p['entry-id'], p);
const gift = (n, p) => ({ kind: 'give', id: id(n), v: 1, params: { record: refOf(p) } });
const later = (level, names, steps = [], o = {}) => harbinger('sarenrae', { level, gear: LONGSWORD, ...o, steps: [...names.map((k, i) => gift(60 + i, LATER[k])), ...steps] });

test("the Battle Harbinger's later feats are all read, and Harbinger's Protection follows its armor", () => {
  for (const [k, p] of Object.entries(LATER)) assert.ok(!lines(later(20, [k])).some((l) => /aren't read yet/.test(l)), p.name);
  const armor = (level, names = ['harbingers_protection']) => ranksOf(later(level, names), ['armor.heavy', 'armor.medium']).join('');
  assert.deepEqual([6, 12, 13, 18, 19].map((l) => armor(l)), ['11', '11', '22', '22', '33']);
  assert.equal(armor(19, []), '03');
  // Without the creed, only trained.
  assert.equal(cleric('sarenrae', { level: 19, steps: [gift(60, LATER.harbingers_protection)] }).n('rank.armor.heavy'), 1);
});

test('Creed Magic: two slots, of 2nd rank, then 3rd from 10th level and 4th from 14th, for its spells alone', () => {
  const text = LATER.creed_magic.feat.text;
  const slots = (level) => { const r = later(level, ['creed_magic']); return [2, 3, 4].flatMap((n) => (r.open.includes(`${id(60)}/prepare-creed-${n}`) ? [[n, r.n(`feat.${id(60)}.creed_slots.${n}`)]] : [])); };
  assert.deepEqual([8, 9, 10, 13, 14, 20].map(slots), [[[2, 2]], [[2, 2]], [[3, 2]], [[3, 2]], [[4, 2]], [[4, 2]]]);
  const prep = (level, rank, ...names) => later(level, ['creed_magic'], names.map((n, i) => ({ kind: 'choice', id: id(70 + i), v: 1, params: { slot: `${id(60)}/prepare-creed-${rank}`, pick: refOf(CREED_SPELL[n]) } })));
  const off = (level, rank, n) => prep(level, rank, n).marks.some((m) => m.code === 'off_list');
  for (const [name, { spell }] of Object.entries(CREED_SPELL)) {
    assert.equal(text.includes(`*${name}*`), name !== 'fear', name);
    assert.deepEqual([[8, 2], [10, 3], [14, 4]].map(([l, r]) => off(l, r, name)), [2, 3, 4].map((r) => name === 'fear' || (spell.rank > r)), name);
  }
  assert.ok(prep(8, 2, 'sure strike', 'sure strike', 'see the unseen').marks.some((m) => m.code === 'over_count'), 'two slots');
  const shown = (r) => (r.doc().stat_block.offense.offensive_actions ?? []).filter((x) => x.spells?.name === 'Divine Prepared Spells').flatMap((x) => x.spells.spell_list).flatMap((l) => l.spells.map((x) => [l.level, x.name]));
  assert.deepEqual(shown(prep(10, 3, 'haste', 'sure strike')).filter(([, n]) => /haste|sure strike/i.test(n)).sort(), [[3, 'haste'], [3, 'sure strike']]);
});

test("Harbinger's Armament: a rune for the day, its damage a switch, and eight more with Greater Armament", () => {
  const rune = (value, names = ['harbingers_armament', 'greater_armament'], o) => later(16, names, [{ kind: 'choice', id: id(70), v: 1, params: { slot: `${id(60)}/rune`, pick: { value } } }], o);
  const armed = "with the weapon you chose for Harbinger's Armament";
  const damage = (r, ...on) => r.graph.view(on.map((situation) => ({ situation }))).explain(`strikes.${id(50)}.melee.damage`).formula;
  const [plain] = [damage(rune('fearsome'), armed)];
  const more = (value, ...against) => damage(rune(value), armed, ...against.map((a) => `${armed}, against ${a}`)).replace(plain, '').replace(/^ (plus|\+) /, '');
  assert.equal(damage(rune('flaming')), plain, 'only with the switch on');
  assert.deepEqual(['flaming', 'frost', 'shock', 'corrosive', 'thundering', 'vitalizing'].map((v) => more(v)), ['1d6 fire', '1d6 cold', '1d6 electricity', '1d6 acid', '1d6 sonic', '']);
  assert.deepEqual([more('vitalizing', 'undead'), more('brilliant'), more('brilliant', 'fiends'), more('brilliant', 'undead'), more('holy'), more('holy', 'unholy targets'), more('unholy', 'holy targets')],
    ['1d6 vitality', '1d4 fire', '1d4 fire plus 1d4 spirit', '1d4 fire plus 1d4 vitality', '1d4 spirit', '1d4 spirit plus 1d4 spirit', '1d4 spirit plus 1d4 spirit']);
  const vital = rune('vitalizing').graph.view([{ situation: `${armed}, against undead` }]).explain(`strikes.${id(50)}.melee.damage`).components;
  assert.equal(vital.find((c) => c.type === 'vitality').persistent, true);
  for (const { id: value } of recordFor(refOf(LATER.harbingers_armament)).choices[0].options) assert.ok(!rune(value).marks.some((m) => m.kind === 'fault'), value);
  const off = (r) => r.marks.filter((m) => m.code === 'off_list').map((m) => m.reason);
  assert.deepEqual([off(rune('flaming', ['harbingers_armament'])), off(rune('flaming')), off(rune('ghost_touch', ['harbingers_armament']))], [['only with Greater Armament'], [], []]);
  assert.match(autos(rune('ghost_touch'))["Harbinger's Armament"], /the effect of the ghost touch rune/);
  // Crossed out, the rune goes with it, and so do the spells in Creed Magic's slots.
  const gone = later(16, ['harbingers_armament', 'greater_armament'], [{ kind: 'choice', id: id(70), v: 1, params: { slot: `${id(60)}/rune`, pick: { value: 'flaming' } } }, cut(id(60))]);
  assert.deepEqual([damage(gone, armed), autos(gone)["Harbinger's Armament"]], [plain, undefined]);
  const haste = (...steps) => JSON.stringify(later(10, ['creed_magic'], [{ kind: 'choice', id: id(70), v: 1, params: { slot: `${id(60)}/prepare-creed-3`, pick: refOf(CREED_SPELL.haste) } }, ...steps]).doc().stat_block.offense).includes('haste');
  assert.deepEqual([haste(), haste(cut(id(60)))], [true, false]);
  for (const r of [rune('holy'), rune('brilliant')]) assert.deepEqual(validate(schema.$defs.pf2e_character_section, r.doc().character, schema), []);
  // Every rune print names is offered, and no other.
  const named = [LATER.harbingers_armament, LATER.greater_armament].flatMap((p) => [...p.feat.text.matchAll(/\*([a-z ]+)\*/g)].map((m) => m[1])).filter((n) => !/handwraps/.test(n)).map((n) => n.replace(' ', '_'));
  const choices = recordFor(refOf(LATER.harbingers_armament)).choices[0].options.map((o) => o.id);
  assert.deepEqual([...choices].sort(), named.sort());
});

// Levels 6 to 10 (fc82.99), each in its own level's slot; `more` are picks after it, which is id(5).
const higher = (name, { more = [], ...rest } = {}) => cleric('sarenrae', { level: 10, ...rest, ...as(CLOISTERED, [[`${CLASS}/cleric-feat-${HIGHER[name]?.feat.level ?? 10}`, HIGHER[name] ?? HIGHER.restorative_channel], ...more]) });
const gained = (r, node, ...on) => r.graph.view(on).resolve(node) - r.n(node);

test('levels 6 to 10: each is read and in its slot with no mark, and what it says is print\'s', () => {
  const plain = (x) => x.replace(/[*\u2019]/g, (c) => (c === '*' ? '' : "'")).replace(/\s+/g, ' ');
  for (const [k, f] of Object.entries(HIGHER)) {
    const r = higher(k);
    assert.deepEqual([marks(r), lines(r).filter((l) => l.startsWith(f.name)).length], [[], { emblazon_energy: 1, divine_weapon: 1, sanctify_armament: 1, castigating_weapon: 2, heroic_recovery: 1 }[k] ?? 0], k);
    const said = autos(r)[f.name];
    assert.equal(said !== undefined, ['restorative_channel', 'replenishment_of_war'].includes(k), k);
    if (said) assert.ok(plain(f.feat.text).includes(plain(said)), k);
  }
});

test('extra damage: Divine Weapon, Sanctify Armament and Emblazon Energy, on a weapon and never on a fist', () => {
  const dice = (k, gear, situation, value) => {
    const r = higher(k, { gear, more: value ? [[`${id(5)}/weapon`, { value }]] : [] });
    const formula = (view) => view.explain(`strikes.${id(50)}.melee.damage`).formula.match(/\d+d\d+ (?:spirit|fire|cold)/g) ?? [];
    assert.deepEqual([marks(r), formula(r.graph)], [[], []], k);
    return formula(r.graph.view([{ situation }]));
  };
  const ENERGY = "with the weapon you emblazoned with Emblazon Energy, in place of Emblazon Armament's +1";
  for (const [k, situation, value, want] of [['divine_weapon', 'with Divine Weapon', , '1d4 spirit'], ['divine_weapon', 'with Divine Weapon, 1d4 more against the trait opposing yours', , '1d4 spirit'],
    ['sanctify_armament', 'with Sanctify Armament, against the trait opposing yours', , '2d6 spirit'], ['emblazon_energy', ENERGY, 'cold', '1d4 cold'], ['emblazon_energy', ENERGY, 'fire_domain', '1d6 fire']]) {
    assert.deepEqual([dice(k, LONGSWORD, situation, value), dice(k, FIST, situation, value)], [[want], []], situation);
  }
  assert.deepEqual(marks(higher('emblazon_energy')), []);
  const both = higher('divine_weapon', { gear: LONGSWORD }).graph.view([{ situation: 'with Divine Weapon' }, { situation: 'with Divine Weapon, 1d4 more against the trait opposing yours' }]);
  assert.equal(both.explain(`strikes.${id(50)}.melee.damage`).formula.match(/1d4 spirit/g).length, 2, '2d4 against the opposing trait');
});

test('Advanced Domain: the advanced spell of a domain you have, once, and not another domain\'s', () => {
  const domain = [`${id(4)}/domain-initiate/domain`, SUN];
  const pick = (spell) => higher('advanced_domain', { more: [domain, [`${id(5)}/spell`, spell]] });
  const r = pick(SPELL.vital_luminance);
  assert.deepEqual([marks(r), r.graph.resolve('spells.focus').map((e) => [e.name.toLowerCase(), e.aonid, e.block]).sort(), r.n('focus_points')],
    [[], [['dazzling flash', SUN.domain.domain_spell.aonid, 'Cleric Domain Spells'], ['vital luminance', SUN.domain.advanced_domain_spell.aonid, 'Cleric Domain Spells']], 2]);
  assert.deepEqual(marks(pick(SPELL.eradicate_undeath)), [['off_list', 'rule', 'not an advanced spell of a domain you have']]);
});

test('Heroic Recovery on yourself, and Shield of Faith', () => {
  const r = higher('heroic_recovery', { gear: LONGSWORD });
  const on = { situation: 'with Heroic Recovery, cast on yourself' };
  assert.deepEqual(['speed', `strikes.${id(50)}.melee.attack`, `strikes.${id(50)}.melee.damage.0.flat`, 'spellcasting.cleric.attack'].map((n) => gained(r, n, on)), [5, 1, 1, 1]);
  const s = higher('shield_of_faith');
  assert.equal(gained(s, 'ac', { situation: 'after you spend a Focus Point on a domain spell, with Shield of Faith' }), 1);
});
