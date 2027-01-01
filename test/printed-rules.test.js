// fc82.6 (doc 14 §6): what an ancestry's printed fields give, built on the real root against copies of the published
// records (test/fixtures/character/published), so an overlay never repeats a number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from '../src/build.js';
import { Registry } from '../src/registry.js';
import { ARMOR_CHECK, MODULES, STRIKE_PROFICIENCY, STRIKE_RANK, WEAPON_SPECIALIZATION, WHEN_NODE } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord, printedRules, shippedRecords } from '../pf2e/records.js';
import { strikeRules } from '../pf2e/strikes.js';
import { validate } from './helpers/json-schema.js';
import { OVERLAYS } from '../pf2e/records/index.js';
import { characterDocument, play } from '../pf2e/character.js';
import { refsOf } from '../src/build.js';
import { checkUserRecord } from '../src/user.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const ELF = read('ancestries/player_core/elf');
const HUMAN = read('ancestries/player_core/human');
const ANIMAL = read('ancestries/howl_of_the_wild/awakened_animal');
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const REGISTRY = new Registry();
for (const [id, fn] of Object.entries(MODULES)) REGISTRY.addModule(id, fn);
const LISTS = { languages: ['common', 'draconic', 'dwarven', 'elven', 'fey', 'gnomish', 'goblin', 'halfling', 'jotun', 'kholo', 'orcish', 'sakvroth', 'empyrean', 'necril'] };

// A published ref as a saved file holds it (format 0.1).
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const HERITAGES = Object.fromEntries(['skilled_human', 'versatile_human', 'ancient_elf', 'arctic_elf', 'cavern_elf', 'seer_elf', 'whisper_elf',
  'woodland_elf', 'aiuvarin'].map((h) => [h, read(`heritages/player_core/${h}`)]).concat([['dhampir', read('heritages/player_core_2/dhampir')]]));
const { cavern_elf: CAVERN, aiuvarin: AIUVARIN, skilled_human: SKILLED } = HERITAGES;
const FIST = read('weapons/player_core/fist');
const FIST_LEGACY = read('weapons/core_rulebook/fist');
const ANIMAL_HERITAGES = Object.fromEntries(['climbing_animal', 'flying_animal', 'running_animal', 'swimming_animal'].map((h) => [h, read(`heritages/howl_of_the_wild/${h}`)]));
Object.assign(HERITAGES, ANIMAL_HERITAGES);
const records = new Map([ELF, HUMAN, ANIMAL, FIST, FIST_LEGACY, ...Object.values(HERITAGES)].map((p) => [p['entry-id'], mergeOverlay(p, overlayFor({ entry_id: p['entry-id'] }))]));
// Stand-ins by id: ancestry feats, and a heritage giving a climb Speed and two cold resistances.
for (const r of [{ id: 'elf-feat', type: 'feat', level: 1, traits: ['elf'] }, { id: 'toughness', type: 'feat', level: 1, traits: ['general'] },
  { id: 'fighter-dedication', type: 'feat', level: 2, traits: ['archetype', 'dedication', 'multiclass'] }, { id: 'human-feat', type: 'feat', level: 1, traits: ['human'] },
  { id: 'aiuvarin-feat', type: 'feat', level: 1, traits: ['aiuvarin'] },
  // Two climb Speeds give the faster; an untyped increase adds to it.
  { id: 'climber', type: 'heritage', effects: [{ target: 'speed.climb', value: 20, bonus_type: 'speed' }, { target: 'speed.climb', value: 10, bonus_type: 'speed' },
    { target: 'speed.climb', value: 5 }, { target: 'speed', value: 40, bonus_type: 'speed' }, { target: 'resistances.cold', value: 1, bonus_type: 'resistance' }, { target: 'resistances.cold', value: 3, bonus_type: 'resistance' }] }]) records.set(r.id, r);
// A published record by entry id, a stand-in by id, else one of our own (the animal attacks, Swimming Animal's forms).
const recordFor = (ref) => (ref?.id === ROOT.id ? ROOT : records.get(ref?.entry_id ?? ref?.id) ?? ownRecord(ref) ?? null);
let n = 0;
// Step ids are ULIDs, as a saved file's are, counting up.
const step = (slot, pick) => ({ kind: 'choice', id: `01JG4ZA${String(++n).padStart(19, '0')}`, v: 1, params: { slot, pick } });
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
  assert.deepEqual(choices[3].options, ['str', 'dex', { id: 'con', when: { node: 'ancestry.boosts.flaw', min: 0 } }, 'int', 'wis', 'cha']);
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
  // Under the alternate boosts the printed Con flaw is gone, so a voluntary Con flaw is legal (fc82.6.1): Con -1, no mark.
  const alt = character(ELF, (s) => [s('alternate', 'alternate'), s('alternate_boosts', 'str'), s('alternate_boosts', 'dex'), s('voluntary_flaws', 'con')]);
  assert.deepEqual([codes(alt), alt.boosts.con], [[], -1]);
  // The end state decides, not the step order: the flaw stored before the alternate.
  const first = character(ELF, (s) => [s('voluntary_flaws', 'con'), s('alternate', 'alternate'), s('alternate_boosts', 'str'), s('alternate_boosts', 'dex')]);
  assert.deepEqual([codes(first), first.boosts.con], [[], -1]);
  // The alternate switched off brings the printed flaw, and the mark, back.
  const off = character(ELF, (s) => [s('boosts', 'wis'), { ...s('alternate', 'alternate'), on: false }, s('voluntary_flaws', 'con')]);
  assert.deepEqual([codes(off), off.boosts.con], [[['off_list', 'voluntary_flaws', 'not in options']], -2]);
  // Still one flaw per attribute: two voluntary Con flaws are not_distinct.
  const twice = character(ELF, (s) => [s('alternate', 'alternate'), s('alternate_boosts', 'str'), s('alternate_boosts', 'dex'), s('voluntary_flaws', 'con'), s('voluntary_flaws', 'con')]);
  assert.deepEqual(codes(twice), [['not_distinct', 'voluntary_flaws']]);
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
  assert.deepEqual(printedRules({ name: 'Cavern Elf', heritage: {} }), { nodes: {}, effects: [], choices: [], not_encoded: [] }, 'a heritage prints no rules');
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
  const doc = characterDocument(r, { name: 'X' }).json.stat_block;
  assert.deepEqual(doc.offense.speed.movement.map((m) => [m.movement_type, m.name, m.value]), [['walk', '40 feet', 40], ['climb', 'climb 25 feet', 25]]);
  assert.deepEqual(doc.defense.hitpoints[0].resistances, [{ name: 'cold', value: 3, subtype: 'resistance', type: 'stat_block_section' }]);
  const plain = characterDocument(character(HUMAN, (s) => [s('boosts', 'str'), s('boosts', 'int'), s('languages', 'elven')]), { name: 'X' }).json.stat_block;
  assert.deepEqual([plain.offense.speed.movement.length, 'resistances' in plain.defense.hitpoints[0]], [1, false]);
});

// A level-N character: an ancestry with its choices answered, a heritage with its own (a pick may carry answers of
// its own, for a record it brings), and root answers.
const ANSWERS = new Map([[HUMAN, [['boosts', 'str'], ['boosts', 'int'], ['languages', 'elven']]], [ELF, [['boosts', 'str'], ['languages', 'kholo']]],
  [ANIMAL, [['boosts', 'str'], ['size', 'medium']]]]);
function pc(ancestry, heritage, { level = 1, anc = ANSWERS.get(ancestry), her = [], root = [] } = {}) {
  n = 0;
  const steps = [];
  const put = (slot, pick) => { const x = step(slot, pick); steps.push(x); return x; };
  put('root/level', { number: level });
  const a = put('root/ancestry', refOf(ancestry));
  for (const [slot, v] of anc) put(`${a.id}/${slot}`, { value: v });
  if (heritage) {
    const h = put('root/heritage', refOf(heritage));
    for (const [slot, pick, then = []] of her) {
      const x = put(`${h.id}/${slot}`, pick);
      for (const [s2, p2] of then) put(`${x.id}/${s2}`, p2);
    }
  }
  for (const [slot, pick] of root) put(`root/${slot}`, pick);
  const r = build(ROOT, steps, recordFor, { registry: REGISTRY, lists: { ...LISTS, skills: ['acrobatics', 'athletics', 'stealth'] } });
  const doc = characterDocument(r, { name: 'X' }).json.stat_block;
  return { ...r, input: steps, doc, v: (node) => r.graph.resolve(node), codes: codes(r), held: (list) => r.held[list].map((e) => e.id).sort(),
    strikes: doc.offense.offensive_actions.map((x) => x.attack), speeds: doc.offense.speed.movement.map((m) => `${m.movement_type} ${m.value}`) };
}
const value = (v) => ({ value: v });
const atk = (name) => ({ id: `pf2e:animal-attack:${name}` });

test('every heritage overlay names a published heritage, and its not_encoded rules are plain text', () => {
  const ids = new Set(Object.values(HERITAGES).map((h) => h['entry-id']));
  for (const h of Object.values(HERITAGES)) {
    const o = overlayFor({ entry_id: h['entry-id'] });
    assert.ok(o, `${h.name} has an overlay`);
    assert.ok(ids.has(o.entry_id));
    for (const t of o.not_encoded ?? []) assert.ok(typeof t === 'string' && t.length > 20, h.name);
  }
  assert.deepEqual(['seer_elf', 'whisper_elf', 'woodland_elf', 'arctic_elf', 'dhampir', 'flying_animal'].map((h) => (overlayFor({ entry_id: HERITAGES[h]['entry-id'] }).not_encoded ?? []).length), [0, 2, 2, 1, 0, 0], 'dhampir and flying animal: on the sheet (fc82.14)');
});

test('Human heritages: Skilled Human is trained, then expert at 5th; Versatile Human takes a general feat', () => {
  const skilled = (level) => pc(HUMAN, HERITAGES.skilled_human, { level, her: [['skill', value('stealth')]] }).v('rank.skills.stealth');
  assert.deepEqual([skilled(1), skilled(5)], [1, 2]);
  const versatile = (feat) => pc(HUMAN, HERITAGES.versatile_human, { her: [['general-feat', { id: feat }]] });
  assert.deepEqual([versatile('toughness').codes, versatile('human-feat').codes], [[], [['off_list', 'general-feat', 'lacks traits general']]]);
  assert.match(overlayFor({ entry_id: HERITAGES.versatile_human['entry-id'] }).choices[0].text, /for which you meet the prerequisites/);
});

test('Elf heritages: Ancient Elf ignores the dedication\'s level; Arctic Elf resists cold; Cavern Elf sees in the dark', () => {
  assert.deepEqual(pc(ELF, HERITAGES.ancient_elf, { her: [['dedication', { id: 'fighter-dedication' }]] }).codes, [], 'a 2nd-level dedication at 1st level');
  const arctic = (level) => pc(ELF, HERITAGES.arctic_elf, { level });
  assert.deepEqual([1, 2, 3, 4, 5, 20].map((l) => arctic(l).v('resistances.cold')), [1, 1, 1, 2, 2, 10], 'half the level, minimum 1');
  assert.deepEqual(arctic(4).doc.defense.hitpoints[0].resistances.map((x) => [x.name, x.value]), [['cold', 2]]);
  assert.deepEqual(pc(ELF, HERITAGES.cavern_elf).held('senses'), ['darkvision', 'low_light_vision']);
  assert.deepEqual(pc(ELF, HERITAGES.cavern_elf).doc.senses.special_senses.map((x) => x.name), ['Darkvision']);
});

test('versatile heritages: Aiuvarin opens elf and aiuvarin feats; Dhampir sees in the dark only on an ancestry with low-light vision', () => {
  const aiuvarin = pc(HUMAN, AIUVARIN);
  assert.deepEqual([aiuvarin.held('traits'), aiuvarin.held('senses'), aiuvarin.held('ancestry.feat_traits')],
    [['aiuvarin', 'elf', 'human', 'humanoid'], ['low_light_vision'], ['aiuvarin', 'elf', 'human']]);
  for (const f of ['human-feat', 'elf-feat', 'aiuvarin-feat']) assert.deepEqual(pc(HUMAN, AIUVARIN, { root: [['ancestry-feat-1', { id: f }]] }).codes, [], f);
  const elf = pc(ELF, AIUVARIN);
  assert.deepEqual([elf.codes, elf.held('traits'), elf.held('senses'), elf.held('ancestry.feat_traits')],
    [[], ['aiuvarin', 'elf', 'humanoid'], ['low_light_vision'], ['aiuvarin', 'elf']], 'on an Elf: elf and low-light vision once each');
  assert.deepEqual(pc(HUMAN, HERITAGES.dhampir).held('senses'), ['low_light_vision'], 'a Human has no low-light vision');
  assert.deepEqual(pc(ELF, HERITAGES.dhampir).doc.senses.special_senses.map((x) => x.name), ['Darkvision'], 'an Elf has');
  assert.ok(pc(ELF, HERITAGES.dhampir).held('traits').includes('dhampir'));
});

