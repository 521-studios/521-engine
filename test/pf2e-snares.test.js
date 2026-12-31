// Snares (fc82.65; Player Core 2 pp. 216, 234, 297, Core Rulebook pp. 172, 589), built on the real root from copies of the published records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { characterDocument, play } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { validate } from './helpers/json-schema.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const FEATS = { crafting: read('feats/player_core_2/snare_crafting'), crafting_legacy: read('feats/core_rulebook/snare_crafting'), crafter: read('feats/player_core_2/snarecrafter_dedication'), plentiful: read('feats/player_core_2/plentiful_snares'),
  genius: read('feats/player_core_2/snare_genius'), setter: read('feats/player_core_2/snare_setter'), specialist: read('feats/core_rulebook/snare_specialist'), ubiquitous: read('feats/core_rulebook/ubiquitous_snares'), expert: read('feats/battlecry/snare_expert'), trapsmith: read('feats/guns__gears/trapsmith_dedication'), gnash: read('feats/guns__gears/gear_gnash'), trapper: read('feats/pathfinder_175_broken_tusk_moon/big_game_trapper'),
  lightning: read('feats/player_core_2/lightning_snares'), lightning_legacy: read('feats/core_rulebook/lightning_snares'), vicious: read('feats/player_core_2/vicious_snares'), vicious_legacy: read('feats/ancestry_guide/vicious_snares'), powerful: read('feats/core_rulebook/powerful_snares') };
Object.assign(FEATS, Object.fromEntries(['snarecrafter_dedication', 'snare_genius', 'snare_setter', 'plentiful_snares'].map((n) => [`old_${n}`, read(`feats/advanced_players_guide/${n}`)])));
const SNARES = { spike: read('equipment/player_core_2/spike_snare'), spike_legacy: read('equipment/core_rulebook/spike_snare'), alarm: read('equipment/player_core_2/alarm_snare'), trip: read('equipment/player_core_2/trip_snare'),
  smoke: read('equipment/pathfinder_176_lost_mammoth_valley/smoke_screen_snare'), deadweight: read('equipment/player_core_2/deadweight_snare'),
  striking: read('equipment/player_core_2/striking_snare'), spines: read('equipment/player_core_2/bleeding_spines_snare'), wheel: read('equipment/player_core_2/flying_blade_wheel_snare') };
const RANGER = read('classes/player_core/ranger');
const FIGHTER = read('classes/player_core/fighter');
const HUMAN = read('ancestries/player_core/human');
const published = new Map([read('weapons/player_core/fist'), RANGER, FIGHTER, HUMAN, ...Object.values(FEATS), ...Object.values(SNARES)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p, variant) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page, ...(variant ? { variant } : {}) });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref), { variant: ref.variant }) : ownRecord(ref));
const id = (n) => `01JG4ZH00000000000000000${String(n).padStart(2, '0')}`;
const choice = (n, slot, pick) => ({ kind: 'choice', id: id(n), v: 1, params: { slot, pick } });
const feat = (n, name) => ({ kind: 'give', id: id(n), v: 1, params: { record: refOf(FEATS[name]) } });
const ranks = (o) => ({ kind: 'give', id: id(90), v: 1, params: { record: { json: { name: 'Mine', effects: Object.entries(o).map(([s, value]) => ({ target: `rank.skills.${s}`, op: 'rank', value })) } } } });
const hero = (level, more, { cls } = {}) => build(ROOT, [choice(1, 'root/level', { number: level }), choice(2, 'root/ancestry', refOf(HUMAN)), ...(cls ? [choice(3, 'root/class', refOf(cls === true ? RANGER : cls))] : []), ...more], recordFor, { registry: REGISTRY, lists: { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES } });
const doc = (r) => characterDocument(r, { name: 'X' });
const SCHEMA = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
// Every section a test reads fits the schema.
const snares = (r) => {
  const s = doc(r).json.character.snares;
  if (s) assert.deepEqual(validate(SCHEMA.$defs.pf2e_character_section.properties.snares, s, SCHEMA), []);
  return s;
};
const SPIKE = { save: { dc: 17, type: 'Ref', basic: true }, damage: [{ formula: '2d8', damage_type: 'piercing' }] };
const why = (r, slot) => r.marks.filter((m) => m.slot === slot).map((m) => [m.code, m.kind]);
const F = (n) => `${id(n)}/formulas`;
const P = (n) => `${id(n)}/prepared`;

