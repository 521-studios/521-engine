// The Druid (Player Core p. 122; bd_521Studios-fc82.61), as pf2e-witch.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord, printedRules } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { validate } from './helpers/json-schema.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
const DRUID = read('classes/player_core/druid');
const FEAT = Object.fromEntries('animal_empathy_druid plant_empathy shield_block'.split(' ').map((n) => [n, read(`feats/player_core/${n}`)]));
const published = new Map([DRUID, ...Object.values(FEAT), read('weapons/player_core/fist')].map((p) => [p['entry-id'], p]));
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
