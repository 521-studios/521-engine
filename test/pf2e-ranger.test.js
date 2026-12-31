// The Ranger and its hunter's edges (Player Core pp. 152-156, War of Immortals p. 64, fc82.64), built on the real root from
// copies of the published records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord, printedRules } from '../pf2e/records.js';
import { characterDocument, play } from '../pf2e/character.js';
import { COMMON_LANGUAGES, RECALL_PREY, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { HUNTED_PREY } from '../pf2e/strikes.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const CLASS = read('classes/player_core/ranger');
const EDGES = { ...Object.fromEntries(['flurry', 'precision', 'outwit'].flatMap((n) => [[n, read(`subclasses/player_core/${n}`)], [`${n}_legacy`, read(`subclasses/core_rulebook/${n}`)]])), vindication: read('subclasses/war_of_immortals/vindication') };
const DEDICATION = read('feats/war_of_immortals/vindicator_dedication');
const GEAR = Object.fromEntries(['longsword', 'dagger', 'shortbow', 'sawtooth_saber'].map((n) => [n, read(`weapons/player_core/${n}`)]));
const ARMOR = Object.fromEntries(['scale_mail', 'full_plate'].map((n) => [n, read(`armor/player_core/${n}`)]));
const HUMAN = read('ancestries/player_core/human');
const published = new Map([read('weapons/player_core/fist'), CLASS, DEDICATION, HUMAN, ...[EDGES, GEAR, ARMOR].flatMap(Object.values)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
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

test('Vindication: an ask until Vindicator Dedication, never a rule break; divine warden spells, and its spell attack bonus', () => {
  const kinds = (r) => r.marks.filter((m) => m.slot === EDGE || m.app === id(5)).map((m) => [m.code, m.kind, m.reason]);
  const r = ranger('vindication');
  assert.deepEqual(kinds(r), [['off_list', 'ask', 'for Vindicators, ask your GM']]);
  assert.deepEqual(kinds(ranger('vindication', { level: 2, more: [{ kind: 'give', id: id(30), v: 1, params: { record: refOf(DEDICATION), level: 2 } }] })), []);
  const { json } = r.doc();
  const { learned: _, ...caster } = json.character.spellcasting[0];
  // Wis +1, trained at 1st.
  assert.deepEqual(caster, { class: 'Ranger', tradition: 'divine', rank: 1, attribute: 'wis', attack: 4, dc: 14 });
  const { spells } = json.stat_block.offense.offensive_actions.find((a) => a.name === 'Ranger Warden Spells');
  assert.deepEqual([spells.spell_tradition, spells.focus_points, spells.spell_list[0].spells.map((s) => [s.name, s.links[0].aonid])], ['Divine', 1, [["vindicator's mark", 2148]]]);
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
