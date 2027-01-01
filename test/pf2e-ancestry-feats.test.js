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
import { degreeOf } from '../pf2e/degrees.js';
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
  for (const [start, trait, names] of [['4e95', 'Dwarf', ['Battle Axe', 'Pick', 'Warhammer']], ['6789', 'Gnome', ['Glaive', 'Kukri']], ['19bd', 'Goblin', []], ['2043', 'Halfling', ['Sling', 'Shortsword']], ['c51d', 'Orc', ['Falchion', 'Greataxe']],
    ['7059', 'Catfolk', ['Kama', 'Kukri', 'Scimitar', 'Sickle']], ['31ff', 'Kobold', ['Greatpick', 'Light Pick', 'Pick']],
    ['29fcd3e3', undefined, ['Bo Staff', 'Longbow', 'Composite Longbow', 'Scythe', 'Staff']],
    ['5df7e171', 'Tripkee', ['Blowgun', 'Dart', 'Hatchet', 'Scythe', 'Shortbow']],
    ['c7fd759e', 'Kholo', ['Flail', 'Khopesh', 'Mambele', 'War Flail']],
    ['a735acba', 'Hobgoblin', ['Composite Longbow', 'Composite Shortbow', 'Glaive', 'Longbow', 'Longsword', 'Shortbow']], ['f12027d8', 'Tengu', ['Katana', 'Khakkara', 'Temple Sword', 'Wakizashi']]]) {
    if (trait) assert.deepEqual([1, 4, 5].map((l) => strike(start, 'Thing', trait, l)), [[true, false], [true, false], [true, true]], trait);
    for (const n of names) assert.deepEqual(strike(start, n, undefined, 5), [true, true], n);
    assert.deepEqual([strike(start, 'Other', undefined, 5), strike(start, 'Other', 'Elf', 5)], [[false, false], [false, false]], trait ?? start);
  }
});

test('Tengu Weapon Familiarity: the sword practiced with today counts too, and only that one', () => {
  const sword = (name, picks, level) => {
    const p = { ...JSON.parse(JSON.stringify(ARMS[0])), name, 'entry-id': `made-${name}`, 'game-id': `made-${name}` };
    published.set(p['entry-id'], p);
    const r = on('f12027d8', level, picks, [equip(p)]);
    const node = r.graph.names().find((n) => n.startsWith(`strikes.${id(40)}.`) && n.endsWith('.familiar'));
    return [r.n(node), r.n(node.replace(/familiar$/, 'critical_specialization'))].map((x) => x > 0);
  };
  const today = [['sword', 'bastard_sword']];
  assert.deepEqual([sword('Bastard Sword', today, 1), sword('Bastard Sword', today, 5), sword('Bastard Sword', [], 5), sword('Falchion', today, 5)], [[true, false], [true, true], [false, false], [false, false]]);
  assert.deepEqual(on('f12027d8', 1, today).codes, []);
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
  const wearing = (start, strength, traits) => { known.set('plate', plate(strength, traits)); return on(start, 1, [], [{ kind: 'equip', id: id(40), v: 1, params: { item: { id: 'plate' } } }]); };
  const speed = (...a) => wearing(...a).n('speed');
  assert.deepEqual([speed('6c2d', 9) - speed('671f', 9), speed('6c2d', 1) - speed('671f', 1)], [-10, -5]);
  assert.equal(speed('6c2d', 9, ['Hindering']) - speed('671f', 9, ['Hindering']), -10, 'Hindering\'s own -5 stays');
  assert.equal(speed('671f', 9) - speed('671f', 9, ['Hindering']), 5);
  // On every other Speed too, once it has one.
  const others = (traits) => { const g = wearing('671f', 9, traits).graph.copy(); return ['climb', 'swim', 'fly', 'burrow'].map((s) => { g.addModifier({ source: `x${s}`, target: `speed.${s}`, op: 'add', value: 30 }); return g.resolve(`speed.${s}`); }); };
  assert.deepEqual([others(), others(['Hindering'])], [[30, 30, 30, 30], [25, 25, 25, 25]]);
});

