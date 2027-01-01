// The Player Core's ancestry feats, levels 1 to 5 (fc82.97), each given to the example Fighter: Str +4, Dex +1, Con +2, Int +0,
// Wis +1, trained in Intimidation and Athletics, in heavy armor. The elf's and human's are in pf2e-general-feats.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { characterDocument } from '../pf2e/character.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { OVERLAYS } from '../pf2e/records/index.js';
import { checkUserRecord } from '../src/user.js';
import { applyStep } from '../pf2e/apply.js';
import ancestryFeats from '../pf2e/records/feat/ancestry.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { RECORDS } from './fixtures/character/pf2e-records.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const F1 = JSON.parse(readFileSync(new URL('../schemas/examples/pf2e-fighter-1.json', import.meta.url), 'utf8'));
const known = new Map(RECORDS.map((r) => [r.source?.game_id ?? r.id, r]));
const SPELLS = ['detect_magic', 'shield', 'fear'].map((n) => read(`spells/player_core/${n}`));
const ARMS = ['dagger', 'shortbow'].map((n) => read(`weapons/player_core/${n}`));
const published = new Map([...SPELLS, ...ARMS].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const id = (n) => `01JG4ZM00000000000000000${String(n).padStart(2, '0')}`;
const entry = (start) => { const o = OVERLAYS.find((x) => x.entry_id?.startsWith(start)); assert.ok(o, start); return o.entry_id; };
const made = (entry_id, type = 'feat') => mergeOverlay({ name: 'F', type, 'entry-id': entry_id, [type]: { level: 1, text: '', traits: [{ name: 'General' }] } }, overlayFor({ entry_id }));
const recordFor = (ref) => (ref.entry_id && published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : known.get(ref.game_id) ?? known.get(ref.id)
  ?? (ref.entry_id ? made(ref.entry_id) : ownRecord(ref)));
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'] });
// starts: the feats given, by the start of each one's entry id; picks: [slot under the first, a value or a published record].
const on = (starts, level = 1, picks = [], more = []) => {
  const steps = [...F1.steps.map((s) => (s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: level } } } : s)),
    ...[starts].flat().map((s, i) => ({ kind: 'give', id: id(1 + i), v: 1, params: { record: { entry_id: entry(s) }, level: 1 } })),
    ...picks.map(([slot, pick], i) => ({ kind: 'choice', id: id(20 + i), v: 1, params: { slot: `${id(1)}/${slot}`, pick: typeof pick === 'string' ? { value: pick } : refOf(pick) } })), ...more];
  const r = build(known.get('pf2e:rules:character'), steps, recordFor, { registry: REGISTRY, lists: LISTS });
  return Object.assign(r, { n: (x) => r.graph.resolve(x), when: (s, x) => r.graph.view([s]).resolve(x) - r.graph.resolve(x), doc: () => characterDocument(r, { name: 'X' }),
    codes: r.marks.filter((m) => m.code !== 'given' && m.kind !== 'info').map((m) => m.code) });
};
const equip = (p, n = 40) => ({ kind: 'equip', id: id(n), v: 1, params: { item: refOf(p) } });
const innate = (r) => r.doc().json.stat_block.offense.offensive_actions.filter((a) => a.spells?.spell_type === 'Innate Spells').map(({ spells: s }) => [s.spell_tradition, s.spell_list.map((l) => [l.cantrips, l.level, l.spells.map((e) => [e.name.toLowerCase(), e.links[0].aonid])])]);
const says = (r, name) => r.doc().json.stat_block.defense.automatic_abilities.find((a) => a.name === name)?.text;

test('every one builds with no fault, at 1st and 20th level, and writes a document', () => {
  for (const o of ancestryFeats) for (const level of [1, 20]) {
    const r = on(o.entry_id, level);
    assert.deepEqual(r.marks.filter((m) => m.kind === 'fault'), [], o.entry_id);
    r.doc();
  }
});