test('the animal attacks are the published table, and Fist is the published Fist', () => {
  const sec = JSON.stringify(ANIMAL).match(/\| Unarmed Attack \| Damage \| Traits \|[^"]*/)[0].split('\\n').filter((l) => /^\| [A-Z]/.test(l)).slice(1);
  const rows = sec.map((l) => l.split('|').map((c) => c.trim()).filter(Boolean));
  assert.equal(rows.length, 11);
  const TYPES = { B: 'bludgeoning', P: 'piercing', S: 'slashing' };
  for (const [name, damage, traits] of rows) {
    const json = name === 'Fist' ? FIST : ownRecord(atk(name.toLowerCase())).json;
    const mode = json.stat_block.offense.weapon_modes[0];
    const [, die, type] = damage.match(/^1d(\d+) ([BPS])$/);
    assert.deepEqual([mode.damage[0].die_size, mode.damage[0].damage_type, mode.weapon_group.name], [Number(die), TYPES[type], 'Brawling'], name);
    assert.deepEqual(json.stat_block.traits.map((t) => t.name.toLowerCase()).sort(), traits.split(', ').map((t) => t.toLowerCase()).sort(), name);
  }
});

test('finesse uses the better of Str and Dex to attack, damage stays Str; agile is -4 and -8', () => {
  const claw = (free) => pc(ANIMAL, ANIMAL_HERITAGES.running_animal, { anc: [['boosts', free], ['size', 'medium']], her: [['attack', atk('claw')]] }).strikes;
  const [dex] = claw('dex');
  const [str] = claw('str');
  assert.deepEqual([dex.weapon, dex.bonus.bonuses, dex.damage[0].formula], ['claw', [1, -3, -7], '1d4'], 'Dex +1, Str 0: attack +1, damage +0');
  assert.deepEqual([str.bonus.bonuses, str.damage[0].formula], [[1, -3, -7], '1d4+1'], 'Str +1: attack +1, damage +1');
  const [jaws] = pc(ANIMAL, ANIMAL_HERITAGES.running_animal, { her: [['attack', atk('jaws')]] }).strikes;
  assert.deepEqual([jaws.bonus.bonuses, jaws.damage[0].formula], [[1, -4, -9], '1d6+1'], 'not agile: -5 and -10');
});

test('an animal attack replaces the Fist; picking Fist keeps one; unanswered, the Fist shows', () => {
  const climb = (attack) => pc(ANIMAL, ANIMAL_HERITAGES.climbing_animal, { her: attack ? [['attack', attack]] : [] });
  const claw = climb(atk('claw'));
  assert.deepEqual([claw.codes, claw.strikes.map((x) => x.weapon), claw.v('unarmed.fist')], [[], ['claw'], 0]);
  const fist = climb(refOf(FIST));
  assert.deepEqual([fist.codes, fist.strikes.map((x) => x.weapon)], [[], ['fist']]);
  // The Core Rulebook's Fist (legacy, no overlay before fc82.33's review): picked, one Fist, its own.
  const old = climb(refOf(FIST_LEGACY));
  assert.deepEqual([old.codes, old.strikes.map((x) => x.weapon), old.v('unarmed.fist')], [[], ['fist'], 0]);
  const open = climb();
  assert.deepEqual([open.strikes.map((x) => x.weapon), open.open.some((o) => o.endsWith('/attack'))], [['fist'], true]);
  assert.deepEqual(pc(HUMAN).strikes.map((x) => [x.weapon, x.bonus.bonuses, x.damage[0].formula]), [['fist', [1, -3, -7], '1d4+1']], 'every character has a Fist');
  assert.deepEqual(climb(atk('wing')).codes, [], 'any of the 11, not only the typical ones');
});

test('animal heritages give their Speeds; Swimming Animal is aquatic or water-dwelling', () => {
  const sp = (h, her = []) => pc(ANIMAL, ANIMAL_HERITAGES[h], { her: [['attack', atk('jaws')], ...her] });
  assert.deepEqual(['climbing_animal', 'flying_animal', 'running_animal'].map((h) => sp(h).speeds), [['walk 20', 'climb 20'], ['walk 20'], ['walk 30']]);
  const aquatic = sp('swimming_animal', [['form', { id: 'pf2e:option:swimming-animal:aquatic' }]]);
  assert.deepEqual([aquatic.codes, aquatic.speeds, aquatic.held('traits').includes('aquatic')], [[], ['swim 30'], true]);
  const water = (land) => sp('swimming_animal', [['form', { id: 'pf2e:option:swimming-animal:water-dwelling' }, land ? [['land', value(land)]] : []]]);
  assert.deepEqual([water('yes').speeds, water('no').speeds, water('yes').codes], [['walk 20', 'swim 20'], ['swim 20'], []]);
  assert.ok(water().open.some((o) => o.endsWith('/land')), 'whether it moves on land waits for an answer');
  assert.ok(sp('swimming_animal').open.some((o) => o.endsWith('/form')));
  assert.deepEqual(sp('swimming_animal', [['form', { id: 'pf2e:option:swimming-animal:aquatic' }]]).held('traits').includes('water_dwelling'), false);
});

// A granted Speed or resistance is typed, so two don't add (#115). An increase is listed here by record and target.
// Fleet, Nimble Elf and Nimble Hooves (the last two share ancestry_speed, so they don't add): "Your Speed increases by 5 feet". Seaweed Leshy: "your land Speed is reduced by 5 feet". Favored Terrain: "a
// +10-foot status bonus to your land Speed". Meddling Futures (the Wanderer): "a +10-foot status bonus to your Speed for the action". Incredible Movement: "a +10-foot status bonus to your Speed". Dog Kholo and Desert Rat: "you can increase your Speed to 30 feet", from 25. Heroic Recovery: "a +5-foot status bonus to its Speed". A reduction (Mountain Stance's) isn't one.
const INCREASES = ['abbfbb87-8db2-4961-8a53-222c6ba2e12c speed', 'a6268ec8-abaf-4810-a307-1fcdcd782de8 speed', '92db2620-dc65-4932-b4ee-d6be7d640ced speed', '25e86c44-c5c4-47c6-9d76-6304b7c73ae3 speed', 'pf2e:class-feature:swashbuckler:stylish-combatant speed', 'pf2e:class-feature:swashbuckler:stylish-combatant speed.*', 'pf2e:class-feature:swashbuckler:vivacious-speed speed', 'pf2e:class-feature:swashbuckler:vivacious-speed speed.*', 'c735c74d-0f64-4e30-ada4-96ce962fc7c8 speed', ...['fly', 'climb', 'burrow'].map((s) => `c735c74d-0f64-4e30-ada4-96ce962fc7c8 speed.${s}`), 'pf2e:class-feature:barbarian:furious-footfalls speed', 'pf2e:class-feature:monk:incredible-movement speed', 'pf2e:class-feature:champion:blessing-of-the-devoted speed', '04e8fef4-c41e-4125-9450-db077cdb78e4 speed', '594b65bb-8031-4046-9e03-6a1fde6f7a57 speed', 'b0466059-56f3-4448-9179-c495c729585b speed', '01218679-75cd-40c6-98b7-21ffb6d787cd speed', '0eb15731-7d01-4dca-9135-f2dd5eb4a4c1 speed', '819131b6-e376-4c36-a909-8f90b1eaa670 speed'];
test('every shipped overlay types its Speeds and resistances, unless listed as an increase', () => {
  const effects = (o) => [...(o.effects ?? []), ...(o.choices ?? []).flatMap((c) => [...(c.effects ?? []), ...(c.options ?? []).flatMap((x) => x?.effects ?? [])])];
  for (const o of OVERLAYS) {
    for (const e of effects(o)) {
      const key = `${o.id ?? o.entry_id} ${e.target}`;
      if (/^resistances\./.test(e.target)) assert.equal(e.bonus_type, 'resistance', key);
      if (/^speed(\.|$)/.test(e.target) && !INCREASES.includes(key) && !(e.value < 0)) assert.equal(e.bonus_type, 'speed', key);
    }
  }
  assert.ok(OVERLAYS.length >= 27);
});

test('a Strike\'s proficiency is the better of its category and group, but an advanced weapon\'s group rank is its own (weapon_groups_advanced)', () => {
  const weapon = (category) => ({ name: 'W', stat_block: { traits: [], statistics: { category }, offense: { weapon_modes: [{ subtype: 'melee', weapon_group: { name: 'Dart' }, damage: [{ damage_type: 'piercing', dice_count: 1, die_size: 4, formula: '1d4' }] }] } } });
  const ranks = (category) => strikeRules(weapon(category), { melee: { mode: 'melee' } }).effects.find((e) => e.compute === STRIKE_RANK).args;
  const [simple, martial, advanced] = [['rank.weapons.simple', 'rank.weapon_groups.dart'], ['rank.weapons.martial', 'rank.weapon_groups.dart'], ['rank.weapons.advanced', 'rank.weapon_groups_advanced.dart']];
  const familiar = (r) => ({ node: 'strikes.{app}.melee.familiar', ranks: r });
  assert.deepEqual([ranks('Simple'), ranks('Martial'), ranks('Advanced')], [{ ranks: simple }, { ranks: martial, familiar: familiar(simple) }, { ranks: advanced, familiar: familiar(martial) }]);
  assert.ok(ROOT.nodes['rank.weapon_groups.dart'] && ROOT.nodes['rank.weapon_groups_advanced.dart'], 'every group a published weapon names has both rank nodes');
  assert.throws(() => strikeRules({ name: 'W', stat_block: { offense: { weapon_modes: [{ subtype: 'melee' }] } } }, { r: { mode: 'ranged' } }), /needs a printed ranged mode/);
});

test('an Awakened Animal with our own records saves: its picks are shipped refs, and the whole file validates', () => {
  const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
  const ship = (id, name, page) => ({ id, name, book: 'Howl of the Wild', page });
  const claw = ship('pf2e:animal-attack:claw', 'Claw', 23);
  const aquatic = ship('pf2e:option:swimming-animal:aquatic', 'Aquatic', 24);
  const water = ship('pf2e:option:swimming-animal:water-dwelling', 'Water-dwelling', 24);
  // As a host saves it: the steps, the document and the open slots (the license is the examples').
  const license = JSON.parse(readFileSync(new URL('../schemas/examples/pf2e-fighter-1.json', import.meta.url), 'utf8')).json.license;
  const save = (r) => ({
    format: '521-lab-record', format_version: '0.1', type: 'character', system: 'pf2e', name: 'X', base: null,
    steps: r.input, json: characterDocument(r, { name: 'X', license }).json, open: r.open.map((slot) => ({ slot })),
  });
  const cases = [
    [[['attack', claw], ['form', aquatic]], ['claw'], ['swim 30']],
    [[['attack', claw], ['form', water, [['land', value('yes')]]]], ['claw'], ['walk 20', 'swim 20']],
  ];
  for (const [her, strikes, speeds] of cases) {
    const r = pc(ANIMAL, ANIMAL_HERITAGES.swimming_animal, { her });
    assert.deepEqual([r.codes, r.strikes.map((x) => x.weapon), r.speeds], [[], strikes, speeds]);
    assert.deepEqual(validate(schema, save(r)), [], JSON.stringify(her));
  }
  const params = (pick) => ({ slot: 'root/heritage', pick });
  for (const bad of [{ ...claw, extra: 1 }, { ...claw, id: 'claw' }, { id: 'pf2e:x', name: 'X' }]) assert.ok(validate(schema.$defs.choice_params, params(bad), schema).length > 0, JSON.stringify(bad));
});

test('the Fighter: its printed rules, every named feature up to 20th level granted, nothing left unread', () => {
  const FIGHTER = read('classes/player_core/fighter');
  const rules = printedRules(FIGHTER);
  assert.deepEqual(rules.not_encoded, []);
  const grants = overlayFor({ entry_id: FIGHTER['entry-id'] }).grants;
  assert.deepEqual(rules.features.map((f) => f.name.toLowerCase()).sort(), grants.map((g) => g.feature).sort(), 'one grant per named feature');
  for (const g of grants.filter((x) => x.ref.id)) assert.ok(ownRecord(g.ref), g.ref.id);
  assert.deepEqual(mergeOverlay(FIGHTER, overlayFor({ entry_id: FIGHTER['entry-id'] })).not_encoded, undefined);
  // Slots at every level print gives: class feats at 1 and every even level, skill feats at even levels, general feats
  // at 3, 7, 11, 15, 19, skill increases at odd levels from 3.
  const ids = rules.choices.map((c) => c.id);
  assert.deepEqual([ids.filter((i) => i.startsWith('fighter-feat')).length, ids.filter((i) => i.startsWith('skill-feat')).length,
    ids.filter((i) => i.startsWith('general-feat')).length, ids.filter((i) => i.startsWith('skill-increase')).length], [11, 10, 5, 9]);
  assert.deepEqual(rules.effects.find((e) => e.target === 'hp_max').args, { hp: 10 });
  // A feature print lists that the overlay doesn't grant is not_encoded, so it isn't lost.
  const fewer = mergeOverlay(FIGHTER, { ...overlayFor({ entry_id: FIGHTER['entry-id'] }), grants: [] });
  assert.equal(fewer.not_encoded.length, 16);
  assert.ok(fewer.not_encoded.includes('versatile legend (level 19)'));
});

test('a class with one key attribute gives it as effects; one printed with or_other is the overlay\'s; unknown words are not_encoded', () => {
  const cls = (key, extra = {}) => {
    const r = printedRules({ name: 'Test', class: { key_attribute: key, proficiencies: extra } });
    // Every class has the optional class archetype choice (fc82.66).
    assert.ok(r.choices.some((c) => c.id === 'class-archetype' && c.optional === true));
    return { ...r, choices: r.choices.filter((c) => c.id !== 'class-archetype') };
  };
  const wizard = cls({ attributes: ['Intelligence'] });
  assert.deepEqual([wizard.choices.length, wizard.effects.filter((e) => e.target !== 'hp_max')], [0, [{ target: 'boosts.int', value: 1 }, { target: 'class_dc', from: 'attributes.int', bonus_type: 'ability' }, { target: 'key_attribute.int', value: 1 }]]);
  const rogue = cls({ attributes: ['Dexterity'], or_other: true, text: 'Dexterity or an option from rogue\'s racket.' });
  assert.deepEqual([rogue.effects, rogue.not_encoded], [[], ['Key attribute: Dexterity or an option from rogue\'s racket.']]);
  const odd = cls({ attributes: ['Strength'] }, { attacks: [{ name: 'the favored weapon of your deity', rank: 'trained' }], defenses: [{ name: 'all armor', rank: 'untrained' }],
    skills: [{ name: 'Society and Warfare Lore', rank: 'trained' }, { name: 'your choice of Arcana or Nature', rank: 'trained' }, { name: 'Religion', rank: 'trained' }] });
  assert.deepEqual(odd.not_encoded, ['trained in the favored weapon of your deity', 'trained in Society and Warfare Lore']);
  assert.deepEqual(odd.choices.map((c) => [c.id, c.options]), [['class-skill', ['arcana', 'nature']]]);
  assert.ok(odd.effects.some((e) => e.target === 'rank.skills.religion' && e.value === 1));
  // Malformed records don't throw either; Monk's wording of its additional skills reads.
  assert.deepEqual(printedRules({ class: { advancement: { levels: [{ level: 1, features: ['x feat'] }] } } }).not_encoded, ['A class with no name']);
  assert.deepEqual(printedRules({ name: 'X', class: { advancement: { levels: [null, 3] } } }).choices.map((c) => c.id), ['class-archetype']);
  const monk = printedRules({ name: 'Monk', class: { proficiencies: { additional_skills: 4, skills: [{ name: 'a number of skills equal to 4 plus your Intelligence modifier', rank: 'trained' }] } } });
  assert.deepEqual([monk.not_encoded, monk.choices.map((c) => c.id)], [['Key attribute: not printed'], ['skills', 'class-archetype']]);
});

test('shippedRecords lists our own records with the fields a host filters on, the rules root left out', () => {
  const all = shippedRecords();
  assert.ok(!all.some((r) => r.id === 'pf2e:rules:character'));
  const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
  for (const r of all) {
    assert.ok(r.name && r.type && r.book && Number.isInteger(r.page) && Array.isArray(r.traits) && r.ref.id === r.id, r.id);
    // A Lab saves the row's ref as a pick, so it must be format 0.1's shipped ref.
    assert.deepEqual(validate(schema.$defs.choice_params, { slot: 'root/x', pick: r.ref }, schema), [], r.id);
  }
  assert.deepEqual(all.find((r) => r.id === 'pf2e:animal-attack:claw'), { ref: { id: 'pf2e:animal-attack:claw', name: 'Claw', book: 'Howl of the Wild', page: 23 }, id: 'pf2e:animal-attack:claw', name: 'Claw', type: 'weapon', traits: ['agile', 'finesse', 'unarmed'], book: 'Howl of the Wild', page: 23 });
  assert.equal(all.filter((r) => r.type === 'class_feature').length, 284);
});

test('weapon specialization reads the Strike\'s own ranks: nothing when trained, an advanced weapon\'s group rank its own', () => {
  const spec = ({ graph, args }) => MODULES[WEAPON_SPECIALIZATION]({ graph: { resolve: (n) => (n === 'r' ? MODULES[STRIKE_RANK]({ graph, args }) : graph.resolve(n)) }, args: { rank: 'r' } });
  const at = (tier, nodes) => (ranks) => spec({ graph: { resolve: (n) => (n === 'weapon_specialization' ? tier : nodes[n] ?? 0) }, args: { ranks } });
  const fighter = at(1, { 'rank.weapons.martial': 2, 'rank.weapons.advanced': 1, 'rank.weapon_groups.sword': 3, 'rank.weapon_groups_advanced.sword': 2 });
  assert.equal(fighter(['rank.weapons.advanced', 'rank.weapon_groups_advanced.dart']), 0, 'trained gets nothing');
  assert.equal(fighter(['rank.weapons.advanced', 'rank.weapon_groups_advanced.sword']), 2, 'an advanced sword is expert by its own group rank');
  assert.equal(fighter(['rank.weapons.martial', 'rank.weapon_groups.sword']), 3);
  assert.equal(at(0, { 'rank.weapons.martial': 4 })(['rank.weapons.martial']), 0, 'no feature, no damage');
  assert.equal(at(2, { 'rank.weapons.martial': 4 })(['rank.weapons.martial']), 8);
  // A Strike from print adds it with the same rank as its attack.
  const { effects } = strikeRules(read('weapons/player_core/fist'), { melee: { mode: 'melee' } });
  const [attack, dmg] = [effects.find((e) => e.compute === STRIKE_PROFICIENCY), effects.find((e) => e.compute === WEAPON_SPECIALIZATION)];
  assert.deepEqual(dmg, { target: 'strikes.{app}.melee.damage.0.flat', compute: WEAPON_SPECIALIZATION, args: { rank: attack.args.rank } });
});

test('armor from print: Full Plate\'s rules and its modules, with no overlay (fc82.15)', () => {
  const plate = mergeOverlay(read('armor/player_core/full_plate'), null);
  const by = (t) => plate.effects.filter((e) => e.target === t);
  assert.deepEqual(by('armor.worn'), [{ target: 'armor.worn', value: 1 }]);
  assert.deepEqual(by('ac').map((e) => e.value ?? e.args), [6, { cap: 0 }, { rank: 'rank.armor.heavy' }]);
  assert.deepEqual(['speed', 'speed.climb', 'speed.swim', 'speed.fly', 'speed.burrow'].map((t) => by(t)[0]?.args), Array(5).fill({ penalty: -10, strength: 4 }));
  assert.match(plate.not_encoded[0], /^The check penalty doesn't apply to Athletics checks with the attack trait/);
  const run = (id, nodes, args) => MODULES[id]({ graph: { resolve: (n) => nodes[n] }, args });
  const speedMod = by('speed')[0].compute;
  assert.deepEqual([run(speedMod, { 'attributes.str': 4 }, { penalty: -10, strength: 4 }), run(speedMod, { 'attributes.str': 3 }, { penalty: -10, strength: 4 }),
    run(speedMod, { 'attributes.str': 2 }, { penalty: -5, strength: 2 })], [-5, -10, 0]);
  assert.equal(run(by('ac')[1].compute, { 'attributes.dex': 3 }, { cap: 1 }), 1);
  // Explorer's Clothing: unarmored defense and a Dex cap; no AC item bonus, no Speed penalty.
  const clothes = mergeOverlay(read('armor/player_core/explorers_clothing'), null);
  assert.deepEqual(clothes.effects.filter((e) => e.target === 'ac').map((e) => e.args), [{ cap: 5 }, { rank: 'rank.armor.unarmored' }]);
  assert.ok(!clothes.effects.some((e) => e.target.startsWith('speed')));
});

test('armor traits: Hindering is -5 on every Speed whatever the Strength; other trait rules are listed, an unknown one by name', () => {
  const bastion = mergeOverlay(read('armor/treasure_vault_remastered/bastion_plate'), null);
  for (const s of ['speed', 'speed.climb', 'speed.swim', 'speed.fly', 'speed.burrow']) {
    const on = bastion.effects.filter((e) => e.target === s);
    const total = (str) => on.reduce((sum, e) => sum + (e.compute ? MODULES[e.compute]({ graph: { resolve: () => str }, args: e.args }) : e.value), 0);
    assert.deepEqual([total(4), total(0)], [-5 - 5, -10 - 5], s);
  }
  // Its plate specialization is in the number now, potency included (fc82.27): no line for it.
  assert.deepEqual(bastion.not_encoded.map((t) => t.split(':')[0].split(' ')[0]), ['The', 'Bulwark', 'Entrench']);
  const armor = (traits, extra = {}) => mergeOverlay({ name: 'X', type: 'armor', stat_block: { subtype: 'armor', traits: traits.map((name) => ({ name })),
    statistics: { category: 'Medium' }, defense: { check_penalty: { bonus_value: -2 }, ...extra } } }, null);
  assert.deepEqual(armor(['Uncommon', 'Noisy', 'Zany']).not_encoded.slice(1), ['The zany trait']);
  // No printed Strength value: never met, and nothing in args for JSON to turn into null.
  const unmet = armor([], { speed_penalty: { bonus_value: -10 } }).effects.find((e) => e.target === 'speed');
  assert.deepEqual(unmet.args, { penalty: -10 });
  assert.equal(MODULES[unmet.compute]({ graph: { resolve: () => 9 }, args: JSON.parse(JSON.stringify(unmet.args)) }), -10);
});

test('armor check penalty: on Athletics, Acrobatics, Stealth and Thievery unless you meet its Strength value; flexible, noisy and aquadynamic (fc82.16)', () => {
  const run = (rules, str, quiet = 0, rank = 1) => Object.fromEntries(rules.effects.filter((e) => e.compute === ARMOR_CHECK)
    .map((e) => [e.target, MODULES[e.compute]({ graph: { resolve: (n) => (n === 'armor.quiet' ? quiet : n.startsWith('rank.') ? rank : str) }, args: JSON.parse(JSON.stringify(e.args)) })]));
  const ATTACK = /^The check penalty doesn't apply to Athletics checks with the attack trait, such as Grapple or Trip; the Athletics number includes it$/;
  // Full Plate: -3, Strength +4. Lore and the other skills take nothing; the penalty is untyped.
  const plate = mergeOverlay(read('armor/player_core/full_plate'), null);
  const all = (v) => ({ 'skills.acrobatics': v, 'skills.athletics': v, 'skills.stealth': v, 'skills.thievery': v });
  assert.deepEqual([run(plate, 3), run(plate, 4)], [all(-3), all(0)]);
  assert.ok(plate.effects.filter((e) => e.compute === ARMOR_CHECK).every((e) => e.bonus_type === undefined));
  assert.equal(plate.not_encoded.filter((t) => ATTACK.test(t)).length, 1);
  // Chain Mail, flexible and noisy (Player Core): -2, Strength +3. Nothing on Acrobatics or Athletics, so no attack-trait line;
  // Thievery drops at its Strength value and Stealth stays.
  const chain = mergeOverlay(read('armor/player_core/chain_mail'), null);
  assert.deepEqual([run(chain, 2), run(chain, 3)], [{ 'skills.stealth': -2, 'skills.thievery': -2 }, { 'skills.stealth': -2, 'skills.thievery': 0 }]);
  assert.ok(!(chain.not_encoded ?? []).some((t) => ATTACK.test(t) || /flexible|noisy/i.test(t)));
  // Armored Stealth (Player Core 2 p. 227): 1, 2 or 3 off Stealth's penalty, to 0, in armor you're trained in; noisy is ignored instead.
  assert.deepEqual([1, 2, 3].map((q) => run(plate, 3, q)), [-2, -1, 0].map((v) => ({ ...all(-3), 'skills.stealth': v })));
  assert.deepEqual([run(plate, 3, 1, 0), run(chain, 2, 3), run(chain, 3, 1), run(chain, 3, 1, 0)].map((r) => r['skills.stealth']), [-3, -2, 0, -2]);
  const armor = (traits) => mergeOverlay({ name: 'X', type: 'armor', stat_block: { subtype: 'armor', traits: traits.map((name) => ({ name })),
    statistics: { category: 'Medium', strength_requirement: { remastered_value: 2 } }, defense: { check_penalty: { bonus_value: -1 } } } }, null);
  // Aquadynamic: a line that says what the numbers do.
  assert.deepEqual(run(armor(['Aquadynamic']), 0), all(-1));
  assert.ok(armor(['Aquadynamic']).not_encoded.includes('Aquadynamic: its check penalty doesn\'t apply to Acrobatics or Athletics checks in water or similar liquids; those numbers include it'));
  // No printed Strength value (no published suit with a check penalty lacks one): never met, and nothing in args for JSON to turn into null.
  const unmet = mergeOverlay({ name: 'X', type: 'armor', stat_block: { subtype: 'armor', statistics: { category: 'Light' }, defense: { check_penalty: { bonus_value: -1 } } } }, null);
  assert.deepEqual(unmet.effects.find((e) => e.target === 'skills.athletics').args, { penalty: -1 });
  assert.deepEqual(run(unmet, 9), all(-1));
  // No check penalty: no effect and no attack-trait line.
  const clothes = mergeOverlay(read('armor/player_core/explorers_clothing'), null);
  assert.ok(!clothes.effects.some((e) => e.compute === ARMOR_CHECK) && !clothes.not_encoded.some((t) => ATTACK.test(t)));
});

test('armor specialization: a medium or heavy armor\'s group resistance, while its category\'s node is set; chain and wood as numbers for a critical hit', () => {
  const armor = (group, category) => mergeOverlay({ name: 'X', type: 'armor', stat_block: { subtype: 'armor', statistics: { category }, defense: { armor_group: { name: group } } } }, null);
  const spec = (group, category) => armor(group, category).effects.find((e) => e.compute === WHEN_NODE);
  assert.deepEqual(['Plate', 'Composite', 'Leather', 'Skeletal'].flatMap((g) => ['Medium', 'Heavy'].map((c) => {
    const e = spec(g, c);
    return [e.target, e.args.node, e.args.value, e.bonus_type];
  })), [
    ['resistances.slashing', 'armor_specialization.medium', 1, 'resistance'], ['resistances.slashing', 'armor_specialization.heavy', 2, 'resistance'],
    ['resistances.piercing', 'armor_specialization.medium', 1, 'resistance'], ['resistances.piercing', 'armor_specialization.heavy', 2, 'resistance'],
    ['resistances.bludgeoning', 'armor_specialization.medium', 1, 'resistance'], ['resistances.bludgeoning', 'armor_specialization.heavy', 2, 'resistance'],
    ['resistances.precision', 'armor_specialization.medium', 3, 'resistance'], ['resistances.precision', 'armor_specialization.heavy', 5, 'resistance'],
  ]);
  assert.equal(spec('Plate', 'Light'), undefined, 'light armor has none');
  assert.ok(!(armor('Plate', 'Heavy').not_encoded ?? []).some((t) => /potency/.test(t)), 'the potency is in the number now (fc82.27)');
  // Chain and wood: a number on their own node, not text (fc82.18).
  assert.deepEqual(['Chain', 'Wood'].flatMap((g) => ['Medium', 'Heavy'].map((c) => [spec(g, c).target, spec(g, c).args.value, spec(g, c).bonus_type])), [
    ['armor_specialization.critical_reduction', 4, 'armor_specialization'], ['armor_specialization.critical_reduction', 6, 'armor_specialization'],
    ['armor_specialization.critical_retaliation', 3, 'armor_specialization'], ['armor_specialization.critical_retaliation', 5, 'armor_specialization'],
  ]);
  assert.equal(armor('Chain', 'Medium').not_encoded, undefined);
  assert.equal(armor('Mithral Lace', 'Heavy').not_encoded.at(-1), 'Armor specialization (mithral lace), if you have it: its effect');
  const when = (v) => MODULES[WHEN_NODE]({ graph: { resolve: () => v }, args: { node: 'n', value: 2 } });
  assert.deepEqual([when(0), when(1)], [0, 2]);
  // The Fighter's Armor Expertise (11th) sets both categories.
  const expertise = OVERLAYS.find((o) => o.id === 'pf2e:class-feature:fighter:armor-expertise');
  assert.deepEqual(expertise.effects.filter((e) => e.target.startsWith('armor_specialization')).map((e) => [e.target, e.op, e.value]),
    [['armor_specialization.medium', 'rank', 1], ['armor_specialization.heavy', 'rank', 1]]);
});

test('critical specialization from print (fc82.17): each weapon\'s Strike carries its group and the printed effect; Weapon Mastery grants it at master', () => {
  const STRIKE = { melee: { mode: 'melee' } };
  const node = (rules) => Object.entries(rules.nodes).find(([k]) => k.endsWith('.critical_specialization'));
  for (const [w, group] of [['fist', 'brawling'], ['longsword', 'sword'], ['sawtooth_saber', 'sword']]) {
    const json = read(`weapons/player_core/${w}`);
    const [name, { base, data }] = node(strikeRules(json, STRIKE));
    assert.deepEqual([name, base, data], ['strikes.{app}.melee.critical_specialization', 0, { ...strikeRules(json, STRIKE).nodes['strikes.{app}.melee.map2'].data, group, text: json.stat_block.offense.weapon_modes[0].weapon_group.text }], w);
    assert.ok(data.text.length > 40, w);
  }
  const printed = strikeRules(read('weapons/player_core/longsword'), STRIKE);
  // No printed effect: no text in data, and a line naming the group.
  const bare = strikeRules({ name: 'W', stat_block: { offense: { weapon_modes: [{ subtype: 'melee', weapon_group: { name: 'Pick' }, damage: [{ damage_type: 'piercing', dice_count: 1, die_size: 4, formula: '1d4' }] }] } } }, STRIKE);
  assert.deepEqual([node(bare)[1].data, bare.not_encoded], [{ group: 'pick', weapon: 'w', category: '', traits: [], agile: false, kind: 'melee' }, ['Critical specialization (pick): its effect isn\'t printed on this weapon']]);
  const mastery = OVERLAYS.find((o) => o.id === 'pf2e:class-feature:fighter:weapon-mastery');
  assert.deepEqual([mastery.effects, mastery.not_encoded], [[{ target: 'critical_specialization.master', op: 'rank', value: 1 }], undefined]);
  const crit = printed.effects.find((e) => e.target.endsWith('.critical_specialization'));
  const run = (rank, granted) => MODULES[crit.compute]({ graph: { resolve: (n) => (n === 'critical_specialization.master' ? granted : n === crit.args.rank ? rank : 0) }, args: crit.args });
  assert.deepEqual([run(2, 1), run(3, 1), run(4, 1), run(4, 0)], [0, 1, 1, 0]);
});

test('cross (fc82.20): a crossed-out Fist keeps the lines on its own nodes; its Strike stays, crossed, and play offers none of its switches', () => {
  const G = (k) => `01JG4ZG00000000000000000${String(k).padStart(2, '0')}`;
  const { input } = pc(HUMAN);
  const run = (...more) => build(ROOT, [...input, ...more], recordFor, { registry: REGISTRY, lists: LISTS });
  const cross = { kind: 'cross', id: G(1), v: 1, params: { on: { app: 'root/fist' } } };
  const brawler = { kind: 'give', id: G(2), v: 1, params: { record: { json: { name: 'Brawler', effects: [{ target: 'strikes.root/fist.melee.attack', value: 1, against: 'undead' }] } } } };
  const plain = characterDocument(run(), { name: 'X' });
  const r = run(cross);
  const { json, paths } = characterDocument(r, { name: 'X' });
  assert.deepEqual(json.stat_block.offense.offensive_actions, plain.json.stat_block.offense.offensive_actions, 'not a +0 attack');
  assert.equal(paths['/stat_block/offense/offensive_actions/0'].crossed, G(1));
  assert.deepEqual([json.character.crossed[0].strikes, plain.json.character.crossed], [['/stat_block/offense/offensive_actions/0'], undefined], 'the file says so too');
  assert.deepEqual([play(run()).switches.damage_types, play(r).switches.damage_types], [[{ type: 'bludgeoning', on: true }], []]);
  assert.deepEqual(play(run(brawler)).switches.situations.map((x) => x.against), ['undead']);
  assert.deepEqual(play(run(brawler, cross)).switches.situations, []);
});

// Runes on a character's weapon (fc82.23, 521-Architect's design on the bead): an equip of a composed item, read from the
// data API's item apply (fixtures in published/composed).
const COMPOSED = { flaming: read('composed/longsword_potency_striking_flaming'), holy: read('composed/longsword_potency_striking_holy'), mikazuki: read('composed/mikazuki_striking') };
const LONGSWORD_PUB = read('weapons/player_core/longsword');
const MELEE = { strikes: { melee: { mode: 'melee' } } };
const effect = (gid, rest = {}) => ({ kind: 'item_effect', id: `01JG4ZM${gid.slice(0, 19).toUpperCase().replace(/[^0-9A-Z]/g, '0')}`, v: 1, params: { game_id: gid, version: '1.0', grade: '', price_cp: 0, price_mode: 'add', ...rest } });
const POTENCY = '914c37c3a67919c52e4b77c1b7f214fb';
const STRIKING = 'c44fb34f3ea5978781ddf8a7d83af2ad';
const FLAMING = '5f2533e85526fe604079b65c1d381341';
const HOLY = '862354a73b0fb0bbf8bf329f52244a60';
const swordRef = refOf(LONGSWORD_PUB);
const composedRef = (runes, json = {}) => ({ base: swordRef, modifications: runes.map((g) => effect(g)), json });
// The host's loadRecord: a composed ref is its base plus modifications (here, the fixture they make), never its json.
const itemFor = (ref) => {
  const last = ref.modifications.at(-1);
  const g = last.params?.game_id ?? last.effect_game_id;
  return ref.base.game_id === swordRef.game_id ? (g === HOLY ? COMPOSED.holy : COMPOSED.flaming) : COMPOSED.mikazuki;
};
function runed(items, { edit = (x) => x, more = [] } = {}) {
  const { input } = pc(HUMAN);
  const steps = [...input, ...items.map((item, k) => ({ kind: 'equip', id: `01JG4ZE00000000000000000${k}${k}`, v: 1, params: { item } })), ...more];
  const load = (ref) => (ref?.base ? mergeOverlay(edit(JSON.parse(JSON.stringify(itemFor(ref)))), MELEE) : ref?.game_id === swordRef.game_id ? mergeOverlay(LONGSWORD_PUB, MELEE) : recordFor(ref));
  const r = build(ROOT, steps, load, { registry: REGISTRY, lists: LISTS });
  return { r, steps, doc: characterDocument(r, { name: 'X' }), id: (k) => `01JG4ZE00000000000000000${k}${k}` };
}
const strikeOf = (doc, id) => doc.json.stat_block.offense.offensive_actions[Object.entries(doc.paths).find(([p, x]) => /offensive_actions\/\d+$/.test(p) && x.app === id)[0].split('/').at(-1)].attack;

test('runes: a +1 striking flaming longsword attacks at +1 more, deals 2d8 and 1d6 fire, and is named so in gear; fire can be switched off', () => {
  const plain = runed([swordRef]);
  const { r, doc, id } = runed([composedRef([POTENCY, STRIKING, FLAMING])]);
  assert.deepEqual(r.marks, []);
  const [was, now] = [strikeOf(plain.doc, plain.id(0)), strikeOf(doc, id(0))];
  assert.deepEqual(now.bonus.bonuses, was.bonus.bonuses.map((b) => b + 1));
  assert.deepEqual(now.damage.map((d) => [d.formula, d.damage_type]), [[was.damage[0].formula.replace('1d8', '2d8'), 'slashing'], ['1d6', 'fire']]);
  assert.ok(!('rune' in now.damage[1]), 'rune is data, not print');
  assert.equal(r.graph.explain(`strikes.${id(0)}.melee.damage`).components[1].rune, 'flaming');
  assert.equal(r.graph.explain(`strikes.${id(0)}.melee.damage`).components[1].group, 'sword', 'where keys stay on rune components');
  assert.equal(doc.json.stat_block.gear.at(-1).name, '+1 striking flaming longsword');
  assert.deepEqual(r.not_encoded.find((x) => x.app === id(0)).rules.filter((t) => t.startsWith('Property')), ['Property rune flaming: only its extra damage is on the sheet']);
  const off = play(r, { off: ['fire'] });
  assert.ok(Object.values(off.paths).some((p) => p.off?.type === 'fire'));
  // The item bonus stacks as item bonuses do: a +2 item bonus from elsewhere replaces it, not adds.
  const more = runed([composedRef([POTENCY, STRIKING, FLAMING])], { more: [{ kind: 'give', id: '01JG4ZG0000000000000000001', v: 1, params: { record: { json: { name: 'Blessed', effects: [{ target: `strikes.${id(0)}.melee.attack`, value: 2, bonus_type: 'item' }] } } } }] });
  assert.equal(more.r.graph.resolve(`strikes.${id(0)}.melee.attack`), r.graph.resolve(`strikes.${id(0)}.melee.attack`) + 1);
});

test('runes: holy is 1d4 spirit, 2d4 vs. unholy, offered only on its Strike; legacy holy is 1d6 good vs. evil only; greater vitalizing is 2d6 persistent vs. undead', () => {
  const { r, doc, id } = runed([composedRef([POTENCY, STRIKING, HOLY]), swordRef]);
  const s = strikeOf(doc, id(0));
  assert.deepEqual(s.damage.map((d) => [d.formula, d.damage_type, d.notes]), [[s.damage[0].formula, 'slashing', undefined], ['1d4', 'spirit', '2d4 vs. unholy']]);
  assert.deepEqual(play(r).switches.situations.map((x) => [x.against, x.sources.length]), [['unholy', 1]]);
  const vs = play(r, { on: [{ against: 'unholy' }] });
  assert.equal(strikeOf({ json: vs.drawn, paths: vs.paths }, id(0)).damage[1].formula, '2d4');
  assert.equal(strikeOf(doc, id(1)).damage.length, 1, 'the plain longsword has no rune');
  const legacy = runed([composedRef([POTENCY, STRIKING, HOLY])], { edit: (x) => ({ ...x, edition: 'legacy' }) });
  const ls = strikeOf(legacy.doc, legacy.id(0));
  assert.deepEqual([ls.damage.length, ls.damage[0].notes], [1, '+1d6 good vs. evil']);
  const evil = play(legacy.r, { on: [{ against: 'evil' }] });
  assert.deepEqual(strikeOf({ json: evil.drawn, paths: evil.paths }, legacy.id(0)).damage.slice(1).map((d) => [d.formula, d.damage_type]), [['1d6', 'good']]);
  const vit = runed([composedRef([POTENCY, STRIKING, HOLY])], { edit: (x) => { x.stat_block.runes[2].name = 'Vitalizing (Greater)'; return x; } });
  assert.equal(strikeOf(vit.doc, vit.id(0)).damage[0].notes, '+2d6 persistent vitality vs. undead');
});

test("runes: a damage entry the item apply marked with its rune (fc82.81) isn't counted beside the engine's own; a rune the engine doesn't have counts from it", () => {
  const MARKED = read('composed/longsword_potency_striking_flaming_marked');
  // item: a composed item; the host loads it whatever the ref says.
  const made = (item) => runed([composedRef([POTENCY, STRIKING, FLAMING])], { edit: () => JSON.parse(JSON.stringify(item)) });
  const damage = ({ doc, id }) => strikeOf(doc, id(0)).damage.map((d) => [d.formula, d.damage_type, d.notes, d.persistent]);
  const change = (f) => { const x = JSON.parse(JSON.stringify(MARKED)); f(x.stat_block.runes, x.stat_block.offense.weapon_modes[0], x); return x; };
  const properties = (item) => { const { r, id } = made(item); return r.not_encoded.find((x) => x.app === id(0)).rules.filter((t) => t.startsWith('Property')); };
  const before = runed([composedRef([POTENCY, STRIKING, FLAMING])]);
  assert.deepEqual([damage(made(MARKED)), properties(MARKED)], [damage(before), ['Property rune flaming: only its extra damage is on the sheet']]);
  assert.deepEqual(damage(made(MARKED)).map((d) => d.slice(0, 2)), [[damage(before)[0][0], 'slashing'], ['1d6', 'fire']]);
  assert.match(damage(before)[0][0], /^2d8/);
  assert.deepEqual(strikeOf(made(MARKED).doc, made(MARKED).id(0)).bonus, strikeOf(before.doc, before.id(0)).bonus);
  // Whichever the item apply lists first, the weapon's own dice are the main damage.
  assert.deepEqual(damage(made(change((_, m) => m.damage.reverse()))), damage(before));
  // A record twice, or with its greater form, is one rune; with no marked entry (an item saved earlier) the table's counts.
  assert.deepEqual(damage(made(change((runes) => runes.push({ ...runes[2] }, { ...runes[2], name: 'Flaming (Greater)' })))), damage(before));
  assert.deepEqual(damage(made(change((_, m) => m.damage.pop()))), damage(before));
  // Decaying isn't in the table: its entry counts, once, and says the rest isn't on the sheet.
  const decaying = change((runes, m) => { runes[2].name = 'Decaying'; m.damage[1] = { ...m.damage[1], damage_type: 'void', formula: '1d4', die_size: 4, rune: 'decaying' }; });
  assert.deepEqual([damage(made(decaying)).slice(1), properties(decaying)], [[['1d4', 'void', undefined, undefined]], ['Property rune decaying: only its extra damage is on the sheet']]);
  assert.equal(made(decaying).r.graph.explain(`strikes.${made(decaying).id(0)}.melee.damage`).components[1].rune, 'decaying');
  // An entry whose record is gone still counts.
  assert.deepEqual(damage(made(change((runes) => runes.pop()))).slice(1), [['1d6', 'fire', undefined, undefined]]);
  // rune that isn't text marks nothing: the entry is the weapon's own.
  assert.deepEqual(damage(made(change((_, m) => { m.damage[0].rune = null; }))), damage(before));
  // A mode with its own traits (a bomb, a haft) takes no property rune, marked or recorded.
  assert.equal(damage(made(change((_, m) => { m.own_traits = true; }))).length, 1);
  // A mode with nothing but a rune's damage has no Strike of its own.
  const { doc, id } = made(change((_, m) => m.damage.shift()));
  assert.ok(!Object.entries(doc.paths).some(([p, x]) => /offensive_actions\/\d+$/.test(p) && x.app === id(0)));
});

test("runes: a rune's own edition says which printing's damage it is, before the weapon's", () => {
  const holy = (edition, weapon) => { const { doc, id } = runed([composedRef([POTENCY, STRIKING, HOLY])], { edit: (x) => { x.edition = weapon; if (edition) x.stat_block.runes[2].edition = edition; return x; } }); return strikeOf(doc, id(0)).damage.slice(1).map((d) => d.damage_type).concat(strikeOf(doc, id(0)).damage[0].notes ?? []); };
  assert.deepEqual([holy('legacy', 'remastered'), holy('remastered', 'legacy'), holy(undefined, 'legacy'), holy(undefined, 'remastered')], [['+1d6 good vs. evil'], ['spirit'], ['+1d6 good vs. evil'], ['spirit']]);
  const greater = (names) => { const { doc, id } = runed([composedRef([POTENCY, STRIKING, HOLY])], { edit: (x) => { const [a, b, c] = x.stat_block.runes; x.stat_block.runes = [a, b, ...names.map((name) => ({ ...c, name }))]; return x; } }); return strikeOf(doc, id(0)).damage[0].notes; };
  assert.deepEqual([['Vitalizing', 'Vitalizing (Greater)'], ['Vitalizing (Greater)', 'Vitalizing']].map(greater), Array(2).fill('+2d6 persistent vitality vs. undead'));
});

test('runes: an unknown property rune is not_encoded and adds nothing; a two-mode weapon\'s striking raises the mode its Strike uses', () => {
  const odd = runed([composedRef([POTENCY, STRIKING, HOLY])], { edit: (x) => { x.stat_block.runes[2].name = 'Kinslayer'; return x; } });
  assert.equal(strikeOf(odd.doc, odd.id(0)).damage.length, 1);
  assert.ok(odd.r.not_encoded.find((x) => x.app === odd.id(0)).rules.includes('Property rune kinslayer: not encoded, so it adds nothing to the sheet'));
  const mika = { base: { name: 'Mikazuki', game_id: '5f8da80aaa0669594044168471531e35', version: '1.0' }, modifications: [effect(STRIKING)], json: {} };
  const { doc, id } = runed([mika]);
  assert.match(strikeOf(doc, id(0)).damage[0].formula, /^2d6/);
});

test('runes: replay reads base and modifications only: a tampered json changes nothing; two copies are one fetch; bad modifications wait', () => {
  const clean = runed([composedRef([POTENCY, STRIKING, FLAMING])]);
  const tampered = runed([composedRef([POTENCY, STRIKING, FLAMING], { stat_block: { offense: { weapon_modes: [{ damage: [{ dice_count: 10, die_size: 12 }] }] } } })]);
  assert.deepEqual([tampered.r.graph.resolveAll(), tampered.r.marks], [clean.r.graph.resolveAll(), []]);
  // The step validates against format 0.1, both forms, and an empty modification list doesn't.
  const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
  const stepSchema = { $defs: schema.$defs, $ref: '#/$defs/step' };
  const old0 = { base: swordRef, modifications: [{ effect_game_id: POTENCY, grade: '' }], json: {} };
  for (const item of [composedRef([POTENCY, STRIKING, FLAMING]), old0]) assert.deepEqual(validate(stepSchema, { kind: 'equip', id: clean.id(0), v: 1, params: { item } }), []);
  assert.ok(validate(stepSchema, { kind: 'equip', id: clean.id(0), v: 1, params: { item: { ...old0, modifications: [] } } }).length);
  // The older form Encounter Builder writes reads the same.
  const old = runed([{ base: swordRef, modifications: [{ effect_game_id: POTENCY, grade: '' }, { effect_game_id: STRIKING }, { effect_game_id: FLAMING, effect_name: 'Flaming', price_mode: 'add' }], json: {} }]);
  assert.deepEqual(old.r.graph.resolveAll(), clean.r.graph.resolveAll());
  // Names, prices, ids and json don't make another fetch; a grade does.
  const a = composedRef([POTENCY, STRIKING, FLAMING], { name: 'a' });
  const b = { ...composedRef([POTENCY, STRIKING, FLAMING], { name: 'b' }), modifications: a.modifications.map((m) => ({ ...m, id: 'other', params: { ...m.params, price_cp: 99 } })) };
  const c = { ...a, modifications: [...a.modifications.slice(0, 2), effect(FLAMING, { grade: 'greater' })] };
  const eq = (item, k) => ({ kind: 'equip', id: `01JG4ZE0000000000000000${k}`, v: 1, params: { item } });
  assert.equal(refsOf(ROOT, [eq(a, 10), eq(b, 11), eq(c, 12)]).filter((x) => x.base).length, 2);
  const waits = runed([{ base: swordRef, modifications: [], json: {} }, { base: swordRef, modifications: [{ kind: 'template', id: 'x', v: 1, params: { game_id: 'g' } }], json: {} },
    { base: swordRef, modifications: [{ ...effect(FLAMING), json: {} }], json: {} }]);
  assert.deepEqual([0, 1, 2].map((k) => waits.r.steps.find((s) => s.id === waits.id(k)).reason), ['malformed step', 'not supported yet', 'not supported yet']);
  assert.deepEqual(refsOf(ROOT, waits.steps.slice(-3)).filter((x) => x.base), [], 'nothing to fetch for one that waits');
  // A homemade base makes the item a user record, checked as one (a user record can't declare Strikes yet, so it waits).
  const home = runed([{ base: { json: { name: 'Mine', type: 'weapon' }, lab: { id: 'L1' } }, modifications: [effect(STRIKING)], json: {} }]);
  assert.match(home.r.steps.find((s) => s.id === home.id(0)).reason, /^not a valid user record/);
});

test('runes: the order of steps doesn\'t change the result; runed armor says what it leaves out', () => {
  const docs = [false, true].map((rev) => {
    const { steps } = runed([composedRef([POTENCY, STRIKING, HOLY]), swordRef]);
    const r = build(ROOT, rev ? [...steps].reverse() : steps, (ref) => (ref?.base ? mergeOverlay(itemFor(ref), MELEE) : ref?.game_id === swordRef.game_id ? mergeOverlay(LONGSWORD_PUB, MELEE) : recordFor(ref)), { registry: REGISTRY, lists: LISTS });
    return JSON.stringify([r.marks, r.graph.resolveAll(), characterDocument(r, { name: 'X' })]);
  });
  assert.equal(docs[0], docs[1]);
  // A property rune on armor is listed; its potency and resilient count (fc82.27).
  const plate = read('armor/player_core/full_plate');
  plate.stat_block.runes = [{ form: 'property', name: 'Slick' }];
  assert.ok(mergeOverlay(plate, null).not_encoded.includes('Property rune slick: not encoded'));
});

test('review of #136: malformed composed refs wait, never throw; a composed pick waits; refsOf skips them', () => {
  const bad = [{ base: { base: null, modifications: [] }, modifications: [{ effect_game_id: 'x' }], json: {} }, { base: { game_id: 'a', base: 1 }, modifications: [{ effect_game_id: 'x' }], json: {} },
    { base: swordRef, modifications: [null], json: {} }, { base: swordRef, modifications: [{ kind: 'item_effect' }], json: {} }, { base: null, modifications: [], json: {} }, { base: {}, modifications: 'x', json: {} }];
  const w = runed(bad);
  assert.deepEqual(bad.map((_, k) => w.r.steps.find((s) => s.id === w.id(k)).reason),
    // The second's base is a plain ref with a stray key: it's fetched as one.
    ['not supported yet', undefined, 'not supported yet', 'not supported yet', 'malformed step', 'malformed step']);
  assert.deepEqual(refsOf(ROOT, w.steps.slice(-bad.length)).filter((x) => 'base' in x), [bad[1]], 'only the one that applies');
  const pick = { kind: 'choice', id: '01JG4ZG0000000000000000009', v: 1, params: { slot: 'root/ancestry', pick: composedRef([STRIKING]) } };
  const p = runed([], { more: [pick] });
  assert.equal(p.r.steps.find((s) => s.id === pick.id).reason, 'a composed item goes in an equip step');
  assert.deepEqual(refsOf(ROOT, [pick]).filter((x) => 'base' in x), []);
});

// Runes on a character's armor (fc82.27, 521-Architect's design on the bead), from the staging item apply (published/composed).
test('armor runes: potency raises the armor\'s own item bonus; resilient is an item bonus to saves; specialization adds the potency', () => {
  const plain = mergeOverlay(read('armor/player_core/full_plate'), null);
  const runedPlate = mergeOverlay(read('composed/full_plate_potency_resilient'), null);
  const by = (r, t) => r.effects.filter((e) => e.target === t);
  assert.deepEqual(by(runedPlate, 'ac').map((e) => [e.value ?? e.args, e.bonus_type]), [[7, 'item'], ...by(plain, 'ac').slice(1).map((e) => [e.value ?? e.args, e.bonus_type])]);
  assert.deepEqual(['fortitude', 'reflex', 'will'].map((x) => by(runedPlate, `saves.${x}`)), ['fortitude', 'reflex', 'will'].map((x) => [{ target: `saves.${x}`, value: 1, bonus_type: 'item' }]));
  assert.ok(!runedPlate.not_encoded.some((t) => /potency|resilient/i.test(t)));
  assert.equal(runedPlate.effects.find((e) => e.compute === WHEN_NODE).args.value, 3, 'plate, heavy: 2 + potency 1');
  const medium = read('composed/full_plate_potency_resilient');
  medium.stat_block.statistics = { ...medium.stat_block.statistics, category: 'Medium' };
  assert.equal(mergeOverlay(medium, null).effects.find((e) => e.compute === WHEN_NODE).args.value, 2, 'plate, medium: 1 + potency 1');
  assert.deepEqual(mergeOverlay(read('composed/steel_shield_reinforcing_minor'), null).effects.map((e) => [e.target, e.value]), [['shields.bonus', 2]], 'a runed shield adds no AC or save lines, only what raising it gives');
  // Explorer's Clothing has no AC item bonus of its own and still takes the rune: unarmored defense, +1 item.
  const clothes = mergeOverlay(read('composed/explorers_clothing_potency'), null);
  assert.deepEqual(clothes.effects.filter((e) => e.target === 'ac').map((e) => e.value ?? e.args), [1, { cap: 5 }, { rank: 'rank.armor.unarmored' }]);
  // A legacy suit, from the Core Rulebook's runes.
  const legacy = mergeOverlay(read('composed/legacy_full_plate_potency_resilient'), null);
  assert.deepEqual([by(legacy, 'ac')[0].value, by(legacy, 'saves.will')[0].value], [7, 1]);
  // Fortification: listed, with what it may leave off the penalties.
  const fort = mergeOverlay(read('composed/full_plate_potency_fortification'), null);
  assert.ok(fort.not_encoded.some((t) => /^Property rune fortification: its flat check on a critical hit isn't encoded, and it raises the Strength the armor needs/.test(t)));
  // An unknown category returns early, and still says what the runes would add.
  const odd = mergeOverlay({ ...read('composed/full_plate_potency_resilient'), stat_block: { ...read('composed/full_plate_potency_resilient').stat_block, statistics: { category: 'Odd' } } }, null);
  assert.deepEqual(odd.not_encoded, ['Armor category Odd', 'Armor potency +1: not in AC', 'Resilient rune (+1 to saves): not in the saves']);
});

test('armor runes on a character: AC and saves up by 1 over plain full plate; another item bonus to saves doesn\'t stack; two suits count the higher, marked', () => {
  const PLATE_PUB = read('armor/player_core/full_plate');
  const plateRef = refOf(PLATE_PUB);
  const RUNED = read('composed/full_plate_potency_resilient');
  const SHIELD = read('composed/steel_shield_reinforcing_minor');
  const wear = (items, more = []) => {
    const { input } = pc(HUMAN);
    const steps = [...input, ...items.map((item, k) => ({ kind: 'equip', id: `01JG4ZE00000000000000000${k}${k}`, v: 1, params: { item } })), ...more];
    const load = (ref) => (ref?.base ? mergeOverlay(ref.base.game_id === plateRef.game_id ? RUNED : SHIELD, null) : ref?.game_id === plateRef.game_id ? mergeOverlay(PLATE_PUB, null) : recordFor(ref));
    return build(ROOT, steps, load, { registry: REGISTRY, lists: LISTS });
  };
  const runed = { base: plateRef, modifications: [effect(POTENCY), effect(STRIKING)], json: {} };
  const [plain, r] = [wear([plateRef]), wear([runed])];
  const v = (x, n) => x.graph.resolve(n);
  assert.deepEqual(['ac', 'saves.fortitude', 'saves.reflex', 'saves.will'].map((n) => v(r, n) - v(plain, n)), [1, 1, 1, 1]);
  const cloak = { kind: 'give', id: '01JG4ZG0000000000000000001', v: 1, params: { record: { json: { name: 'Cloak', effects: [{ target: 'saves.will', value: 1, bonus_type: 'item' }] } } } };
  assert.equal(v(wear([runed], [cloak]), 'saves.will'), v(r, 'saves.will'), 'item bonuses don\'t stack');
  const two = wear([runed, plateRef]);
  assert.deepEqual([v(two, 'ac'), v(two, 'saves.will')], [v(r, 'ac'), v(r, 'saves.will')]);
  assert.ok(two.marks.some((m) => m.code === 'over_max'));
  // The data API names the composed item Full Plate; the gear entry carries its runes.
  const doc = characterDocument(r, { name: 'X' });
  assert.ok(JSON.stringify(doc.json.stat_block).includes('+1 resilient full plate'));
  // A reinforced shield's Hardness and HP come from the composed item, as printed.
  const shield = wear([{ base: { name: 'Steel Shield', game_id: 'x', version: '1.0' }, modifications: [effect(STRIKING)], json: {} }]);
  assert.match(JSON.stringify(characterDocument(shield, { name: 'X' }).json.stat_block.gear), /Hardness 8/i);
});

// Situational bonuses (fc82.12, 521-Architect's design on the bead): switches, as #120 has them.
test('Seer Elf: +1 circumstance on Arcana, Nature, Occultism and Religion to Identify Magic or Decipher Writing; Whisper Elf: +2 to Seek, its limit listed; off, nothing changes', () => {
  const SEER = 'to Identify Magic or Decipher Writing of a magical nature';
  const SEEK = 'to Seek hidden or undetected creatures within 30 feet';
  const seer = pc(ELF, HERITAGES.seer_elf);
  const whisper = pc(ELF, HERITAGES.whisper_elf);
  const plain = pc(ELF, HERITAGES.woodland_elf);
  const FOUR = ['arcana', 'nature', 'occultism', 'religion'].map((s) => `skills.${s}`);
  const ALL = ['perception', ...FOUR, 'skills.athletics', 'skills.stealth'];
  // Every switch off: the same numbers as an elf without them.
  for (const r of [seer, whisper]) assert.deepEqual(ALL.map(r.v), ALL.map(plain.v));
  const on = (r, situation) => ALL.map((n) => r.graph.view([{ situation }]).resolve(n) - r.v(n));
  assert.deepEqual(on(seer, SEER), [0, 1, 1, 1, 1, 0, 0]);
  assert.deepEqual(on(whisper, SEEK), [2, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(whisper.doc.senses.perception.modifiers.map((m) => m.name), [`+2 circumstance ${SEEK}`]);
  // Trained in Arcana: the note prints under it, and play() offers the switch.
  const train = { kind: 'give', id: '01JG4ZG0000000000000000077', v: 1, params: { record: { json: { name: 'Train', effects: [{ target: 'rank.skills.arcana', op: 'rank', value: 1 }] } } } };
  const trained = build(ROOT, [...seer.input, train], recordFor, { registry: REGISTRY, lists: { ...LISTS, skills: ['acrobatics', 'athletics', 'stealth'] } });
  const arcana = characterDocument(trained, { name: 'X' }).json.stat_block.statistics.skills.find((k) => /arcana/i.test(k.name));
  assert.deepEqual(arcana.modifiers?.map((m) => m.name), [`+1 circumstance ${SEER}`]);
  assert.deepEqual(play(trained).switches.situations.map((x) => x.situation), [SEER]);
  // Untrained, it's on the sheet all the same (fc82.30): the note and the switch.
  assert.deepEqual(play(seer).switches.situations.map((x) => x.situation), [SEER]);
  const untrained = seer.doc.statistics.skills.find((k) => k.name === 'Arcana');
  assert.deepEqual([untrained.value, untrained.modifiers?.map((m) => m.name)], [seer.v('skills.arcana'), [`+1 circumstance ${SEER}`]]);
  assert.deepEqual(play(whisper).switches.situations.map((x) => x.situation), [SEEK]);
  const notes = (r) => overlayFor({ entry_id: HERITAGES[r]['entry-id'] }).not_encoded;
  assert.deepEqual(notes('whisper_elf').map((t) => t.split(' ').slice(0, 3).join(' ')), ['When you target', 'Neither the Seek']);
  assert.ok(!(notes('seer_elf') ?? []).some((t) => /circumstance/.test(t)));
  assert.ok(notes('arctic_elf')[0].startsWith('You treat environmental cold') && notes('woodland_elf').some((t) => /Take Cover/.test(t)), 'text by design, still listed');
});

// Innate spells (fc82.10, 521-Architect's design on the bead).
test('Seer Elf\'s detect magic: Arcane Innate Spells, a cantrip at half the level rounded up; none without it; crossing out the heritage takes it; a bad entry is skipped and reported', () => {
  // pc()'s held is a helper, so the sheet is written from a build of its steps.
  const again = (r) => (typeof r.held === 'function' ? build(ROOT, r.input, recordFor, { registry: REGISTRY, lists: { ...LISTS, skills: ['acrobatics', 'athletics', 'stealth'] } }) : r);
  const spells = (r) => characterDocument(again(r), { name: 'X' }).json.stat_block.offense.offensive_actions.filter((a) => a.offensive_action_type === 'spells');
  const [one] = spells(pc(ELF, HERITAGES.seer_elf));
  assert.equal(one.name, 'Arcane Innate Spells');
  assert.deepEqual([one.spells.spell_tradition, one.spells.spell_type], ['Arcane', 'Innate Spells']);
  const [list] = one.spells.spell_list;
  assert.deepEqual([list.cantrips, list.level, list.level_text], [true, 1, '(1st)']);
  assert.deepEqual(list.spells, [{ name: 'detect magic', count: 1, links: [{ alt: 'detect magic', aonid: 1485, 'game-obj': 'Spells', name: 'detect magic', type: 'link' }], subtype: 'spell', type: 'stat_block_section' }]);
  assert.deepEqual(spells(pc(ELF, HERITAGES.seer_elf, { level: 5 }))[0].spells.spell_list[0].level_text, '(3rd)');
  assert.deepEqual(spells(pc(ELF, HERITAGES.woodland_elf)), []);
  const seer = pc(ELF, HERITAGES.seer_elf);
  const her = seer.input.find((s) => s.params.slot === 'root/heritage');
  const crossed = build(ROOT, [...seer.input, { kind: 'cross', id: '01JG4ZG0000000000000000088', v: 1, params: { on: { app: her.id } } }], recordFor, { registry: REGISTRY, lists: LISTS });
  assert.deepEqual(spells(crossed), []);
  // A person's record adding a bad entry, and the same spell again: the bad one skipped and reported, detect magic once.
  const give = (effects) => ({ kind: 'give', id: '01JG4ZG0000000000000000077', v: 1, params: { record: { json: { name: 'Mine', effects } } } });
  const add = (entry) => ({ target: 'spells.innate', op: 'add', entry });
  const mine = build(ROOT, [...seer.input, give([add({ id: 'x', name: 'shield' }), add({ id: 'arcane:detect_magic_2', name: 'Detect Magic', tradition: 'arcane', cantrip: true, aonid: 1485 })])], recordFor, { registry: REGISTRY, lists: LISTS });
  const doc = characterDocument(mine, { name: 'X' });
  assert.deepEqual(doc.skipped, [{ list: 'spells.innate', id: 'x', why: 'no tradition' }]);
  assert.deepEqual(spells(mine)[0].spells.spell_list[0].spells.map((s) => s.name), ['detect magic']);
  assert.equal(characterDocument(again(seer), { name: 'X' }).skipped, undefined);
  assert.ok(!overlayFor({ entry_id: HERITAGES.seer_elf['entry-id'] }).not_encoded, 'nothing left as text');
});

test('innate spells above cantrips (fc82.94): by rank, highest first, then cantrips; once per day for each entry; a rank from a node; one without a rank reported', () => {
  const add = (id, name, more) => ({ target: 'spells.innate', op: 'add', entry: { id, name, tradition: 'arcane', aonid: 1, ...more } });
  const seer = pc(ELF, HERITAGES.seer_elf);
  const write = (effects) => characterDocument(build(ROOT, [...seer.input, { kind: 'give', id: '01JG4ZG0000000000000000077', v: 1, params: { record: { json: { name: 'Mine', effects } } } }], recordFor, { registry: REGISTRY, lists: LISTS }), { name: 'X' });
  const lists = (doc) => doc.json.stat_block.offense.offensive_actions.filter((a) => a.offensive_action_type === 'spells')[0].spells.spell_list.map((l) => [l.cantrips, l.level, l.level_text, l.spells.map((s) => [s.name, s.count])]);
  const detect = ['detect magic', 1];
  const doc = write([add('a', 'charm', { rank: 1 }), add('b', 'heal', { rank: 3 }), add('c', 'Charm', { rank: 1 }), add('d', 'charm', { rank: 3 }), add('e', 'fly', { rank: 'level' }), add('f', 'daze', { cantrip: true, rank: 2 })]);
  assert.deepEqual(lists(doc), [[undefined, 3, '3rd', [['heal', 1], ['charm', 1]]], [undefined, 1, '1st', [['charm', 2], ['fly', 1]]], [true, 2, '(2nd)', [['daze', 1]]], [true, 1, '(1st)', [detect]]]);
  assert.equal(doc.skipped, undefined);
  const bad = write([{}, { rank: 0 }, { rank: 11 }, { rank: 1.5 }, { rank: 'no.such.node' }, { rank: 'spells.innate' }].map((more, i) => add(`bad${i}`, 'charm', more)));
  assert.deepEqual([lists(bad), bad.skipped], [[[true, 1, '(1st)', [detect]]], [0, 1, 2, 3, 4, 5].map((i) => ({ list: 'spells.innate', id: `bad${i}`, why: 'no rank from 1 to 10' }))]);
  // Uses: a number or a node, added up over two sources; only a count that is one node's has a path to it.
  const uses = write([add('a', 'charm', { rank: 1, uses: 2 }), add('b', 'heal', { rank: 1, uses: 'level' }), add('c', 'charm', { rank: 1, uses: 'level' }), add('d', 'daze', { cantrip: true, uses: 9 }), add('e', 'haste', { rank: 3 }), ...[0, -1, 1.5, 'no.such.node'].map((n, i) => add(`u${i}`, 'fly', { rank: 1, uses: n }))]);
  assert.deepEqual(lists(uses).map((l) => l[3]), [[['haste', 1]], [['charm', 3], ['heal', 1]], [detect, ['daze', 1]]]);
  assert.deepEqual(uses.skipped.map((s) => [s.id, s.why]), [0, 1, 2, 3].map((i) => [`u${i}`, 'uses not 1 or more']));
  assert.deepEqual(Object.entries(uses.paths).filter(([p]) => /spell_list/.test(p)).map(([p, x]) => [p.replace(/.*spell_list/, ''), x.node]), [['/1/spells/1/count', 'level']]);
  // A cantrip whose name reads like another spell's rank and name is still its own.
  assert.deepEqual(lists(write([add('a', 'charm', { rank: 1 }), add('b', '1 charm', { cantrip: true })])), [[undefined, 1, '1st', [['charm', 1]]], [true, 1, '(1st)', [detect, ['1 charm', 1]]]]);
  // One cantrip twice: once, at the higher rank, whichever comes first.
  for (const [r, want] of [[3, 3], [1, 1]]) assert.deepEqual(lists(write([add('x', 'Detect Magic', { cantrip: true, rank: r })])).map((l) => [l[1], l[3].length]), [[want, 1]]);
});

// Energy-resistant and energy-absorbing runes on armor (fc82.28, 521-Architect's design on the bead), from the staging item
// apply with choices (published/composed).
test('resistance runes: the chosen type at 5 or 10; unchosen adds nothing; off-book and repeated types are breaks; a different kind of rune may repeat a type', () => {
  const rules = (f) => mergeOverlay(read(`composed/${f}`), null);
  const res = (r) => r.effects.filter((e) => e.target.startsWith('resistances.') && e.compute === undefined).map((e) => [e.target, e.value, e.bonus_type]);
  const fc = rules('chain_mail_fire_greater_cold');
  assert.deepEqual(res(fc), [['resistances.fire', 5, 'resistance'], ['resistances.cold', 10, 'resistance']]);
  assert.equal(fc.breaks, undefined);
  const none = rules('chain_mail_energy_resistant_unchosen');
  assert.deepEqual(res(none), []);
  assert.ok(none.not_encoded.includes('Property rune energy-resistant: its damage type isn\'t chosen, so it adds no resistance'));
  assert.deepEqual(rules('chain_mail_sonic').breaks.map((b) => [b.id, b.node]), [['energy-resistant:sonic', 'resistances.sonic']]);
  assert.deepEqual(res(rules('chain_mail_sonic')), [['resistances.sonic', 5, 'resistance']], 'kept, not refused');
  const force = read('composed/chain_mail_sonic');
  force.stat_block.runes.find((r) => r.choices).choices = { damage_type: 'force' };
  assert.deepEqual(mergeOverlay(force, null).breaks.map((b) => b.id), ['energy-resistant:force'], 'a new answer is a new id: an approval lapses');
  assert.deepEqual(rules('chain_mail_fire_fire').breaks.map((b) => b.id), ['energy-resistant:fire:twice']);
  assert.deepEqual(rules('chain_mail_fire_fire_sonic').breaks.map((b) => b.id), ['energy-resistant:fire:twice', 'energy-resistant:sonic']);
  const cross = rules('chain_mail_resistant_fire_absorbing_fire');
  assert.equal(cross.breaks, undefined, 'each rune speaks only of its own kind');
  assert.ok(cross.not_encoded.some((t) => /^Property rune energy-absorbing: its reaction/.test(t)));
  const abs = rules('chain_mail_greater_energy_absorbing_acid');
  assert.deepEqual(res(abs), [['resistances.acid', 10, 'resistance']]);
  // Not a single word: not chosen.
  const odd = read('composed/chain_mail_sonic');
  odd.stat_block.runes.find((r) => r.choices).choices = { damage_type: ['fire', 'cold'] };
  assert.deepEqual(res(mergeOverlay(odd, null)), []);
});

test('resistance runes on a character: higher of two of one type counts; an off-book type reddens only its own resistance, with an off_book mark whose id carries the answer', () => {
  const CHAIN = read('armor/player_core/chain_mail');
  const ref = refOf(CHAIN);
  const wear = (file, more = [], change = (x) => x) => {
    const { input } = pc(HUMAN);
    const steps = [...input, { kind: 'equip', id: '01JG4ZE0000000000000000011', v: 1, params: { item: { base: ref, modifications: [effect(POTENCY)], json: {} } } }, ...more];
    return build(ROOT, steps, (r) => (r?.base ? mergeOverlay(change(read(`composed/${file}`)), null) : recordFor(r)), { registry: REGISTRY, lists: LISTS });
  };
  const fire2 = wear('chain_mail_fire_fire');
  assert.equal(fire2.graph.resolve('resistances.fire'), 5);
  // Fire and greater fire: the higher counts (and it's still a break: one kind, one type twice).
  const greater = wear('chain_mail_fire_fire', [], (j) => { j.stat_block.runes.filter((r) => r.choices)[1].name = 'Energy-Resistant (Greater)'; return j; });
  assert.equal(greater.graph.resolve('resistances.fire'), 10);
  assert.deepEqual(greater.marks.filter((m) => m.code === 'off_book').map((m) => m.id), ['energy-resistant:fire:twice']);
  const sonic = wear('chain_mail_sonic');
  const off = sonic.marks.filter((m) => m.code === 'off_book');
  assert.deepEqual(off.map(({ code, kind, app, id, node }) => ({ code, kind, app, id, node })), [{ code: 'off_book', kind: 'rule', app: '01JG4ZE0000000000000000011', id: 'energy-resistant:sonic', node: 'resistances.sonic' }]);
  const { paths } = characterDocument(sonic, { name: 'X' });
  const red = Object.entries(paths).filter(([, p]) => p.rule).map(([k, p]) => [p.node, p.rule]);
  assert.deepEqual(red, [['resistances.sonic', [{ apps: ['01JG4ZE0000000000000000011'], value: 5 }]]], 'not AC, not the saves');
  assert.deepEqual(Object.values(play(sonic).paths).filter((p) => p.rule).map((p) => p.node), ['resistances.sonic'], 'play() draws the same red');
  // Equipment can't be crossed out, so its break can't outlive its line.
  const line = { target: 'resistances.sonic', value: 5, bonus_type: 'resistance' };
  const crossed = wear('chain_mail_sonic', [{ kind: 'cross', id: '01JG4ZG0000000000000000099', v: 1, params: { on: { app: '01JG4ZE0000000000000000011', line } } }]);
  assert.equal(crossed.steps.at(-1).reason, 'turn off its equip step');
  const two = wear('chain_mail_fire_fire_sonic').marks.filter((m) => m.code === 'off_book').map((m) => m.id);
  assert.deepEqual(two, ['energy-resistant:fire:twice', 'energy-resistant:sonic']);
  assert.deepEqual(wear('chain_mail_resistant_fire_absorbing_fire').marks.filter((m) => m.code === 'off_book'), []);
});

test('resistance runes: the composed ref\'s key includes choices, sorted, so a fire suit and a cold suit are two fetches; a user record can\'t declare breaks', () => {
  const ref = refOf(read('armor/player_core/chain_mail'));
  const mod = (choices) => ({ kind: 'item_effect', id: 'm', v: 1, params: { game_id: 'er', version: '1.0', grade: 8, price_mode: 'add', choices } });
  const fetched = (...cs) => refsOf(ROOT, cs.map((c, k) => ({ kind: 'equip', id: `01JG4ZE000000000000000001${k}`, v: 1, params: { item: { base: ref, modifications: [mod(c)], json: {} } } }))).filter((x) => x.base).length;
  assert.equal(fetched({ damage_type: 'fire' }, { damage_type: 'cold' }), 2);
  assert.equal(fetched({ b: 'x', damage_type: 'fire' }, { damage_type: 'fire', b: 'x' }), 1, 'key order doesn\'t matter');
  assert.equal(fetched({ damage_type: 'fire' }, { damage_type: 'fire' }), 1);
  assert.ok(checkUserRecord({ name: 'x', breaks: [{ id: 'a', node: 'ac', text: 't' }] }).errors.includes('unknown field breaks'));
});

// Rules that change no number, on the sheet where a printed creature has them (fc82.14, 521-Architect).
test('void healing on the Hit Points line, linked; the Awakened abilities with the printed text; Flying Animal and Water-dwelling by name; the aquatic trait linked, no Aquatic ability', () => {
  const autos = (p) => (p.doc.defense.automatic_abilities ?? []).map((a) => a.name);
  const dh = pc(HUMAN, HERITAGES.dhampir);
  assert.deepEqual(dh.doc.defense.hitpoints[0].automatic_abilities, [{ name: 'void healing', ability_type: 'automatic', subtype: 'ability', type: 'stat_block_section',
    links: [{ alt: 'void healing', aonid: 83, 'game-obj': 'MonsterAbilities', name: 'void healing', type: 'link' }] }]);
  assert.deepEqual(autos(dh), [], 'on the Hit Points line and nowhere else');
  const jaws = [['attack', atk('jaws')]];
  const animal = pc(ANIMAL, ANIMAL_HERITAGES.flying_animal, { her: jaws });
  const printed = Object.fromEntries(ANIMAL.ancestry.abilities.map((a) => [a.name, a]));
  for (const n of ['Awakened Form', 'Awakened Mind']) {
    const a = animal.doc.defense.automatic_abilities.find((x) => x.name === n);
    assert.deepEqual([a.text, a.links], [printed[n].text, printed[n].links], n);
  }
  assert.deepEqual(autos(animal), ['Awakened Form', 'Awakened Mind', 'Flying Animal']);
  const swim = (form) => pc(ANIMAL, ANIMAL_HERITAGES.swimming_animal, { her: [...jaws, ['form', { id: `pf2e:option:swimming-animal:${form}` }, form === 'water-dwelling' ? [['land', value('no')]] : []]] });
  const aquatic = swim('aquatic');
  assert.deepEqual(aquatic.doc.creature_type.traits.find((t) => t.name === 'Aquatic'), { name: 'Aquatic', type: 'trait', 'game-obj': 'Traits',
    'game-id': '978beb291b7b1c2b3bd65e46fa769e12', 'entry-id': '39079c38-3252-4884-b6fd-ca734419be16', link: { alt: 'Aquatic', aonid: 533, 'game-obj': 'Traits', name: 'Aquatic', type: 'link' } });
  assert.deepEqual(autos(aquatic), ['Awakened Form', 'Awakened Mind']);
  assert.deepEqual(swim('water-dwelling').doc.defense.automatic_abilities.at(-1).text, 'You can hold your breath underwater for 10 minutes before needing air.');
  for (const o of ['pf2e:option:swimming-animal:aquatic', 'pf2e:option:swimming-animal:water-dwelling']) assert.equal(recordFor({ id: o }).not_encoded, undefined, o);
  assert.equal(overlayFor({ entry_id: ANIMAL['entry-id'] }).not_encoded, undefined);
  // Crossing out the heritage takes its ability.
  const h = dh.applications.find((a) => a.slot === 'root/heritage');
  const crossed = build(ROOT, [...dh.input, { kind: 'cross', id: '01JG4ZZ0000000000000000001', v: 1, params: { on: { app: h.path } } }], recordFor, { registry: REGISTRY, lists: LISTS });
  assert.equal(characterDocument(crossed, { name: 'X' }).json.stat_block.defense.hitpoints[0].automatic_abilities, undefined);
});

test('a person\'s automatic ability: a bad entry is skipped and reported; a text one is written', () => {
  const add = (entry) => ({ target: 'abilities.automatic', op: 'add', entry });
  const base = pc(HUMAN);
  const steps = [...base.input, { kind: 'give', id: '01JG4ZZ0000000000000000002', v: 1, params: { record: { json: { name: 'Mine', effects: [
    add({ id: 'a', name: 'Gills', text: 'You breathe water.' }), add({ id: 'b', name: '!!', text: 'x' }), add({ id: 'c', name: 'Odd', text: 'x', on: 'speed' }),
    add({ id: 'd', name: 'Bad Link', aonid: 1, game_obj: 'javascript:' }), add({ id: 'e', name: 'Blank' }), add({ id: 'f', name: 'Ghost', printed: true }), add({ id: 'g', name: 'No Id', game_obj: 'Actions', aonid: 'x' }),
    add({ id: 'h', name: 'Gills', text: 'Other gills.' }), add({ id: 'i', name: 'Gills', text: 'You breathe water.' }),
  ] } } } }];
  const doc = characterDocument(build(ROOT, steps, recordFor, { registry: REGISTRY, lists: LISTS }), { name: 'X' });
  assert.deepEqual(doc.json.stat_block.defense.automatic_abilities.map((a) => [a.name, a.text]), [['Gills', 'You breathe water.'], ['Gills', 'Other gills.']], 'same name, other text: both; same text: once');
  assert.deepEqual(doc.skipped.map((s) => [s.id, s.why]), [['b', 'no name'], ['c', 'no known place'], ['d', 'no known game_obj'], ['e', 'no text'], ['f', 'no printed ability'], ['g', 'no aonid']]);
});

// Innate spell attack and DC (fc82.32, 521-Architect; Player Core p. 298): trained, expert from 12th, Charisma.
test('innate spells carry the spell attack and DC on every tradition\'s block, with paths; expert from 12th; frightened lowers both, prone the attack only; proficiencies unchanged', () => {
  const lists = { ...LISTS, skills: ['acrobatics', 'athletics', 'stealth'] };
  const at = (level, more = []) => build(ROOT, [...pc(ELF, HERITAGES.seer_elf, { level }).input, ...more], recordFor, { registry: REGISTRY, lists });
  const r = at(1);
  const v = (x, n) => x.graph.resolve(n);
  const cha = v(r, 'attributes.cha');
  assert.deepEqual([v(r, 'spells.innate_attack'), v(r, 'spells.innate_dc')], [cha + 3, 10 + cha + 3], 'trained: 2 + level 1');
  // Trained at 11th (2 + 11), expert at 12th (4 + 12).
  assert.deepEqual([at(11), at(12)].map((x) => [v(x, 'spells.innate_attack') - cha, v(x, 'spells.innate_dc') - cha]), [[13, 23], [16, 26]]);
  // A second tradition: every block carries both, each with its path.
  const give = { kind: 'give', id: '01JG4ZG0000000000000000077', v: 1, params: { record: { json: { name: 'Mine', effects: [{ target: 'spells.innate', op: 'add', entry: { id: 'divine:guidance', name: 'guidance', tradition: 'divine', cantrip: true, aonid: 1520 } }] } } } };
  const two = at(1, [give]);
  const { json, paths } = characterDocument(two, { name: 'X' });
  const actions = json.stat_block.offense.offensive_actions;
  const blocks = actions.map((a, i) => [a, i]).filter(([a]) => a.offensive_action_type === 'spells');
  assert.deepEqual(blocks.map(([a]) => [a.name, a.spells.spell_attack, a.spells.saving_throw]), ['Arcane', 'Divine'].map((t) => [`${t} Innate Spells`, cha + 3,
    { dc: 13 + cha, text: `DC ${13 + cha}`, subtype: 'save_dc', type: 'stat_block_section' }]));
  for (const [, i] of blocks) assert.deepEqual([paths[`/stat_block/offense/offensive_actions/${i}/spells/spell_attack`].node, paths[`/stat_block/offense/offensive_actions/${i}/spells/saving_throw/dc`].node], ['spells.innate_attack', 'spells.innate_dc']);
  // Conditions, through play().
  const delta = (conds) => {
    const p = play(two, { conditions: conds });
    const s = p.drawn.stat_block.offense.offensive_actions[blocks[0][1]].spells;
    return [s.spell_attack - cha - 3, s.saving_throw.dc - 13 - cha, s.saving_throw.text === `DC ${s.saving_throw.dc}`];
  };
  assert.deepEqual(delta([{ name: 'frightened', value: 1 }]), [-1, -1, true]);
  assert.deepEqual(delta([{ name: 'prone' }]), [-2, 0, true]);
  assert.deepEqual(delta([{ name: 'stupefied', value: 2 }]), [-2, -2, true]);
  assert.deepEqual(delta([{ name: 'clumsy', value: 2 }]), [0, 0, true]);
  // Its rank isn't a proficiency the sheet lists.
  const woodland = build(ROOT, pc(ELF, HERITAGES.woodland_elf).input, recordFor, { registry: REGISTRY, lists });
  assert.deepEqual(json.character.proficiencies, characterDocument(woodland, { name: 'X' }).json.character.proficiencies);
});

test('a DC of "your class DC or spell DC, whichever is higher" is not_encoded (fc82.32)', () => {
  const feat = (text) => mergeOverlay({ name: 'F', type: 'feat', feat: { name: 'F', text } }, { id: 'x' }).not_encoded ?? [];
  assert.deepEqual(feat('A basic Reflex save against your class DC or spell DC, whichever is higher.').length, 1);
  assert.deepEqual(feat('A Will save against the higher of your class DC or spell DC.').length, 1);
  assert.deepEqual(feat('A Fortitude save against your class DC or your spell DC.').length, 1);
  assert.deepEqual(feat('A basic Reflex save against your class DC.'), []);
});

// fc82.39: a published feat or heritage with no overlay says its rules aren't read, unless it's on the reviewed
// needs-nothing list; one with an overlay is read (in part if the overlay has a not_encoded line).
test('unread feats and heritages say so; a reviewed one or one with an overlay doesn\'t', () => {
  const pub = (path) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${path}.json`, import.meta.url), 'utf8'));
  const lines = (json, overlay = null) => mergeOverlay(json, overlay).not_encoded ?? [];
  assert.deepEqual(lines({ ...pub('feats/player_core/shield_block'), name: 'New Feat', 'entry-id': 'not-reviewed' }), ["New Feat: its rules aren't read yet"]);
  assert.deepEqual(lines(pub('heritages/player_core_2/elfbane_hobgoblin')), ["Elfbane Hobgoblin: its rules aren't read yet"]);
  assert.deepEqual(lines(pub('feats/player_core/reactive_shield')), [], 'on the needs-nothing list');
  assert.deepEqual(lines(pub('heritages/player_core/skilled_human'), overlayFor({ entry_id: pub('heritages/player_core/skilled_human')['entry-id'] })), []);
  // A plain armor is read from print, so it never gets it.
  assert.deepEqual(lines(pub('armor/player_core/chain_mail')).filter((t) => /aren't read/.test(t)), []);
  // Toughness: read in part, its recovery DC quoted.
  const tough = mergeOverlay({ name: 'Toughness', type: 'feat', 'entry-id': 'abb4f413-cb7f-44e6-ad11-5bff25f2354b', feat: { level: 1, text: 'x' } }, overlayFor({ entry_id: 'abb4f413-cb7f-44e6-ad11-5bff25f2354b' }));
  assert.deepEqual([tough.effects, tough.not_encoded], [[{ target: 'hp_max', from: 'level' }], ['Toughness: "You reduce the DC of recovery checks by 1." No recovery check DC on the sheet']]);
});

test('unread equipment says so (fc82.100): a level, magic or an item bonus; plain gear, runes and materials don\'t', () => {
  const lines = (stat_block, type = 'equipment', overlay = null) => mergeOverlay({ name: 'Thing', type, 'entry-id': 'made-thing', stat_block: { subtype: type, text: '', traits: [], ...stat_block } }, overlay).not_encoded ?? [];
  const said = ["Thing: its rules aren't read yet"];
  const boots = { level: 7, item_category: 'Worn Items', traits: [{ name: 'Invested' }, { name: 'Magical' }], text: 'These boots give you a +5-foot item bonus to your Speed.' };
  assert.deepEqual(lines(boots), said);
  assert.deepEqual(lines({ level: 4, item_category: 'Armor' }), said, 'a specific armor');
  assert.deepEqual(lines({ level: 0, traits: [{ name: 'Alchemical' }] }), said);
  assert.deepEqual(lines({ level: 0, text: 'Sterling tools give a +1 item bonus.' }), said);
  assert.deepEqual(lines({ level: 0, text: 'Earplugs give you a +1 circumstance bonus to saves against auditory effects.' }), said);
  assert.deepEqual(lines({ level: 2, item_category: 'Armor', item_subcategory: 'Precious Material Armor' }), said, 'adamantine armor, equipped as it is');
  assert.deepEqual(lines({ level: 0, item_category: 'Adventuring Gear', text: 'A rope.' }), []);
  assert.deepEqual([lines({ ...boots, item_category: 'Runes' }), lines({ ...boots, item_category: 'Materials' })], [[], []], 'read on their item');
  assert.deepEqual(lines(boots, 'equipment', { effects: [{ target: 'speed', value: 5, bonus_type: 'item' }] }), [], 'an overlay reads it');
});

test('an overlay\'s versions (fc82.101): the one named, or the item\'s own name; else it asks; one without a row is quoted whole', () => {
  const ring = (...names) => ({ name: 'Ring', type: 'equipment', 'entry-id': 'made-ring', stat_block: { subtype: 'equipment', level: 3, text: 'A ring.', traits: [{ name: 'Invested' }],
    statistics: { abilities: [{ name: 'Activate', activation_name: 'Hum', frequency: 'once per day', effect: 'It hums.' }] }, variants: names.map((name, i) => ({ name, level: 3 + 6 * i, text: `${name} text.` })) } });
  const versions = { Ring: { effects: [{ target: 'perception', value: 1, bonus_type: 'item' }], lines: [] }, 'Ring (Greater)': { effects: [{ target: 'perception', value: 2, bonus_type: 'item' }], lines: ['It glows.'] } };
  const got = (item, variant) => { const r = mergeOverlay(item, { id: 'made', entry_id: 'made-ring', versions }, { variant }); return [r.effects.map((e) => e.value), (r.not_encoded ?? []).filter((l) => !l.includes('invest 10 items')), 'versions' in r]; };
  const BASE = ', as Ring has it; where this version says otherwise, it counts';
  const hum = (n, base = '') => `${n}: Activate Hum (once per day)${base}: "It hums." Not on the sheet`;
  const both = ring('Ring', 'Ring (Greater)', 'Ring (Major)');
  assert.deepEqual(got(both), [[1], [hum('Ring')], false]);
  assert.deepEqual(got(both, 'Ring (Greater)'), [[2], ['Ring (Greater): "It glows." Not on the sheet', hum('Ring (Greater)', BASE)], false]);
  assert.deepEqual(got(both, 'Ring (Major)'), [[], ['Ring (Major): "A ring." Not on the sheet', 'Ring (Major): "Ring (Major) text." Not on the sheet', hum('Ring (Major)', BASE)], false]);
  assert.deepEqual(got(both, 'Ring (greater)'), [[], ['Ring: it prints no version "Ring (greater)" (Ring, Ring (Greater), Ring (Major)). Nothing of it is on the sheet'], false], 'a misspelled version');
  assert.deepEqual([undefined, 'Ring (Greater)'].map((variant) => mergeOverlay(both, null, { variant }).level), [3, 9], 'a version has its own level');
  assert.deepEqual(got(ring('Ring (Greater)', 'Ring (Major)')), [[], ['Choose a version (Ring (Greater), Ring (Major)): nothing of it is on the sheet until one is named'], false]);
  assert.deepEqual(got(ring()), [[1], [hum('Ring')], false], 'no versions printed');
});

test('repeatable comes from print, with its limit where print gives one (185 of 7,838 feats)', () => {
  const rep = (text) => mergeOverlay({ name: 'F', type: 'feat', feat: { name: 'F', text } }, { id: 'x' }).repeatable ?? false;
  assert.equal(rep('Special You can select this feat more than once. Each time, choose a different skill.'), true);
  assert.equal(rep('Special You can take this feat multiple times, choosing a different advanced warden spell each time.'), true);
  assert.equal(rep('At 8th level, you can take this feat again.'), true);
  assert.equal(rep('If you take this feat again, choose a different settlement.'), true);
  // A printed limit (521-Architect's wordings): a second time or twice is 2, a third time 3, up to N times N.
  assert.equal(rep('You can select this feat a second time if you are 14th level or higher.'), 2); // Deeper Dabbler
  assert.equal(rep("You can select this feat a second time if you're 14th level or higher, and a third time if you're 18th level or higher."), 3); // Major Lesson
  assert.equal(rep('You can select this feat up to three times.'), 3); // Mercy
  assert.equal(rep('You can select this feat up to five times.'), 5); // Skill Mastery
  assert.equal(rep('You can take this feat twice, gaining its benefits each time.'), 2); // Officer's Education
  assert.equal(rep('If your ancestry has neither low-light vision nor darkvision, you can take this ancestry feat a second time to gain darkvision.'), 2); // Aquatic Eyes
  assert.equal(rep('You can take this ancestry feat multiple times, choosing a different metal each time.'), true); // Precious Alloys
  assert.equal(rep('When you take this feat again, choose a different settlement.'), true); // Settlement Scholastics
  // Granting another feat twice isn't taking this one twice (Linguist Dedication).
  assert.equal(rep('You gain the Multilingual skill feat twice.'), false);
  // Using it again isn't taking it again.
  assert.equal(rep("You are fatigued until the end of your next turn, and you can't use this feat again until the end of your next turn."), false);
  assert.equal(rep('After using the reaction, you cannot use this feat again for 10 minutes.'), false);
  assert.equal(mergeOverlay({ name: 'A', type: 'armor', armor: { text: 'You can select this feat more than once.' } }, { id: 'y' }).repeatable ?? false, false);
});