test('senses, familiars and rules with no number', () => {
  assert.ok(on('350b').doc().json.stat_block.senses.special_senses.some((s) => s.name === 'Greater Darkvision'));
  assert.ok(on('4a4f').doc().json.character.familiar, 'Animal Accomplice');
  for (const [start, name] of [['6c2d', 'Dwarven Doughtiness'], ['1b06', 'Rock Runner'], ['350b', 'Defy the Darkness'], ['5ae5', 'Animal Elocutionist'], ['8b0e', 'Vandal'], ['73fc', 'Junk Tinker'], ['1531', 'Very Sneaky']]) assert.ok(says(on(start), name), name);
  assert.match(says(on('c971'), "Stonemason's Eye"), /mechanical traps made of stone or hidden within stone/);
  for (const [start, name, what] of [['4e95', 'Dwarven', 'all uncommon weapons with the dwarf'], ['6789', 'Gnome', 'kukris and all uncommon weapons with the gnome'], ['19bd', 'Goblin', 'all uncommon weapons with the goblin'], ['0520', 'Elven', 'all uncommon weapons with the elf'], ['2043', 'Halfling', 'all uncommon weapons with the halfling'], ['c51d', 'Orc', 'all uncommon weapons with the orc']])
    assert.equal(says(on(start), `${name} Weapon Familiarity`), `You gain access to ${what} trait.`);
  assert.ok(on('a49c').applications.some((a) => a.path === `${id(1)}/ride`), 'Rough Rider');
});

