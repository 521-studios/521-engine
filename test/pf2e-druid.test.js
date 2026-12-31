// The Druid (Player Core p. 122; bd_521Studios-fc82.61), as pf2e-witch.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { ORDER_FEATS, mergeOverlay, orderId, overlayFor, ownRecord, printedRules } from '../pf2e/records.js';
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
const published = new Map([DRUID, ...Object.values(FEAT), ...Object.values(ORDERS), ...FIRST, read('weapons/player_core/fist')].map((p) => [p['entry-id'], p]));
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
    const focus = r.held['spells.focus'].find((e) => e.aonid === of('Spells').aonid);
    assert.deepEqual([focus?.name, focus?.block, r.n('focus_points') >= 1], [of('Spells').name.toLowerCase(), 'Druid Order Spells', true], k);
    assert.ok(r.doc().json.character.feats.some((f) => f.feat.name === of('Feats').name && f.kind === 'class'), k);
    const variant = ['Cultivation', 'Spore'].includes(o.name);
    assert.deepEqual(r.held['druid.orders'].map((e) => e.id).sort(), [orderId(o.name), ...(variant ? ['leaf'] : [])].sort(), k);
    const { text } = r.held['abilities.automatic'].find((e) => e.id === `${orderId(o.name)}_order_anathema`);
    assert.ok(o.subclass.sections ? o.subclass.sections.some((x) => x.text === text) : o.subclass.text.endsWith(text) && /^[A-Z].*anathema to your order/.test(text), `${k}: ${text}`);
    const lines = r.not_encoded.flatMap((x) => x.rules).filter((l) => l.startsWith(`${o.name}: `));
    assert.deepEqual(lines, { 'core_rulebook/leaf': 1, 'core_rulebook/storm': 1, 'pathfinder_202_severed_at_the_root/spore': 1 }[k] ? lines.slice(0, 1) : [], k);
    assert.equal(lines.length > 0, ['core_rulebook/leaf', 'core_rulebook/storm', 'pathfinder_202_severed_at_the_root/spore'].includes(k), k);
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
