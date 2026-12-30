// Class spellcasting from print (fc82.42): every published class that casts, in published/spellcasting/classes.json: copies
// of the records cut to their key attribute, spell proficiencies, slot table and spellcasting features. The Wizard is whole.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { entryId, mergeOverlay, overlayFor, ownRecord, printedRules } from '../pf2e/records.js';
import { characterDocument, play } from '../pf2e/character.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { validate } from './helpers/json-schema.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const CLASSES = read('spellcasting/classes');
const WIZARD = read('classes/player_core/wizard');
const FIST = read('weapons/player_core/fist');
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const id = (n) => `01JG4ZH00000000000000000${String(n).padStart(2, '0')}`;
const choice = (n, slot, pick) => ({ kind: 'choice', id: id(n), v: 1, params: { slot, pick } });
const give = (effects) => ({ kind: 'give', id: id(30), v: 1, params: { record: { json: { name: 'Mine', effects } } } });
const refTo = (json) => ({ name: json.name, entry_id: json['entry-id'], game_id: json['game-id'] ?? '0'.repeat(32), version: '1.0', book: 'Player Core', page: 1 });
// A character of one class: an attribute boosted once at 1st level, and once more by a class with one key attribute.
function on(json, { level = 1, boost = 'int', more = [] } = {}) {
  const by = new Map([json, FIST].map((p) => [p['entry-id'], p]));
  const r = build(ROOT, [choice(1, 'root/level', { number: level }), choice(2, 'root/class', refTo(json)), choice(3, 'root/boosts-1', { value: boost }), ...more],
    (x) => (x.id === ROOT.id ? ROOT : by.has(x.entry_id) ? mergeOverlay(by.get(x.entry_id), overlayFor(x)) : ownRecord(x)), { registry: REGISTRY, lists: LISTS });
  return Object.assign(r, { n: (x) => r.graph.resolve(x), doc: characterDocument(r, { name: 'X' }) });
}
const NUMBERED = Object.entries(CLASSES).filter(([k, c]) => c.class.spell_slots && !k.endsWith('animist'));

test('every slot table, at every level: cantrips and slots are the printed row\'s, footnote marks aside', () => {
  assert.equal(NUMBERED.length, 17);
  for (const [k, c] of NUMBERED) {
    const { effects } = printedRules(c);
    const at = (node, level) => effects.filter((e) => e.target === `spellcasting.${entryId(c.name)}.${node}` && e.level <= level).reduce((n, e) => n + e.value, 0);
    assert.equal(c.class.spell_slots.rows.length, 20, k);
    for (const row of c.class.spell_slots.rows) {
      const printed = (v) => (v === undefined || v.startsWith('—') ? 0 : parseInt(v, 10));
      assert.equal(at('cantrips', row.level), printed(row.cantrips), `${k} ${row.level} cantrips`);
      for (let r = 1; r <= 10; r++) assert.equal(at(`slots.${r}`, row.level), printed(row.slots[r]), `${k} ${row.level} rank ${r}`);
    }
  }
});