// Adapted Cantrip's and Adaptive Adept's spell goes with the class's own (pf2e/records/feat/fighter_human_elf.js).
test('Adapted Cantrip and Adaptive Adept: another tradition\'s spell among each casting class\'s own, and a bard\'s replaces a cantrip', () => {
  const spell = (name, type, ...traditions) => { const p = { name, type: 'spell', 'entry-id': `made-${name}`, 'game-id': `made-${name}`, aonid: 90000 + published.size, sources: [{ name: 'Player Core', page: 1 }],
    spell: { name, rank: 1, spell_type: type, traits: type === 'cantrip' ? [{ name: 'Cantrip' }] : [], spell_access: traditions.map((t) => ({ access_type: 'tradition', name: t })) } }; published.set(p['entry-id'], p); return p; };
  const TWO = { arcane: 'occult', divine: 'arcane', occult: 'primal', primal: 'divine' };
  const both = (cls, tradition, { other = TWO[tradition], cantrip, adept, patron, more = [] } = {}) => {
    const c = read(`classes/${cls === 'sorcerer' ? 'player_core_2' : 'player_core'}/${cls}`);
    published.set(c['entry-id'], c);
    if (patron) published.set(patron['entry-id'], patron);
    const own = [spell('New Cantrip', 'cantrip', other), spell('New Spell', 'spell', other)];
    const pick = (n, slot, p) => ({ kind: 'choice', id: id(n), v: 1, params: { slot, pick: p['entry-id'] ? refOf(p) : p } });
    const give = (n, start) => ({ kind: 'give', id: id(n), v: 1, params: { record: { entry_id: entry(start) }, level: 1 } });
    const r = build(known.get('pf2e:rules:character'), [pick(1, 'root/level', { number: 5 }), pick(2, 'root/class', c), ...(patron ? [pick(3, `${id(2)}/${cls === 'sorcerer' ? 'bloodline/bloodline' : 'patron/patron'}`, patron)] : []), give(4, '53c9'), give(5, 'f7c7'),
      pick(6, `${id(4)}/tradition`, { value: other }), pick(7, `${id(4)}/cantrip-${cls}`, cantrip ?? own[0]), pick(8, `${id(5)}/spell-${cls}`, adept ?? own[1]), ...more.map(([slot, p], i) => pick(9 + i, slot, p))], recordFor, { registry: REGISTRY, lists: LISTS });
    return Object.assign(r, { codes: r.marks.filter((m) => m.code !== 'given').map((m) => [m.code, m.reason]), learned: (r.held[`spellcasting.${cls}.learned`] ?? []).map((e) => e.id) });
  };
  const SHADOW = read('subclasses/player_core/starless_shadow');
  for (const [cls, tradition, rest] of [['bard', 'occult'], ['cleric', 'divine'], ['druid', 'primal'], ['wizard', 'arcane'], ['witch', 'occult', { patron: SHADOW }], ['sorcerer', 'occult', { patron: read('subclasses/player_core_2/hag') }]]) {
    const r = both(cls, tradition, rest);
    assert.deepEqual(r.codes, [], cls);
    assert.deepEqual(r.learned.filter((x) => /^spell_new_/.test(x)).sort(), ['spell_new_cantrip', ['bard', 'sorcerer'].includes(cls) ? 'spell_new_spell_1' : 'spell_new_spell'], cls);
    // Only your class's choices are there.
    assert.deepEqual(r.open.filter((x) => x.startsWith(`${id(4)}/`) || x.startsWith(`${id(5)}/`)), [], cls);
    assert.deepEqual(both(cls, tradition, { ...rest, other: tradition }).codes, [['off_list', "your class's own tradition"]], cls);
    const wrong = spell('Wrong', 'cantrip', tradition);
    assert.deepEqual(both(cls, tradition, { ...rest, cantrip: wrong }).codes.map(([c]) => c), ['off_list'], `${cls}: not of the tradition chosen`);
    const high = spell('High', 'spell', TWO[tradition]);
    high.spell.rank = 2;
    assert.deepEqual(both(cls, tradition, { ...rest, adept: high }).codes.map(([c]) => c), ['off_list'], `${cls}: a 2nd-rank spell`);
    // It's prepared as any other.
    if (!['bard', 'sorcerer'].includes(cls)) {
      const from = r.applications.map((a) => a.record).flatMap((x) => x.choices ?? []).find((x) => x.id === 'prepare-cantrips');
      const slot = r.applications.find((a) => a.record.choices?.includes(from));
      const day = from.from.list ? { value: 'spell_new_cantrip' } : published.get('made-New Cantrip');
      assert.deepEqual(both(cls, tradition, { ...rest, more: [[`${slot.path}/prepare-cantrips`, day]] }).codes, [], `${cls} prepares it`);
    }
  }
  const bard = both('bard', 'occult');
  assert.deepEqual([bard.graph.resolve('spellcasting.bard.cantrips'), bard.graph.resolve('spellcasting.bard.cantrip_picks')], [5, 4], 'five known, one of them this');
  assert.equal(both('sorcerer', 'occult', { patron: read('subclasses/player_core_2/hag') }).graph.resolve('spellcasting.sorcerer.cantrip_picks'), 3, "five known, one the bloodline's and one this");
  // A Fighter has no spells of a class: nothing to choose but the tradition.
  const none = on(['53c9', 'f7c7']);
  for (const n of ['Adapted Cantrip', 'Adaptive Adept']) assert.ok(none.not_encoded.some((x) => x.rules.some((l) => l.startsWith(`${n}: only a Bard, Cleric`))), n);
  assert.deepEqual(none.open.filter((x) => x.startsWith(id(1)) || x.startsWith(id(2))), [`${id(1)}/tradition`]);
});

test('Burn It!: a bomb\'s fire damage by its level, and any persistent fire damage', () => {
  const FIRE = read('equipment/gm_core/alchemists_fire');
  const ACID = read('equipment/gm_core/acid_flask');
  const flats = (start, json, variant) => {
    known.set(json['game-id'], { ...mergeOverlay(json, null, { variant }), source: { game_id: json['game-id'] } });
    const r = on(start, 1, [], [{ kind: 'equip', id: id(40), v: 1, params: { item: { game_id: json['game-id'] }, variant } }]);
    assert.deepEqual(r.codes, []);
    return r.graph.names().filter((n) => n.startsWith(`strikes.${id(40)}.`) && /damage\.\d+\.flat$/.test(n)).map(r.n);
  };
  const added = (json, variant) => { const [a, b] = ['5cfa', '6c2d'].map((s) => flats(s, json, variant)); return a.map((x, i) => x - b[i]).filter((x, i) => i < 3); };
  // Main, persistent, splash: 1st, 3rd, 11th and 17th level.
  for (const [grade, main] of [['Lesser', 1], ['Moderate', 1], ['Greater', 2], ['Major', 4]]) assert.deepEqual(added(FIRE, `Alchemist's Fire (${grade})`), [main, 1, 0], grade);
  // Bottled Sunlight's fire is additional, after its positive and splash damage. A bomb with only persistent and splash fire (Tallow Bomb).
  assert.deepEqual(added(read('equipment/book_of_the_dead/bottled_sunlight'), 'Bottled Sunlight (Major)'), [0, 0, 4]);
  const TALLOW = JSON.parse(JSON.stringify(FIRE));
  Object.assign(TALLOW, { name: 'Tallow', 'game-id': 'made-tallow', 'entry-id': 'made-tallow' });
  TALLOW.stat_block.variants = [{ name: 'Tallow (Major)', level: 17, text: 'The bomb deals 4d4 persistent fire damage and 4 fire splash damage.' }];
  assert.deepEqual(added(TALLOW, 'Tallow (Major)').slice(0, 2), [4, 0]);
  assert.ok(added(ACID, 'Acid Flask (Major)').every((x) => x === 0), 'acid');
});

