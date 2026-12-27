// fc82.6 (doc 14 §6): what an ancestry's printed fields give, built on the real root against copies of the published
// records (test/fixtures/character/published), so an overlay never repeats a number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from '../src/build.js';
import { Registry } from '../src/registry.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, printedRules } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const ELF = read('ancestries/player_core/elf');
const HUMAN = read('ancestries/player_core/human');
const ANIMAL = read('ancestries/howl_of_the_wild/awakened_animal');
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const REGISTRY = new Registry();
for (const [id, fn] of Object.entries(MODULES)) REGISTRY.addModule(id, fn);
const LISTS = { languages: ['common', 'draconic', 'dwarven', 'elven', 'fey', 'gnomish', 'goblin', 'halfling', 'jotun', 'kholo', 'orcish', 'sakvroth', 'empyrean', 'necril'] };

const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'] });
const HERITAGES = Object.fromEntries(['skilled_human', 'versatile_human', 'ancient_elf', 'arctic_elf', 'cavern_elf', 'seer_elf', 'whisper_elf',
  'woodland_elf', 'aiuvarin'].map((h) => [h, read(`heritages/player_core/${h}`)]).concat([['dhampir', read('heritages/player_core_2/dhampir')]]));
const { cavern_elf: CAVERN, aiuvarin: AIUVARIN, skilled_human: SKILLED } = HERITAGES;
const records = new Map([ELF, HUMAN, ANIMAL, ...Object.values(HERITAGES)].map((p) => [p['entry-id'], mergeOverlay(p, overlayFor({ entry_id: p['entry-id'] }))]));
// Stand-ins by id: ancestry feats, and a heritage giving a climb Speed and two cold resistances.
for (const r of [{ id: 'elf-feat', type: 'feat', level: 1, traits: ['elf'] }, { id: 'toughness', type: 'feat', level: 1, traits: ['general'] },
  { id: 'fighter-dedication', type: 'feat', level: 2, traits: ['archetype', 'dedication', 'multiclass'] }, { id: 'human-feat', type: 'feat', level: 1, traits: ['human'] },
  { id: 'aiuvarin-feat', type: 'feat', level: 1, traits: ['aiuvarin'] },
  // Two climb Speeds give the faster; an untyped increase adds to it.
  { id: 'climber', type: 'heritage', effects: [{ target: 'speed.climb', value: 20, bonus_type: 'speed' }, { target: 'speed.climb', value: 10, bonus_type: 'speed' },
    { target: 'speed.climb', value: 5 }, { target: 'speed', value: 40, bonus_type: 'speed' }, { target: 'resistances.cold', value: 1, bonus_type: 'resistance' }, { target: 'resistances.cold', value: 3, bonus_type: 'resistance' }] }]) records.set(r.id, r);
const recordFor = (ref) => (ref?.id === ROOT.id ? ROOT : records.get(ref?.entry_id ?? ref?.id) ?? null);
let n = 0;
const step = (slot, pick) => ({ kind: 'choice', id: `s${String(++n).padStart(3, '0')}`, v: 1, params: { slot, pick } });
// A level 1 character of an ancestry, with more steps on its application (the ancestry step's id).
function character(published, more = () => [], root = [], level = 1) {
  n = 0;
  const anc = step('root/ancestry', refOf(published));
  const steps = [step('root/level', { number: level }), anc, ...more((slot, value) => step(`${anc.id}/${slot}`, { value })), ...root.map(([slot, pick]) => step(`root/${slot}`, pick))];
  const r = build(ROOT, steps, recordFor, { registry: REGISTRY, lists: LISTS });
  const v = (node) => r.graph.resolve(node);
  return { ...r, v, mine: r.open.filter((o) => o.startsWith(`${anc.id}/`)).map((o) => o.slice(anc.id.length + 1)).sort(), boosts: Object.fromEntries(['str', 'dex', 'con', 'int', 'wis', 'cha'].map((a) => [a, v(`attributes.${a}`)])) };
}
const codes = (r) => r.marks.map((m) => [m.code, m.slot?.split('/')[1], m.reason].filter(Boolean));