test('the Lore feats: two skills and the Lore, and another skill for one already trained', () => {
  for (const [start, skills, lore] of [['59c2', ['crafting', 'religion'], 'dwarf_lore'], ['394a', ['nature', 'stealth'], 'goblin_lore']]) {
    const r = on(start);
    assert.deepEqual([...skills, lore].map((s) => r.n(`rank.skills.${s}`)), [1, 1, 1], lore);
    // What the Fighter was trained in without the feat (on Dwarven Doughtiness) is what it gives another skill for.
    const had = skills.filter((x) => on('6c2d').n(`rank.skills.${x}`) > 0).length;
    assert.deepEqual([r.n(`feat.${id(1)}.replaced`), r.open.includes(`${id(1)}/skill`), r.codes], [had, had > 0, []], lore);
  }
  assert.equal(on('8b0e').n('rank.skills.thievery'), 1, 'Vandal');
  // Natural Skill trains Crafting before the class does: Dwarven Lore gives another skill, Stonemason's Eye a feat.
  const first = (start, picks = []) => on(start, 1, picks, [{ kind: 'give', id: id(10), v: 1, params: { record: { entry_id: entry('2dbd') }, level: 1 } },
    ...['crafting', 'society'].map((value, i) => ({ kind: 'choice', id: id(11 + i), v: 1, params: { slot: `${id(10)}/skills`, pick: { value } } }))]);
  assert.ok(first('59c2').open.includes(`${id(1)}/skill`));
  assert.equal(first('59c2', [['skill', 'arcana']]).n('rank.skills.arcana'), 1);
  assert.deepEqual([first('c971').open.includes(`${id(1)}/specialty`), on('c971').open.includes(`${id(1)}/specialty`), on('c971').n('rank.skills.crafting')], [true, false, 1]);
});

test('weapon familiarity: a martial weapon with the trait, and each named one, counts as simple, with critical specialization at 5th; no other does', () => {
  const strike = (start, name, trait, level) => {
    const p = JSON.parse(JSON.stringify(ARMS[0]));
    Object.assign(p, { name, 'entry-id': `made-${name}`, 'game-id': `made-${name}` });
    if (trait) p.stat_block.traits = [...p.stat_block.traits, { name: trait, type: 'trait' }];
    published.set(p['entry-id'], p);
    const r = on(start, level, [], [equip(p)]);
    const node = r.graph.names().find((n) => n.startsWith(`strikes.${id(40)}.`) && n.endsWith('.familiar'));
    return [r.n(node), r.n(node.replace(/familiar$/, 'critical_specialization'))].map((x) => x > 0);
  };
  for (const [start, trait, names] of [['4e95', 'Dwarf', ['Battle Axe', 'Pick', 'Warhammer']], ['6789', 'Gnome', ['Glaive', 'Kukri']], ['19bd', 'Goblin', []]]) {
    assert.deepEqual([1, 4, 5].map((l) => strike(start, 'Thing', trait, l)), [[true, false], [true, false], [true, true]], trait);
    for (const n of names) assert.deepEqual(strike(start, n, undefined, 5), [true, true], n);
    assert.deepEqual([strike(start, 'Other', undefined, 5), strike(start, 'Other', 'Elf', 5)], [[false, false], [false, false]], trait);
  }
});

test('Gnome Obsession: the chosen Lore gets Additional Lore and Assurance', () => {
  const r = on('a8f3', 3, [['lore', 'cheese_lore']]);
  assert.deepEqual([r.n('rank.skills.cheese_lore'), r.codes], [2, []], 'an increase at 3rd');
  assert.deepEqual(r.applications.filter((a) => a.how === 'granted' && a.path.startsWith(`${id(1)}/`)).map((a) => a.path.split('/')[1]).sort(), ['additional-lore', 'assurance']);
  assert.ok(on('a8f3').open.includes(`${id(1)}/lore`));
});

test('innate cantrips picked: First World Magic, Fey-touched and Wellspring Gnome, Otherworldly Magic', () => {
  const [detect, shield, fear] = SPELLS;
  assert.deepEqual(innate(on('28c2', 5, [['cantrip', detect]])), [['Primal', [[true, 3, [['detect magic', 1485]]]]]]);
  assert.deepEqual([innate(on('28c2')), on('28c2').open.includes(`${id(1)}/cantrip`)], [[], true]);
  assert.deepEqual([on('28c2', 1, [['cantrip', shield]]).codes, on('28c2', 1, [['cantrip', fear]]).codes, on('6b46', 1, [['cantrip', shield]]).codes], [['off_list'], ['off_list'], []], 'Shield is not primal, Fear no cantrip');
  assert.deepEqual(innate(on('17ec', 1, [['cantrip', detect]])), [['Primal', [[true, 1, [['detect magic', 1485]]]]]]);
  assert.deepEqual(innate(on('6b46', 1, [['cantrip', shield]])), [['Arcane', [[true, 1, [['shield', shield.aonid]]]]]]);
  for (const t of ['arcane', 'divine', 'occult']) assert.deepEqual(innate(on('978d', 1, [['tradition', t], ['cantrip', shield]])).map(([x]) => x.toLowerCase()), [t]);
  // First World Magic on a Wellspring Gnome is the chosen tradition's, and waits for it.
  const both = (...more) => innate(on(['28c2', '978d'], 1, [['cantrip', detect]], more));
  assert.deepEqual([both(), both({ kind: 'choice', id: id(30), v: 1, params: { slot: `${id(2)}/tradition`, pick: { value: 'occult' } } }).map(([x]) => x)], [[], ['Occult']]);
  assert.deepEqual(innate(on('978d', 1, [['cantrip', shield]])), [], 'no tradition chosen yet');
});