test('the casting attribute, tradition and type are print\'s; what can\'t be read is quoted, with no number', () => {
  const got = Object.fromEntries(Object.entries(CLASSES).map(([k, c]) => {
    const { nodes } = printedRules(c);
    const n = `spellcasting.${entryId(c.name)}`;
    const { tradition = '', type = '' } = nodes[`rank.${n}`].data;
    return [k, [nodes[`${n}.attack`]?.data.attribute ?? '', tradition, type].join()];
  }));
  assert.deepEqual(got, {
    'advanced_players_guide/oracle': 'cha,divine,spontaneous', 'advanced_players_guide/witch': 'int,,prepared',
    'core_rulebook/bard': 'cha,occult,spontaneous', 'core_rulebook/champion': 'cha,divine,', 'core_rulebook/cleric': 'wis,divine,prepared',
    'core_rulebook/druid': 'wis,primal,prepared', 'core_rulebook/sorcerer': 'cha,,spontaneous', 'core_rulebook/wizard': 'int,arcane,prepared',
    'dark_archive/psychic': ',occult,spontaneous', 'player_core/bard': 'cha,occult,spontaneous', 'player_core/cleric': 'wis,divine,prepared',
    'player_core/druid': 'wis,primal,prepared', 'player_core/witch': 'int,,prepared', 'player_core/wizard': 'int,arcane,prepared',
    'player_core_2/champion': 'cha,divine,', 'player_core_2/oracle': 'cha,divine,spontaneous', 'player_core_2/sorcerer': 'cha,,spontaneous',
    'secrets_of_magic/magus': 'int,arcane,prepared', 'secrets_of_magic/summoner': 'cha,,spontaneous', 'war_of_immortals/animist': 'wis,divine,',
  });
  const lines = (k) => printedRules(CLASSES[k]).not_encoded.filter((x) => x.startsWith('Spell '));
  assert.deepEqual(lines('dark_archive/psychic')[0], 'Spell attack and spell DC: "Since your key ability is determined by your subconscious mind, your spell attack rolls and spell DCs use the modifier for the ability stated in your subconscious mind." Not on the sheet');
  const [animist] = lines('war_of_immortals/animist');
  assert.ok(animist.includes('"2+1"') && animist.includes(CLASSES['war_of_immortals/animist'].class.spell_slots.footnote.trim()));
  assert.ok(!Object.keys(printedRules(CLASSES['war_of_immortals/animist']).nodes).some((n) => n.includes('.slots.')));
  assert.deepEqual([lines('player_core/wizard'), lines('secrets_of_magic/summoner')], [[`Spell slots: "${WIZARD.class.spell_slots.footnote}"`], []]);
});

test('a Wizard on the sheet: spell attack and DC, slots, paths; "2nd-rank spells" is the table\'s, no line of its own', () => {
  const r = on(WIZARD, { level: 5 }); // Int +2, trained: 2 + 5
  assert.deepEqual(r.doc.json.character.spellcasting, [{ class: 'Wizard', tradition: 'arcane', type: 'prepared', rank: 1, attribute: 'int', attack: 9, dc: 19, cantrips: 5, slots: { 1: 3, 2: 3, 3: 2 } }]);
  const p = (k) => r.doc.paths[`/character/spellcasting/0/${k}`].node;
  assert.deepEqual(['attack', 'dc', 'cantrips', 'rank', 'slots/3'].map(p), ['spellcasting.wizard.attack', 'spellcasting.wizard.dc', 'spellcasting.wizard.cantrips', 'rank.spellcasting.wizard', 'spellcasting.wizard.slots.3']);
  assert.ok(!r.not_encoded.some((x) => x.rules.some((l) => /-rank spells/.test(l))));
  assert.ok(r.not_encoded.some((x) => x.rules.includes('expert spellcaster (level 7)')), 'its overlay is still to come');
  const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
  for (const c of [WIZARD, ...Object.values(CLASSES)]) assert.deepEqual(validate(schema.$defs.pf2e_character_section, on(c, { level: 20 }).doc.json.character, schema), [], c.name);
});

test('a Magus casts with Intelligence, whatever its key attribute, and its low slots go; a Champion has the numbers and no slots', () => {
  const magus = (level) => on(CLASSES['secrets_of_magic/magus'], { level, more: [choice(4, `${id(2)}/key-attribute`, { value: 'str' })] }).doc.json.character.spellcasting[0];
  assert.deepEqual([magus(4).slots, magus(5).slots, magus(4).attack], [{ 1: 2, 2: 2 }, { 2: 2, 3: 2 }, 1 + 2 + 4]);
  const [champion] = on(CLASSES['player_core_2/champion'], { boost: 'cha' }).doc.json.character.spellcasting;
  assert.deepEqual(champion, { class: 'Champion', tradition: 'divine', rank: 1, attribute: 'cha', attack: 4, dc: 14 });
});

test('the innate spell rank is the highest of its own and each class\'s, never the sum', () => {
  const up = (value) => [give([{ target: 'rank.spellcasting.wizard', op: 'rank', value }])];
  const innate = (level, more) => on(WIZARD, { level, more }).n('spells.innate_rank');
  assert.deepEqual([innate(1), innate(12), innate(7, up(2)), innate(12, up(2)), innate(15, up(3)), innate(19, up(4))], [1, 2, 2, 2, 3, 4]);
  assert.deepEqual(on(WIZARD, { more: up(3) }).doc.json.character.spellcasting.map((s) => [s.rank, s.attack]), [[3, 2 + 6 + 1]], 'the entry has the rank it has now');
  assert.equal(on(CLASSES['secrets_of_magic/magus'], { level: 11 }).n('spells.innate_rank'), 1);
});

