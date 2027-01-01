// The Druid (Player Core p. 122; bd_521Studios-fc82.61), as pf2e-witch.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { ORDER_FEATS, mergeOverlay, orderId, overlayFor, ownRecord, printedRules, shippedRecords } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { validate } from './helpers/json-schema.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
const DRUID = read('classes/player_core/druid');
const FEAT = Object.fromEntries('animal_empathy_druid plant_empathy shield_block'.split(' ').map((n) => [n, read(`feats/player_core/${n}`)]));
const ORDERS = Object.fromEntries(Object.entries({
  player_core: 'animal leaf storm untamed', core_rulebook: 'animal leaf storm wild', secrets_of_magic: 'flame stone wave', pathfinder_202_severed_at_the_root: 'cultivation spore',
}).flatMap(([book, names]) => names.split(' ').map((n) => [`${book}/${n}`, read(`subclasses/${book}/${n}`)])));
const [LEAF, ANIMAL, UNTAMED, WILD, SPORE, CULTIVATION] = ['player_core/leaf', 'player_core/animal', 'player_core/untamed', 'core_rulebook/wild', 'pathfinder_202_severed_at_the_root/spore', 'pathfinder_202_severed_at_the_root/cultivation'].map((k) => ORDERS[k]);
const FIRST = ['player_core/animal_companion', 'player_core/leshy_familiar', 'player_core/storm_born', 'player_core/untamed_form', 'core_rulebook/animal_companion', 'core_rulebook/leshy_familiar', 'core_rulebook/storm_born', 'core_rulebook/wild_shape',
  'secrets_of_magic/fire_lung', 'secrets_of_magic/shore_step', 'secrets_of_magic/steadying_stone'].map((p) => read(`feats/${p}`));