test('numbers: Mountain Strategy by the weapon\'s dice, Fey Fellowship, Illusion Sense, City Scavenger with Irongut', () => {
  const giants = { against: 'creatures with the giant, goblin, hryngar, or orc trait' };
  const hill = on('f46e', 1, [], [equip(ARMS[0])]);
  const flat = hill.graph.names().filter((n) => n.startsWith(`strikes.${id(40)}.`) && n.endsWith('.damage.0.flat'));
  assert.ok(flat.length > 0);
  assert.deepEqual(flat.map((n) => hill.when(giants, n)), flat.map(() => 1));
  const two = hill.graph.copy();
  two.addModifier({ source: 'x', target: flat[0].replace(/flat$/, 'count'), op: 'add', value: 1 });
  assert.equal(two.view([giants]).resolve(flat[0]) - two.resolve(flat[0]), 2, 'one for each die');
  const none = hill.graph.copy();
  none.addModifier({ source: 'x', target: flat[0].replace(/flat$/, 'count'), op: 'add', value: -1 });
  assert.equal(none.view([giants]).resolve(flat[0]) - none.resolve(flat[0]), 1, 'a weapon with no die');
  assert.deepEqual(['perception', 'saves.fortitude', 'saves.reflex', 'saves.will', 'ac'].map((n) => on('e4e6').when({ against: 'fey' }, n)), [2, 2, 2, 2, 0]);
  assert.deepEqual(['perception', 'saves.will', 'saves.reflex'].map((n) => on('b46e').when({ against: 'illusions' }, n)), [1, 1, 0]);
  const scavenging = { situation: 'to Subsist, and to Earn Income while you Subsist in a city' };
  const heritage = { kind: 'give', id: id(2), v: 1, params: { record: { entry_id: '7a03354e-0396-4df6-9c95-30b222cd0dbb' }, level: 1 } };
  assert.deepEqual([on('cdcf'), on('cdcf', 1, [], [heritage])].map((r) => ['society', 'survival', 'nature'].map((s) => r.when(scavenging, `skills.${s}`))), [[1, 1, 0], [2, 2, 0]]);
});

test('Unburdened Iron takes off armor\'s Speed penalty, and only that', () => {
  const plate = (strength, traits = []) => mergeOverlay({ name: 'Plate', type: 'armor', 'entry-id': 'plate', stat_block: { subtype: 'armor', traits: traits.map((name) => ({ name })), statistics: { category: 'Heavy', strength_requirement: { remastered_value: strength } },
    defense: { ac_bonus: { bonus_value: 6 }, dex_cap: { bonus_cap: 0 }, speed_penalty: { bonus_value: -10 } } } }, null);
  const speed = (start, strength, traits) => { known.set('plate', plate(strength, traits)); return on(start, 1, [], [{ kind: 'equip', id: id(40), v: 1, params: { item: { id: 'plate' } } }]).n('speed'); };
  assert.deepEqual([speed('6c2d', 9) - speed('671f', 9), speed('6c2d', 1) - speed('671f', 1)], [-10, -5]);
  assert.equal(speed('6c2d', 9, ['Hindering']) - speed('671f', 9, ['Hindering']), -10, 'Hindering\'s own -5 stays');
  assert.equal(speed('671f', 9) - speed('671f', 9, ['Hindering']), 5);
});