test('no snares section without a formula or Snare Crafting; with the feat, the DC and an empty list', () => {
  assert.equal(snares(hero(1, [])), undefined);
  // Int +0, trained at 1st.
  assert.deepEqual(snares(hero(1, [feat(10, 'crafting'), ranks({ crafting: 1 })])), { dc: 13, skill: 'crafting', formulas: [] });
  assert.deepEqual(snares(hero(3, [feat(10, 'crafting'), ranks({ crafting: 2 })])), { dc: 17, skill: 'crafting', only_searching: true, legacy_rank: 'trained', formulas: [] });
});

test('Snare Crafting: four common 1st-level formulas; the legacy feat takes any level; one bought is no limit and asks if uncommon', () => {
  const at = (which, snare, slot = 'formulas') => why(hero(5, [feat(10, which), choice(11, `${id(10)}/${slot}`, refOf(SNARES[snare]))]), `${id(10)}/${slot}`);
  assert.deepEqual([at('crafting', 'spike'), at('crafting', 'trip'), at('crafting', 'deadweight'), at('crafting_legacy', 'trip')], [[], [['off_list', 'rule']], [['off_list', 'rule']], []]);
  assert.deepEqual([at('crafting', 'trip', 'learned'), at('crafting', 'deadweight', 'learned')], [[], [['off_list', 'ask']]]);
  const r = hero(1, [feat(10, 'crafting'), choice(11, F(10), refOf(SNARES.spike)), choice(12, F(10), refOf(SNARES.alarm))]);
  assert.deepEqual(snares(r).formulas, [['Alarm Snare', SNARES.alarm], ['Spike Snare', SNARES.spike]].map(([name, s]) => ({ name, level: 1, ref: refOf(s), ...(s === SNARES.spike ? SPIKE : {}) })));
  assert.equal(doc(r).json.stat_block.gear.length, 0, 'a formula is no gear');
  // Both editions are one formula.
  const twice = hero(1, [feat(10, 'crafting'), choice(11, F(10), refOf(SNARES.spike)), choice(12, F(10), refOf(SNARES.spike_legacy))]);
  assert.deepEqual([snares(twice).formulas.length, twice.marks.filter((m) => m.code === 'repeated').length], [1, 1]);
});

test('a grade of Smoke Screen Snare is a formula of its own, at its own level', () => {
  const r = hero(7, [feat(10, 'crafting_legacy'), choice(11, `${id(10)}/learned`, refOf(SNARES.smoke, 'Smoke Screen Snare (Greater)')), choice(12, `${id(10)}/learned`, refOf(SNARES.smoke, 'Smoke Screen Snare (Lesser)'))]);
  assert.deepEqual(snares(r).formulas.map((f) => [f.name, f.level, f.ref.variant]), [['Smoke Screen Snare (Lesser)', 1, 'Smoke Screen Snare (Lesser)'], ['Smoke Screen Snare (Greater)', 7, 'Smoke Screen Snare (Greater)']]);
});

test("Snare Specialist: 3, 6 or 9 formulas and 4, 6 or 8 snares a day by Crafting, doubled by Ubiquitous Snares; not another feat's", () => {
  const counts = (rank, more = []) => { const r = hero(20, [feat(10, 'crafting'), feat(20, 'specialist'), feat(30, 'genius'), ranks({ crafting: rank }), ...more]); const n = (x) => r.graph.resolve(`feat.${x}`); return [n(`${id(20)}.formulas`), n(`${id(20)}.prepared`), n(`${id(30)}.prepared`)]; };
  assert.deepEqual([1, 2, 3, 4].map((r) => counts(r)), [[0, 4, 3], [3, 4, 3], [6, 6, 4], [9, 8, 5]]);
  assert.deepEqual([2, 4].map((r) => counts(r, [feat(40, 'ubiquitous')])), [[3, 8, 3], [9, 16, 5]]);
});