const MORE = Object.fromEntries(Object.entries({
  player_core: 'anthropomorphic_shape call_of_the_wild elemental_summons enhanced_familiar forest_passage form_control leshy_familiar_secrets mature_animal_companion_druid order_explorer order_magic poison_resistance reach_spell snowdrift_spell verdant_weapon widen_spell',
  howl_of_the_wild: 'brutal_crush creature_comforts rip_and_tear', secrets_of_magic: 'fire_resistance natural_swimmer sheltering_cave', dark_archive: 'cryptic_spell', absalom_city_of_lost_omens: 'irezoko_tattoo',
}).flatMap(([book, names]) => names.split(' ').map((n) => [n, read(`feats/${book}/${n}`)])));
// The older versions of the feats above (fc82.63).
const OLDER = Object.fromEntries(Object.entries({
  core_rulebook: 'call_of_the_wild form_control mature_animal_companion_druid order_explorer order_magic poison_resistance thousand_faces woodland_stride',
  advanced_players_guide: 'elemental_summons enhanced_familiar leshy_familiar_secrets reach_spell verdant_weapon widen_spell',
}).flatMap(([book, names]) => names.split(' ').map((n) => [n, read(`feats/${book}/${n}`)])));
const ROCK_DWARF = read('heritages/player_core/rock_dwarf');
const LATER = Object.fromEntries('grown_of_oak insect_shape ferocious_shape soaring_shape elemental_shape plant_shape deimatic_display fey_caller raise_menhir wind_caller primal_howl pristine_weapon'.split(' ').map((n) => [n, read(`feats/player_core/${n}`)]));
const ILLUSION = Object.fromEntries(['illusory_disguise', 'illusory_scene'].map((n) => [n, read(`spells/player_core/${n}`)]));
const published = new Map([DRUID, ROCK_DWARF, ...Object.values(LATER), ...Object.values(ILLUSION), ...Object.values(OLDER), ...Object.values(MORE), ...Object.values(FEAT), ...Object.values(ORDERS), ...FIRST, read('weapons/player_core/fist')].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH000000000000000${String(n).padStart(4, '0')}`;
const CLASS = id(2);

function druid({ level = 1, more = [], steps = [] } = {}) {
  const picks = [['root/level', { number: level }], ['root/class', DRUID], ...more];
  const r = build(ROOT, [...picks.map(([slot, p], i) => ({ kind: 'choice', id: id(i + 1), v: 1, params: { slot, pick: p.sources ? refOf(p) : p } })), ...steps], recordFor, { registry: REGISTRY, lists: LISTS });
  return Object.assign(r, { n: (x) => r.graph.resolve(x), doc: () => characterDocument(r, { name: 'X' }) });
}
const ORDER = `${CLASS}/druidic-order/order`;
const codes = (r) => r.marks.map((m) => [m.code, m.reason]);
// A made-up spell on the records.
function spell(name, rank, traits) {
  const s = { name, type: 'spell', 'entry-id': `made:${name}`, 'game-id': 'made', sources: [{ name: 'Made', page: 1 }], spell: { rank, traits: traits.map((t) => ({ name: t })) } };
  published.set(s['entry-id'], s);
  return s;
}

test('the class: every named feature is granted at its printed level, and print leaves no line unread', () => {
  const rules = printedRules(DRUID);
  const { grants, encodes } = overlayFor({ entry_id: DRUID['entry-id'] });
  const named = rules.features.map((f) => `${f.name.toLowerCase()} ${f.level}`);
  assert.deepEqual(grants.map((g) => `${g.feature.toLowerCase()} ${g.level}`).sort(), named.sort());
  for (const g of grants.filter((x) => x.ref.id)) assert.ok(DRUID.class.features.some((f) => f.name === ownRecord(g.ref).feature && f.level === g.level), g.id);
  assert.deepEqual(rules.not_encoded, encodes);
  assert.equal(recordFor(refOf(DRUID)).not_encoded, undefined);
  const anathema = DRUID.class.features.find((f) => f.name === 'Anathema');
  const own = ownRecord({ id: 'pf2e:class-feature:druid:anathema' }).effects[0].entry.text;
  for (const s of anathema.sections[0].text.split('.')[0].split(/\s{2,}/)[0].split(', ')) assert.ok(own.includes(s), s);
  assert.ok(own.replaceAll('*', '').includes(anathema.text.replaceAll('*', '').split('. ')[1]));
});

test('ranks at each level that raises one, and the spell attack, DC and slots with them', () => {
  const NODES = ['perception', 'saves.fortitude', 'saves.reflex', 'saves.will', 'weapons.simple', 'weapons.unarmed', 'weapons.martial', 'armor.unarmored', 'armor.light', 'armor.medium', 'armor.heavy', 'spellcasting.druid'];
  const at = Object.fromEntries([1, 3, 5, 7, 11, 13, 15, 19].map((level) => { const r = druid({ level }); return [level, NODES.map((x) => r.n(`rank.${x}`)).join('')]; }));
  assert.deepEqual(at, { 1: '111211011101', 3: '221211011101', 5: '222211011101', 7: '222211011102', 11: '222322011102', 13: '222322022202', 15: '222322022203', 19: '222322022204' });
  assert.deepEqual(druid({ level: 11 }).held['degrees.saves.will'].map((e) => [e.from, e.to]), [['success', 'critical_success']]);
  const [one, last] = [1, 19].map((level) => druid({ level }).doc().json.character.spellcasting[0]);
  assert.deepEqual([one.tradition, one.type, one.attribute, one.attack, one.dc, one.cantrips, one.slots], ['primal', 'prepared', 'wis', 4, 14, 5, { 1: 2 }]);
  assert.deepEqual([last.slots[9], last.slots[10]], [3, 1]);
  assert.equal(druid().n('hp_max') - druid().n('attributes.con'), 8);
});

test('Wildsong is a language, Shield Block a general feat, and Voice of Nature either empathy feat', () => {
  const r = druid();
  assert.deepEqual(r.held.languages.map((e) => e.name), ['Wildsong']);
  const slot = `${CLASS}/voice-of-nature/feat`;
  assert.ok(r.open.includes(slot));
  for (const f of [FEAT.animal_empathy_druid, FEAT.plant_empathy]) {
    const p = druid({ more: [[slot, f]] });
    assert.deepEqual(p.marks, []);
    assert.deepEqual(p.doc().json.character.feats.map((x) => [x.kind, x.feat.name]), [['class', f.name], ['general', 'Shield Block']]);
  }
  assert.deepEqual(codes(druid({ more: [[slot, FEAT.shield_block]] })).map(([c]) => c), ['repeated', 'off_list']);
  const { json } = r.doc();
  assert.deepEqual(validate(schema.$defs.pf2e_character_section, json.character, schema), []);
  assert.deepEqual(json.stat_block.defense.automatic_abilities.map((a) => a.name), ['Anathema']);
});

test('prepared spells are any primal one of the slot\'s rank or lower; an uncommon one is an ask unless learned', () => {
  const S = `${CLASS}/druid-spellcasting`;
  const marks = (slot, s, level = 3) => druid({ level, more: [[`${S}/${slot}`, s]] }).marks.map((m) => [m.code, m.kind]);
  const [bolt, wall, holy, rare, spark] = [spell('Bolt', 1, ['Primal']), spell('Wall', 2, ['Primal']), spell('Holy', 1, ['Divine']), spell('Odd', 1, ['Primal', 'Uncommon']), spell('Spark', 1, ['Primal', 'Cantrip'])];
  assert.deepEqual([marks('prepare-1', bolt), marks('prepare-2', bolt), marks('prepare-2', wall), marks('prepare-cantrips', spark)], [[], [], [], []]);
  for (const [slot, s] of [['prepare-1', wall], ['prepare-1', holy], ['prepare-1', spark], ['prepare-cantrips', bolt]]) assert.deepEqual(marks(slot, s), [['off_list', 'rule']], `${slot} ${s.name}`);
  assert.deepEqual(marks('prepare-1', rare), [['off_list', 'ask']]);
  assert.deepEqual(druid({ more: [[`${S}/learned`, rare], [`${S}/prepare-1`, rare]] }).marks.filter((m) => m.slot === `${S}/prepare-1`), []);
});

// Secrets of Magic's orders link ids no spell has any more.
const MOVED = { 1059: 1308, 1053: 1306, 1056: 1310 };
test('every published order at 1st level: skill, feat, order spell, membership and anathema are print\'s', () => {
  assert.equal(Object.keys(ORDERS).length, 13);
  for (const [k, o] of Object.entries(ORDERS)) {
    const r = withPrerequisites(druid({ more: [[ORDER, o]] }));
    const links = [o.subclass, ...(o.subclass.sections ?? [])].flatMap((x) => x.links ?? []);
    const of = (kind) => links.find((l) => l['game-obj'] === kind);
    // Its own feat's prerequisite is met: a grant isn't checked, so nothing is marked.
    assert.deepEqual(r.marks, [], k);
    const skill = of('Skills').name.toLowerCase();
    assert.deepEqual(['rank.skills', 'skills.class_trains', 'class.druid.trains'].map((n) => r.n(`${n}.${skill}`)), [1, 1, 1], k);
    const focus = r.held['spells.focus'].find((e) => e.aonid === (MOVED[of('Spells').aonid] ?? of('Spells').aonid));
    assert.deepEqual([focus?.name, focus?.block, r.n('focus_points') >= 1], [of('Spells').name.toLowerCase(), 'Druid Order Spells', true], k);
    assert.ok(r.doc().json.character.feats.some((f) => f.feat.name === of('Feats').name && f.kind === 'class'), k);
    const variant = ['Cultivation', 'Spore'].includes(o.name);
    assert.deepEqual(r.held['druid.orders'].map((e) => e.id).sort(), [orderId(o.name), ...(variant ? ['leaf'] : [])].sort(), k);
    const { text } = r.held['abilities.automatic'].find((e) => e.id === `${orderId(o.name)}_order_anathema`);
    assert.ok(o.subclass.sections ? o.subclass.sections.some((x) => x.text === text) : o.subclass.text.endsWith(text) && /^[A-Z].*anathema to your order/.test(text), `${k}: ${text}`);
    const lines = r.not_encoded.flatMap((x) => x.rules).filter((l) => l.startsWith(`${o.name}: `));
    assert.deepEqual(lines, { 'core_rulebook/leaf': 1, 'core_rulebook/storm': 1 }[k] ? lines.slice(0, 1) : [], k);
    assert.equal(lines.length > 0, ['core_rulebook/leaf', 'core_rulebook/storm'].includes(k), k);
    assert.deepEqual(validate(schema.$defs.pf2e_character_section, r.doc().json.character, schema), [], k);
  }
});

test('an order whose spell or feat has no readable link says so, and gives the rest', () => {
  for (const k of ['player_core/storm', 'core_rulebook/storm']) {
    const o = { ...JSON.parse(JSON.stringify(ORDERS[k])), 'entry-id': `made:${k}` };
    for (const x of [o.subclass, ...(o.subclass.sections ?? [])]) for (const l of x.links ?? []) if (l['game-obj'] === 'Spells') l.name = 5; else if (l['game-obj'] === 'Feats') l.aonid = 1;
    published.set(o['entry-id'], o);
    const r = druid({ more: [[ORDER, o]] });
    assert.ok(r.not_encoded.some((x) => x.rules.includes("Storm: its druid feat, order spell can't be read. Not on the sheet")), k);
    assert.equal(r.n('rank.skills.acrobatics'), 1, k);
  }
});

test('the table of order feats is the published records\'', () => {
  assert.deepEqual(Object.keys(ORDER_FEATS).map(Number).sort((a, b) => a - b), FIRST.map((f) => f.aonid).sort((a, b) => a - b));
  for (const f of FIRST) assert.deepEqual(ORDER_FEATS[f.aonid], refOf(f), f.name);
});

test('an order\'s prerequisite: yours, or the one yours is a variant of, as of the feat\'s level', () => {
  const take = (order, name, { level = 4, slot = 'druid-feat-2', steps = [] } = {}) => {
    const f = { ...JSON.parse(JSON.stringify(FIRST[0])), name: `Needs ${name}`, 'entry-id': `made:needs-${name}` };
    Object.assign(f.feat, { prerequisite: `*${name}*`, links: [{ name, 'game-obj': name.includes('instinct') ? 'Instincts' : 'DruidicOrders', aonid: 1, type: 'link' }] });
    published.set(f['entry-id'], f);
    const r = withPrerequisites(druid({ level, more: [[ORDER, order], [`${CLASS}/${slot}`, f]], steps }));
    return [r.marks.filter((m) => m.code === 'prerequisite').length, r.prerequisites.length];
  };
  const [met, lacking] = [[0, 0], [1, 0]];
  assert.deepEqual([take(LEAF, 'leaf order'), take(SPORE, 'leaf order'), take(CULTIVATION, 'leaf order'), take(LEAF, 'spore order'), take(ANIMAL, 'leaf order')], [met, met, met, lacking, lacking]);
  assert.deepEqual([take(WILD, 'untamed order'), take(UNTAMED, 'wild order')], [met, met], 'the remaster renamed it');
  assert.deepEqual(take(ANIMAL, 'animal instinct')[0], 1, "a Barbarian's instinct isn't an order");
  // An order gained at 4th doesn't help a feat of 2nd level.
  const joins = (level) => ({ kind: 'give', id: id(40), v: 1, params: { level, record: { json: { name: 'Joins', effects: [{ target: 'druid.orders', op: 'add', entry: { id: 'leaf' } }] } } } });
  assert.deepEqual([take(ANIMAL, 'leaf order', { steps: [joins(4)] }), take(ANIMAL, 'leaf order', { steps: [joins(2)] }), take(ANIMAL, 'leaf order', { slot: 'druid-feat-4', steps: [joins(4)] })], [lacking, met, met]);
  const none = withPrerequisites(druid({ steps: [joins(1)] }));
  assert.deepEqual([none.marks.map((m) => m.code), none.held['druid.orders'].map((e) => e.id)], [['homemade'], ['leaf']], 'with no order picked yet');
  // "[Druid] *animal order*".
  const companion = (order) => withPrerequisites(druid({ level: 2, more: [[ORDER, order], [`${CLASS}/druid-feat-2`, FIRST[0]]] })).marks.filter((m) => m.code === 'prerequisite').map((m) => m.text);
  assert.deepEqual([companion(ANIMAL), companion(LEAF)], [[], ['[Druid] animal order']]);
});

test('Untamed, and legacy Wild, have two order spells, so 2 Focus Points; the others 1', () => {
  const points = (o) => { const r = druid({ more: [[ORDER, o]] }); return [r.n('focus_points'), r.held['spells.focus'].map((e) => e.name).sort()]; };
  assert.deepEqual([points(UNTAMED), points(WILD), points(LEAF)], [[2, ['untamed form', 'untamed shift']], [2, ['wild morph', 'wild shape']], [1, ['cornucopia']]]);
  for (const [f, name] of [[FIRST[3], 'untamed form'], [FIRST[7], 'wild shape']]) assert.equal(recordFor(refOf(f)).effects[0].entry.aonid, f.feat.links.find((l) => l.name === name && l['game-obj'] === 'Spells').aonid);
});

// PR 2: the feats. id(10 + i) is the i-th of picks.
const [COMPANION, LESHY, STORM_BORN, UNTAMED_FORM, , LEGACY_LESHY] = FIRST;
const SECRETS = Object.fromEntries(shippedRecords().filter((r) => r.traits.includes('leshy_familiar')).map((r) => [r.id.split(':').at(-1), r.ref]));
const ability = (n) => shippedRecords().find((r) => r.id === `pf2e:familiar-ability:${n}`).ref;
const choose = (n, slot, p) => ({ kind: 'choice', id: id(n), v: 1, params: { slot: slot.replace('$', CLASS), pick: p.sources ? refOf(p) : p } });
const take = (order, level, ...picks) => {
  const r = withPrerequisites(druid({ level, more: [[ORDER, order]], steps: picks.map(([slot, p], i) => choose(10 + i, slot, p)) }));
  for (const [i] of picks.entries()) assert.equal(r.steps.find((s) => s.id === id(10 + i)).status, 'applied', JSON.stringify(r.steps[3 + i]));
  assert.deepEqual(validate(schema.$defs.pf2e_character_section, r.doc().json.character, schema), []);
  return r;
};
const all = (r) => r.marks.filter((m) => m.kind !== 'info').map((m) => [m.code, m.text ?? m.reason ?? m.slot]);
const rows = (r) => r.doc().json.character.familiar.abilities.filter((a) => !['Pet', 'Communication'].includes(a.name)).map((a) => [a.name, a.kind]);
const leshyAt = `${id(3)}/feat`; // the order's step gives the feat

test('every druid feat up to 4th level is read, and quotes print', () => {
  const feats = [...Object.values(FEAT), ...FIRST, ...Object.values(MORE), ...Object.values(OLDER)];
  for (const f of feats) {
    const o = overlayFor({ entry_id: f['entry-id'] });
    const print = JSON.stringify([f.feat.text, f.feat.special]).replaceAll('*', '');
    for (const l of o?.not_encoded ?? []) for (const [, q] of l.replaceAll('*', '').matchAll(/"([^"]+)"/g)) assert.ok(print.includes(q.replace(/\.$/, '')), `${f.name}: ${q}`);
    const r = druid({ level: 4, more: [[ORDER, LEAF], [`${CLASS}/druid-feat-4`, f]] });
    assert.ok(!r.not_encoded.some((x) => x.rules.some((l) => /aren't read yet/.test(l))), f.name);
    assert.ok(r.marks.every((m) => ['repeated', 'off_list'].includes(m.code)), `${f.name} ${JSON.stringify(r.marks)}`);
  }
});

test('Leshy Familiar: a familiar with plant or fungus for good, beside the day\'s two', () => {
  const plain = take(LEAF, 1);
  assert.deepEqual([plain.open.includes(`${leshyAt}/body`), plain.daily.includes(`${leshyAt}/body`), rows(plain)], [true, false, []]);
  for (const [order, feat] of [[LEAF, LESHY], [ORDERS['core_rulebook/leaf'], LEGACY_LESHY]]) for (const [n, name] of [['plant', 'Plant'], ['fungus', 'Fungus']]) {
    const r = take(order, 1, [`${leshyAt}/body`, ability(n)], [`${leshyAt}/familiar/abilities`, ability('tough')], [`${leshyAt}/familiar/abilities`, ability('flier')]);
    const f = r.doc().json.character.familiar;
    assert.deepEqual([all(r), rows(r), f.traits.map((t) => t.name), f.abilities_per_day], [[], [['Flier', 'familiar'], [name, 'fixed'], ['Tough', 'familiar']], ['Minion', name].sort(), 2], feat.name);
  }
  assert.deepEqual(all(take(LEAF, 1, [`${leshyAt}/body`, ability('tough')])), [['off_list', 'not Plant or Fungus']]);
  // It's the one ability that changes the creature's trait.
  const text = 'no other ability that changes its creature trait';
  assert.deepEqual(all(take(LEAF, 1, [`${leshyAt}/body`, ability('plant')], [`${leshyAt}/familiar/abilities`, ability('dragon')])), [['prerequisite', text], ['prerequisite', text]]);
  // Plant Form reads the trait, and Enhanced Familiar's prerequisite is met.
  assert.deepEqual(all(take(LEAF, 2, [`${leshyAt}/body`, ability('plant')], [`${leshyAt}/familiar/abilities`, ability('plant_form')], ['$/druid-feat-2', MORE.enhanced_familiar])), []);
});

test('Spore: a plant familiar is marked and stays, whether the feat\'s or the day\'s; Cultivation\'s isn\'t', () => {
  const lacks = [['prerequisite', 'a fungus leshy, for the Spore order']];
  const r = take(SPORE, 1, [`${leshyAt}/body`, ability('plant')]);
  assert.deepEqual([all(r), rows(r)], [lacks, [['Plant', 'fixed']]]);
  assert.deepEqual(all(take(SPORE, 1, [`${leshyAt}/familiar/abilities`, ability('plant')])), lacks);
  assert.deepEqual([all(take(SPORE, 1, [`${leshyAt}/body`, ability('fungus')])), all(take(CULTIVATION, 1, [`${leshyAt}/body`, ability('plant')]))], [[], []]);
});

test('Leshy Familiar Secrets: one of its own three a day, which the day\'s other picks aren\'t offered', () => {
  assert.deepEqual(Object.keys(SECRETS), ['grasping_tendrils', 'purify_air', 'verdant_burst']);
  for (const s of Object.values(SECRETS)) assert.ok(MORE.leshy_familiar_secrets.feat.text.includes(`**${s.name}** ${ownRecord(s).text}`), s.name);
  const F = ['$/druid-feat-4', MORE.leshy_familiar_secrets];
  const own = `${id(10)}/ability`;
  const day = `${leshyAt}/familiar/abilities`;
  assert.ok(take(LEAF, 4, F).daily.includes(own));
  const r = take(LEAF, 4, F, [own, SECRETS.verdant_burst], [day, ability('tough')], [day, ability('flier')]);
  assert.deepEqual([all(r), r.doc().json.character.familiar.abilities_per_day, rows(r)], [[], 3, [['Flier', 'familiar'], ['Tough', 'familiar'], ['Verdant Burst', 'familiar']]]);
  assert.deepEqual(all(take(LEAF, 4, F, [own, ability('tough')])), [['off_list', 'lacks traits leshy_familiar']]);
  assert.deepEqual(all(take(LEAF, 4, F, [day, SECRETS.purify_air])), [['off_list', 'has traits leshy_familiar']]);
  assert.deepEqual(codes(take(LEAF, 4, F, [own, SECRETS.purify_air], [own, SECRETS.grasping_tendrils])).map(([c]) => c), ['over_count']);
  assert.deepEqual(codes(take(LEAF, 4, F, ...['tough', 'flier', 'climber'].map((n) => [day, ability(n)]))).map(([c]) => c), ['over_pool'], 'the third is only from its own');
  // 2nd-rank slots come at 3rd level.
  const low = withPrerequisites(druid({ level: 2, more: [[ORDER, LEAF]], steps: [choose(10, '$/druid-feat-2', MORE.leshy_familiar_secrets), choose(11, own, SECRETS.verdant_burst)] }));
  assert.ok(low.marks.some((m) => m.text === '2nd-rank spell slots'));
});

test('Order Explorer: another order, whose 1st-level feat it gives, and membership for prerequisites from its own level', () => {
  const E = (n) => [`$/druid-feat-${n}`, MORE.order_explorer];
  const pick = (n, order, feat) => [[`${id(n)}/order`, { value: order }], ...(feat ? [[`${id(n)}/feat`, feat]] : [])];
  for (const [order, feat, orders] of [['leaf', LESHY, ['animal', 'leaf']], ['spore', LESHY, ['animal', 'leaf', 'spore']], ['cultivation', LEGACY_LESHY, ['animal', 'cultivation', 'leaf']], ['storm', STORM_BORN, ['animal', 'storm']], ['untamed', UNTAMED_FORM, ['animal', 'untamed']], ['untamed', FIRST[7], ['animal', 'untamed']],
    ['flame', FIRST[8], ['animal', 'flame']], ['wave', FIRST[9], ['animal', 'wave']], ['stone', FIRST[10], ['animal', 'stone']]]) {
    const r = take(ANIMAL, 2, E(2), ...pick(10, order, feat));
    assert.deepEqual([all(r), r.prerequisites, r.held['druid.orders'].map((e) => e.id).sort()], [[], [], orders], order);
    assert.ok(r.held['druid.orders'].every((e) => e.name === e.id[0].toUpperCase() + e.id.slice(1)));
    // None of the order's other benefits.
    assert.ok(!r.held['abilities.automatic'].some((e) => e.id === `${order}_order_anathema`));
  }
  // A second Leshy Familiar is the same familiar, with the same two a day, and Secrets adds one.
  const two = take(CULTIVATION, 4, E(2), ...pick(10, 'leaf', LEGACY_LESHY), ['$/druid-feat-4', MORE.leshy_familiar_secrets]);
  assert.deepEqual([two.applications.filter((a) => a.record.id === 'pf2e:familiar').length, two.n('familiar.abilities'), two.doc().json.character.familiar.abilities_per_day], [2, 2, 3]);
  assert.deepEqual(all(take(LEAF, 2, E(2), ...pick(10, 'animal', COMPANION))), []);
  assert.deepEqual(all(take(LEAF, 2, E(2), ...pick(10, 'leaf'))), [['off_list', 'your own order']]);
  assert.deepEqual(all(take(WILD, 2, E(2), ...pick(10, 'untamed'))), [['off_list', 'your own order']], 'the remaster renamed it');
  // A feat of an order that isn't the one picked, nor yours.
  const wrong = take(ANIMAL, 2, E(2), ...pick(10, 'leaf', STORM_BORN));
  assert.deepEqual([all(wrong), wrong.doc().json.character.feats.some((f) => f.feat.name === 'Storm Born')], [[['prerequisite', 'storm order']], true]);
  assert.deepEqual(codes(take(ANIMAL, 2, E(2), ...pick(10, 'leaf', MORE.reach_spell))).map(([c]) => c), ['off_list']);
  // Twice: a different order each time.
  const twice = (a, b) => codes(take(ANIMAL, 4, E(2), E(4), ...pick(10, a), ...pick(11, b))).map(([c]) => c);
  assert.deepEqual([twice('leaf', 'storm'), twice('leaf', 'leaf')], [[], ['not_distinct']]);
  // Taken at 4th, it doesn't help a feat of 2nd level; at 2nd it helps one of 4th.
  assert.deepEqual(all(take(ANIMAL, 4, E(4), ...pick(10, 'leaf'), ['$/druid-feat-2', LESHY])), [['prerequisite', 'leaf order']]);
  assert.deepEqual(all(take(ANIMAL, 4, E(2), ...pick(10, 'leaf'), ['$/druid-feat-4', MORE.forest_passage])), []);
});

test('Order Magic: the order spell of an order picked with Order Explorer, and a Focus Point with it', () => {
  const SPELLS = {};
  for (const [k, o] of Object.entries(ORDERS)) {
    const l = [o.subclass, ...(o.subclass.sections ?? [])].flatMap((x) => x.links ?? []).find((x) => x['game-obj'] === 'Spells');
    if (!k.startsWith('core_rulebook')) SPELLS[orderId(o.name)] = [l.name.toLowerCase(), l.aonid];
  }
  // Secrets of Magic links the legacy ones; these are the remastered.
  Object.assign(SPELLS, { flame: ['wildfire', 1308], stone: ['crushing ground', 1306], wave: ['rising surf', 1310] });
  assert.equal(Object.keys(SPELLS).length, 9);
  for (const [order, [name, aonid]] of Object.entries(SPELLS)) {
    const own = order === 'animal' ? LEAF : ANIMAL;
    const r = take(own, 4, ['$/druid-feat-2', MORE.order_explorer], [`${id(10)}/order`, { value: order }], ['$/druid-feat-4', MORE.order_magic], [`${id(12)}/order`, { value: order }]);
    assert.deepEqual([all(r), r.n('focus_points')], [[], 2], order);
    assert.ok(r.held['spells.focus'].some((e) => e.name === name && e.aonid === aonid && e.block === 'Druid Order Spells'), order);
  }
  const not = take(ANIMAL, 4, ['$/druid-feat-2', MORE.order_explorer], [`${id(10)}/order`, { value: 'leaf' }], ['$/druid-feat-4', MORE.order_magic], [`${id(12)}/order`, { value: 'storm' }]);
  assert.deepEqual(all(not), [['off_list', 'not an order you selected with Order Explorer']]);
  assert.deepEqual(all(take(ANIMAL, 4, ['$/druid-feat-4', MORE.order_magic], [`${id(10)}/order`, { value: 'animal' }])), [['off_list', 'not an order you selected with Order Explorer'], ['prerequisite', 'Order Explorer']]);
});

test('the older feats: one with its newer version is a repeat, and Order Explorer and Order Magic work across both', () => {
  const NEWER = { thousand_faces: 'anthropomorphic_shape', woodland_stride: 'forest_passage' };
  for (const [n, f] of Object.entries(OLDER)) {
    const both = take(LEAF, 4, ['$/druid-feat-2', MORE[NEWER[n] ?? n]], ['$/druid-feat-4', f]);
    assert.equal(both.marks.some((m) => m.code === 'repeated'), !['order_explorer', 'order_magic'].includes(n), n);
  }
  const E = (n, f) => [`$/druid-feat-${n}`, f.order_explorer];
  const twice = take(ANIMAL, 4, E(2, MORE), E(4, OLDER), [`${id(10)}/order`, { value: 'leaf' }], [`${id(11)}/order`, { value: 'leaf' }]);
  assert.deepEqual(codes(twice).map(([c]) => c), ['not_distinct']);
  // The older orders' spells, as each order's own record links them.
  for (const [k, was, now] of [['flame', 1059, 1308], ['stone', 1053, 1306], ['wave', 1056, 1310]]) {
    const o = ORDERS[`secrets_of_magic/${k}`];
    assert.ok(JSON.stringify(o).includes(`"aonid":${was},`), k);
    assert.ok(druid({ more: [[ORDER, o]] }).held['spells.focus'].some((e) => e.aonid === now), k);
  }
  for (const [k, o] of Object.entries(ORDERS).filter(([x]) => /^(core|secrets)/.test(x))) {
    const l = [o.subclass, ...(o.subclass.sections ?? [])].flatMap((x) => x.links ?? []).find((x) => x['game-obj'] === 'Spells');
    const order = orderId(o.name);
    const r = take(order === 'animal' ? LEAF : ANIMAL, 4, E(2, OLDER), [`${id(10)}/order`, { value: order }], ['$/druid-feat-4', OLDER.order_magic], [`${id(12)}/order`, { value: order }]);
    assert.deepEqual([all(r), r.n('focus_points'), r.held['spells.focus'].some((e) => e.name === l.name.toLowerCase() && e.aonid === (MOVED[l.aonid] ?? l.aonid))], [[], 2, true], k);
  }
});

test('one feat in two versions only if each links the other, and not for two classes\' feats', () => {
  const as = (aonid, other) => mergeOverlay({ type: 'feat', name: 'X', aonid, feat: {}, ...(other ? { alternate_link: { 'game-obj': 'Feats', aonid: other } } : {}) }).same_as;
  assert.deepEqual([as(5, 9), as(9, 5), as(5), as(7, 9) === as(9, 5), as(499, 4709), as(4709, 499)], ['feat:5-9', 'feat:5-9', undefined, false, undefined, undefined]);
});

test('the older Leshy Familiar Secrets has its own words for two of its three abilities; older Poison Resistance is the same number', () => {
  const own = shippedRecords().filter((r) => r.traits.includes('leshy_familiar_older')).map((r) => r.ref);
  assert.deepEqual(own.map((s) => s.name).sort(), ['Grasping Tendrils', 'Purify Air', 'Verdant Burst']);
  for (const s of own) assert.ok(OLDER.leshy_familiar_secrets.feat.text.replaceAll('*', '').includes(`${s.name} ${ownRecord(s).text}`), s.name);
  const F = ['$/druid-feat-4', OLDER.leshy_familiar_secrets];
  const older = own.find((s) => s.name === 'Purify Air');
  const r = take(LEAF, 4, F, [`${id(10)}/ability`, older]);
  assert.deepEqual([all(r), r.doc().json.character.familiar.abilities_per_day, rows(r)], [[], 3, [['Purify Air', 'familiar']]]);
  assert.deepEqual(all(take(LEAF, 4, F, [`${id(10)}/ability`, SECRETS.purify_air])), [['off_list', 'lacks traits leshy_familiar_older']]);
  assert.deepEqual(all(take(LEAF, 4, F, [`${leshyAt}/familiar/abilities`, older])), [['off_list', 'has traits leshy_familiar_older']]);
  assert.equal(take(LEAF, 5, ['$/druid-feat-4', OLDER.poison_resistance]).n('resistances.poison'), 2);
});

test('an unread feat turns an order\'s mark off only if it speaks of a druidic order', () => {
  const at = (text) => {
    const f = { ...JSON.parse(JSON.stringify(MORE.reach_spell)), name: 'Unread', 'entry-id': `00000000-0000-4000-8000-${String(text.length).padStart(12, '0')}` };
    f.feat.text = text;
    published.set(f['entry-id'], f);
    const r = take(ANIMAL, 4, ['$/druid-feat-2', f], ['$/druid-feat-4', MORE.forest_passage]);
    return [all(r), r.prerequisites.flatMap((p) => p.unread)];
  };
  assert.deepEqual(at('You focus in order to cast.'), [[['prerequisite', 'leaf order']], []]);
  assert.deepEqual(at('Choose a druidic order. You become a member of that order.'), [[], ['leaf order']]);
});

test('Poison and Fire Resistance, Natural Swimmer and Steadying Stone change numbers', () => {
  const resist = (f, type, level) => { const r = take(ORDERS['secrets_of_magic/flame'], level, ['$/druid-feat-4', f]); assert.deepEqual(all(r), []); return r.n(`resistances.${type}`); };
  assert.deepEqual([4, 5, 20].map((l) => [resist(MORE.poison_resistance, 'poison', l), resist(MORE.fire_resistance, 'fire', l)]), [[2, 2], [2, 2], [10, 10]]);
  const on = (r, n, s) => r.graph.view([s]).resolve(n) - r.n(n);
  const p = take(ORDERS['secrets_of_magic/flame'], 4, ['$/druid-feat-2', MORE.poison_resistance], ['$/druid-feat-4', MORE.fire_resistance]);
  assert.deepEqual(['fortitude', 'reflex', 'will'].map((s) => [on(p, `saves.${s}`, { against: 'poisons' }), on(p, `saves.${s}`, { against: 'fire effects' })]), [[1, 1], [1, 1], [1, 1]]);
  assert.equal(take(ORDERS['secrets_of_magic/wave'], 4, ['$/druid-feat-4', MORE.natural_swimmer]).n('speed.swim'), 15);
  const stone = (steps) => druid({ more: [[ORDER, ORDERS['secrets_of_magic/stone']]], steps });
  const firm = (r) => [on(r, 'saves.reflex', { situation: 'for your DC against Shove or Trip, on the ground' }), on(r, 'saves.will', { against: 'effects that would knock you prone, on the ground' })];
  const dwarf = { kind: 'give', id: id(40), v: 1, params: { record: refOf(ROCK_DWARF) } };
  assert.deepEqual([firm(stone([])), firm(stone([dwarf]))], [[2, 2], [3, 3]]);
});

// Levels 6 to 10 (fc82.99), each in its own level's slot.
const later = (name, { level = 10, more = [] } = {}) => druid({ level, more: [...(name ? [[`${CLASS}/druid-feat-${LATER[name].feat.level}`, LATER[name]]] : []), ...more] });
const plus = (r, node, ...on) => r.graph.view(on).resolve(node) - r.n(node);
const SHAPED = 'polymorphed by untamed form';

test('levels 6 to 10: each is read and in its slot with no mark, and what it says is print\'s', () => {
  const plain = (x) => x.replace(/[*\u2019]/g, (c) => (c === '*' ? '' : "'")).replace(/\s+/g, ' ');
  const SAYS = ['grown_of_oak', 'plant_shape', 'pristine_weapon'];
  for (const [k, f] of Object.entries(LATER)) {
    const r = later(k);
    assert.deepEqual([r.marks, r.not_encoded.flatMap((x) => x.rules).filter((l) => l.startsWith(`${f.name}: `)).length], [[], { insect_shape: 2, ferocious_shape: 1, soaring_shape: 1, elemental_shape: 1, plant_shape: 1 }[k] ?? 0], k);
    const said = (r.doc().json.stat_block.defense.automatic_abilities ?? []).find((a) => a.name === f.name)?.text;
    assert.equal(said !== undefined, SAYS.includes(k), k);
    // Grown of Oak's leaves out the rank, which is on the spell.
    if (said) for (const x of said.split(/(?<=\.) /)) assert.ok(plain(f.feat.text).toLowerCase().includes(plain(x).toLowerCase().replace(/\.$/, '')), `${k}: ${x}`);
  }
});

test('Grown of Oak: an innate spell one rank below the highest the Druid casts', () => {
  for (const level of [6, 7, 8, 9, 12, 13, 19, 20]) {
    const r = later('grown_of_oak', { level });
    const highest = Math.max(...Object.keys(r.doc().json.character.spellcasting[0].slots).map(Number));
    assert.equal(r.n('innate.grown_of_oak.rank'), highest - 1, String(level));
  }
  assert.match(JSON.stringify(later('grown_of_oak').doc().json.stat_block.offense), /oaken resilience/);
});

test('the shape feats: what they add in any shape, and Plant Shape with and without Untamed Form', () => {
  assert.equal(plus(later('ferocious_shape'), 'skills.athletics', { situation: `${SHAPED} into a shape with an Athletics modifier` }), 1);
  assert.equal(plus(later('soaring_shape'), 'skills.acrobatics', { situation: `${SHAPED} into a shape with an Acrobatics modifier` }), 1);
  assert.equal(plus(later('elemental_shape'), 'resistances.fire', { situation: SHAPED }), 5);
  const plant = (...more) => { const r = later('plant_shape', { more }); return [plus(r, 'resistances.poison', { situation: SHAPED }), r.held['abilities.automatic'].some((e) => e.id === 'plant_shape')]; };
  assert.deepEqual([plant(), plant([ORDER, UNTAMED]), plant([ORDER, WILD])], [[0, true], [5, false], [5, false]]);
});

test('Deimatic Display, Raise Menhir, Wind Caller, and Fey Caller\'s spells prepared with no mark', () => {
  const d = later('deimatic_display');
  const at = (whom) => ({ situation: `to Demoralize with Deimatic Display, against ${whom}` });
  assert.deepEqual([plus(d, 'skills.intimidation', at('animal, fungus, and plant creatures')), plus(d, 'skills.intimidation', at('other creatures'))], [2, -2]);
  assert.equal(plus(later('raise_menhir'), 'saves.will', { against: 'effects with the trait you chose for Raise Menhir, near the monument' }), 2);
  const wind = later('wind_caller');
  assert.deepEqual([wind.held['spells.focus'].map((e) => [e.name, e.aonid, e.block]), wind.n('focus_points')], [[['stormwind flight', 1859, 'Druid Order Spells']], 1]);
  const S = `${CLASS}/druid-spellcasting`;
  const spells = [[`${S}/prepare-1`, ILLUSION.illusory_disguise], [`${S}/prepare-5`, ILLUSION.illusory_scene]];
  assert.deepEqual([later('fey_caller', { more: spells }).marks.length, later(null, { more: spells }).marks.length], [0, 2]);
});
