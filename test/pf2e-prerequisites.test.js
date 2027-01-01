// Feat prerequisites (fc82.57, pf2e/prerequisites.js), on the real root with copies of published records and made-up feats.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { readPrerequisite, withPrerequisites } from '../pf2e/prerequisites.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const [BARD, CLERIC, FIGHTER, WIZARD] = ['bard', 'cleric', 'fighter', 'wizard'].map((n) => read(`classes/player_core/${n}`));
const [ENIGMA, POLYMATH, CLOISTERED, WARPRIEST] = ['enigma', 'polymath', 'cloistered_cleric', 'warpriest'].map((n) => read(`subclasses/player_core/${n}`));
const OLD_ENIGMA = read('subclasses/core_rulebook/enigma');
const F = Object.fromEntries('warpriests_armor versatile_performance multifarious_muse bardic_lore martial_performance song_of_strength loremasters_etude ritual_researcher call_wizardly_tools domain_initiate'.split(' ').map((n) => [n, read(`feats/player_core/${n}`)]));
// No rules yet, so what they give isn't on the sheet.
const [BARBARIAN, CHAMPION, MONK] = ['barbarian', 'champion', 'monk'].map((n) => read(`classes/player_core_2/${n}`));
const [CATFOLK_LORE, ADRENALINE_RUSH] = [{ ...read('feats/player_core_2/catfolk_lore'), 'entry-id': '00000000-0000-4000-8000-0000000c4a3e' }, read('feats/player_core_2/adrenaline_rush')];
const UNREAD = { ...CHAMPION, 'entry-id': '00000000-0000-4000-8000-0000000c4a3b' }; // a class whose deity trains a skill, with no rules of ours
const UNREAD_BARBARIAN = { ...BARBARIAN, 'entry-id': '00000000-0000-4000-8000-0000000c4a3d' };
const UNREAD_MONK = { ...MONK, 'entry-id': '00000000-0000-4000-8000-0000000c4a3c' };
const published = new Map([BARBARIAN, UNREAD_BARBARIAN, CHAMPION, UNREAD, MONK, UNREAD_MONK, CATFOLK_LORE, ADRENALINE_RUSH, BARD, CLERIC, FIGHTER, WIZARD, ENIGMA, POLYMATH, CLOISTERED, WARPRIEST, OLD_ENIGMA, read('weapons/player_core/fist'), ...Object.values(F)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), published.get(ref.entry_id).overlay ?? overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH000000000000000${String(n).padStart(4, '0')}`;
const CLASS = id(2);

let made = 0;
const link = (name, obj, aonid) => ({ name, 'game-obj': obj, aonid, type: 'link' });
// A made-up feat: every *name* links as links says, else as a feat. overlay: its rules, {} for one that's read and has none.
function feat(name, prerequisite, { links = [], level = 1, traits = ['General'], aonid = 90000 + made, alternate, overlay = {}, text = '' } = {}) {
  const names = [...(prerequisite ?? '').matchAll(/\*([^*]+)\*/g)].map((m) => m[1]);
  const p = { name, type: 'feat', aonid, 'game-obj': 'Feats', 'entry-id': `00000000-0000-4000-8000-${String(made++).padStart(12, '0')}`, 'game-id': '0'.repeat(32), sources: [{ name: 'Player Core', page: 1 }],
    ...(alternate ? { alternate_link: { 'game-obj': 'Feats', aonid: alternate } } : {}), overlay,
    feat: { level, text, traits: traits.map((t) => ({ name: t })), ...(prerequisite ? { prerequisite } : {}), links: [...links, ...names.filter((n) => !links.some((l) => l.name === n)).map((n) => link(n, 'Feats', 1))] } };
  published.set(p['entry-id'], p);
  return p;
}
// picks: [slot, pick], '$' for the class; the first pick of picks is step 10.
function character(cls, { level = 1, picks = [], steps = [] } = {}) {
  const all = [[1, 'root/level', { number: level }], [2, 'root/class', cls], ...picks.map(([slot, p], i) => [10 + i, slot, p])];
  return withPrerequisites(build(ROOT, [...all.map(([n, slot, p]) => ({ kind: 'choice', id: id(n), v: 1, params: { slot: slot.replace('$', CLASS), pick: p.sources ? refOf(p) : p } })), ...steps], recordFor, { registry: REGISTRY, lists: LISTS }));
}
const lacks = (r) => r.marks.filter((m) => m.code === 'prerequisite').map((m) => m.text);
const unread = (r) => r.prerequisites.flatMap((p) => p.unread);
const checks = (r) => [lacks(r), unread(r)];
const general = (n) => `$/general-feat-${n}`;
const skill = (n) => `$/skill-feat-${n}`;

test('Warpriest\'s Armor on a Cloistered Cleric: a rule mark with the printed words, and it stays; a warpriest has none', () => {
  const take = (doctrine) => character(CLERIC, { level: 13, picks: [['$/doctrine/doctrine', doctrine], ['$/cleric-feat-2', F.warpriests_armor]] });
  const r = take(CLOISTERED);
  assert.deepEqual(r.marks.filter((m) => m.code === 'prerequisite'), [{ code: 'prerequisite', app: id(11), text: 'warpriest doctrine', kind: 'rule' }]);
  assert.equal(r.steps.find((s) => s.id === id(11)).status, 'applied');
  assert.deepEqual(checks(take(WARPRIEST)), [[], []]);
  // What it gives is red on the sheet.
  const { paths } = characterDocument(r, { name: 'X' });
  assert.ok(Object.entries(paths).some(([p, x]) => p.startsWith('/character/proficiencies/armor') && x.rule?.some(({ apps }) => apps.includes(id(11)))));
});

test('ranks: by the level the feat was taken, and an increase at that level counts', () => {
  const needs = feat('Needs', 'expert in *Religion*');
  const at = (level, feats, increase) => character(CLERIC, { level, picks: [[feats, needs], ...(increase ? [[`$/skill-increase-${increase}`, { value: 'religion' }]] : [])] });
  assert.deepEqual([at(2, skill(2)), at(3, general(3), 3), at(3, skill(2), 3), at(20, skill(2), 3)].map(lacks), [['expert in Religion'], [], ['expert in Religion'], ['expert in Religion']]);
  assert.deepEqual(lacks(character(CLERIC, { level: 3, picks: [[general(3), feat('Alert', 'expert in Perception')]] })), ['expert in Perception']);
  assert.deepEqual(lacks(character(FIGHTER, { level: 3, picks: [[general(3), feat('Alert', 'expert in Perception; expert in martial weapons')]] })), []);
  assert.deepEqual(lacks(character(CLERIC, { level: 3, picks: [[general(3), feat('Sailor', 'trained in *Sailing Lore*')]] })), ['trained in Sailing Lore']);
});

test("a feat with a part for each of several classes: yours alone, or not checked when none is yours", () => {
  const F1 = feat('Opening Stance', undefined);
  const both = () => feat('Many Styles', '[Fighter] *Opening Stance*; [Monk] *Reflexive Stance*');
  const at = (cls, ...more) => checks(character(cls, { level: 2, picks: [...more.map((f) => ['$/fighter-feat-1', f]), [skill(2), both()]] }));
  assert.deepEqual([at(FIGHTER), at(FIGHTER, F1)], [[['[Fighter] Opening Stance'], []], [[], []]]);
  assert.deepEqual(at(CLERIC), [[], ['[Fighter] Opening Stance', '[Monk] Reflexive Stance']]);
  // A part with no class is everyone's.
  assert.deepEqual(checks(character(FIGHTER, { level: 2, picks: [[skill(2), feat('Warden', '[Champion] *divine ally*; [Fighter] *Opening Stance*; expert in *Religion*')]] })), [['[Fighter] Opening Stance; expert in Religion'], []]);
});

test('attributes: a modifier, or a legacy score, at the level the feat was taken', () => {
  const boosts = (n) => [`root/boosts-${n}`, { value: 'str' }];
  const at = (needs, slot, ...more) => lacks(character(CLERIC, { level: 5, picks: [...more.map(boosts), [slot, feat('Strong', needs)]] }));
  assert.deepEqual([at('Strength +1', skill(2), 1), at('Strength 12', skill(2), 1), at('Strength 14', skill(2), 1)], [[], [], ['Strength 14']]);
  assert.deepEqual(at('Strength +2', general(3), 1, 5), ['Strength +2'], 'the boost at 5th came after');
  const strong = feat('Boosted', 'Strength +1', { overlay: { effects: [{ target: 'boosts.str', value: 1 }] } });
  assert.deepEqual([lacks(character(CLERIC, { level: 3, picks: [[general(3), strong]] })), lacks(character(CLERIC, { level: 7, picks: [[general(7), strong], [general(3), feat('Strong', 'Strength +1')]] }))], [[], ['Strength +1']], 'one at the same level counts, a later one doesn\'t');
  assert.deepEqual(lacks(character(CLERIC, { level: 6, picks: [boosts(1), boosts(5), [skill(6), feat('Strong', 'Strength +2')]] })), []);
});

test('feats: by either edition\'s id or by name, never itself, a crossed-out one or a later one', () => {
  const base = feat('Base', undefined, { aonid: 700, alternate: 70 });
  const after = (l) => feat('After', '*Base*', { links: [link('Base', 'Feats', l)] });
  const run = (needs, first = general(3), second = skill(4), steps = []) => checks(character(CLERIC, { level: 7, picks: [[first, base], [second, needs]], steps }));
  assert.deepEqual([run(after(700)), run(after(70)), run(after(9))], [[[], []], [[], []], [[], []]]);
  assert.deepEqual(run(after(700), general(7)), [['Base'], []], 'taken at 7th, needed at 4th');
  const other = feat('Renamed', '*Old Base*', { links: [link('Old Base', 'Feats', 70)] });
  assert.deepEqual(run(other), [[], []]);
  assert.deepEqual(run(after(700), general(3), skill(4), [{ kind: 'cross', id: id(50), v: 1, params: { on: { app: id(10) } } }]), [['Base'], []]);
  const self = feat('Self', '*Self*', { aonid: 800, links: [link('Self', 'Feats', 800)] });
  assert.deepEqual(lacks(character(CLERIC, { level: 3, picks: [[general(3), self]] })), ['Self']);
});

test('lists: or needs one, and and commas all; what isn\'t read is never marked, and is given back', () => {
  const take = (needs, links) => checks(character(CLERIC, { level: 3, picks: [[general(3), feat('X', needs, { links })]] }));
  assert.deepEqual(take('trained in *Arcana*, *Nature*, or *Religion*'), [[], []]);
  assert.deepEqual(take('trained in *Arcana* or *Nature*'), [['trained in Arcana or Nature'], []]);
  assert.deepEqual(take('trained in *Religion* and *Arcana*'), [['trained in Religion and Arcana'], []]);
  assert.deepEqual(take('*Nope*, or a familiar'), [[], ['Nope, or a familiar']]);
  assert.deepEqual(take('trained in *Religion*, or a familiar'), [[], []]);
  assert.deepEqual(take('*Nope*; at least 100 years old'), [['Nope'], ['at least 100 years old']]);
  // Read as "and", the second would want both of Arcana and Nature.
  for (const t of ['trained in *Religion* and at least one of *Arcana* and *Nature*', '*Nope*, or *Nope* and *Nope*', '[Fighter] *Nope*', 'trained in *Lore*', 'trained in *hand crossbow*', '**heal**', '*darkvision*']) {
    assert.deepEqual(take(t, [link('darkvision', 'Rules', 1), link('hand crossbow', 'Weapons', 2)]), [[], [t.replaceAll('*', '')]], t);
  }
  assert.deepEqual(take('trained in either *Religion* or *Arcana*'), [[], []]);
  for (const t of ['trained in either *Religion* or *Arcana*, expert in the other', 'trained in *Arcana* as well as either *Religion*, or *Nature*', 'trained in *Arcana*, or *Religion*, depending on bloodline']) assert.deepEqual(take(t), [[], [t.replaceAll('*', '')]], t);
  assert.deepEqual(take('*Religion*'), [[], ['Religion']], 'a skill with no rank');
  const long = Date.now(); readPrerequisite({ prerequisite: `a${' '.repeat(100000)}b` }); assert.ok(Date.now() - long < 500, 'spaces cost nothing');
  assert.deepEqual(['', ' ; ', undefined, 4, null].map((prerequisite) => readPrerequisite({ prerequisite })), [[], [], [], [], []]);
  assert.deepEqual(readPrerequisite({ prerequisite: '*x*', links: [null, 3] }), [{ text: '*x*', any: false, atoms: [undefined] }].map(({ text }) => ({ text })));
});

test('class features by name: one we have a record of can be missing; one we don\'t is not known', () => {
  const tools = (cls) => checks(character(cls, { level: 4, picks: [[general(3), F.call_wizardly_tools]] }));
  assert.deepEqual([tools(WIZARD), tools(CLERIC)], [[[], []], [['arcane bond'], []]]);
  // A feat's link can name what a class has as a feature (Immediate Rebuke's Reactive Strike).
  const strike = (cls) => checks(character(cls, { level: 3, picks: [[general(3), feat('X', '*Reactive Strike*')]] }));
  assert.deepEqual([strike(FIGHTER), strike(CLERIC)], [[[], []], [['Reactive Strike'], []]]);
  assert.deepEqual(checks(character(CLERIC, { level: 3, picks: [[general(3), feat('X', '*offensive boost*', { links: [link('offensive boost', 'Classes', 56)] })]] })), [[], ['offensive boost']]);
});

test('something with no rules yet that names what\'s missing leaves it unread', () => {
  const vague = feat('Vague', undefined, { overlay: null, text: 'You gain the Base feat, choose a muse, and become trained in Arcana.' });
  const take = (first, needs, links) => checks(character(CLERIC, { level: 3, picks: [[skill(2), first], [general(3), feat('X', needs, { links })]] }));
  const plain = feat('Plain', undefined);
  for (const [needs, links] of [['*Base*'], ['trained in *Arcana*'], ['*maestro muse*', [link('maestro muse', 'Muses', 2)]]]) {
    assert.deepEqual([take(vague, needs, links), take(plain, needs, links)], [[[], [needs.replaceAll('*', '')]], [[needs.replaceAll('*', '')], []]], needs);
  }
});

test('an unread item that says it trains you leaves that rank unread; one that doesn\'t, marked (fc82.100)', () => {
  const take = (text) => {
    const p = { name: 'Band', type: 'equipment', aonid: 90900, 'game-obj': 'Equipment', 'entry-id': `00000000-0000-4000-9000-${String(made++).padStart(12, '0')}`, 'game-id': '1'.repeat(32), sources: [{ name: 'GM Core', page: 1 }],
      stat_block: { subtype: 'equipment', level: 1, traits: [{ name: 'Magical' }], text } };
    published.set(p['entry-id'], p);
    return checks(character(CLERIC, { level: 3, picks: [[general(3), feat('X', 'trained in *Arcana*')]], steps: [{ kind: 'equip', id: id(40), v: 1, params: { item: refOf(p) } }] }));
  };
  assert.deepEqual(take('You become trained in Arcana while you wear it.'), [[], ['trained in Arcana']]);
  assert.deepEqual(take('It glows.'), [['trained in Arcana'], []]);
});

test('the feat\'s own words don\'t make it unread, nor a later one\'s; a not_encoded line about the rank does', () => {
  const own = (overlay, text = '') => checks(character(CLERIC, { level: 3, picks: [[general(3), feat('X', 'trained in *Arcana*', { overlay, text })]] }));
  assert.deepEqual([own(null, 'You recall Arcana lore.'), own({ not_encoded: ['X: you must be trained in Arcana'] })], [[['trained in Arcana'], []], [['trained in Arcana'], []]]);
  const beside = (line, slot = skill(2), level = 7) => checks(character(CLERIC, { level, picks: [[slot, feat('Y', undefined, { overlay: { not_encoded: [line] } })], [general(3), feat('X', 'trained in *Arcana*')]] }));
  assert.deepEqual([beside('Y: "you become trained in Arcana"'), beside('Y: "you become trained in Arcana"', general(7)), beside('Y: a +1 to Arcana')], [[[], ['trained in Arcana']], [['trained in Arcana'], []], [['trained in Arcana'], []]]);
});

test('a rank that a feat or class with no rules yet may give is unread; one it only mentions is marked', () => {
  const after = (first, needs, slot = general(3)) => checks(character(CLERIC, { level: 19, picks: [[slot, first], [general(19), feat('X', needs)]] }));
  const some = (text) => feat('Some', undefined, { overlay: null, text });
  const [marked, open] = [(t) => [[t], []], (t) => [[], [t]]];
  assert.deepEqual(after(CATFOLK_LORE, 'trained in *Crafting*'), open('trained in Crafting'), 'a skill of your choice');
  assert.deepEqual(after(ADRENALINE_RUSH, 'master in *Athletics*'), marked('master in Athletics'), 'Athletics, and no rank');
  assert.deepEqual(after(some('Choose Crafting or Arcana. You become an expert in it.'), 'expert in *Crafting*'), open('expert in Crafting'), 'the sentence before');
  assert.deepEqual(after(some('You will be a legendary hero. Your saves are good.'), 'legendary in Will saves'), marked('legendary in Will saves'), 'the verb isn\'t the save');
  assert.deepEqual(after(some('Your proficiency rank in heavy armor increases to master.'), 'master in medium armor'), marked('master in medium armor'), 'another armor');
  assert.deepEqual(after(some('Your proficiency rank in one weapon increases to master.'), 'master in martial weapons'), open('master in martial weapons'), 'it doesn\'t say which');
  assert.deepEqual(after(some('You gain a skill feat while an expert guides you.'), 'trained in *Crafting*'), marked('trained in Crafting'), 'a skill feat is no skill');
});

test('a class with no rules yet: a rank its features give, by the level it gives it, is never marked', () => {
  const at = (cls, level, needs) => checks(character(cls, { level: 19, picks: [[general(level), feat('X', needs)]] })).map((x) => x.length).join('');
  assert.deepEqual([at(UNREAD_BARBARIAN, 19, 'master in Fortitude saves'), at(UNREAD_BARBARIAN, 7, 'master in Fortitude saves'), at(UNREAD_BARBARIAN, 3, 'master in Fortitude saves')], ['01', '01', '10'], 'Juggernaut is 7th');
  assert.deepEqual([at(BARBARIAN, 7, 'master in Fortitude saves'), at(BARBARIAN, 3, 'master in Fortitude saves')], ['00', '10'], 'the Barbarian has its rules (fc82.98.3)');
  assert.deepEqual([at(UNREAD_BARBARIAN, 19, 'expert in martial weapons'), at(UNREAD, 19, 'master in medium armor'), at(UNREAD, 19, 'trained in *Crafting*')], ['01', '01', '01']);
  assert.deepEqual([at(CHAMPION, 19, 'master in medium armor'), at(CHAMPION, 19, 'expert in *Crafting*')], ['00', '10'], 'the Champion has its rules (fc82.98.1)');
  for (const save of ['Fortitude', 'Reflex', 'Will']) assert.deepEqual([at(UNREAD_MONK, 19, `legendary in ${save} saves`), at(MONK, 19, `legendary in ${save} saves`)], ['01', '10'], `${save}: "the chosen saving throw"; the Monk has its rules (fc82.98.2), and none is chosen here`);
  assert.equal(at(MONK, 19, 'expert in heavy armor'), '10');
});

test('a link with no id matches by name only; a name matches in any case', () => {
  const plain = feat('Plain');
  const take = (needs, l) => checks(character(CLERIC, { level: 3, picks: [[skill(2), plain], [general(3), feat('X', needs, { links: [l] })]] }));
  assert.deepEqual([take('*Other*', { name: 'Other', 'game-obj': 'Feats' }), take('*plain*', link('Plain', 'Feats', 5))], [[['Other'], []], [[], []]]);
});

test('the muse, by either edition\'s; Multifarious Muse adds the one its feat requires', () => {
  const etude = (muse, more = []) => lacks(character(BARD, { level: 4, picks: [['$/muse/muse', muse], ...more] }));
  const take = [['$/bard-feat-2', F.loremasters_etude]];
  assert.deepEqual([etude(ENIGMA, take), etude(OLD_ENIGMA, take), etude(POLYMATH, take)], [[], [], ['enigma muse']]);
  // The pick itself (step 12) has its muse; so does a warrior's feat at 4th, but not one at 2nd.
  const many = [['$/bard-feat-2', F.multifarious_muse], [`${id(11)}/feat`, F.martial_performance]];
  assert.deepEqual([etude(ENIGMA, [...many, ['$/bard-feat-4', F.song_of_strength]]), etude(ENIGMA, [...many, ['$/bard-feat-4', feat('Y', '*maestro muse*', { links: [link('maestro muse', 'Muses', 2)] })]])], [[], ['maestro muse']]);
  const crossed = character(BARD, { level: 4, picks: [['$/muse/muse', ENIGMA], ...many, ['$/bard-feat-4', F.song_of_strength]], steps: [{ kind: 'cross', id: id(50), v: 1, params: { on: { app: id(11) } } }] });
  assert.ok(lacks(crossed).includes('warrior muse'), 'a crossed-out one gives none');
  assert.deepEqual(etude(ENIGMA, [['$/bard-feat-4', F.multifarious_muse], [`${id(11)}/feat`, F.martial_performance], ['$/bard-feat-2', F.song_of_strength]]), ['warrior muse']);
});

test('Versatile Performance: Performance\'s rank for a skill feat\'s social skill, and for nothing else', () => {
  const take = (needs, traits, muse = POLYMATH) => lacks(character(BARD, { level: 3, picks: [['$/muse/muse', muse], ['$/skill-increase-3', { value: 'performance' }], [general(3), feat('X', needs, { traits })]] }));
  assert.deepEqual(take('expert in *Diplomacy*', ['General', 'Skill']), []);
  assert.deepEqual([take('expert in *Diplomacy*', ['General']), take('expert in *Society*', ['General', 'Skill']), take('expert in *Diplomacy*', ['General', 'Skill'], ENIGMA)], [['expert in Diplomacy'], ['expert in Society'], ['expert in Diplomacy']]);
});

test('a temporary rank and a feat for the day count only for a daily pick, which is checked as of now', () => {
  const tide = feat('Tide', undefined, { overlay: { effects: [{ target: 'rank.skills.arcana', op: 'rank', value: 1, temporary: true }] } });
  const [base, needs] = [feat('Day Base', undefined, { traits: ['Fighter'] }), feat('Day Needs', '*Day Base*', { traits: ['Fighter'] })];
  const arcane = feat('Arcane', 'trained in *Arcana*', { traits: ['Fighter'] });
  const [first, second] = ['$/combat-flexibility/feat', '$/improved-flexibility/feat'];
  const run = (...picks) => lacks(character(FIGHTER, { level: 15, picks }));
  assert.deepEqual([run([general(3), tide], [general(7), arcane]), run([general(3), tide], [first, arcane])], [['trained in Arcana'], []]);
  assert.deepEqual([run([first, base], [second, needs]), run([second, base], [first, needs]), run([first, base], [general(15), needs])], [[], ['Day Base'], ['Day Base']]);
  assert.deepEqual(run([general(15), base], [first, needs]), [], 'as of now, not of the slot\'s 9th level');
});

test('only a person\'s pick is checked: not a grant, and not one given, which has its own mark', () => {
  const given = character(CLERIC, { level: 4, steps: [{ kind: 'give', id: id(40), v: 1, params: { record: refOf(F.warpriests_armor) } }] });
  assert.deepEqual([checks(given), given.marks.map((m) => m.code)], [[[], []], ['given']]);
  const granting = feat('Granting', undefined, { overlay: { grants: [{ id: 'x', level: 1, ref: refOf(F.song_of_strength) }] } });
  assert.deepEqual(checks(character(CLERIC, { level: 3, picks: [[general(3), granting]] })), [[], []]);
  // The step's why goes with the mark, and build()'s own result isn't changed.
  const steps = [{ kind: 'choice', id: id(1), v: 1, params: { slot: 'root/level', pick: { number: 3 } } }, { kind: 'choice', id: id(2), v: 1, params: { slot: 'root/class', pick: refOf(CLERIC) } }, { kind: 'choice', id: id(3), v: 1, params: { slot: `${CLASS}/general-feat-3`, pick: refOf(feat('Z', '*Nope*')), why: 'the GM said so' } }];
  const built = build(ROOT, steps, recordFor, { registry: REGISTRY, lists: LISTS });
  assert.equal(withPrerequisites(built).marks.at(-1).why, 'the GM said so');
  assert.ok(!built.marks.some((m) => m.code === 'prerequisite') && built.prerequisites === undefined);
});