test("the day's snares: from the formulas, the same one twice, one over the count or above your level marked; daily", () => {
  const known = [feat(10, 'crafting_legacy'), choice(11, F(10), refOf(SNARES.spike)), choice(12, F(10), refOf(SNARES.trip)), feat(30, 'genius'), ranks({ crafting: 1 })];
  const day = (level, ...ids) => hero(level, [...known, ...ids.map((v, i) => choice(31 + i, P(30), { value: v }))]);
  const r = day(5, 'item_spike_snare', 'item_spike_snare', 'item_trip_snare');
  assert.deepEqual([why(r, P(30)), snares(r).prepared], [[], [{ name: 'Spike Snare', level: 1, ref: refOf(SNARES.spike), ...SPIKE, count: 2 }, { name: 'Trip Snare', level: 4, ref: refOf(SNARES.trip), save: { dc: 21, type: 'Ref' }, count: 1 }]]);
  assert.deepEqual(why(day(3, 'item_trip_snare'), P(30)), [['off_list', 'rule']]);
  assert.deepEqual(why(day(5, ...Array(4).fill('item_spike_snare')), P(30)), [['over_count', 'rule']]);
  assert.ok(day(5).daily.includes(P(30)));
  assert.equal(doc(r).json.character.feats.some((f) => f.picks?.prepared), false, 'in snares, not on the feat');
  const lost = day(5, 'item_alarm_snare');
  assert.deepEqual([why(lost, P(30)), snares(lost).prepared, doc(lost).skipped.map((s) => s.id)], [[['off_list', 'rule']], undefined, ['item_alarm_snare']]);
});

test('Snarecrafter Dedication: Snare Crafting, your class DC as the least save DC, and Survival for a Ranger', () => {
  const r = hero(4, [feat(20, 'crafter'), ranks({ crafting: 1, survival: 3 })]);
  assert.deepEqual([r.applications.some((a) => a.record.name === 'Snare Crafting'), snares(r).skill, r.graph.resolve(`feat.${id(20)}.prepared`)], [true, 'crafting', 4]);
  const ranger = hero(4, [feat(20, 'crafter'), feat(30, 'plentiful'), ranks({ crafting: 1, survival: 3 })], { cls: true });
  const n = (x) => ranger.graph.resolve(`feat.${id(20)}.${x}`);
  // Wis +0, master at 4th: 10 + 4 + 6. The class DC is 10 + 4 + 2, Str +0.
  assert.deepEqual([snares(ranger).dc, snares(ranger).skill, snares(ranger).legacy_rank, snares(ranger).save_dc_min, n('formulas'), n('prepared')], [20, 'survival', 'expert', 16, 6, 12]);
});

test('Snare Setter: trained in Crafting, or a skill of your choice, and its Snare Crafting takes uncommon kobold snares', () => {
  const r = hero(3, [feat(10, 'setter'), choice(11, `${id(10)}/snare-crafting/formulas`, refOf(SNARES.deadweight))]);
  // Deadweight is 2nd level, so only its level is off.
  assert.deepEqual([r.graph.resolve('rank.skills.crafting'), r.marks.filter((m) => m.code === 'off_list').map((m) => m.reason)], [1, ['level 2 is outside {"max":1}']]);
});

test('Powerful Snares gives the least save DC; crossed out, it gives none, and a crossed-out feat prepares nothing', () => {
  const steps = [feat(10, 'crafting'), feat(20, 'powerful'), feat(30, 'genius'), choice(11, F(10), refOf(SNARES.spike)), choice(31, P(30), { value: 'item_spike_snare' })];
  const cross = (n, app) => ({ kind: 'cross', id: id(n), v: 1, params: { on: { app: id(app) } } });
  const [on, off] = [hero(8, steps, { cls: true }), hero(8, [...steps, cross(50, 20), cross(51, 30)], { cls: true })].map(snares);
  assert.deepEqual([on.save_dc_min, on.prepared.length, off.save_dc_min, off.prepared], [20, 1, undefined, undefined]);
});

test("a grade print doesn't have waits, and a formula with no usable level is skipped and reported", () => {
  const r = hero(5, [feat(10, 'crafting_legacy'), choice(11, F(10), refOf(SNARES.smoke, 'Nope')), { kind: 'give', id: id(12), v: 1, params: { record: refOf(SNARES.smoke, 'Nope') } }]);
  assert.deepEqual([snares(r).formulas, r.steps.filter((s) => s.status === 'waiting').map((s) => s.reason)], [[], Array(2).fill('Smoke Screen Snare has no grade "Nope"')]);
  const bad = hero(5, [{ kind: 'give', id: id(10), v: 1, params: { record: { json: { name: 'Mine', effects: [{ target: 'formulas', op: 'add', entry: { id: 'a', name: 'A', level: -1, traits: ['snare'] } }] } } } }]);
  assert.deepEqual([snares(bad), doc(bad).skipped], [undefined, [{ list: 'formulas', id: 'a', why: 'no name or level' }]]);
});