test('conditions reach the class\'s spell attack and DC: frightened both, stupefied by its attribute, prone the attack', () => {
  const r = on(WIZARD);
  const [base] = r.doc.json.character.spellcasting;
  const change = (...conditions) => { const [s] = play(r, { conditions }).drawn.character.spellcasting; return [s.attack - base.attack, s.dc - base.dc]; };
  assert.deepEqual([change({ name: 'frightened', value: 1 }), change({ name: 'stupefied', value: 2 }), change({ name: 'prone' }), change({ name: 'clumsy', value: 1 })], [[-1, -1], [-2, -2], [-2, 0], [0, 0]]);
});

test('a class crossed out whole has no entry, one picked twice has one, and a homemade node with no data doesn\'t throw', () => {
  const entries = (more, json = WIZARD) => on(json, { more }).doc.json.character.spellcasting;
  assert.equal(entries([{ kind: 'cross', id: id(40), v: 1, params: { on: { app: id(2) } } }]), undefined);
  assert.equal(entries([choice(41, 'root/class', refTo(WIZARD))]).length, 1);
  const node = (name) => ({ kind: 'give', id: id(30), v: 1, params: { record: { json: { name: 'Mine', nodes: { [name]: { base: 1 } } } } } });
  const plain = { ...WIZARD, class: { ...WIZARD.class, proficiencies: { ...WIZARD.class.proficiencies, spells: undefined }, spell_slots: undefined } };
  assert.deepEqual(entries([node('rank.spellcasting.wizard')], plain), [{ class: 'Wizard', rank: 1 }]);
  assert.deepEqual(entries([node('rank.spellcasting.wizard'), { ...node('spellcasting.wizard.attack'), id: id(31) }], plain), [{ class: 'Wizard', rank: 1 }]);
});

test('malformed spellcasting never throws, and says what it can\'t read', () => {
  const cls = (more) => printedRules({ name: 'Odd', class: { key_attribute: { attributes: ['Intelligence'] }, ...more } });
  const spells = [{ name: 'spell attack modifier', rank: 'trained' }];
  assert.ok(cls({ proficiencies: { spells } }).not_encoded.includes("Spell attack and spell DC: their attribute isn't printed. Not on the sheet"));
  assert.ok(cls({ proficiencies: { spells: [{ name: 'spell DC', rank: 'great' }] } }).not_encoded.includes('Spell attack and spell DC: great. Not on the sheet'));
  assert.ok(cls({ spell_slots: { rows: [{ level: 1, cantrips: 'some', slots: { 1: '2' } }] } }).not_encoded.some((x) => x.startsWith('Spell slots: "some"')));
  // A row with no usable level leaves the table quoted, and the class still loads; rows in any order read the same.
  const table = (rows) => ({ ...WIZARD, class: { ...WIZARD.class, spell_slots: { ...WIZARD.class.spell_slots, rows } } });
  const { rows } = WIZARD.class.spell_slots;
  const text = on(table(rows.map((r) => ({ ...r, level: String(r.level) }))));
  assert.deepEqual([text.marks.filter((m) => m.code === 'bad_record'), text.n('hp_max') > 0, text.doc.json.character.spellcasting[0].slots], [[], true, undefined]);
  assert.ok(text.not_encoded.some((x) => x.rules.some((l) => l.startsWith('Spell slots: "level 1"'))));
  assert.deepEqual(on(table([...rows].reverse()), { level: 5 }).doc.json.character.spellcasting, on(WIZARD, { level: 5 }).doc.json.character.spellcasting);
  for (const more of [{ proficiencies: { spells: [null, 3] } }, { proficiencies: { spells: 4 } }, { spell_slots: { rows: [null, {}] } }, { spell_slots: 3 }, { proficiencies: { spells }, features: 7 }]) cls(more);
});
