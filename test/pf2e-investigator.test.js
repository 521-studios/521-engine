// The Investigator: its features, stratagems, investigation bonus, lessons and methodologies, and its feats of levels 1 to 10 (Player Core 2 pp. 100-110, fc82.98.6, fc82.99), on the
// real root from copies of the published records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { characterDocument, play } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { CASE, STRATAGEM } from '../pf2e/investigator.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const INVESTIGATOR = read('classes/player_core_2/investigator');
const all = (dir, names) => Object.fromEntries(names.split(' ').map((n) => [n, read(`${dir}/${n}`)]));
const METHODS = { ...all('subclasses/player_core_2', 'alchemical_sciences empiricism forensic_medicine interrogation'), esoterica: read('subclasses/divine_mysteries/esoterica'), old: read('subclasses/advanced_players_guide/empiricism') };
const FEATS = all('feats/player_core_2', 'alchemical_discoveries athletic_strategist certain_strategem detectives_readiness eliminate_red_herrings exploit_blunder flexible_studies forensic_acumen known_weaknesses lie_detector ongoing_investigation person_of_interest scalpels_point shared_stratagem solid_lead strategic_assessment takedown_expert thats_odd trap_finder underworld_investigator');
const LATER = all('feats/player_core_2', 'predictive_purchase thorough_research clue_them_all_in defensive_stratagem whodunnit ongoing_strategy just_one_more_thing');
const PRESCIENT = all('feats/player_core', 'prescient_planner prescient_consumable');
const SKILL = all('feats/player_core', 'battle_medicine no_cause_for_alarm cat_fall assurance additional_lore intimidating_glare untrained_improvisation alchemical_crafting');
const ARMS = all('weapons/player_core', 'fist sap rapier mace greatclub staff dagger longsword shortbow javelin');
const ITEMS = { ball: read('equipment/player_core_2/smoke_ball'), elixir: read('equipment/player_core_2/elixir_of_life'), fire: read('equipment/gm_core/alchemists_fire'), fizz: read('equipment/treasure_vault_remastered/egg_cream_fizz'), mint: read('equipment/treasure_vault_remastered/missive_mint') };
const published = new Map([INVESTIGATOR, ...[METHODS, FEATS, LATER, PRESCIENT, SKILL, ARMS, ITEMS].flatMap(Object.values), read('weapons/player_core/club')].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref), { variant: ref.variant }) : ownRecord(ref));
const id = (n) => `01JG4ZJ000000000000000${String(n).padStart(4, '0')}`;
const at = (feature) => `${id(2)}/${feature}`;
const METHOD = at('methodology/methodology');
const CLASS_FEAT = at('investigator-feat-1');
const lesson = (n) => at(`skillful-lessons/lesson-${n}`);