test('Snare Setter when already trained in Crafting asks for another skill; a crossed-out Ubiquitous Snares doubles nothing', () => {
  const before = { kind: 'give', id: id(60), v: 1, params: { record: { json: { name: 'Mine', effects: [{ target: 'skills.before_class.crafting', op: 'rank', value: 1 }] } } } };
  const r = hero(1, [before, feat(10, 'setter'), choice(11, `${id(10)}/skill`, { value: 'stealth' })]);
  assert.deepEqual([why(r, `${id(10)}/skill`), r.graph.resolve('rank.skills.stealth')], [[], 1]);
  const twice = [feat(20, 'specialist'), feat(40, 'ubiquitous'), ranks({ crafting: 4 })];
  const n = (more) => hero(20, [...twice, ...more]).graph.resolve(`feat.${id(20)}.prepared`);
  assert.deepEqual([n([]), n([{ kind: 'cross', id: id(50), v: 1, params: { on: { app: id(40) } } }])], [16, 8]);
});

// fc82.90, from stat_block.saving_throw and damage (PFSRD2-Parser-lit9).
test("a snare's save DC is the higher of its own and your class DC, and follows a condition on that; its damage is print's", () => {
  const all = [feat(10, 'crafting_legacy'), ...['spike', 'spines', 'wheel', 'striking', 'alarm'].map((s, i) => choice(11 + i, F(10), refOf(SNARES[s]))), feat(30, 'genius'), choice(31, P(30), { value: 'item_spike_snare' })];
  const r = hero(8, all, { cls: true });
  const by = (s, name) => s.formulas.find((f) => f.name === name);
  const s = snares(r);
  assert.deepEqual(['Alarm Snare', 'Flying Blade Wheel Snare', 'Bleeding Spines Snare', 'Striking Snare'].map((n) => { const { save, damage } = by(s, n); return [save, damage]; }), [
    [undefined, undefined], [undefined, [{ formula: '8d8', damage_type: 'slashing' }]],
    [{ dc: 31, type: 'Ref', basic: true }, [{ formula: '8d8', damage_type: 'piercing' }, { formula: '2d8', damage_type: 'bleed', persistent: true }]],
    [{ dc: 26, type: 'Ref', basic: true }, [{ formula: '9d8', damage_type: 'bludgeoning or piercing', notes: SNARES.striking.stat_block.damage[0].notes }]],
  ]);
  // Powerful Snares: class DC 20 over Spike's 17, under Bleeding Spines' 31. Frightened 1, then 4, which leaves its own DC.
  const strong = hero(8, [...all, feat(20, 'powerful')], { cls: true });
  const dcs = (x) => [by(x, 'Spike Snare').save.dc, x.prepared[0].save.dc, by(x, 'Bleeding Spines Snare').save.dc, x.save_dc_min];
  const frightened = (value) => play(strong, { conditions: [{ name: 'frightened', value }] }).drawn.character.snares;
  assert.deepEqual([dcs(snares(strong)), dcs(frightened(1)), dcs(frightened(4))], [[20, 20, 31, 20], [19, 19, 31, 19], [17, 17, 31, 16]]);
  assert.equal(by(snares(hero(8, [...all, feat(20, 'powerful'), { kind: 'cross', id: id(50), v: 1, params: { on: { app: id(20) } } }], { cls: true })), 'Spike Snare').save.dc, 17);
});

test('Vicious Snares: 1d6 precision more on a snare that prints damage, 2d6 when legendary in Crafting', () => {
  for (const which of ['vicious', 'vicious_legacy']) {
    const at = (rank, more = []) => snares(hero(15, [feat(10, 'crafting_legacy'), choice(11, F(10), refOf(SNARES.spike)), choice(12, F(10), refOf(SNARES.trip)), feat(20, which), ranks({ crafting: rank }), ...more])).formulas.map((f) => f.damage?.slice(1));
    assert.deepEqual([at(2), at(4), at(4, [{ kind: 'cross', id: id(50), v: 1, params: { on: { app: id(20) } } }])], [[[{ formula: '1d6', damage_type: 'precision' }], undefined], [[{ formula: '2d6', damage_type: 'precision' }], undefined], [[], undefined]]);
  }
  // Both editions, or one twice, count once; its entry says where it's from.
  const both = (a, b) => hero(15, [feat(10, 'crafting_legacy'), choice(11, F(10), refOf(SNARES.spike)), feat(20, a), feat(21, b), ranks({ crafting: 3 })]);
  for (const r of [both('vicious', 'vicious_legacy'), both('vicious', 'vicious')]) assert.deepEqual([snares(r).formulas[0].damage[1].formula, doc(r).paths['/character/snares/formulas/0/damage/1'].node], ['1d6', 'snares.vicious']);
});