test('Elf (Player Core): Hit Points 6, Speed 30, Dex and Int boosted, Con flawed, its name as ancestry.trait', () => {
  const { nodes, effects, choices } = printedRules(ELF);
  assert.deepEqual(effects.filter((e) => !e.target.startsWith('boosts.')), [
    { target: 'ancestry.feat_traits', op: 'add', entry: { id: 'elf', name: 'Elf' } }, { target: 'hp_max', value: 6 }, { target: 'speed', value: 30, bonus_type: 'speed' }]);
  assert.equal(nodes['ancestry.trait'].data.value, 'elf');
  assert.deepEqual(choices.map((c) => c.id), ['boosts', 'alternate', 'alternate_boosts', 'voluntary_flaws', 'languages']);
  // A free boost may go to the flawed attribute, not to a boosted one; a voluntary flaw never doubles a flaw.
  assert.deepEqual(choices[0].options, ['str', 'con', 'wis', 'cha']);
  assert.deepEqual(choices[3].options, ['str', 'dex', 'int', 'wis', 'cha']);
  // The printed choices, then Player Core's common languages (p. 89).
  assert.deepEqual(choices[4].options.slice(0, 7), ['draconic', 'empyrean', 'fey', 'gnomish', 'goblin', 'kholo', 'orcish']);
  assert.ok(choices[4].options.includes('sakvroth') && choices[4].count.plus === 0 && choices[4].count.min === 0);

  // Int +1 gives one language; Kholo is one Elf prints, so it needs no access.
  const elf = character(ELF, (s) => [s('boosts', 'con'), s('languages', 'kholo')]);
  assert.deepEqual([codes(elf), elf.mine, elf.boosts], [[], [], { str: 0, dex: 1, con: 0, int: 1, wis: 0, cha: 0 }]);
  assert.deepEqual([elf.v('hp_max'), elf.v('speed')], [6, 30]);
  assert.deepEqual(character(ELF).mine, ['boosts', 'languages'], 'the free boost and the language wait; alternate boosts and voluntary flaws are optional');
});

test('alternate ancestry boosts (Player Core p. 24): two free boosts replace the printed boosts and flaw', () => {
  const alt = character(ELF, (s) => [s('alternate', 'alternate'), s('alternate_boosts', 'str'), s('alternate_boosts', 'cha')]);
  assert.deepEqual([codes(alt), alt.mine, alt.boosts], [[], [], { str: 1, dex: 0, con: 0, int: 0, wis: 0, cha: 1 }]);
  assert.deepEqual(character(ELF, (s) => [s('alternate', 'alternate')]).mine, ['alternate_boosts']);
  // Under the alternate, a printed free boost is one too many, and one source's two boosts differ.
  const both = character(ELF, (s) => [s('alternate', 'alternate'), s('boosts', 'str'), s('alternate_boosts', 'dex'), s('alternate_boosts', 'dex')]);
  assert.deepEqual(codes(both), [['over_count', 'boosts'], ['not_distinct', 'alternate_boosts']]);
  assert.deepEqual(codes(character(ELF, (s) => [s('alternate_boosts', 'str')])), [['over_count', 'alternate_boosts']], 'no alternate boosts without the alternate');
});

test('voluntary flaws (Player Core p. 24): optional, each -1, never on an attribute already flawed', () => {
  const flawed = character(ELF, (s) => [s('boosts', 'wis'), s('voluntary_flaws', 'str'), s('voluntary_flaws', 'cha')]);
  assert.deepEqual([codes(flawed), flawed.boosts], [[], { str: -1, dex: 1, con: -1, int: 1, wis: 1, cha: -1 }]);
  assert.deepEqual(codes(character(ELF, (s) => [s('boosts', 'wis'), s('voluntary_flaws', 'con')])), [['off_list', 'voluntary_flaws', 'not in options']]);
  // Known false mark (PR B): under the alternate boosts the printed Con flaw is gone, so a voluntary Con flaw is legal,
  // but the options are fixed, so it is still marked. It applies: Con -1.
  const alt = character(ELF, (s) => [s('alternate', 'alternate'), s('alternate_boosts', 'str'), s('alternate_boosts', 'dex'), s('voluntary_flaws', 'con')]);
  assert.deepEqual([codes(alt), alt.boosts.con], [[['off_list', 'voluntary_flaws', 'not in options']], -1]);
});

