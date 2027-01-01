// Animal companions and advancements from books outside Player Core (fc82.83).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { atStage } from '../pf2e/companion.js';
import { levelValueAt } from '../pf2e/level.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { validate } from './helpers/json-schema.js';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const read = (p) => json(`./fixtures/character/published/${p}.json`);
const named = (dir, paths) => Object.fromEntries(paths.split(' ').map((p) => [p.split('/').pop(), read(`${dir}/${p}`)]));
const TYPES = named('animal_companions', 'player_core/horse player_core/shark book_of_the_dead/ghost book_of_the_dead/zombie pathfinder_209_destroyers_doom/wyvern the_fall_of_plaguestone/fiery_leopard core_rulebook/cat rage_of_elements/fire_elemental rage_of_elements/water_elemental howl_of_the_wild/riding_tarantula howl_of_the_wild/roc pathfinder_154_siege_of_the_dinosaurs/cave_pterosaur shining_kingdoms/severed_head shining_kingdoms/cragstone_bear howl_of_the_wild/griffon grand_bazaar/capybara monsters_of_myth/ulgrem-lurann');
const GROWN = named('companion_advancements', 'player_core/nimble player_core/savage dark_archive/unseen secrets_of_magic/shade world_guide/indomitable legends/genie-touched legends/deep_diver legends/steadfast_strider legends/wildfire_scorcher legends/wind_chaser player_core/ambusher player_core/wrecker');
const NAMES = 'nimble savage ambusher bully daredevil racer tracker wrecker'.split(' ');
const [LEGACY, REMASTERED] = ['core_rulebook', 'player_core'].map((b) => named('companion_advancements', NAMES.map((n) => `${b}/${n}`).join(' ')));
const [COMPANION, MATURE, INCREDIBLE, SPECIALIZED] = ['animal_companion', 'mature_animal_companion_druid', 'incredible_companion_druid', 'specialized_companion_druid'].map((n) => read(`feats/player_core/${n}`));
const TRAINER = read('feats/pathfinder_152_legacy_of_the_lost_god/specialized_companion');
const FELL = read('feats/player_core_2/fell_rider');
const HUMAN = read('ancestries/player_core/human');
const LONGSWORD = read('weapons/player_core/longsword');
const BARE = { ...TYPES.fiery_leopard, 'entry-id': 'bare', animal_companion: { ...TYPES.fiery_leopard.animal_companion, base_companion: undefined } };
const published = new Map([...[TYPES, GROWN, LEGACY, REMASTERED].flatMap(Object.values), COMPANION, MATURE, INCREDIBLE, SPECIALIZED, FELL, TRAINER, HUMAN, LONGSWORD, BARE, read('weapons/player_core/fist')].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH00000000000000000${String(n).padStart(2, '0')}`;
const choice = (n, slot, pick) => ({ kind: 'choice', id: id(n), v: 1, params: { slot, pick } });
const give = (n, p) => ({ kind: 'give', id: id(n), v: 1, params: { record: refOf(p) } });
const SCHEMA = json('../schemas/lab-record-0.1.schema.json');
// A companion of a type, mature from 4th level, with an advancement, a specialization and picks: megafauna, genie, speed.
const of = (type, level, { grown, special, feat = SPECIALIZED, genie, speed, megafauna, mature = level >= 4, more = [] } = {}) => {
  const steps = [choice(1, 'root/level', { number: level }), choice(2, 'root/ancestry', refOf(HUMAN)), give(10, COMPANION), choice(11, `${id(10)}/companion/type`, refOf(type)),
    ...(megafauna ? [choice(12, `${id(10)}/companion/megafauna`, { value: 'megafauna' })] : []), ...(mature ? [give(20, MATURE)] : []),
    ...(grown ? [give(21, INCREDIBLE), choice(22, `${id(21)}/advancement`, refOf(grown))] : []), ...(genie ? [choice(23, `${id(22)}/genie`, { value: genie })] : []),
    ...(special ? [give(24, feat), choice(25, `${id(24)}/specialization`, refOf(special))] : []), ...(speed ? [choice(26, `${id(25)}/speed`, { value: speed })] : []), ...more];
  const r = withPrerequisites(build(ROOT, steps, recordFor, { registry: REGISTRY, lists: { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES } }));
  const doc = characterDocument(r, { name: 'X' });
  const cs = doc.json.character.companions;
  if (cs) assert.deepEqual(validate(SCHEMA.$defs.pf2e_character_section.properties.companions, cs, SCHEMA), []);
  return { r, doc, c: cs?.[0], hp: cs?.[0].stat_block.defense.hitpoints[0], marks: r.marks.filter((m) => m.code !== 'given').map((m) => `${m.kind} ${m.text ?? m.reason ?? m.code}`) };
};
const names = (xs) => (xs ?? []).map((x) => (x.value === undefined ? x.name : `${x.name} ${x.value}`));
const strikes = (c) => c.stat_block.offense.offensive_actions.filter((x) => x.attack).map(({ attack: a }) => `${a.weapon}: ${a.damage.map((d) => d.effect ?? `${d.formula} ${d.damage_type}`).join(' + ')}`);
const attributes = (c) => ['str', 'dex', 'con', 'int', 'wis', 'cha'].map((a) => c.stat_block.statistics[a]);
const skill = (c, n) => c.stat_block.statistics.skills.find((s) => s.name === n);
const speeds = (c) => c.stat_block.offense.speed.movement.map((m) => m.name);

test('a type has the level print gives it, and one too young for it is marked, not refused', () => {
  const [low, high] = [of(TYPES.roc, 15), of(TYPES.roc, 16)];
  assert.deepEqual([low.marks, high.marks, low.c.type.name], [['rule level 16 is outside {"max":15}'], ['ask needs access, ask your GM: uncommon'], 'Roc']);
  assert.deepEqual(strikes(high.c), ['beak: 2d10+4 piercing', 'talon: 2d8+4 slashing + Grab']);
});

test('undead and mindless: immunities once each, no skill but two from any source, and what it does without a command', () => {
  const zombie = of(TYPES.zombie, 4);
  assert.deepEqual([names(zombie.hp.immunities), names(zombie.hp.automatic_abilities)], [['death effects', 'disease', 'poison', 'mental'], ['negative healing']]);
  assert.deepEqual(zombie.c.notes, ['At 0 Hit Points it falls unconscious and is dying, unlike most undead', "It's mindless: without a command it can only repeat its last one, and what trains it in a skill other than Acrobatics or Athletics, or raises its Intelligence, doesn't count"]);
  // Mature trains Intimidation, Stealth and Survival; not here. Trained is level + 2.
  assert.deepEqual(['Acrobatics', 'Athletics', 'Intimidation', 'Stealth', 'Survival'].map((n) => skill(zombie.c, n).value), [7, 9, 0, 1, 1]);
  const head = of(TYPES.severed_head, 1);
  assert.deepEqual([names(head.hp.immunities), names(head.hp.automatic_abilities), head.c.notes.length], [['death effects', 'disease', 'poison', 'mental'], ['void healing'], 1], 'its own print and its traits, once');
  const [ambusher, wrecker] = ['ambusher', 'wrecker'].map((n) => of(TYPES.zombie, 16, { grown: GROWN.nimble, special: GROWN[n] }));
  assert.deepEqual([ambusher.marks[1], wrecker.marks.length, attributes(wrecker.c)[3], skill(ambusher.c, 'Stealth').value], ["rule a companion that isn't mindless", 1, -5, 5]);
});

test("the ghost's touch has no Strength; elementals' immunities, and weakness and resistance equal to its level", () => {
  assert.deepEqual(strikes(of(TYPES.ghost, 1).c), ['ghostly touch: 1d8 negative']);
  const [fire, water] = [of(TYPES.fire_elemental, 7), of(TYPES.water_elemental, 7)];
  assert.deepEqual([names(fire.hp.immunities), names(fire.hp.weaknesses), names(water.hp.resistances)], [['fire', 'bleed', 'paralyzed', 'poison', 'sleep'], ['cold 7', 'water 7'], ['fire 7']]);
});

test("mount from its own level, the wyvern's Unsteady Mount until 14th, and a skill's printed limit", () => {
  assert.deepEqual([7, 8].map((l) => of(TYPES.riding_tarantula, l).c.mount), [undefined, true]);
  const [young, old] = [of(TYPES.wyvern, 10), of(TYPES.wyvern, 14)];
  assert.deepEqual([young.c.mount, young.c.special.length, old.c.mount, old.c.special.length], [true, 2, true, 1]);
  assert.match(young.c.special[1], /^Unsteady Mount: The wyvern has/);
  assert.deepEqual(skill(of(TYPES.cave_pterosaur, 1).c, 'Thievery').modifiers.map((m) => m.name), ['Palm an Object or Steal only']);
});

test('poison an attack adds: by the stage, or by its own dice', () => {
  const grown = { grown: GROWN.nimble, special: GROWN.wrecker };
  assert.deepEqual([strikes(of(TYPES.riding_tarantula, 6).c)[0], strikes(of(TYPES.riding_tarantula, 16, grown).c)[0]], ['fangs: 2d6+3 piercing + 1d4 poison', 'fangs: 3d6+9 piercing + 2d4 poison']);
  assert.deepEqual([1, 10].map((l) => strikes(of(TYPES.wyvern, l).c)[0]), ['stinger: 1d6+2 piercing + 2 poison', 'stinger: 2d6+3 piercing + 3 poison']);
});

test("the Fiery Leopard is the Cat with its own fire on top; one with no base and no numbers isn't listed as if it had 0", () => {
  const [young, nimble] = [of(TYPES.fiery_leopard, 1), of(TYPES.fiery_leopard, 8, { grown: GROWN.nimble })];
  const cat = of(TYPES.cat, 1);
  assert.deepEqual([attributes(young.c), young.hp.hp, speeds(young.c)], [attributes(cat.c), cat.hp.hp, speeds(cat.c)]);
  assert.deepEqual([names(young.hp.immunities), names(young.hp.weaknesses), young.c.stat_block.creature_type.creature_types, young.c.stat_block.creature_type.rarity], [['fire'], ['cold 5'], ['Animal', 'Minion'], 'Unique']);
  assert.deepEqual([strikes(young.c), strikes(nimble.c)[0]], [['jaws: 1d6+2 piercing + 1 fire', 'claw: 1d4+2 slashing + 1 fire'], 'jaws: 2d6+6 piercing + 1d4 fire']);
  assert.deepEqual([young.c.type.name, young.c.special.length, /^Flaming Attacks \(fire\): /.test(young.c.special[1])], ['Fiery Leopard', 4, true]);
  const bare = of(BARE, 1);
  assert.deepEqual([bare.c, bare.doc.skipped.map((s) => s.why), bare.r.not_encoded.flatMap((x) => x.rules).filter((l) => /no sheet/.test(l)).length], [undefined, ["a type whose attributes and Hit Points aren't printed"], 1]);
});

test("in nimble or savage's place: Unseen, Genie-Touched, and Indomitable for a megafauna companion", () => {
  const at = (grown, more) => of(TYPES.horse, 8, { grown, ...more });
  const unseen = at(GROWN.unseen);
  assert.deepEqual([unseen.c.stage, attributes(unseen.c), strikes(unseen.c), skill(unseen.c, 'Stealth').value, unseen.marks], ['unseen', [5, 4, 4, -4, 4, 0], ['hoof: 2d6+8 bludgeoning'], 8 + 4 + 4, ['ask needs access, ask your GM: uncommon']]);
  assert.match(unseen.c.stat_block.offense.offensive_actions[0].attack.damage[0].notes, /\+1d4 precision vs\. off-guard/);
  assert.equal(unseen.c.stat_block.offense.offensive_actions[1].name, 'Gallop', 'its type\'s advanced maneuver');
  const [marked, fits, not] = [at(GROWN.indomitable), at(GROWN.indomitable, { megafauna: true }), at(GROWN.nimble, { megafauna: true })];
  assert.deepEqual([marked.marks, fits.marks, not.marks, at(GROWN.savage, { megafauna: true }).marks], [['rule a megafauna companion'], [], ["rule a companion that isn't megafauna"], []]);
  assert.deepEqual([fits.c.stage, attributes(fits.c), strikes(fits.c)], ['indomitable', [5, 4, 5, -4, 3, 0], ['hoof: 2d6+8 bludgeoning']]);
  const genie = (g) => { const x = at(GROWN['genie-touched'], { genie: g }); return [strikes(x.c)[0], x.c.stat_block.offense.offensive_actions[0].attack.traits.map((t) => t.name).join(), names(x.hp.resistances).join(), skill(x.c, 'Acrobatics').value, skill(x.c, 'Athletics').value]; };
  assert.deepEqual(['djinni', 'efreeti', 'marid', 'shaitan'].map(genie), [['hoof: 2d6+8 bludgeoning', 'Agile,Air', 'acid 5', 16, 15], ['hoof: 2d6+5 bludgeoning + 3 fire', 'Agile,Fire', 'fire 5', 16, 15],
    ['hoof: 2d6+8 bludgeoning', 'Agile,Water', 'fire 5', 14, 17], ['hoof: 2d6+8 bludgeoning', 'Agile,Earth', 'electricity 5', 14, 17]]);
  assert.ok(at(GROWN['genie-touched']).r.open.includes(`${id(22)}/genie`));
});

test("each genie's specialization: its own numbers, and a mark on another genie's companion", () => {
  const at = (special, genie, more) => of(TYPES.horse, 16, { grown: GROWN['genie-touched'], genie, special: GROWN[special], ...more });
  const ask = 'ask needs access, ask your GM: rare';
  assert.deepEqual([at('deep_diver', 'marid').marks, at('deep_diver', 'djinni').marks], [[ask, ask], [ask, ask, 'rule a marid-touched companion']]);
  assert.deepEqual([speeds(at('deep_diver', 'marid').c), speeds(of(TYPES.shark, 16, { grown: GROWN['genie-touched'], genie: 'marid', special: GROWN.deep_diver }).c)], [['40 feet', 'swim 30 feet'], ['swim 50 feet']]);
  const fire = at('wildfire_scorcher', 'efreeti');
  assert.deepEqual([strikes(fire.c), names(fire.hp.resistances), fire.c.stat_block.defense.saves.ref.value], [['hoof: 3d6+5 bludgeoning + 6 fire'], ['fire 16'], 30]);
  assert.match(at('steadfast_strider', 'shaitan').c.stat_block.defense.saves.fort.modifiers[0].name, /^\+2 status to prevent being Shoved$/);
  const wind = at('wind_chaser', 'djinni', { speed: 'speed' });
  assert.deepEqual([speeds(wind.c), at('wind_chaser', 'djinni', { speed: 'fly' }).c.notes], [['60 feet'], ['Wind Chaser: your companion has no fly Speed']]);
});

test("Shade: darkvision, resistance to all but force, and unarmored defense one rank higher if it's nimble", () => {
  const [n, s] = ['nimble', 'savage'].map((g) => of(TYPES.horse, 16, { grown: GROWN[g], special: GROWN.shade }));
  // 10 + Dex + level 16 + 6 (master) or 4 (expert).
  assert.deepEqual([n.c.stat_block.defense.ac.value, s.c.stat_block.defense.ac.value], [10 + 6 + 22, 10 + 5 + 20]);
  assert.deepEqual([names(n.hp.resistances), n.hp.resistances[0].modifiers[0].name, n.c.stat_block.senses.special_senses.some((x) => x.name === 'darkvision')], [['all damage 5'], 'except force', true]);
});

test("the Core Rulebook's advancements give what Player Core's do; one of each edition is one", () => {
  const sheet = ({ c }) => [c.stage, c.stat_block.defense, c.stat_block.statistics, strikes(c), speeds(c)];
  for (const n of ['nimble', 'savage']) assert.deepEqual(sheet(of(TYPES.horse, 8, { grown: LEGACY[n] })), sheet(of(TYPES.horse, 8, { grown: REMASTERED[n] })), n);
  for (const n of NAMES.slice(2)) assert.deepEqual(sheet(of(TYPES.horse, 16, { grown: GROWN.savage, special: LEGACY[n] })), sheet(of(TYPES.horse, 16, { grown: GROWN.savage, special: REMASTERED[n] })), n);
  const both = of(TYPES.horse, 8, { grown: LEGACY.nimble, more: [give(30, INCREDIBLE), choice(31, `${id(30)}/advancement`, refOf(REMASTERED.nimble))] });
  assert.deepEqual(attributes(both.c), attributes(of(TYPES.horse, 8, { grown: LEGACY.nimble }).c));
});

test("the Animal Trainer's Specialized Companion: legendary Performance", () => {
  const { r, c } = of(TYPES.horse, 18, { grown: GROWN.nimble, special: GROWN.wrecker, feat: TRAINER });
  assert.deepEqual([c.stage, skill(c, 'Performance').value], ['specialized', 18 + 8]);
  assert.ok(r.not_encoded.flatMap((x) => x.rules).some((l) => /isn't taken off$/.test(l)));
});

test("another book's support benefit is on its owner's Strikes, two kinds of dice at once", () => {
  const sword = { kind: 'equip', id: id(40), v: 1, params: { item: refOf(LONGSWORD) } };
  const notes = (level, more) => of(TYPES['ulgrem-lurann'], level, { ...more, more: [sword] }).doc.json.stat_block.offense.offensive_actions.find((x) => x.attack?.weapon === 'longsword').attack.damage[0].notes;
  assert.equal(notes(1), '+1d4 piercing while your companion supports you (from your Ulgrem-Lurann), +1d4 electricity while your companion supports you (from your Ulgrem-Lurann)');
  assert.match(notes(8, { grown: GROWN.unseen }), /\+2d4 piercing .*\+2d4 electricity /);
});

test("a support benefit that's a bonus of your own: attack rolls, saves or AC", () => {
  const cragstone = TYPES.cragstone_bear;
  const ac = (level, more) => of(cragstone, level, more).doc.json.stat_block.defense.ac.modifiers.map((m) => m.name);
  assert.deepEqual([ac(1), ac(8, { grown: GROWN.savage })], [['+1 circumstance while your companion supports you'], ['+2 circumstance while your companion supports you']]);
  assert.match(of(TYPES.griffon, 14).doc.json.stat_block.defense.saves.modifiers[0].name, /^\+2 circumstance to all saves while your companion supports you, against emotion effects$/);
  const sword = { kind: 'equip', id: id(40), v: 1, params: { item: refOf(LONGSWORD) } };
  assert.match(of(TYPES.capybara, 1, { more: [sword] }).doc.json.stat_block.offense.offensive_actions.find((x) => x.attack?.weapon === 'longsword').attack.bonus.modifiers[0].name, /^\+1 circumstance while/);
});

test("the cat's precision damage is on its Strikes, and Unseen's beside it; a cat trained in Stealth stays expert", () => {
  const cat = of(TYPES.cat, 8, { grown: GROWN.unseen });
  assert.match(of(TYPES.cat, 1).c.stat_block.offense.offensive_actions[0].attack.damage[0].notes, /^\+1d4 precision vs\. off-guard creatures$/);
  assert.equal(cat.c.stat_block.offense.offensive_actions[0].attack.damage[0].notes.match(/\+1d4 precision/g).length, 2);
  assert.equal(skill(cat.c, 'Stealth').value, 8 + 4 + 5);
  // Mature and Unseen given at one level: still expert.
  const at8 = (s) => ({ ...s, params: { ...s.params, level: 8 } });
  const r = build(ROOT, [choice(1, 'root/level', { number: 8 }), choice(2, 'root/ancestry', refOf(HUMAN)), give(10, COMPANION), choice(11, `${id(10)}/companion/type`, refOf(TYPES.cat)),
    at8(give(20, MATURE)), at8(give(21, INCREDIBLE)), choice(22, `${id(21)}/advancement`, refOf(GROWN.unseen))], recordFor, { registry: REGISTRY });
  assert.equal(skill(characterDocument(r, { name: 'X' }).json.character.companions[0], 'Stealth').value, 8 + 4 + 5);
});

test('a record with entries that can\'t be read leaves them out, and never throws', () => {
  const odd = JSON.parse(JSON.stringify(TYPES.horse));
  Object.assign(odd, { 'entry-id': '00000000-0000-4000-8000-000000000001' });
  Object.assign(odd.animal_companion, { immunities: [null, { name: 'fire' }], weaknesses: [null, { name: 'cold', level_value: {} }], resistances: [{ name: 'fire' }, { name: 'acid', value: 'x' }], special: [null, 'abc', { name: 'x' }], skills: [null, { name: 'Survival' }] });
  published.set(odd['entry-id'], odd);
  const { c, hp } = of(odd, 1);
  assert.deepEqual([names(hp.immunities), hp.weaknesses, hp.resistances, c.special, hp.hp, skill(c, 'Survival').value], [['fire'], undefined, undefined, undefined, 16, 4]);
});

test('a resistance and a weakness by level_value: half, twice, and by steps (a2s8d)', () => {
  const marks = [{ times: 1 }, { times: 0.5 }, { times: 2 }, { times: 0.5, minimum: 3 }, { steps: [[1, 5], [9, 10]] }, { steps: [[9, 10], [16, 15]], minimum: 12 }];
  const at = (mark, level) => {
    const type = JSON.parse(JSON.stringify(TYPES.horse));
    Object.assign(type, { 'entry-id': `00000000-0000-4000-8000-0000000001${marks.indexOf(mark)}0` });
    Object.assign(type.animal_companion, { resistances: [{ name: 'fire', level_value: mark }], weaknesses: [{ name: 'cold', level_value: mark }] });
    published.set(type['entry-id'], type);
    const { hp } = of(type, level);
    return [hp.resistances?.[0].value, hp.weaknesses[0].value, levelValueAt(mark, level)];
  };
  for (const mark of marks) for (const level of [2, 5, 8, 9, 16, 20]) { const [r, w, want] = at(mark, level); assert.deepEqual([r, w], [want, want], `${JSON.stringify(mark)} at ${level}`); }
  assert.deepEqual([at(marks[1], 5)[0], at(marks[2], 5)[0], at(marks[4], 8)[0], at(marks[4], 9)[0]], [2, 10, 5, 10]);
});

test('words with a number for each of three stages', () => {
  const text = 'takes 1d8 slashing damage (2d8 for a mature shark or 3d8 for a specialized companion).';
  assert.deepEqual([{}, { mature: true }, { mature: true, specialized: true }].map((o) => atStage(text, o)), ['takes 1d8 slashing damage.', 'takes 2d8 slashing damage.', 'takes 3d8 slashing damage.']);
});

test('Fell Rider (Player Core 2 p. 15): trained in Intimidation, and a mature companion that was trained already stays trained', () => {
  const at = (mature, more) => skill(of(TYPES.horse, 9, { mature, more }).c, 'Intimidation')?.value;
  assert.deepEqual([at(true, [give(60, FELL)]) === at(true, []), at(false, []), at(false, [give(60, FELL)]) > 0], [true, 0, true]);
});