// feats: published records given outright. more: [slot, pick]. equip: weapons. attrs: modifiers set by a given record.
function investigator({ level = 1, method = 'empiricism', feats = [], more = [], equip = [], attrs = {} } = {}) {
  const picks = [['root/level', { number: level }], ['root/class', refOf(INVESTIGATOR)], ...(method ? [[METHOD, refOf(METHODS[method])]] : []), ...more];
  const steps = [...picks.map(([slot, pick]) => ({ kind: 'choice', params: { slot, pick } })),
    { kind: 'give', params: { record: { json: { name: 'Attributes', effects: Object.entries(attrs).map(([a, value]) => ({ target: `boosts.${a}`, value })) } } } },
    ...feats.map((f) => ({ kind: 'give', params: { record: refOf(f) } })), ...equip.map((w) => ({ kind: 'equip', params: { item: refOf(w) } }))];
  const r = withPrerequisites(build(ROOT, steps.map((s, i) => ({ id: id(i + 1), v: 1, ...s })), recordFor, { registry: REGISTRY, lists: LISTS }));
  return Object.assign(r, { n: (x, ...on) => r.graph.view(on.map((situation) => ({ situation }))).resolve(x), doc: () => characterDocument(r, { name: 'X' }) });
}
const wrong = (r) => r.marks.filter((m) => !['empty', 'unfilled', 'missing', 'homemade'].includes(m.code)).map((m) => `${m.code}: ${m.reason ?? m.text ?? ''}`);
const unread = (r) => r.not_encoded.flatMap((x) => x.rules);
const texts = (r) => Object.fromEntries((r.doc().json.stat_block.defense.automatic_abilities ?? []).map((a) => [a.name, a.text]));
// Each Strike: its attack and its damage, with these switches on. A part whose switch is off is drawn, and its path says so.
const strikes = (r, options = {}) => {
  const { drawn, paths } = play(r, options);
  return Object.fromEntries(drawn.stat_block.offense.offensive_actions.flatMap(({ attack: a }, i) => (a ? [[`${a.weapon} ${a.attack_type}`,
    `${a.bonus.bonuses[0]} ${a.damage.filter((_, d) => !paths[`/stat_block/offense/offensive_actions/${i}/attack/damage/${d}/formula`]?.off).map((d) => `${d.formula} ${d.damage_type}`).join(', ')}`]] : [])));
};
const on = { on: [{ situation: STRATAGEM }] };

test('the class: every named feature at its printed level, its ranks, and nothing left unread', () => {
  const own = overlayFor({ entry_id: INVESTIGATOR['entry-id'] });
  const SHARED = ['ancestry and background', 'attribute boosts', 'initial proficiencies', 'skill feats', 'investigator feats', 'general feats', 'skill increases', 'ancestry feats'];
  assert.deepEqual(own.grants.map((g) => `${ownRecord(g.ref).name} ${g.level}`.toLowerCase()).sort(), INVESTIGATOR.class.features.filter((f) => !SHARED.includes(f.name.toLowerCase())).map((f) => `${f.name} ${f.level}`.toLowerCase()).sort());
  const ranks = (level) => { const r = investigator({ level }); return ['perception', 'saves.fortitude', 'saves.reflex', 'saves.will', 'weapons.simple', 'weapons.martial', 'weapons.unarmed', 'armor.light', 'armor.unarmored', 'class_dc'].map((n) => r.n(`rank.${n}`)).join(''); };
  assert.deepEqual([1, 5, 7, 9, 11, 13, 15, 17, 19].map(ranks), ['2122111111', '2122222111', '3122222111', '3222222112', '3223222112', '4223333222', '4233333222', '4234333222', '4234333333']);
  assert.deepEqual(investigator().doc().json.stat_block.defense.reactive_abilities.map((a) => a.name), ['Clue In'], 'a printed reaction, linked');
  for (const method of Object.keys(METHODS).slice(0, 4)) { const r = investigator({ level: 20, method }); assert.deepEqual([wrong(r), unread(r)], [[], []], method); }
  assert.ok(unread(investigator({ method: null })).length === 0);
});