test('Human (Player Core): two free boosts to any attributes; 1 + Int languages, any other needs access', () => {
  const human = character(HUMAN, (s) => [s('boosts', 'str'), s('boosts', 'int'), s('languages', 'dwarven'), s('languages', 'necril')]);
  assert.deepEqual([human.boosts.str, human.boosts.int, human.v('hp_max'), human.v('speed')], [1, 1, 8, 25]);
  assert.deepEqual(codes(human), [['off_list', 'languages', 'needs access, ask your GM']], 'Necril: applied, marked for the GM');
  assert.deepEqual(human.held.languages.map((e) => e.id).sort(), ['common', 'dwarven', 'necril']);
  const one = character(HUMAN, (s) => [s('boosts', 'str'), s('boosts', 'int'), s('languages', 'dwarven')]);
  assert.deepEqual(one.mine, ['languages'], 'Int +1: a second language waits');
  assert.deepEqual(codes(character(HUMAN, (s) => [s('boosts', 'str'), s('boosts', 'int'), s('languages', 'klingon')])), [['off_list', 'languages', 'not on list languages']]);
});

test('Awakened Animal (Howl of the Wild): size is a choice, and Hit Points follow it', () => {
  const { effects, choices } = printedRules(ANIMAL);
  assert.equal(effects.some((e) => e.target === 'hp_max' || e.target.startsWith('speed')), false, 'no printed Hit Points or Speed of its own');
  assert.deepEqual(choices.find((c) => c.id === 'size').options, ['tiny', 'small', 'medium', 'large']);
  const size = (s) => character(ANIMAL, (p) => [p('boosts', 'str'), ...(s ? [p('size', s)] : [])]);
  assert.deepEqual(['tiny', 'small', 'medium', 'large'].map((s) => size(s).v('hp_max')), [6, 6, 8, 10]);
  assert.deepEqual([size(undefined).v('hp_max'), size(undefined).mine], [0, ['size']]);
  const huge = size('huge');
  assert.deepEqual([huge.v('hp_max'), codes(huge)], [0, [['off_list', 'size', 'not in options']]]);
  assert.deepEqual(size('large').boosts, { str: 1, dex: 0, con: 1, int: -1, wis: 1, cha: 0 });
});

test('an overlay may not declare what print gives', () => {
  assert.throws(() => mergeOverlay(ELF, { id: 'x', choices: [{ id: 'languages' }] }), /declares choice languages/);
  assert.throws(() => mergeOverlay(ELF, { id: 'x', nodes: { 'ancestry.trait': { base: 0 } } }), /declares node ancestry.trait/);
  assert.deepEqual(printedRules({ name: 'Cavern Elf', heritage: {} }), { nodes: {}, effects: [], choices: [] }, 'a heritage prints no rules');
});

test('the heritage choice: the ancestry\'s own heritages, by name, and every versatile heritage', () => {
  const human = (h) => character(HUMAN, (s) => [s('boosts', 'str'), s('boosts', 'int'), s('languages', 'elven')], [['heritage', refOf(h)]]);
  assert.deepEqual(codes(human(SKILLED)), []);
  assert.deepEqual(codes(human(AIUVARIN)), [], 'Aiuvarin names no ancestry');
  assert.deepEqual(codes(human(CAVERN)), [['off_list', 'heritage', 'a heritage of elf, not human']], 'applied, marked');
  assert.equal(records.get(CAVERN['entry-id']).ancestry, 'elf');
});