test('senses, familiars and rules with no number', () => {
  assert.ok(on('350b').doc().json.stat_block.senses.special_senses.some((s) => s.name === 'Greater Darkvision'));
  assert.ok(on('4a4f').doc().json.character.familiar, 'Animal Accomplice');
  for (const [start, name] of [['6c2d', 'Dwarven Doughtiness'], ['1b06', 'Rock Runner'], ['350b', 'Defy the Darkness'], ['5ae5', 'Animal Elocutionist'], ['8b0e', 'Vandal'], ['73fc', 'Junk Tinker'], ['1531', 'Very Sneaky']]) assert.ok(says(on(start), name), name);
  assert.match(says(on('c971'), "Stonemason's Eye"), /mechanical traps made of stone or hidden within stone/);
  for (const [start, name, what] of [['4e95', 'Dwarven', 'all uncommon weapons with the dwarf'], ['6789', 'Gnome', 'kukris and all uncommon weapons with the gnome'], ['19bd', 'Goblin', 'all uncommon weapons with the goblin'], ['0520', 'Elven', 'all uncommon weapons with the elf']])
    assert.equal(says(on(start), `${name} Weapon Familiarity`), `You gain access to ${what} trait.`);
  assert.ok(on('a49c').applications.some((a) => a.path === `${id(1)}/ride`), 'Rough Rider');
});

// Our own text has a source with no page and no errata, "Masterwork Tools", and no book record (i7w5e).
test('a source with no page: on a trait, an ancestry, a feat or a homemade record, nothing fails or prints "undefined"', () => {
  const ours = [{ name: 'Masterwork Tools', type: 'source' }];
  const clean = (x) => assert.doesNotMatch(JSON.stringify(x), /undefined|pg\. ?"|"page":null/);
  const trait = { name: 'Magical Tradition', type: 'trait', sources: ours };
  const feat = { name: 'Ours', type: 'feat', 'entry-id': 'made-ours', 'game-id': 'made-ours', sources: ours, feat: { level: 1, text: 'You glow.', traits: [{ name: 'General' }, trait] } };
  const record = mergeOverlay(feat, null);
  assert.deepEqual([record.json.sources, record.not_encoded], [ours, ["Ours: its rules aren't read yet"]], 'as any other unread feat');
  published.set('made-ours', feat);
  const r = on('6c2d', 1, [], [{ kind: 'give', id: id(2), v: 1, params: { record: refOf(feat), level: 1 } }]);
  assert.ok(r.applications.some((a) => a.path === id(2)));
  assert.deepEqual(r.marks.filter((m) => m.kind === 'fault'), []);
  clean(r.doc().json);
  // As the ancestry's and the heritage's source it goes on the document once, as it is.
  const swapped = (ref) => { const x = recordFor(ref); return ['ancestry', 'heritage'].includes(x?.json?.type ?? x?.type) || x?.json?.ancestry ? { ...x, json: { ...x.json, sources: ours } } : x; };
  const doc = characterDocument(build(known.get('pf2e:rules:character'), F1.steps, swapped, { registry: REGISTRY, lists: LISTS }), { name: 'X' }).json;
  assert.deepEqual(doc.stat_block.sources.filter((s) => s.name === 'Masterwork Tools'), ours);
  clean(doc);
  // A homemade record with it is accepted.
  assert.deepEqual(checkUserRecord({ id: 'mine', name: 'Mine', type: 'feat', level: 1, json: { name: 'Mine', sources: ours } }).errors, []);
  // On a creature: a trait and an ability with it survive an equip and a level step.
  const ability = { name: 'Glow', type: 'stat_block_section', subtype: 'ability', text: 'It glows.', sources: ours, traits: [trait] };
  const creature = { name: 'Made', sources: ours, stat_block: { creature_type: { level: 1, traits: [trait] }, statistics: { str: 2, dex: 1, con: 1, int: 0, wis: 0, cha: 0 }, defense: { ac: { value: 16 }, automatic_abilities: [ability] }, gear: [], offense: { offensive_actions: [] } } };
  const step = applyStep(creature, { kind: 'equip', id: 'a1', v: 1, params: { item: { name: 'Leather', aonid: 4, 'game-obj': 'Armor', sources: ours, stat_block: { defense: { ac_bonus: { bonus_value: 1 }, dex_cap: { bonus_cap: 4 } } } } } });
  assert.equal(step.status, 'applied', step.reason);
  assert.deepEqual([step.doc.sources, step.doc.stat_block.creature_type.traits, step.doc.stat_block.defense.automatic_abilities], [ours, [trait], [ability]]);
  clean(step.doc);
});