test('an attack stratagem: Intelligence on the Strikes print names, even when lower, with strategic strike', () => {
  const equip = ['sap', 'rapier', 'mace', 'greatclub', 'longsword', 'shortbow', 'javelin', 'dagger'].map((n) => ARMS[n]);
  const r = investigator({ equip, attrs: { str: 1, dex: 2, int: 3 } }); // Int is +4 with the class's boost
  assert.deepEqual(strikes(r), { 'fist melee': '5 1d4+1 bludgeoning', 'sap melee': '4 1d6+1 bludgeoning', 'rapier melee': '5 1d6+1 piercing', 'mace melee': '4 1d6+1 bludgeoning', 'greatclub melee': '4 1d10+1 bludgeoning',
    'longsword melee': '4 1d8+1 slashing', 'shortbow ranged': '5 1d6 piercing', 'javelin ranged': '5 1d6+1 piercing', 'dagger melee': '5 1d4+1 piercing', 'dagger ranged': '5 1d4+1 piercing' });
  const S = strikes(r, on);
  for (const n of ['fist melee', 'sap melee', 'rapier melee', 'shortbow ranged', 'javelin ranged', 'dagger melee', 'dagger ranged']) assert.match(S[n], /^7 .*1d6 precision$/, n);
  for (const n of ['mace melee', 'greatclub melee', 'longsword melee']) assert.match(S[n], /^4 [^,]*$/, n);
  const expert = strikes(investigator({ equip, attrs: { str: 1, dex: 2, int: 3 }, feats: [FEATS.takedown_expert] }), on);
  assert.match(expert['mace melee'], /^7 .*1d6 precision$/, 'Takedown Expert: a club in one hand');
  assert.match(strikes(investigator({ equip: [read('weapons/player_core/club')], feats: [FEATS.takedown_expert] }), on)['club ranged'] ?? '', /1d6 precision$/, 'thrown too');
  for (const n of ['greatclub melee', 'longsword melee']) assert.match(expert[n], /^4 [^,]*$/, n);
  assert.match(strikes(investigator({ equip: [ARMS.rapier], attrs: { dex: 4 } }), on)['rapier melee'], /^4 /, 'lower, and still used');
  assert.deepEqual([1, 5, 9, 13, 17].map((level) => /(\d+)d6 precision/.exec(strikes(investigator({ level }), on)['fist melee'])[1]), ['1', '2', '3', '4', '5']);
});

test("an attack stratagem under conditions: Intelligence's penalty, not Strength's or Dexterity's", () => {
  const r = investigator({ equip: [ARMS.rapier, ARMS.sap, ARMS.shortbow], attrs: { str: 1, dex: 2, int: 3 } });
  const attack = (conditions) => Object.values(strikes(r, { ...on, conditions: conditions.map(([name, value]) => ({ name, value })) })).map((s) => Number(s.split(' ')[0]));
  const all4 = (v) => [v, v, v, v];
  assert.deepEqual([attack([]), attack([['clumsy', 2]]), attack([['enfeebled', 2]]), attack([['stupefied', 2]]), attack([['clumsy', 3], ['frightened', 1]]), attack([['stupefied', 1], ['clumsy', 2], ['sickened', 2]])], [7, 7, 7, 5, 6, 5].map(all4));
});

test('the investigation bonus and a skill stratagem: +1, +1, and +2 together, one more from 9th level', () => {
  const SKILLED = 'with a skill stratagem';
  const both = `${SKILLED}, ${CASE}`;
  const gains = (r, x) => [[CASE], [SKILLED], [CASE, SKILLED], [CASE, SKILLED, both]].map((s) => r.n(x, ...s) - r.n(x));
  for (const x of ['perception', 'skills.society', 'skills.medicine', 'skills.deception']) assert.deepEqual([gains(investigator(), x), gains(investigator({ level: 9 }), x)], [[1, 1, 1, 2], [2, 1, 2, 3]], x);
  assert.deepEqual([gains(investigator(), 'skills.stealth'), gains(investigator({ level: 9 }), 'skills.stealth')], [[1, 0, 1, 1], [2, 0, 2, 2]], 'a Dexterity skill has only the case');
});

test('Keen Recollection: level on an untrained skill to Recall Knowledge, and never more with Untrained Improvisation', () => {
  const RK = 'to Recall Knowledge';
  const gain = (r, x) => [r.n(x), r.n(x, RK)];
  assert.deepEqual([gain(investigator({ level: 2 }), 'skills.nature'), gain(investigator({ level: 3 }), 'skills.nature'), gain(investigator({ level: 20 }), 'skills.nature')], [[0, 0], [0, 3], [0, 20]]);
  const trained = investigator({ level: 3 });
  assert.deepEqual(gain(trained, 'skills.society'), [trained.n('skills.society'), trained.n('skills.society')]);
  assert.deepEqual([3, 5, 7].map((level) => gain(investigator({ level, feats: [SKILL.untrained_improvisation] }), 'skills.nature')), [[1, 3], [4, 5], [7, 7]]);
});

