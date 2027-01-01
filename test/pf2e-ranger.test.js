// The Ranger and its hunter's edges (Player Core pp. 152-156, War of Immortals p. 64, fc82.64), built on the real root from
// copies of the published records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord, printedRules } from '../pf2e/records.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { characterDocument, play } from '../pf2e/character.js';
import { COMMON_LANGUAGES, RECALL_PREY, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { HUNTED_PREY } from '../pf2e/strikes.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const CLASS = read('classes/player_core/ranger');
const EDGES = { ...Object.fromEntries(['flurry', 'precision', 'outwit'].flatMap((n) => [[n, read(`subclasses/player_core/${n}`)], [`${n}_legacy`, read(`subclasses/core_rulebook/${n}`)]])), vindication: read('subclasses/war_of_immortals/vindication') };
const DEDICATION = read('feats/war_of_immortals/vindicator_dedication');
const GEAR = Object.fromEntries(['longsword', 'dagger', 'shortbow', 'sawtooth_saber', 'javelin', 'longspear'].map((n) => [n, read(`weapons/player_core/${n}`)]));
const ARMOR = Object.fromEntries(['scale_mail', 'full_plate'].map((n) => [n, read(`armor/player_core/${n}`)]));
const FEATS = Object.fromEntries(['player_core/initiate_warden', 'player_core/advanced_warden', 'player_core/monster_hunter', 'player_core/monster_warden', 'player_core/hunters_aim', 'player_core/far_shot', 'player_core/favored_terrain', 'player_core/favored_prey',
  'player_core/experienced_tracker', 'player_core/survey_wildlife', 'advanced_players_guide/gravity_weapon', 'advanced_players_guide/snare_hopping', 'advanced_players_guide/magic_hide', 'advanced_players_guide/hunters_luck',
  'howl_of_the_wild/natural_conduit', 'impossible_lands/greenwatch_initiate', 'war_of_immortals/haft_striker_stance',
  'knights_of_lastwall/united_assault', 'kingmaker_companion_guide/giant_hunter', 'player_core/animal_empathy_ranger', 'player_core/animal_empathy_druid'].map((n) => [n.split('/')[1], read(`feats/${n}`)]));
// The Core Rulebook's versions (fc82.71).
const OLD = Object.fromEntries(['crossbow_ace', 'monster_hunter', 'favored_terrain', 'hunters_aim', 'monster_warden', 'wild_empathy', 'far_shot', 'favored_enemy', 'twin_parry', 'ranger_dedication', 'hunted_shot', 'twin_takedown', 'quick_draw', 'disrupt_prey', 'running_reload', 'scouts_warning'].map((n) => [`old_${n}`, read(`feats/core_rulebook/${n}`)]));
Object.assign(FEATS, OLD, { ranger_dedication: read('feats/player_core/ranger_dedication') });
const LATER = Object.fromEntries('masterful_warden peerless_warden snap_shot swift_tracker deadly_aim hazard_finder terrain_master camouflage master_monster_hunter'.split(' ').map((n) => [n, read(`feats/player_core/${n}`)]));
Object.assign(FEATS, LATER);
const BOWS = { ...Object.fromEntries(['crossbow', 'heavy_crossbow', 'arbalest'].map((n) => [n, read(`weapons/player_core/${n}`)])), old_hand_crossbow: read('weapons/core_rulebook/hand_crossbow') };
Object.assign(GEAR, BOWS);
const FIGHTER = read('classes/player_core/fighter');
const SPELLS = Object.fromEntries(['player_core/gravity_weapon', 'player_core/animal_feature', 'player_core/heal_companion', 'player_core/ephemeral_tracking', 'player_core/hunters_vision', 'advanced_players_guide/gravity_weapon', 'howl_of_the_wild/imitate_fauna', 'howl_of_the_wild/keen_smell'].map((n) => [n, read(`spells/${n}`)]));
const HUMAN = read('ancestries/player_core/human');
const published = new Map([read('weapons/player_core/fist'), CLASS, FIGHTER, DEDICATION, HUMAN, ...[EDGES, GEAR, ARMOR, FEATS, SPELLS].flatMap(Object.values)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const feat = (n, name, level = 1) => ({ kind: 'give', id: id(n), v: 1, params: { record: refOf(FEATS[name]), level } });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH00000000000000000${String(n).padStart(2, '0')}`;
const choice = (n, slot, pick) => ({ kind: 'choice', id: id(n), v: 1, params: { slot, pick } });
const give = (n, effects) => ({ kind: 'give', id: id(n), v: 1, params: { record: { json: { name: 'Mine', effects } } } });
const equip = (n, item) => ({ kind: 'equip', id: id(n), v: 1, params: { item: refOf(item) } });
const EDGE = `${id(4)}/hunters-edge/edge`;
const PREY = [{ against: HUNTED_PREY }];
const hit = (n) => ({ against: `${HUNTED_PREY}, ${n} hit in a round` });

// A Ranger with one edge and one weapon; Str +1 from its class, Wis +1.
function ranger(edge, { level = 1, gear, more = [] } = {}) {
  const r = build(ROOT, [choice(1, 'root/level', { number: level }), choice(2, 'root/ancestry', refOf(HUMAN)), choice(4, 'root/class', refOf(CLASS)), choice(6, `${id(4)}/key-attribute`, { value: 'str' }), choice(7, 'root/boosts-1', { value: 'wis' }),
    ...(edge ? [choice(5, EDGE, refOf(EDGES[edge]))] : []), ...(gear ? [equip(20, GEAR[gear])] : []), ...more], recordFor, { registry: REGISTRY, lists: LISTS });
  const strike = (kind = 'melee') => `strikes.${gear ? id(20) : 'root/fist'}.${kind}`;
  return Object.assign(r, { n: (x, on = []) => r.graph.view(on).resolve(x), doc: () => characterDocument(r, { name: 'X' }), strike,
    // Each penalty, off the attack.
    map: (on = PREY, kind) => ['map2', 'map3'].map((m) => r.graph.view(on).resolve(`${strike(kind)}.${m}`) - r.graph.view(on).resolve(`${strike(kind)}.attack`)),
    precision: (on, kind) => /(\d+d8) precision/.exec(r.graph.view(on).explain(`${strike(kind)}.damage`).formula)?.[1] });
}
const notes = (r, weapon) => r.doc().json.stat_block.offense.offensive_actions.find((a) => a.attack?.weapon === weapon).attack;
const autos = (r) => Object.fromEntries((r.doc().json.stat_block.defense.automatic_abilities ?? []).map((a) => [a.name, a.text]));

test('every named feature up to 20th level is granted, the printed lines are all read, and nothing is marked with an edge', () => {
  const rules = printedRules(CLASS);
  const { grants } = overlayFor({ entry_id: CLASS['entry-id'] });
  assert.deepEqual(grants.map((g) => [g.feature, g.level]).sort(), rules.features.map((f) => [f.name.toLowerCase(), f.level]).sort());
  for (const g of grants) assert.ok(CLASS.class.features.some((f) => f.name === ownRecord(g.ref).feature), g.id);
  assert.equal(recordFor(refOf(CLASS)).not_encoded, undefined);
  for (const edge of Object.keys(EDGES).filter((e) => e !== 'vindication')) for (const level of [1, 20]) {
    const r = ranger(edge, { level, gear: 'dagger' });
    assert.deepEqual([r.marks, r.doc().skipped, r.not_encoded.filter((x) => x.app === id(5))], [[], undefined, []], `${edge} ${level}`);
  }
});

test('ranks at each level they change', () => {
  const NODES = ['perception', 'saves.fortitude', 'saves.reflex', 'saves.will', 'class_dc', 'weapons.martial', 'weapons.unarmed', 'weapons.advanced', 'armor.light', 'armor.medium', 'armor.unarmored', 'armor.heavy'];
  const at = Object.fromEntries([1, 3, 5, 7, 9, 11, 13, 15, 17, 19].map((level) => { const r = ranger('outwit', { level }); return [level, NODES.map((x) => r.n(`rank.${x}`)).join('')]; }));
  assert.deepEqual(at, { 1: '222111101110', 3: '222211101110', 5: '222212201110', 7: '323212201110', 9: '323222201110', 11: '333222202220', 13: '333223302220', 15: '434223302220', 17: '434233302220', 19: '434233303330' });
  assert.deepEqual([ranger().n('hp_max'), ranger().n('rank.skills.nature'), ranger().n('rank.skills.survival'), ranger(undefined, { level: 7 }).n('weapon_specialization'), ranger(undefined, { level: 15 }).n('weapon_specialization')], [18, 1, 1, 1, 2]);
});

test('Hunt Prey: +2 to Seek and to Track the prey, +4 at 17th with master proficiency; only that action', () => {
  const seek = [{ situation: 'to Seek your hunted prey' }];
  const track = [{ situation: 'to Track your hunted prey' }];
  const gain = (level, more) => { const r = ranger('flurry', { level, more }); return [r.n('perception', seek) - r.n('perception'), r.n('skills.survival', track) - r.n('skills.survival'), r.n('perception', PREY) - r.n('perception')]; };
  const master = [give(30, [{ target: 'rank.skills.survival', op: 'rank', value: 3 }])];
  assert.deepEqual([gain(1), gain(16, master), gain(17), gain(17, master)], [[2, 2, 0], [2, 2, 0], [4, 2, 0], [4, 4, 0]]);
  const printed = CLASS.class.features.find((f) => f.name === 'Hunt Prey').abilities[0].text;
  assert.ok(printed.includes(autos(ranger())['Hunt Prey'].replace('You ignore', 'You also ignore')));
});

test('Flurry: -3 and -6, agile -2 and -4, against the prey only; at 17th -2 and -4, agile -1 and -2, with a master weapon', () => {
  for (const edge of ['flurry', 'flurry_legacy']) {
    const [sword, dagger] = [ranger(edge, { gear: 'longsword' }), ranger(edge, { gear: 'dagger' })];
    assert.deepEqual([sword.map([]), sword.map(), dagger.map([]), dagger.map(), dagger.map(PREY, 'thrown')], [[-5, -10], [-3, -6], [-4, -8], [-2, -4], [-2, -4]], edge);
  }
  const late = (gear, level = 17) => ranger('flurry', { gear, level }).map();
  assert.deepEqual([late('longsword'), late('dagger'), late('longsword', 16)], [[-2, -4], [-1, -2], [-3, -6]]);
  // The Ranger isn't a master in advanced weapons.
  assert.deepEqual(ranger('flurry', { gear: 'sawtooth_saber', level: 17 }).map(), [-2, -4], 'agile, the 1st-level step');
  assert.deepEqual(ranger('outwit', { gear: 'longsword', level: 17 }).map(), [-5, -10]);
  // Another lower penalty (Agile Grace: -3 and -6 agile) doesn't add to it.
  const grace = ['map2', 'map3'].map((m, i) => ({ target: `strikes.*.*.${m}`, value: i + 1, bonus_type: 'multiple_attack' }));
  const both = ranger('flurry', { gear: 'dagger', more: [give(30, grace)] });
  assert.deepEqual([both.map([]), both.map()], [[-3, -6], [-2, -4]]);
  assert.deepEqual(notes(ranger('flurry', { gear: 'longsword' }), 'longsword').bonus.modifiers.map((m) => m.name),
    ['+2 to your second attack vs. your hunted prey', '+4 to your third and later attacks vs. your hunted prey']);
});

test('Precision: dice on the first hit in a round, a second from 17th and a third from 19th, each its own switch', () => {
  for (const edge of ['precision', 'precision_legacy']) {
    const dice = (level) => { const r = ranger(edge, { level, gear: 'longsword' }); return ['first', 'second', 'third'].map((n) => r.precision([hit(n)])); };
    assert.deepEqual([1, 10, 11, 17, 18, 19].map(dice), [['1d8'], ['1d8'], ['2d8'], ['2d8', '1d8'], ['2d8', '1d8'], ['3d8', '2d8', '1d8']].map((x) => [0, 1, 2].map((i) => x[i])), edge);
  }
  const r = ranger('precision', { gear: 'shortbow' });
  assert.deepEqual([r.precision([], 'ranged'), r.precision(PREY, 'ranged'), r.precision([hit('first')], 'ranged')], [undefined, undefined, '1d8']);
  const { damage } = notes(r, 'shortbow');
  assert.deepEqual([damage.length, damage[0].notes], [1, '+1d8 precision vs. your hunted prey, first hit in a round']);
});

test('Outwit: AC and three skills against the prey, Recall Knowledge on every skill it uses, Lore too; +4 and +2 AC at 17th by rank', () => {
  const recall = [{ situation: RECALL_PREY }];
  const lore = { kind: 'give', id: id(31), v: 1, params: { record: { json: { name: 'Mine', effects: [{ target: 'rank.skills.bear_lore', op: 'rank', value: 3, new: 'skill' }] } } } };
  const gains = (r, on) => Object.fromEntries([...Object.keys(SKILL_ATTRIBUTES), 'bear_lore'].map((s) => [s, r.n(`skills.${s}`, on) - r.n(`skills.${s}`)]).filter(([, v]) => v));
  for (const edge of ['outwit', 'outwit_legacy']) {
    const r = ranger(edge, { more: [lore] });
    assert.equal(r.n('ac', PREY) - r.n('ac'), 1);
    assert.deepEqual(gains(r, PREY), { deception: 2, intimidation: 2, stealth: 2 });
    assert.deepEqual(gains(r, recall), { arcana: 2, crafting: 2, medicine: 2, nature: 2, occultism: 2, religion: 2, society: 2, bear_lore: 2 });
  }
  const masters = give(30, ['stealth', 'nature', 'arcana'].map((s) => ({ target: `rank.skills.${s}`, op: 'rank', value: 3 })));
  const late = ranger('outwit', { level: 17, more: [lore, masters] });
  assert.deepEqual([gains(late, PREY), gains(late, recall)], [{ deception: 2, intimidation: 2, stealth: 4 }, { arcana: 4, crafting: 2, medicine: 2, nature: 4, occultism: 2, religion: 2, society: 2, bear_lore: 4 }]);
  assert.deepEqual(gains(ranger('flurry', { level: 17, more: [lore] }), recall), {}, 'another edge gives none');
  // Master in light, medium and unarmored from 19th; never in heavy.
  const ac = (level, armor) => { const r = ranger('outwit', { level, more: armor ? [equip(21, ARMOR[armor])] : [] }); return r.n('ac', PREY) - r.n('ac'); };
  assert.deepEqual([ac(17), ac(19), ac(18, 'scale_mail'), ac(19, 'scale_mail'), ac(19, 'full_plate')], [1, 2, 1, 2, 1]);
});

test('Ranger Weapon Expertise: critical specialization against the prey from 5th, not with an advanced weapon', () => {
  const crit = (level, gear) => { const r = ranger('flurry', { level, gear }); return [r.n(`${r.strike()}.critical_specialization`), r.n(`${r.strike()}.critical_specialization`, PREY)]; };
  assert.deepEqual([crit(4, 'longsword'), crit(5, 'longsword'), crit(5, 'dagger'), crit(5), crit(5, 'sawtooth_saber')], [[0, 0], [0, 1], [0, 1], [0, 1], [0, 0]]);
});

test('Vindication: an ask without the Vindicator archetype, never a rule break; its warden spell and spell attack bonus', () => {
  const kinds = (r) => r.marks.filter((m) => m.slot === EDGE || m.app === id(5)).map((m) => [m.code, m.kind, m.reason]);
  const r = ranger('vindication');
  assert.deepEqual(kinds(r), [['off_list', 'ask', 'for Vindicators, ask your GM']]);
  // Only the archetype makes one a Vindicator, not its feat (pf2e-class-archetypes.test.js).
  assert.equal(kinds(ranger('vindication', { level: 2, more: [{ kind: 'give', id: id(30), v: 1, params: { record: refOf(DEDICATION), level: 2 } }] })).length, 1);
  const { json } = r.doc();
  const { learned: _, ...caster } = json.character.spellcasting[0];
  // Wis +1, trained at 1st.
  assert.deepEqual(caster, { class: 'Ranger', tradition: 'primal', rank: 1, attribute: 'wis', attack: 4, dc: 14 });
  const { spells } = json.stat_block.offense.offensive_actions.find((a) => a.name === 'Ranger Warden Spells');
  assert.deepEqual([spells.spell_tradition, spells.focus_points, spells.spell_list[0].spells.map((s) => [s.name, s.links[0].aonid])], ['Primal', 1, [["vindicator's mark", 2148]]]);
  const at = (level) => { const x = ranger('vindication', { level }); const n = 'spellcasting.ranger.attack'; return [x.n('rank.spellcasting.ranger'), x.n(n, PREY) - x.n(n), x.n('spells.innate_attack', PREY) - x.n('spells.innate_attack')]; };
  assert.deepEqual([1, 8, 9, 16, 17].map(at), [[1, 1, 1], [1, 1, 1], [2, 1, 1], [2, 1, 1], [3, 2, 1]]);
  assert.ok(autos(r).Vindication.includes('–1 status penalty'));
});

test('a Ranger with no warden spells casts none, at any level', () => {
  for (const level of [1, 20]) {
    const { character, stat_block } = ranger('outwit', { level }).doc().json;
    assert.deepEqual([character.spellcasting, stat_block.offense.offensive_actions.filter((a) => a.spells)], [undefined, []]);
  }
});

test('play: the prey switch is offered to a Ranger it changes something for, and turns the numbers', () => {
  const offers = (r) => play(r, {}).switches.situations.map((s) => s.against).filter(Boolean);
  assert.deepEqual(offers(ranger('flurry', { gear: 'longsword' })), [HUNTED_PREY]);
  assert.deepEqual(offers(ranger('precision')), [`${HUNTED_PREY}, first hit in a round`]);
  assert.deepEqual(offers(ranger(undefined, { gear: 'longsword' })), []);
  const { drawn } = play(ranger('flurry', { gear: 'longsword' }), { on: PREY });
  const { bonuses } = drawn.stat_block.offense.offensive_actions.find((a) => a.attack?.weapon === 'longsword').attack.bonus;
  assert.deepEqual(bonuses.map((b) => b - bonuses[0]), [0, -3, -6]);
});

const block = (r) => r.doc().json.stat_block.offense.offensive_actions.find((a) => a.name === 'Ranger Warden Spells')?.spells;
const names = (r) => block(r)?.spell_list[0].spells.map((s) => [s.name, s.links[0].aonid]);

test('Initiate and Advanced Warden: one spell of the tier each, others ask; the first gives the spell proficiency', () => {
  const take = (which, spell, level = 4) => ranger('flurry', { level, more: [feat(30, which), choice(31, `${id(30)}/spell`, refOf(SPELLS[spell]))] });
  const asks = (r) => r.marks.filter((m) => m.slot === `${id(30)}/spell`).map((m) => [m.code, m.kind, m.reason]);
  const r = take('initiate_warden', 'player_core/gravity_weapon');
  assert.deepEqual([names(r), block(r).spell_tradition, block(r).focus_points, block(r).spell_attack, asks(r)], [[['gravity weapon', 1863]], 'Primal', 1, 7, []]);
  assert.deepEqual([asks(take('initiate_warden', 'howl_of_the_wild/keen_smell')), asks(take('advanced_warden', 'howl_of_the_wild/imitate_fauna')), asks(take('advanced_warden', 'player_core/animal_feature'))], [[], [], []]);
  for (const spell of ['player_core/animal_feature', 'advanced_players_guide/gravity_weapon']) {
    assert.deepEqual(asks(take('initiate_warden', spell)), [['off_list', 'ask', 'not one of the initial warden spells, ask your GM']], spell);
  }
  // Two different ones are two points; the same one twice is marked, and is one spell and one point.
  const two = (spell) => ranger('flurry', { more: [feat(30, 'initiate_warden'), choice(31, `${id(30)}/spell`, refOf(SPELLS['player_core/gravity_weapon'])), feat(32, 'initiate_warden'), choice(33, `${id(32)}/spell`, refOf(SPELLS[spell]))] });
  const [other, same] = [two('player_core/heal_companion'), two('player_core/gravity_weapon')];
  assert.deepEqual([block(other).focus_points, names(other).length, other.marks.filter((m) => m.code !== 'given').length], [2, 2, 0]);
  assert.deepEqual([block(same).focus_points, names(same).length], [1, 1]);
  assert.ok(same.marks.some((m) => ['repeated', 'not_distinct'].includes(m.code)));
});

test("the Advanced Player's Guide's warden feats give the remastered spell, once with a pick of the same one", () => {
  const r = ranger('flurry', { more: [feat(30, 'gravity_weapon'), feat(31, 'hunters_luck'), feat(32, 'snare_hopping'), feat(33, 'initiate_warden'), choice(34, `${id(33)}/spell`, refOf(SPELLS['player_core/gravity_weapon']))] });
  assert.deepEqual([names(r), block(r).focus_points], [[['gravity weapon', 1863], ["hunter's luck", 1868], ['snare hopping', 776]], 3]);
});

test('"warden spells" as a prerequisite: any ranger focus spell taken by then, vindicator\'s mark too', () => {
  const pick = (more, edge = 'flurry') => {
    const r = withPrerequisites(ranger(edge, { level: 4, more: [...more, choice(40, `${id(4)}/ranger-feat-4`, refOf(FEATS.natural_conduit))] }));
    assert.ok(r.applications.some((a) => a.path === id(40)));
    return r.marks.filter((m) => m.code === 'prerequisite').map((m) => m.text);
  };
  assert.deepEqual([pick([]), pick([feat(30, 'gravity_weapon')]), pick([], 'vindication')], [['warden spells'], [], []]);
  // Picked on Initiate Warden; not once that's crossed out, nor before its spell is picked.
  const initiate = [choice(30, `${id(4)}/ranger-feat-1`, refOf(FEATS.initiate_warden)), choice(31, `${id(30)}/spell`, refOf(SPELLS['player_core/gravity_weapon']))];
  const cross = { kind: 'cross', id: id(35), v: 1, params: { on: { app: id(30) } } };
  assert.deepEqual([pick(initiate), pick([...initiate, cross]), pick(initiate.slice(0, 1))], [[], ['warden spells'], ['warden spells']]);
  // A spell gained at 4th doesn't count for a feat taken at 2nd.
  const early = (level) => withPrerequisites(ranger('flurry', { level: 4, more: [feat(30, 'gravity_weapon', level), choice(40, `${id(4)}/ranger-feat-2`, refOf(FEATS.natural_conduit))] })).marks.filter((m) => m.code === 'prerequisite').length;
  assert.deepEqual([early(1), early(4)], [0, 1]);
});

test('Far Shot doubles range increments, thrown ones too, and leaves the rest', () => {
  const traits = (gear, more) => ranger('flurry', { gear, level: 4, more }).doc().json.stat_block.offense.offensive_actions.filter((a) => a.attack?.weapon === gear)
    .map((a) => a.attack.traits.filter((t) => ['Range', 'Thrown'].includes(t.name)).map((t) => [t.name, t.value]));
  const far = [feat(30, 'far_shot', 4)];
  assert.deepEqual([traits('shortbow', []), traits('shortbow', far)], [[[['Range', 'increment 60 feet']]], [[['Range', 'increment 120 feet']]]]);
  assert.deepEqual(traits('javelin', far)[0].at(-1), ['Range', 'increment 60 feet']);
  assert.deepEqual(traits('dagger', far), [[['Thrown', '20 feet']], [['Thrown', '20 feet']]]);
});

test("Hunter's Aim, Monster Hunter and Monster Warden are switches of their own", () => {
  const r = ranger('flurry', { gear: 'shortbow', level: 4, more: [feat(30, 'hunters_aim'), feat(31, 'monster_hunter'), feat(32, 'monster_warden')] });
  const s = (x) => [{ situation: x }];
  const gain = (node, on) => r.n(node, on) - r.n(node);
  const aim = s("with Hunter's Aim, against your hunted prey");
  assert.deepEqual([gain(`${r.strike('ranged')}.attack`, aim), gain('strikes.root/fist.melee.attack', aim), gain('strikes.root/fist.melee.attack', s('for your next attack roll against your hunted prey, after Monster Hunter'))], [2, 0, 1]);
  assert.deepEqual(['ac', 'saves.will'].map((n) => gain(n, s("against your hunted prey's next attack or effect, after Monster Hunter"))), [2, 2]);
});

test('Favored Terrain: +10 feet in plains, only with Unimpeded Journey; a pick of any terrain or prey applies', () => {
  const speed = (level, terrain) => { const r = ranger('flurry', { level, more: [feat(30, 'favored_terrain'), choice(31, `${id(30)}/terrain`, { value: terrain })] }); assert.deepEqual(r.marks.filter((m) => m.code !== 'given'), []); return r.n('speed', [{ situation: 'in your favored terrain' }]) - r.n('speed'); };
  assert.deepEqual([speed(10, 'plains'), speed(11, 'plains'), speed(11, 'forest')], [0, 10, 0]);
});

test('Greenwatch Initiate: expert in Survival and its two feats', () => {
  const r = ranger('flurry', { level: 4, more: [feat(30, 'greenwatch_initiate', 4)] });
  assert.deepEqual([r.n('rank.skills.survival'), r.applications.filter((a) => a.path.startsWith(`${id(30)}/`)).map((a) => a.record.name).sort()], [2, ['Experienced Tracker', 'Survey Wildlife']]);
});

test("Haft Striker Stance: a two-handed spear's haft, with its potency and striking, only with the feat", () => {
  const list = (r) => r.doc().json.stat_block.offense.offensive_actions.filter((a) => a.attack).map((a) => a.attack);
  const haft = (r) => list(r).find((a) => a.weapon.endsWith('(haft)'));
  const stance = [feat(30, 'haft_striker_stance', 4)];
  assert.equal(haft(ranger('flurry', { level: 4, gear: 'longspear' })), undefined);
  assert.equal(haft(ranger('flurry', { level: 4, gear: 'longsword', more: stance })), undefined);
  const r = ranger('flurry', { level: 4, gear: 'longspear', more: stance });
  const spear = list(r).find((a) => a.weapon === 'longspear');
  const { bonus, damage, traits, weapon } = haft(r);
  // Str +1, trained, level 4: +7; agile.
  assert.deepEqual([weapon, bonus.bonuses, damage[0].formula, damage[0].damage_type, traits.map((t) => t.name)], ['longspear (haft)', [7, 3, -1], '1d4+1', 'bludgeoning', ['Agile', 'Finesse']]);
  assert.deepEqual([spear.bonus.bonuses, spear.damage[0].formula], [[7, 2, -3], '1d8+1']);
  // +1 striking, as the data API composes it: both on the haft.
  const runed = JSON.parse(JSON.stringify(GEAR.longspear));
  Object.assign(runed.stat_block.offense.weapon_modes[0], { modifiers: [{ bonus_type: 'item', bonus_value: 1, subtype: 'attack', type: 'bonus' }] });
  Object.assign(runed.stat_block.offense.weapon_modes[0].damage[0], { dice_count: 2, formula: '2d8' });
  published.set(runed['entry-id'], runed);
  const better = haft(ranger('flurry', { level: 4, gear: 'longspear', more: stance }));
  published.set(runed['entry-id'], GEAR.longspear);
  assert.deepEqual([better.bonus.bonuses, better.damage[0].formula, better.traits.map((t) => t.name)], [[8, 4, 0], '2d4+1', ['Agile', 'Finesse', 'Magical']]);
  // Any two-handed hammer, spear or polearm; no other. It's a weapon of its own, and takes no property rune.
  const merged = (group, hands, more = {}) => { const w = JSON.parse(JSON.stringify(GEAR.longspear)); Object.assign(w.stat_block, more); Object.assign(w.stat_block.offense.weapon_modes[0], { hands, weapon_group: { ...w.stat_block.offense.weapon_modes[0].weapon_group, name: group } }); return mergeOverlay(w, undefined); };
  assert.deepEqual([['Hammer', '2'], ['Polearm', '2'], ['Spear', '1'], ['Sword', '2']].map((x) => 'haft' in merged(...x).strikes), [true, true, false, false]);
  assert.ok(merged('Hammer', undefined, { statistics: { ...GEAR.longspear.stat_block.statistics, hands: 2 } }).strikes.haft, 'a combination weapon');
  const flaming = merged('Spear', '2', { runes: [{ name: 'Flaming', form: 'property' }] });
  const parts = (s) => flaming.damage[`strikes.{app}.${s}.damage`].components.filter((c) => c.type === 'fire').length;
  assert.deepEqual([parts('haft'), flaming.nodes['strikes.{app}.haft.attack'].data.weapon, flaming.nodes['strikes.{app}.melee.attack'].data.weapon], [0, 'haft', 'longspear']);
  // It isn't offered to play when it isn't listed.
  assert.ok(!Object.values(play(ranger('flurry', { level: 4, gear: 'longspear' }), {}).paths).some((p) => p.node?.includes('.haft.')));
});

// Benefits with no number, in print's words (fc82.72).
const plain = (t) => t.replaceAll('’', "'").replace(/\s+/g, ' ');
const given = (name, more = [], level = 4) => { const r = ranger('flurry', { level, gear: 'longsword', more: [feat(30, name, level), ...more] }); return [autos(r), r.not_encoded.filter((x) => x.app === id(30)), r]; };

test("feats with no number say what they do among the abilities, and leave nothing unread", () => {
  for (const [name, title] of [['animal_empathy_ranger', 'Animal Empathy'], ['animal_empathy_druid', 'Animal Empathy']]) {
    const [a, left] = given(name);
    assert.ok(a[title] && plain(FEATS[name].feat.text).includes(a[title]), name);
    assert.deepEqual(left, [], name);
  }
  for (const [name, title, says] of [['hunters_aim', "Hunter's Aim", /concealed condition and any lesser cover/], ['haft_striker_stance', 'Haft Striker Stance', /treating the haft as the second weapon/], ['giant_hunter', 'Giant Hunter', /can see a giant, you can Hunt Prey as a free action/]]) {
    const [a, left] = given(name);
    assert.match(a[title], says);
    assert.deepEqual(left, [], name);
    assert.equal(autos(ranger('flurry', { level: 4, more: [feat(30, name, 4), { kind: 'cross', id: id(40), v: 1, params: { on: { app: id(30) } } }] }))[title], undefined, `${name} crossed out`);
  }
});

test('Favored Prey and Favored Terrain name what was picked; nothing until then', () => {
  const [none] = given('favored_prey');
  assert.ok(!Object.keys(none).some((n) => n.startsWith('Favored')));
  const [prey, left] = given('favored_prey', [choice(31, `${id(30)}/prey`, { value: 'fungi_and_plants' })]);
  assert.match(prey['Favored Prey (Fungi and plants)'], /^When you roll initiative and can see a fungus or plant, you can Hunt Prey as a free action/);
  assert.deepEqual(left, []);
  assert.match(prey['Favored Prey (Fungi and plants)'], /GM determines whether it applies against a creature disguised as a fungus or plant\.$/);
  // Two of one feat show both picks.
  const both = given('favored_prey', [choice(31, `${id(30)}/prey`, { value: 'beasts' }), feat(32, 'favored_prey', 4), choice(33, `${id(32)}/prey`, { value: 'dragons' })])[0];
  assert.deepEqual(Object.keys(both).filter((n) => n.startsWith('Favored')), ['Favored Prey (Beasts)', 'Favored Prey (Dragons)']);
  // Each terrain's second benefit is print's own.
  const printed = plain(FEATS.favored_terrain.feat.text).toLowerCase();
  for (const t of ['Aquatic', 'Arctic', 'Desert', 'Forest', 'Mountain', 'Plains', 'Sky', 'Swamp', 'Underground']) {
    const [a, unread] = given('favored_terrain', [choice(31, `${id(30)}/terrain`, { value: t.toLowerCase() })]);
    const text = a[`Favored Terrain (${t})`];
    const more = / If you have Unimpeded Journey, while there (.*)\.$/.exec(text)[1].toLowerCase();
    assert.ok(more.split(', or a ').every((part) => printed.includes(part.replace(' if you already had one', ''))), t);
    assert.ok(printed.includes(text.split(' If you have')[0].toLowerCase().replace(`your favored terrain (${t.toLowerCase()})`, 'that terrain')), t);
    assert.deepEqual(unread, []);
  }
});

test('United Assault: 1 to 4 circumstance damage, by how many others damaged the target; only the highest counts', () => {
  const [, left, r] = given('united_assault');
  const on = (...ns) => ns.map((n) => ({ situation: `with United Assault, ${n} damaged the target since the end of its last turn` }));
  const flat = (o) => Number(/\+(\d+)$/.exec(play(r, { on: o }).drawn.stat_block.offense.offensive_actions.find((a) => a.attack.weapon === 'longsword').attack.damage[0].formula)?.[1] ?? 0);
  assert.deepEqual([['1 other creature'], ['2 other creatures'], ['3 other creatures'], ['4 or more other creatures'], ['1 other creature', '3 other creatures']].map((x) => flat(on(...x)) - flat([])), [1, 2, 3, 4, 3]);
  assert.deepEqual(left, []);
});

// The older feats (fc82.71).
const on = (situation) => [{ situation }];
const gain = (r, node, situation) => r.n(node, on(situation)) - r.n(node);

test('the older Ranger feats are all read, and those that say the same as the remastered ones do the same', () => {
  for (const name of Object.keys(OLD)) {
    const { needs_review, not_encoded } = mergeOverlay(FEATS[name], overlayFor(refOf(FEATS[name])));
    assert.deepEqual([needs_review, (not_encoded ?? []).length], [undefined, name === 'old_ranger_dedication' ? 1 : 0], name);
  }
  const r = ranger('flurry', { level: 4, gear: 'shortbow', more: [feat(30, 'old_monster_hunter'), feat(31, 'old_far_shot'), feat(32, 'old_twin_parry')] });
  assert.equal(gain(r, `${r.strike('ranged')}.attack`, 'for your next attack roll against your hunted prey, after Monster Hunter'), 1);
  assert.deepEqual([r.n('weapons.far_shot'), gain(r, 'ac', 'with Twin Parry'), gain(r, 'ac', 'with Twin Parry, a weapon with parry')], [1, 1, 2]);
  assert.ok(plain(FEATS.old_wild_empathy.feat.text).includes(given('old_wild_empathy')[0]['Wild Empathy']));
  assert.match(given('old_favored_enemy', [choice(31, `${id(30)}/enemy`, { value: 'dragons' })])[0]['Favored Enemy (Dragons)'], /can see a dragon/);
});

test('the older Monster Warden is +1 to AC and to the next save, each its own switch', () => {
  const r = ranger('flurry', { level: 4, more: [feat(30, 'old_monster_warden')] });
  const [ac, save] = ["against your hunted prey's next attack, after Monster Hunter", 'for your next save against your hunted prey, after Monster Hunter'];
  assert.deepEqual([gain(r, 'ac', ac), gain(r, 'saves.will', ac), gain(r, 'ac', save), gain(r, 'saves.will', save)], [1, 0, 0, 1]);
});

test("the older Hunter's Aim ignores no cover, and the older Favored Terrain names Wild Stride", () => {
  const [aim, , r] = given('old_hunters_aim');
  assert.equal(aim["Hunter's Aim"], "On Hunter's Aim's ranged weapon Strike against your hunted prey, you ignore its concealed condition.");
  assert.equal(r.marks.filter((m) => m.code !== 'given').length, 0);
  const plains = (level) => given('old_favored_terrain', [choice(31, `${id(30)}/terrain`, { value: 'plains' })], level);
  assert.match(plains(4)[0]['Favored Terrain (Plains)'], /If you have Wild Stride, while there you gain a \+10-foot status bonus/);
  assert.deepEqual([10, 11].map((level) => gain(plains(level)[2], 'speed', 'in your favored terrain')), [0, 10]);
});

test('the older Crossbow Ace: +2 damage with a crossbow, of either edition, and a bigger die with a simple one', () => {
  const ace = 'with Crossbow Ace, after you Hunt Prey or reload this crossbow';
  const at = (gear) => { const r = ranger('flurry', { level: 1, gear, more: [feat(30, 'old_crossbow_ace')] }); const d = `${r.strike('ranged')}.damage.0`; return [gain(r, `${d}.flat`, ace), gain(r, `${d}.die`, ace)]; };
  assert.deepEqual(['crossbow', 'heavy_crossbow', 'old_hand_crossbow', 'arbalest', 'shortbow'].map(at), [[2, 2], [2, 2], [2, 2], [2, 0], [0, 0]]);
});

test('Ranger Dedication: Hunt Prey and Survival, or another skill when the class already trained it', () => {
  const as = (cls, name, more = []) => build(ROOT, [choice(1, 'root/level', { number: 2 }), choice(4, 'root/class', refOf(cls)), feat(30, name, 2), ...more], recordFor, { registry: REGISTRY, lists: LISTS });
  for (const name of ['ranger_dedication', 'old_ranger_dedication']) {
    const r = as(FIGHTER, name);
    assert.deepEqual([r.graph.resolve('rank.skills.survival'), r.graph.view(on('to Seek your hunted prey')).resolve('perception') - r.graph.resolve('perception'), r.open.includes(`${id(30)}/skill`)], [1, 2, false], name);
    assert.ok(r.not_encoded.some((x) => x.app === id(30) && /ranger class DC/.test(x.text ?? JSON.stringify(x))), name);
    const picked = as(FIGHTER, name, [choice(32, `${id(4)}/skills`, { value: 'survival' })]);
    assert.deepEqual([picked.open.includes(`${id(30)}/skill`), picked.marks.filter((m) => m.code === 'nothing_new').length], [true, 0], `${name}: Survival a free pick`);
    const trained = as(CLASS, name, [choice(31, `${id(30)}/skill`, { value: 'stealth' })]);
    assert.deepEqual([trained.graph.resolve('rank.skills.stealth'), trained.marks.filter((m) => m.slot === `${id(30)}/skill`)], [1, []], name);
  }
});

// Levels 6 to 10 (fc82.99), each in its own level's slot.
const later = (name, { level = 10, more = [], ...o } = {}) => ranger('flurry', { level, ...o, more: [choice(40, `${id(4)}/ranger-feat-${LATER[name].feat.level}`, refOf(LATER[name])), ...more] });
const with_ = (r, situation, ...nodes) => nodes.map((n) => r.n(n, [{ situation }]) - r.n(n));

test('levels 6 to 10: each is read and in its slot with no mark, and what it says is print\'s', () => {
  const plain = (x) => x.replace(/[*\u2019]/g, (c) => (c === '*' ? '' : "'")).replace(/\s+/g, ' ');
  for (const [k, f] of Object.entries(LATER)) {
    const r = later(k);
    const slot = `${id(4)}/ranger-feat-${f.feat.level}`;
    assert.deepEqual([r.marks.filter((m) => m.slot === slot), r.not_encoded.flatMap((x) => x.rules).filter((l) => l.startsWith(f.name)).length], [[], k === 'terrain_master' ? 1 : 0], k);
    for (const s of (autos(r)[f.name] ?? '').split(/(?<=\.) /).filter(Boolean)) assert.ok(plain(f.feat.text).includes(plain(s)), `${k}: ${s}`);
    assert.equal(autos(r)[f.name] === undefined, ['masterful_warden', 'peerless_warden', 'deadly_aim'].includes(k), k);
  }
});

test('Masterful and Peerless Warden: a spell of the tier, others ask', () => {
  const take = (which, spell) => later(which, { more: [choice(41, `${id(40)}/spell`, refOf(SPELLS[`player_core/${spell}`]))] });
  const asks = (r) => r.marks.filter((m) => m.slot === `${id(40)}/spell`).map((m) => m.reason);
  const [third, fifth] = [take('masterful_warden', 'ephemeral_tracking'), take('peerless_warden', 'hunters_vision')];
  assert.deepEqual([names(third), asks(third), block(third).focus_points], [[['ephemeral tracking', 1870]], [], 1]);
  assert.deepEqual([names(fifth), asks(fifth), block(fifth).focus_points], [[["hunter's vision", 1872]], [], 1]);
  assert.deepEqual([asks(take('masterful_warden', 'hunters_vision')), asks(take('peerless_warden', 'ephemeral_tracking'))], [['not one of the master warden spells, ask your GM'], ['not one of the peerless warden spells, ask your GM']]);
});

test('Deadly Aim: -2 to a ranged attack, +4 to its damage, +6 at 11th and +8 at 15th, nothing in melee', () => {
  const aim = (level, gear, kind) => { const r = later('deadly_aim', { level, gear }); const s = r.strike(kind); return with_(r, 'with Deadly Aim, against your hunted prey', `${s}.attack`, `${s}.damage.0.flat`); };
  assert.deepEqual([8, 10, 11, 14, 15, 20].map((l) => aim(l, 'shortbow', 'ranged')), [[-2, 4], [-2, 4], [-2, 6], [-2, 6], [-2, 8], [-2, 8]]);
  assert.deepEqual(aim(15, 'longsword', 'melee'), [0, 0]);
});

test('Hazard Finder: +1 to each, on its own switch', () => {
  const r = later('hazard_finder');
  const nodes = ['perception', 'ac', 'saves.fortitude', 'saves.reflex', 'saves.will'];
  assert.deepEqual(['to find traps and hazards', 'against the attacks of traps and hazards', 'against the effects of traps and hazards'].map((s) => with_(r, s, ...nodes)), [[1, 0, 0, 0, 0], [0, 1, 0, 0, 0], [0, 0, 1, 1, 1]]);
});