test('a feat you can take only at 1st level, or not retrain, has a line with print\'s words; a lineage feat has its trait\'s', () => {
  const line = (start, name) => on(start).not_encoded.flatMap((x) => x.rules).filter((l) => l.startsWith(`${name}: "You can`) && l.includes('retrain'));
  for (const [start, name] of [['1e2c', 'Tusks'], ['e89f', 'Hag Claws'], ['48c3', 'Orc Sight'], ['8c77', 'Elf Atavism'], ['c76e4b', 'Bestial Manifestation']]) assert.equal(line(start, name).length, 1, name);
  assert.equal(ancestryFeats.filter((o) => o.not_encoded?.some((l) => l.includes(': "You can have only one lineage feat. You can select a lineage feat only at 1st level, and you can’t retrain into or out of these feats."'))).length, 10, 'every Player Core lineage feat');
  assert.match(says(on('d6ed'), 'Anchoring Roots'), /solid surface.*until you move.*only half the normal distance/);
  assert.match(made(entry('53c9')).choices.find((c) => c.id === 'cantrip-bard').text, /If you swap or retrain this cantrip later, you can choose its replacement from the same alternate tradition or a different one\.$/);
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

// The halfling's to the Nephilim's (fc82.97, second batch).
const strikesOf = (r) => r.doc().json.stat_block.offense.offensive_actions.filter((a) => a.offensive_action_type === 'attack').map((a) => a.attack);

test('the other Lore feats, and skills that give another only when already trained', () => {
  for (const [start, skills, lore] of [['511f', ['acrobatics', 'stealth'], 'halfling_lore'], ['f988', ['nature', 'stealth'], 'leshy_lore'], ['73e0', ['athletics', 'survival'], 'orc_lore'], ['d565', ['deception', 'occultism'], 'hag_lore'],
    ['2e57', ['nature'], 'nature'], ['ace3', ['society'], 'society'], ['7db3', ['deception'], 'legal_lore'], ['152a', ['athletics'], 'athletics'], ['1bf1', ['performance'], 'performance']]) {
    const r = on(start);
    assert.deepEqual([...skills, lore].map((s) => r.n(`rank.skills.${s}`)), [...skills, lore].map(() => 1), start);
    // The Fighter's own: Stealth from its heritage and Athletics from its class, never the class's free picks (Acrobatics, Survival).
    const had = skills.filter((x) => ['stealth', 'athletics'].includes(x)).length;
    assert.deepEqual([r.n(`feat.${id(1)}.replaced`), r.open.includes(`${id(1)}/skill`)], [had, had > 0], start);
  }
  // "If you were already trained" counts a free pick too: Hellspawn does, Hag Lore ("would automatically become trained") doesn't. And its
  // Legal Lore is new to a Guard who chose Warfare Lore.
  const swap = { [`${F1.steps[4].id}/skills`]: ['acrobatics', 'deception'], [`${F1.steps[3].id}/lore`]: ['legal_lore', 'warfare_lore'] };
  const before = F1.steps;
  F1.steps = before.map((s) => { const [from, to] = swap[s.params.slot] ?? []; return s.params.pick?.value === from && from ? { ...s, params: { ...s.params, pick: { value: to } } } : s; });
  try {
    assert.deepEqual(['7db3', 'd565'].map((x) => on(x).n(`feat.${id(1)}.replaced`)), [1, 0]);
    assert.deepEqual([on('7db3').n('rank.skills.legal_lore'), on('6c2d').graph.names().includes('rank.skills.legal_lore')], [1, false]);
  } finally { F1.steps = before; }
  // Nephilim Lore: Intimidation is the Fighter's already, so that pick gives another skill and Diplomacy doesn't.
  const lore = (s) => on('c758', 1, [['trained', s]]);
  assert.deepEqual(['diplomacy', 'intimidation'].map((s) => [lore(s).n(`rank.skills.${s}`), lore(s).n('rank.skills.religion'), lore(s).n(`feat.${id(1)}.replaced`)]), [[1, 1, 0], [1, 1, 1]]);
  // Beast Trainer and Hold Mark have no such rule: what they train is trained before the class.
  assert.deepEqual([on('0289').n('rank.skills.nature'), on('0289').n('skills.before_class.nature')], [1, 1]);
  for (const [emblem, skill, tradition] of [['burning_sun', 'diplomacy', 'arcane'], ['deaths_head', 'survival', 'primal'], ['defiled_corpse', 'religion', 'divine'], ['empty_hand', 'intimidation', 'occult']]) {
    const r = on('611b', 1, [['emblem', emblem]]);
    assert.deepEqual([r.n(`rank.skills.${skill}`), r.n(`skills.before_class.${skill}`), r.when({ against: `${tradition} spells` }, 'saves.will')], [1, 1, 1], emblem);
  }
});

test('unarmed attacks: dice, type, traits, and the Fist that Iron Fists changes', () => {
  const extra = (start, picks = []) => strikesOf(on(start, 1, picks)).filter((a) => !['fist', 'longsword'].includes(a.weapon)).map((a) => [a.weapon, a.attack_type, a.damage[0].formula, a.damage[0].damage_type, (a.traits ?? []).map((t) => [t.name, t.value].filter(Boolean).join(' ').toLowerCase()).sort()]);
  assert.deepEqual(extra('1e2c'), [['tusks', 'melee', '1d6+4', 'piercing', ['finesse', 'unarmed']]]);
  assert.deepEqual(extra('e89f'), [['claw', 'melee', '1d4+4', 'slashing', ['agile', 'finesse', 'unarmed']]]);
  assert.deepEqual(extra('babf'), [['claw', 'melee', '1d6+4', 'slashing', ['grapple', 'unarmed']]]);
  const [pod] = extra('3c17');
  assert.deepEqual(pod.slice(0, 4), ['seedpod', 'ranged', '1d4', 'bludgeoning'], 'no Strength on a ranged attack');
  assert.ok(pod[4].some((t) => /30/.test(t)), 'its range increment');
  for (const [pick, die, type, traits] of [['claw', 4, 'slashing', ['agile', 'finesse', 'unarmed', 'versatile p']], ['hoof', 6, 'bludgeoning', ['finesse', 'unarmed']], ['jaws', 6, 'piercing', ['finesse', 'unarmed']], ['tail', 4, 'bludgeoning', ['agile', 'finesse', 'unarmed']]])
    assert.deepEqual(extra('c76e4b', [['attack', pick]]), [[pick, 'melee', `1d${die}+4`, type, traits]], pick);
  assert.deepEqual(extra('c76e4b'), [], 'none until one is chosen');
  const fists = (start) => strikesOf(on(start)).filter((a) => a.weapon === 'fist').map((a) => a.traits.map((t) => t.name.toLowerCase()).sort());
  assert.deepEqual(fists('2f42'), [['agile', 'finesse', 'shove', 'unarmed']]);
  assert.ok(fists('6c2d')[0].includes('nonlethal') && !fists('6c2d')[0].includes('shove'));
});

test('weapon dice: Titan Slinger on a sling only, Grasping Reach on a melee weapon only', () => {
  const die = (start, s, { group, name = 'made' } = {}, weapon = ARMS[1]) => {
    const p = JSON.parse(JSON.stringify(weapon));
    Object.assign(p, { name, 'entry-id': `made-die-${name}`, 'game-id': `made-die-${name}` });
    if (group) p.stat_block.offense.weapon_modes[0].weapon_group.name = group;
    published.set(p['entry-id'], p);
    const r = on(start, 1, [], [equip(p)]);
    return r.when(s, r.graph.names().find((n) => n.startsWith(`strikes.${id(40)}.`) && n.endsWith('.damage.0.die')));
  };
  const large = { against: 'Large or larger creatures' };
  assert.deepEqual([die('59a6', large, { group: 'Sling', name: 'sling' }), die('59a6', large)], [2, 0]);
  const grasp = { situation: 'in an extended two-handed grasp, a two-handed weapon without reach that deals at least 1d6' };
  assert.deepEqual([die('430f', grasp, { name: 'blade' }, ARMS[0]), die('430f', grasp)], [-2, 0]);
});

test('saves, skills and Speed of the second batch', () => {
  const at = (start, s, ...nodes) => { const r = on(start); return nodes.map((n) => r.when(s, n)); };
  const saves = ['saves.fortitude', 'saves.reflex', 'saves.will'];
  for (const start of ['5d52', 'eae9']) assert.deepEqual(at(start, { against: 'emotion effects' }, ...saves), [1, 1, 1], start);
  assert.deepEqual(at('dd2c', { against: 'mental effects' }, ...saves), [0, 0, 1], 'Called');
  assert.deepEqual(at('6542', { against: 'sleep effects, and effects that cause or alter dreams' }, ...saves), [2, 2, 2], 'Dream May');
  for (const [start, name] of [['f0bb', 'Leshy'], ['db74', 'Orc']]) assert.deepEqual(at(start, { situation: `with ${name} Superstition, against a spell or magical effect` }, ...saves), [1, 1, 1], name);
  const fist = on('ea5b').graph.names().find((n) => /^strikes\..*\.attack$/.test(n));
  assert.deepEqual(at('ea5b', { situation: 'to Escape' }, 'skills.acrobatics', 'skills.athletics', fist, 'skills.stealth'), [1, 1, 1, 0], 'Musetouched');
  assert.deepEqual(at('71a6', { situation: 'for initiative' }, 'skills.deception'), [1], 'Harmlessly Cute');
  assert.deepEqual(at('7e00', { situation: 'to Craft holy water using your blood as one of the ingredients' }, 'skills.crafting'), [4]);
  // Anchoring Roots: +2, and +4 with the Root Leshy heritage given too.
  const anchored = { situation: 'while anchored, for your DC against Reposition, Shove, or Trip' };
  assert.deepEqual([on('d6ed'), on(['d6ed', '7548'])].map((r) => ['saves.fortitude', 'saves.reflex', 'saves.will'].map((n) => r.when(anchored, n))), [[2, 2, 0], [4, 4, 0]]);
  // Nimble Hooves with Nimble Elf is 5 feet, not 10; with Fleet, a general feat, it is 10.
  const bare = on('6c2d').n('speed');
  assert.deepEqual([['0121'], ['b046'], ['0121', 'b046'], ['0121', '594b']].map((s) => on(s).n('speed') - bare), [5, 5, 5, 10]);
  for (const t of ['acid', 'cold', 'electricity', 'fire', 'sonic']) assert.equal(on('7439', 5, [['damage', t]]).n(`resistances.${t}`), 5, t);
});

test('a success becomes a critical success on the printed saves only, against the printed effects only', () => {
  const up = (start, more, degree = 15) => ['fortitude', 'reflex', 'will'].map((s) => degreeOf({ total: degree, dc: 15, die: 10, adjustments: on(start).held[`degrees.saves.${s}`], ...more }));
  const [yes, no] = ['critical_success', 'success'];
  for (const start of ['5d52', 'eae9']) assert.deepEqual([up(start, { traits: ['emotion'] }), up(start, {}), up(start, { traits: ['emotion'] }, 14)], [[yes, yes, yes], [no, no, no], ['failure', 'failure', 'failure']], start);
  const control = ['effects that would control you'];
  assert.deepEqual([up('dd2c', { traits: ['mental'], against: control }), up('dd2c', { traits: ['mental'] }), up('dd2c', { against: control })], [[no, no, yes], [no, no, no], [no, no, no]], 'Called');
  assert.deepEqual([up('6f75', { against: ['effects that would make you grabbed, immobilized, or restrained'] }), up('6f75', {})], [[yes, yes, yes], [no, no, no]], 'Unfettered Halfling');
});

test('innate spells once a day, darkvision, languages and the feats given', () => {
  assert.deepEqual(innate(on('22ff', 5)), [['Arcane', [[undefined, 1, [['charm', 1463]]]]]]);
  for (const [name, aonid] of [['bless', 1451], ['bane', 1447]]) assert.deepEqual(innate(on('16ff', 5, [['spell', name]])), [['Divine', [[undefined, 1, [[name, aonid]]]]]]);
  for (const start of ['4743', '48c3', '27c1']) assert.ok(on(start).held.senses.some((e) => e.id === 'darkvision'), start);
  assert.match(says(on('48c3'), 'Orc Sight'), /black and white/);
  assert.ok(on('ace3').held.languages.some((e) => e.id === 'empyrean') && on('ace3').open.includes(`${id(1)}/multilingual/languages`), 'Angelkin');
  for (const [start, grant] of [['71a6', 'shameless-request'], ['d6ed', 'steady-balance'], ['28d8', 'charming-liar'], ['19d4', 'diehard'], ['7db3', 'lie-to-me'], ['1bf1', 'impressive-performance'], ['c758', 'additional-lore'], ['9fb4', 'adopted-ancestry']])
    assert.ok(on(start).applications.some((a) => a.path === `${id(1)}/${grant}`), start);
});

test('picked feats and heritages: each takes what print offers and marks the rest', () => {
  const made_ = (name, type, traits, extra = {}) => {
    const p = { name, type, 'entry-id': `made-pick-${name}`, 'game-id': `made-pick-${name}`, [type]: { level: 1, text: '', traits: traits.map((t) => ({ name: t })), ...extra } };
    published.set(p['entry-id'], p);
    return p;
  };
  const ok = (start, slot, p, level, more) => !on(start, level, [[slot, p]], more).marks.some((m) => m.code === 'not_offered' || m.slot === `${id(1)}/${slot}` && m.kind !== 'info');
  const general = (name) => made_(name, 'feat', ['General', 'Skill']);
  assert.deepEqual([ok('0289', 'feat', general('Train Animal')), ok('0289', 'feat', general('Fleet'))], [true, false], 'Beast Trainer');
  assert.deepEqual([ok('152a', 'feat', general('Quick Jump')), ok('152a', 'feat', general('Cat Fall'))], [true, false], 'Pitborn');
  const elf = made_('Cavern Elf', 'heritage', [], { ancestry: { name: 'Elf' } });
  const dwarf = made_('Forge Dwarf', 'heritage', [], { ancestry: { name: 'Dwarf' } });
  assert.deepEqual([ok('8c77', 'elf-heritage', elf), ok('8c77', 'elf-heritage', dwarf)], [true, false], 'Elf Atavism');
  assert.deepEqual([ok('ac30', 'lineage-feat', made_('Lin', 'feat', ['Nephilim', 'Lineage']), 5), ok('ac30', 'lineage-feat', made_('Hag', 'feat', ['Changeling', 'Lineage']), 5)], [true, false], 'Scion of Many Planes');
  // Cultural Adaptability: the adopted ancestry's feats, not your own ancestry's.
  const adopted = [{ kind: 'choice', id: id(30), v: 1, params: { slot: `${id(1)}/adopted-ancestry/ancestry`, pick: { value: 'gnome' } } }];
  const own = F1.steps.length && on('6c2d').held['ancestry.feat_traits'][0].id;
  assert.notEqual(own, 'gnome');
  assert.deepEqual([ok('9fb4', 'ancestry-feat', made_('G', 'feat', ['Gnome']), 5, adopted), ok('9fb4', 'ancestry-feat', made_('O', 'feat', [own]), 5, adopted)], [true, false]);
});