test('Skillful Lessons: a skill feat at each odd level, its skill an Intelligence, Wisdom or Charisma one', () => {
  const slots = (level) => investigator({ level }).open.filter((s) => s.includes('/lesson-')).map((s) => Number(s.split('-').at(-1)));
  assert.deepEqual([slots(2), slots(3), slots(20)], [[], [3], [3, 5, 7, 9, 11, 13, 15, 17, 19]]);
  const pick = (feat, ...then) => { const r = investigator({ level: 3, method: 'forensic_medicine', more: [[lesson(3), refOf(feat)], ...then] }); return [wrong(r).filter((m) => !m.startsWith('prerequisite')), r.prerequisites.flatMap((p) => p.unread)]; };
  assert.deepEqual(pick(SKILL.intimidating_glare), [[], []]);
  assert.match(pick(SKILL.cat_fall)[0].join(), /^off_list: This feat must be for an Intelligence-/);
  assert.match(pick(SKILL.assurance)[1].join(), /^which skill it's for/, 'nothing says yet, so it is not marked');
  assert.match(pick(SKILL.assurance, [`${id(4)}/skill`, { value: 'medicine' }])[1].join('|'), /^(?!.*which skill)/);
  assert.deepEqual(pick(SKILL.assurance, [`${id(4)}/skill`, { value: 'medicine' }])[0], []);
  assert.deepEqual(pick(SKILL.additional_lore, [`${id(4)}/lore`, { value: 'poison_lore' }]), [[], []]);
});

test('the methodologies: their training, feats, text and actions', () => {
  const rank = (r, s) => r.n(`rank.skills.${s}`);
  const e = investigator({ more: [[`${id(3)}/skill`, { value: 'arcana' }]] });
  assert.deepEqual([rank(e, 'arcana'), rank(e, 'society')], [1, 1]);
  const lore = investigator({ more: [[`${id(3)}/skill`, { value: 'poison_lore' }]] });
  assert.deepEqual([wrong(lore), rank(lore, 'poison_lore')], [[], 1]);
  assert.match(wrong(investigator({ more: [[`${id(3)}/skill`, { value: 'stealth' }]] })).join(), /^off_list/);
  assert.match(texts(e)['Expeditious Inspection [free-action]'], /^Frequency: once per 10 minutes\. You observe/);
  assert.ok(texts(e)['That’s Odd']);
  const f = investigator({ method: 'forensic_medicine' });
  const EXAM = 'to Recall Knowledge right after a forensic examination';
  assert.deepEqual([rank(f, 'medicine'), f.n('skills.society', EXAM) - f.n('skills.society')], [1, 2]);
  assert.match(texts(f)['Forensic Medicine (methodology)'], /additional Hit Points equal to your level/);
  const i = investigator({ method: 'interrogation' });
  assert.equal(rank(i, 'diplomacy'), 1);
  assert.match(texts(i)['Pointed Question [one-action]'], /Critical Success: .* Success: .* Failure: /);
  // One that isn't read: its text, and a line that says so.
  for (const [method, n] of [['esoterica', 1], ['old', 2]]) { const r = investigator({ method }); assert.equal(unread(r).length, n, `${method}: ${unread(r)}`); assert.ok(texts(r)[`${METHODS[method].name} (methodology)`]); }
});

test('Alchemical Sciences: vials from Intelligence, two formulas and one each level, elixirs and tools only', () => {
  const FORMULAS = `${id(3)}/formulas`;
  const make = (level, ...more) => investigator({ level, method: 'alchemical_sciences', attrs: { int: 2 }, more });
  const alchemy = (r) => r.doc().json.character.alchemy;
  assert.deepEqual(alchemy(make(1)).vials, { max: 3, regained: 0 });
  assert.deepEqual([wrong(make(1, [FORMULAS, refOf(ITEMS.ball)], [FORMULAS, refOf(ITEMS.elixir)])), alchemy(make(1, [FORMULAS, refOf(ITEMS.ball)], [FORMULAS, refOf(ITEMS.elixir)])).formulas.map((f) => f.name)], [[], ['Elixir of Life', 'Smoke Ball']]);
  assert.match(wrong(make(1, [FORMULAS, refOf(ITEMS.fire)])).join(), /^off_list/);
  // Listed as food, an elixir by its trait; and food that isn't one (521-Architect).
  const food = (item) => wrong(make(7, [`${id(3)}/later-formulas`, refOf(item)]));
  assert.deepEqual(food(ITEMS.fizz), []);
  assert.match(food(ITEMS.mint).join(), /^off_list/);
  const later = (r) => r.n(`feat.${id(3)}.formulas`);
  assert.deepEqual([1, 2, 20].map((level) => later(make(level))), [0, 1, 19]);
  // One more at each level after the one it was taken at; and a vial for each rank of Crafting past trained.
  const found = (level, taken, ...more) => make(level, [at(`investigator-feat-${taken}`), refOf(FEATS.alchemical_discoveries)], ...more);
  assert.deepEqual([[4, 4], [5, 4], [20, 4], [8, 8], [9, 8]].map(([l, t]) => later(found(l, t))), [3, 5, 35, 7, 9]);
  const crafting = [3, 7, 15].map((l) => [at(`skill-increase-${l}`), { value: 'crafting' }]);
  assert.deepEqual([0, 1, 2, 3].map((n) => alchemy(found(15, 4, ...crafting.slice(0, n))).vials.max), [3, 4, 5, 6]);
});

test('the feats: what each changes, and the rest as text', () => {
  const gains = (feat, x, ...s) => { const r = investigator({ level: 4, feats: [feat] }); return r.n(x, ...s) - r.n(x); };
  assert.equal(gains(FEATS.known_weaknesses, `strikes.root/fist.melee.attack`, 'with Known Weaknesses, after a critical success'), 1);
  assert.equal(gains(FEATS.lie_detector, 'skills.deception', 'against a creature you caught lying'), 1);
  assert.equal(gains(FEATS.lie_detector, 'skills.deception', 'against a creature you caught lying', `against a creature you caught lying, ${CASE}`, CASE), 2);
  assert.equal(gains(FEATS.detectives_readiness, 'saves.will', 'against creatures or effects related to an open investigation'), 1);
  const strong = investigator({ feats: [FEATS.athletic_strategist], attrs: { str: 1, int: 3 } });
  assert.equal(strong.n('skills.athletics', 'to Disarm, Grapple, Reposition, Shove or Trip with an attack stratagem, with the d20 you already rolled') - strong.n('skills.athletics'), 3);
  assert.equal(gains(FEATS.lie_detector, 'perception', 'to Sense Motive, or against attempts to Lie to you'), 1);
  const under = investigator({ feats: [FEATS.underworld_investigator] });
  assert.equal(under.n('rank.skills.underworld_lore'), 1);
  // Flexible Studies: a rank for the day, which a feat's prerequisite doesn't count.
  const day = investigator({ more: [[CLASS_FEAT, refOf(FEATS.flexible_studies)], [`${id(4)}/skill`, { value: 'nature' }]] });
  assert.deepEqual([wrong(day), day.n('rank.skills.nature')], [[], 1]);
  const cat = investigator({ level: 2, more: [[CLASS_FEAT, refOf(FEATS.flexible_studies)], [`${id(4)}/skill`, { value: 'acrobatics' }], [at('skill-feat-2'), refOf(SKILL.cat_fall)]] });
  assert.match(wrong(cat).join(), /^prerequisite: trained in Acrobatics/);
  for (const f of Object.values(FEATS)) assert.deepEqual(unread(investigator({ level: 4, feats: [f] })), [], f.name);
});

test('the methodology prerequisites are checked', () => {
  const lacks = (method, feat) => wrong(investigator({ level: 4, method, more: [[at('investigator-feat-4'), refOf(feat)]] }));
  assert.deepEqual([lacks('empiricism', FEATS.lie_detector), lacks('forensic_medicine', FEATS.scalpels_point), lacks('alchemical_sciences', FEATS.alchemical_discoveries)], [[], [], []]);
  for (const [m, f] of [['forensic_medicine', 'lie_detector'], ['empiricism', 'scalpels_point'], ['interrogation', 'alchemical_discoveries']]) assert.match(lacks(m, FEATS[f]).join(), /^prerequisite: /, f);
});

test('levels 6 to 10: each is read and in its slot with no mark, and what it says is print\'s', () => {
  const plain = (x) => x.replace(/[*\u2019\u201c\u201d]/g, (c) => ({ '*': '', '\u2019': "'" })[c] ?? '"').replace(/\s+/g, ' ');
  for (const [k, f] of Object.entries(LATER)) {
    const r = investigator({ level: 10, more: [[at(`investigator-feat-${f.feat.level}`), refOf(f)]] });
    assert.deepEqual([wrong(r), unread(r)], [[], []], k);
    const said = texts(r)[f.name];
    assert.equal(said === undefined, ['ongoing_strategy', 'just_one_more_thing'].includes(k), k);
    for (const s of (said ?? '').split(/(?<=\.) /).filter(Boolean)) assert.ok(plain(f.feat.text).includes(plain(s)), `${k}: ${s}`);
  }
  const bought = investigator({ level: 10, feats: [LATER.predictive_purchase] }).doc().json.character.feats.map((x) => x.feat.name);
  assert.deepEqual(['Prescient Planner', 'Prescient Consumable'].filter((n) => bought.includes(n)), ['Prescient Planner', 'Prescient Consumable']);
  const d = investigator({ level: 10, feats: [LATER.defensive_stratagem] });
  assert.deepEqual(['ac', 'saves.fortitude', 'saves.reflex', 'saves.will', 'perception'].map((n) => d.n(n, 'against effects caused by the target of your defensive stratagem') - d.n(n)), [1, 1, 1, 1, 0]);
});

test('Ongoing Strategy: a flat number of precision damage, as many as strategic strike\'s dice, where a stratagem could be', () => {
  const plain = { on: [{ situation: "when you didn't Devise a Stratagem for the Strike" }] };
  const equip = ['rapier', 'longsword', 'shortbow', 'mace'].map((n) => ARMS[n]);
  for (const level of [10, 12, 13, 17, 20]) {
    const r = investigator({ level, equip, feats: [LATER.ongoing_strategy] });
    const dice = /(\d+)d6 precision/.exec(strikes(r, on)['fist melee'])[1];
    const S = strikes(r, plain);
    for (const n of ['fist melee', 'rapier melee', 'shortbow ranged']) assert.equal(/, \+?(\d+) precision$/.exec(S[n])?.[1], dice, `${level} ${n}: ${S[n]}`);
    for (const n of ['longsword melee', 'mace melee']) assert.doesNotMatch(S[n], /precision/, n);
  }
  const clubs = investigator({ level: 10, equip, feats: [LATER.ongoing_strategy, FEATS.takedown_expert] });
  assert.match(strikes(clubs, plain)['mace melee'], /3 precision$/);
  assert.doesNotMatch(Object.values(strikes(clubs)).join(), /precision/);
});

test('Just One More Thing: twice the investigation bonus on the reroll, not on top of it', () => {
  const r = investigator({ level: 10, feats: [LATER.just_one_more_thing] });
  const reroll = `to reroll a check with Just One More Thing, ${CASE}`;
  const gains = (x) => [[CASE], [reroll], [CASE, reroll]].map((s) => r.n(x, ...s) - r.n(x));
  assert.deepEqual(['deception', 'diplomacy', 'intimidation', 'society'].map((s) => gains(`skills.${s}`)), [[2, 4, 4], [2, 4, 4], [2, 4, 4], [2, 0, 2]]);
});