test("a snare whose own DC is crossed out shows no save", () => {
  const steps = [feat(10, 'crafting'), choice(11, F(10), refOf(SNARES.spike))];
  const { save, ...rest } = SPIKE;
  const app = hero(1, steps).applications.find((x) => x.record.name === 'Spike Snare').path;
  const r = hero(1, [...steps, { kind: 'cross', id: id(50), v: 1, params: { on: { app, line: { target: 'snares.{app}.dc', value: 17, bonus_type: 'snares' } } } }]);
  assert.deepEqual(snares(r).formulas, [{ name: 'Spike Snare', level: 1, ref: refOf(SNARES.spike), ...rest }]);
});

// fc82.72.
test("what a snare feat does with no number is in print's words among the abilities", () => {
  for (const [key, name] of [['genius', 'Snare Genius'], ['expert', 'Snare Expert'], ['trapsmith', 'Trapsmith Dedication'], ['gnash', 'Gear Gnash'], ['trapper', 'Big Game Trapper']]) {
    const r = hero(5, [feat(10, key)]);
    const { text } = doc(r).json.stat_block.defense.automatic_abilities.find((a) => a.name === name);
    assert.ok(FEATS[key].feat.text.replaceAll('’', "'").replace(/\s+/g, ' ').includes(text), name);
    assert.deepEqual(r.not_encoded.filter((x) => x.app === id(10)), [], name);
  }
});

test("a Ranger's Survival meets the Crafting prerequisites of Snarecrafter's feats, and only those", () => {
  const lacks = (which, o, cls, given = 'crafter') => withPrerequisites(hero(12, [...(given ? [feat(20, given)] : []), ranks(o), choice(30, `${id(3)}/${cls === true ? 'ranger' : 'fighter'}-feat-12`, refOf(FEATS[which]))], { cls })).marks.filter((m) => m.code === 'prerequisite' && m.app === id(30)).map((m) => m.text);
  assert.deepEqual([lacks('lightning', { crafting: 3 }, true), lacks('lightning', { crafting: 1, survival: 3 }, true), lacks('lightning', { crafting: 1, survival: 2 }, true), lacks('lightning', { crafting: 1, survival: 3 }, FIGHTER)],
    [[], [], ['master in Crafting'], ['master in Crafting']]);
  assert.deepEqual([lacks('crafter', { survival: 1 }, true, null), lacks('crafter', { survival: 1 }, FIGHTER, null)], [[], ['trained in Crafting']], 'the Dedication itself');
  assert.ok(lacks('lightning_legacy', { crafting: 1, survival: 3 }, true).some((t) => t.includes('master in Crafting')), "the older archetype doesn't say it");
});

test('the older Snarecrafter Dedication, Snare Genius and Snare Setter (fc82.71)', () => {
  const prepared = (crafting, ...more) => hero(12, [...more, ranks({ crafting })]).graph.resolve(`feat.${id(20)}.prepared`);
  const crafter = feat(20, 'old_snarecrafter_dedication');
  assert.deepEqual([prepared(1, crafter), prepared(3, crafter), prepared(4, crafter), prepared(1, crafter, feat(30, 'old_plentiful_snares'))], [4, 6, 8, 8]);
  assert.deepEqual([2, 3, 4].map((c) => prepared(c, feat(20, 'old_snare_genius'))), [3, 4, 5]);
  // The older Dedication gives no Snare Crafting, no formulas and no save DC.
  const r = hero(12, [crafter, feat(10, 'crafting_legacy'), ranks({ crafting: 1, survival: 3 })], { cls: true });
  assert.deepEqual([snares(r).save_dc_min, snares(r).skill, r.applications.filter((a) => a.record.name === 'Snare Crafting').length], [undefined, 'crafting', 1]);
  const genius = doc(hero(5, [feat(10, 'old_snare_genius')])).json.stat_block.defense.automatic_abilities.find((a) => a.name === 'Snare Genius').text;
  assert.ok(FEATS.old_snare_genius.feat.text.replaceAll('’', "'").replace(/\s+/g, ' ').includes(genius));
  // The older Snare Setter gives the older Snare Crafting: any level, uncommon kobold snares too.
  const setter = hero(3, [feat(10, 'old_snare_setter'), choice(11, `${id(10)}/snare-crafting/formulas`, refOf(SNARES.deadweight))]);
  assert.deepEqual([setter.graph.resolve('rank.skills.crafting'), setter.applications.find((a) => a.path === `${id(10)}/snare-crafting`).record.name, setter.marks.filter((m) => m.code === 'off_list')], [1, 'Snare Crafting', []]);
});