test('ancestry feats: a trait ancestry.feat_traits holds (the ancestry\'s name; a versatile heritage adds its own)', () => {
  const human = (feat) => codes(character(HUMAN, (s) => [s('boosts', 'str'), s('boosts', 'int'), s('languages', 'elven')], [['ancestry-feat-1', { id: feat }]]));
  assert.deepEqual([human('human-feat'), human('elf-feat')], [[], [['off_list', 'ancestry-feat-1', 'has no trait of ancestry.feat_traits']]]);
  assert.deepEqual(codes(character(HUMAN, (s) => [s('boosts', 'str'), s('boosts', 'int'), s('languages', 'elven')], [['ancestry-feat-1', { id: 'aiuvarin-feat' }]])),
    [['off_list', 'ancestry-feat-1', 'has no trait of ancestry.feat_traits']], 'until a heritage adds aiuvarin');
  n = 0;
  const early = build(ROOT, [step('root/level', { number: 1 }), step('root/ancestry-feat-1', { id: 'human-feat' })], recordFor, { registry: REGISTRY, lists: LISTS });
  assert.deepEqual(codes(early), [['off_list', 'ancestry-feat-1', 'choose an ancestry first']]);
});

test('the character document writes other Speeds and resistances as a monster\'s; the highest Speed or resistance counts, and an increase adds', () => {
  const r = character(HUMAN, (s) => [s('boosts', 'str'), s('boosts', 'int'), s('languages', 'elven')], [['heritage', { id: 'climber' }]]);
  const doc = characterDocument(r, { name: 'X' }).stat_block;
  assert.deepEqual(doc.offense.speed.movement.map((m) => [m.movement_type, m.name, m.value]), [['walk', '40 feet', 40], ['climb', 'climb 25 feet', 25]]);
  assert.deepEqual(doc.defense.hitpoints[0].resistances, [{ name: 'cold', value: 3, subtype: 'resistance', type: 'stat_block_section' }]);
  const plain = characterDocument(character(HUMAN, (s) => [s('boosts', 'str'), s('boosts', 'int'), s('languages', 'elven')]), { name: 'X' }).stat_block;
  assert.deepEqual([plain.offense.speed.movement.length, 'resistances' in plain.defense.hitpoints[0]], [1, false]);
});

// A character of the ancestry with a heritage, its ancestry's choices answered; more answers the heritage's.
const HUMAN_ANSWERS = (s) => [s('boosts', 'str'), s('boosts', 'int'), s('languages', 'elven')];
const ELF_ANSWERS = (s) => [s('boosts', 'str'), s('languages', 'kholo')];
function withHeritage(ancestry, heritage, more = [], level = 1) {
  const r = character(ancestry, ancestry === HUMAN ? HUMAN_ANSWERS : ELF_ANSWERS, [['heritage', refOf(HERITAGES[heritage])]], level);
  if (!more.length) return r;
  const app = r.applications.find((a) => a.slot === 'root/heritage').path;
  n = 0;
  const steps = [...r.steps.map((x) => x), ...more.map(([slot, pick]) => step(`${app}/${slot}`, pick))];
  return { ...build(ROOT, steps.map(({ id, status, ...rest }) => ({ id, ...rest })), recordFor, { registry: REGISTRY, lists: LISTS }), app };
}

test('every heritage overlay names a published heritage, and its not_encoded rules are plain text', () => {
  const ids = new Set(Object.values(HERITAGES).map((h) => h['entry-id']));
  for (const h of Object.values(HERITAGES)) {
    const o = overlayFor({ entry_id: h['entry-id'] });
    assert.ok(o, `${h.name} has an overlay`);
    assert.ok(ids.has(o.entry_id));
    for (const t of o.not_encoded ?? []) assert.ok(typeof t === 'string' && t.length > 20, h.name);
  }
  assert.deepEqual(['seer_elf', 'whisper_elf', 'woodland_elf', 'arctic_elf', 'dhampir'].map((h) => overlayFor({ entry_id: HERITAGES[h]['entry-id'] }).not_encoded.length), [2, 2, 2, 1, 1]);
});
