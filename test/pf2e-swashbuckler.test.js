// The Swashbuckler: its features, panache and finishers, styles, and feats of levels 1 to 10 (Player Core 2 pp. 158-167, fc82.98.8, fc82.99), on the real root from
// copies of the published records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { characterDocument, play } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { BRAVADO, EXPLORING, FINISHER, PANACHE } from '../pf2e/swashbuckler.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const all = (dir, names) => Object.fromEntries(names.split(' ').map((n) => [n, read(`${dir}/${n}`)]));
const CLASS = read('classes/player_core_2/swashbuckler');
const STYLES = { ...all('subclasses/player_core_2', 'battledancer braggart fencer gymnast rascal wit'), old: read('subclasses/advanced_players_guide/wit') };
const FEATS = all('feats/player_core_2', 'disarming_flair elegant_buckler extravagant_parry flashy_dodge flying_blade focused_fascination goading_feint one_for_all plummeting_roll youre_next after_you antagonize brandishing_draw charmed_life enjoy_the_show finishing_follow-through retreating_finisher tumble_behind_swashbuckler unbalancing_finisher dastardly_dash even_the_odds flamboyant_athlete guardians_deflection impaling_finisher leading_dance swaggering_initiative twirling_throw');
const LATER = all('feats/player_core_2', 'agile_maneuvers combination_finisher precise_finisher dual_finisher flashy_roll vivacious_bravado buckler_dance derring-do reflexive_riposte');
const SKILL_FEATS = { ...all('feats/player_core', 'fascinating_performance cat_fall kip_up quick_jump'), ...all('feats/player_core_2', 'dirty_trick bon_mot') };
const ATHLETE = read('feats/player_core_2/raging_athlete');
const ITEMS = { ...all('weapons/player_core', 'fist dagger longsword dart shortbow rapier'), buckler: read('shields/player_core/buckler') };
const published = new Map([CLASS, ATHLETE, ...[STYLES, FEATS, LATER, SKILL_FEATS, ITEMS].flatMap(Object.values)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref), { variant: ref.variant }) : ownRecord(ref));
const id = (n) => `01JG4ZK000000000000000${String(n).padStart(4, '0')}`;
const at = (feature) => `${id(2)}/${feature}`;

// Homemade is step 4 (effects), then the equipped items from step 5.
function swash({ level = 1, style = 'fencer', more = [], feats = [], equip = [], effects = [{ target: 'speed', value: 25 }] } = {}) {
  const pick = ([slot, p]) => ({ kind: 'choice', params: { slot, pick: p } });
  const steps = [...[['root/level', { number: level }], ['root/class', refOf(CLASS)], [at('swashbucklers-style/style'), refOf(STYLES[style])]].map(pick), { kind: 'give', params: { record: { json: { name: 'Homemade', effects } } } },
    ...equip.map((w) => ({ kind: 'equip', params: { item: refOf(w) } })), ...feats.map((f) => ({ kind: 'give', params: { record: refOf(f) } })), ...more.map(pick)];
  const r = withPrerequisites(build(ROOT, steps.map((s, i) => ({ id: id(i + 1), v: 1, ...s })), recordFor, { registry: REGISTRY, lists: LISTS }));
  return Object.assign(r, { n: (x, ...on) => r.graph.view(on.map((situation) => ({ situation }))).resolve(x), doc: () => characterDocument(r, { name: 'X' }) });
}
const wrong = (r) => r.marks.filter((m) => !['empty', 'unfilled', 'missing', 'homemade', 'given'].includes(m.code)).map((m) => `${m.code}: ${m.reason ?? m.text ?? ''}`);
const unread = (r) => r.not_encoded.flatMap((x) => x.rules);
const texts = (r) => Object.fromEntries((r.doc().json.stat_block.defense.automatic_abilities ?? []).map((a) => [a.name, a.text]));
const on = (...situations) => ({ on: situations.map((situation) => ({ situation })) });
const moves = (r, o) => Object.fromEntries(play(r, o).drawn.stat_block.offense.speed.movement.map((m) => [m.movement_type, m.value]));
// The damage a Strike's card shows, every part of it.
const damage = (r, o = {}) => play(r, o).drawn.stat_block.offense.offensive_actions.filter((a) => a.attack?.damage).map((a) => a.attack.damage.map((d) => `${d.formula} ${d.damage_type}`).join(' + '));

test('the class: every named feature at its printed level, its ranks, and nothing left unread', () => {
  const own = overlayFor({ entry_id: CLASS['entry-id'] });
  const SHARED = ['ancestry and background', 'attribute boosts', 'initial proficiencies', 'skill feats', 'swashbuckler feats', 'general feats', 'skill increases', 'ancestry feat'];
  const plain = (s) => s.toLowerCase().replaceAll('’', "'");
  assert.deepEqual(own.grants.map((g) => plain(`${ownRecord(g.ref).name} ${g.level}`)).sort(), CLASS.class.features.filter((f) => !SHARED.includes(plain(f.name))).map((f) => plain(`${f.name} ${f.level}`)).sort());
  const ranks = (level) => { const r = swash({ level }); return ['perception', 'saves.fortitude', 'saves.reflex', 'saves.will', 'weapons.simple', 'weapons.martial', 'weapons.unarmed', 'armor.light', 'armor.unarmored', 'class_dc'].map((n) => r.n(`rank.${n}`)).join(''); };
  assert.deepEqual([1, 3, 5, 7, 9, 11, 13, 17, 19].map(ranks), ['2122111111', '2222111111', '2222222111', '2232222111', '2232222112', '3232222112', '3242333222', '3243333222', '3243333333']);
  for (const style of ['battledancer', 'braggart', 'fencer', 'gymnast', 'rascal', 'wit']) for (const level of [1, 20]) { const r = swash({ level, style }); assert.deepEqual([wrong(r), unread(r)], [[], []], `${style} ${level}`); }
});

test('precise strike: flat damage always, dice with a finisher, on agile or finesse melee only', () => {
  const r = (level, ...equip) => swash({ level, equip });
  const last = (x, o) => damage(x, o).filter((d) => /precision/.test(d)).map((d) => d.split(' + ').at(-1).replace(' precision', ''))[0];
  assert.deepEqual([1, 5, 9, 13, 17].map((l) => [last(r(l)), last(r(l), on(FINISHER))]), [['2', '2d6'], ['3', '3d6'], ['4', '4d6'], ['5', '5d6'], ['6', '6d6']]);
  const x = r(1, ITEMS.dagger, ITEMS.longsword, ITEMS.shortbow);
  assert.deepEqual([damage(x), damage(x, on(FINISHER))].map((l) => l.filter((d) => /precision/.test(d)).map((d) => d.split(' + ').at(-1))), [['2 precision', '2 precision'], ['2d6 precision', '2d6 precision']], 'the dagger in melee and the fist');
  const thrown = (feats) => damage(swash({ equip: [ITEMS.dagger, ITEMS.dart], feats })).filter((d) => /precision/.test(d)).length;
  assert.deepEqual([thrown([]), thrown([FEATS.flying_blade])], [2, 4], 'Flying Blade: the thrown dagger and the dart');
});

test('panache: Speeds, with half to the land Speed without it; bravado checks', () => {
  const r = (level) => swash({ level, effects: [{ target: 'speed', value: 25 }, { target: 'speed.fly', value: 20, bonus_type: 'speed' }] });
  assert.deepEqual([1, 3, 7, 11, 15, 19].map((l) => [moves(r(l)), moves(r(l), on(PANACHE))].flatMap((m) => [m.walk, m.fly])), [[25, 20, 30, 25], [30, 20, 35, 30], [30, 20, 40, 35], [35, 20, 45, 40], [35, 20, 50, 45], [40, 20, 55, 50]]);
  const bonus = (level, s) => { const x = swash({ level }); return x.n('skills.acrobatics', s) - x.n('skills.acrobatics'); };
  assert.deepEqual([bonus(1, BRAVADO), bonus(9, BRAVADO), bonus(11, BRAVADO), bonus(11, EXPLORING)], [1, 2, 2, 2]);
  assert.ok(!play(swash({ level: 9 })).switches.situations.some((s) => s.situation === EXPLORING));
});

test('each style: its skill, its feat and what it adds to a finisher', () => {
  const SKILL = { battledancer: 'performance', braggart: 'intimidation', fencer: 'deception', gymnast: 'athletics', rascal: 'thievery', wit: 'diplomacy' };
  const FEAT = { battledancer: 'Fascinating Performance', rascal: 'Dirty Trick', wit: 'Bon Mot', old: 'Bon Mot' };
  for (const [style, skill] of Object.entries({ ...SKILL, old: 'diplomacy' })) {
    const r = swash({ level: 9, style });
    assert.equal(r.n(`rank.skills.${skill}`), 1, style);
    assert.deepEqual(r.held['swashbuckler.skills'].map((e) => e.id).sort(), ['acrobatics', skill].sort());
    assert.deepEqual(r.applications.filter((a) => a.how === 'granted' && a.record.type === 'feat').map((a) => a.record.name), FEAT[style] ? [FEAT[style]] : [], style);
    assert.match(texts(r)[`Exemplary Finisher (${STYLES[style].name})`], /finisher hits a foe/);
    assert.ok(!Object.keys(texts(swash({ level: 8, style }))).some((n) => n.startsWith('Exemplary')));
  }
  assert.deepEqual(unread(swash({ style: 'old' })), ["Wit: it's from before the remaster"]);
  const gymnast = swash({ level: 9, style: 'gymnast', equip: [ITEMS.dagger], effects: [{ target: `strikes.${id(5)}.melee.damage.0.count`, value: 1 }] });
  const hit = `strikes.${id(5)}.melee.damage.0.flat`;
  assert.equal(gymnast.n(hit, `${FINISHER}, against a grabbed, restrained, or prone foe`) - gymnast.n(hit), 4, 'two dice');
});

test('Stylish Tricks: an increase and a feat for Acrobatics or the style\'s skill', () => {
  const increase = (skill, level = 3) => swash({ level, more: [[at('stylish-tricks/increase-3'), { value: skill }]] });
  assert.deepEqual([wrong(increase('deception')), increase('deception').n('rank.skills.deception'), increase('acrobatics').n('rank.skills.acrobatics')], [[], 2, 2]);
  assert.match(wrong(increase('stealth')).join(), /swashbuckler\.skills/);
  const feat = (f) => wrong(swash({ level: 3, more: [[at('stylish-tricks/feat-3'), refOf(f)]] }));
  assert.deepEqual(feat(SKILL_FEATS.cat_fall), []);
  assert.match(feat(SKILL_FEATS.quick_jump).join(), /off_list: This feat must be for Acrobatics/);
});

test('Weapon Expertise: critical specialization with every weapon at expert, not unarmed attacks', () => {
  const r = (level) => swash({ level, equip: [ITEMS.dagger, ITEMS.longsword] });
  const crit = (x) => [`strikes.${id(5)}.melee`, `strikes.${id(6)}.melee`, 'strikes.root/fist.melee'].map((s) => x.n(`${s}.critical_specialization`));
  assert.deepEqual([crit(r(4)), crit(r(5))], [[0, 0, 0], [1, 1, 0]]);
});

test('Flamboyant Athlete: half the land Speed with its bonus, which does not count again (bd_521Studios-7kjay)', () => {
  const r = (level, more = []) => swash({ level, feats: [FEATS.flamboyant_athlete], effects: [{ target: 'speed', value: 25 }, ...more] });
  const own = (value, rest = {}) => [{ target: 'speed.climb', value, bonus_type: 'speed', ...rest }];
  assert.deepEqual([moves(r(4)), moves(r(4), on(PANACHE)), moves(r(19), on(PANACHE))], [{ walk: 30 }, { walk: 35, climb: 17, swim: 17 }, { walk: 55, climb: 27, swim: 27 }]);
  // A climb Speed of one's own with its bonus, 25, beats the copy; picking the bases first wouldn't.
  assert.deepEqual(moves(r(4, own(15)), on(PANACHE)), { walk: 35, climb: 25, swim: 17 });
  // A better status bonus to the land Speed: panache's is stacked away there, and still isn't added here.
  assert.deepEqual(moves(r(4, [{ target: 'speed', value: 20, bonus_type: 'status' }]), on(PANACHE)), { walk: 45, climb: 22, swim: 22 });
  const view = r(4).graph.view([{ situation: PANACHE }]);
  assert.deepEqual(view.explain('speed.climb').modifiers.filter((m) => !m.kept).map((m) => m.reason), ['already in speed', 'already in speed'], 'Stylish Combatant\'s and Vivacious Speed\'s');
});

test('encumbered with panache draws only the land Speed (521-Architect)', () => {
  const at = (level, n) => moves(swash({ level, effects: [{ target: 'speed', value: 25 }, ...(n ? [{ target: 'speed.fly', value: n, bonus_type: 'speed' }] : [])] }), { ...on(PANACHE), conditions: [{ name: 'encumbered' }] });
  assert.deepEqual([at(1), at(4), at(4, 5)], [{ walk: 20 }, { walk: 25 }, { walk: 25, fly: 5 }]);
});

test('Raging Athlete encumbered: the penalty once (bd_521Studios-7kjay)', () => {
  const r = swash({ feats: [ATHLETE] });
  const RAGING = play(r).switches.situations.map((s) => s.situation).find((s) => /rag/i.test(s));
  assert.deepEqual(moves(r, { ...on(RAGING), conditions: [{ name: 'encumbered' }] }), { walk: 15, climb: 15, swim: 15 });
});

test('the feats: what each changes', () => {
  const gain = (f, x, s) => { const r = swash({ level: 4, feats: [FEATS[f]] }); return r.n(x, s) - r.n(x); };
  assert.deepEqual([gain('extravagant_parry', 'ac', 'with Extravagant Parry'), gain('extravagant_parry', 'ac', 'with Extravagant Parry, a free hand or a weapon with parry'), gain('flashy_dodge', 'ac', 'with Flashy Dodge'), gain('charmed_life', 'saves.will', 'with Charmed Life'), gain('swaggering_initiative', 'perception', 'for initiative')], [1, 2, 2, 2, 2]);
  const raised = (feats) => { const ac = swash({ equip: [ITEMS.buckler], feats }).doc().json.stat_block.defense.ac; return Number.parseInt(ac.modifiers.at(-1).name, 10) - ac.value; };
  assert.deepEqual([raised([]), raised([FEATS.elegant_buckler])], [1, 2]);
  assert.ok(swash({ feats: [FEATS.plummeting_roll] }).applications.some((a) => a.record.name === 'Cat Fall'));
  for (const [n, f] of Object.entries(FEATS)) assert.deepEqual(unread(swash({ level: 4, feats: [f] })).filter((l) => !/for initiative, such as Stealth/.test(l)), [], n);
  // "precise strike" and "Flying Blade" are prerequisites it reads.
  const picked = (slot, f) => swash({ level: 4, more: [[at(slot), refOf(f)]] });
  const blade = picked('swashbuckler-feat-1', FEATS.flying_blade);
  assert.deepEqual([wrong(blade), blade.prerequisites ?? []], [[], []]);
  assert.match(wrong(picked('swashbuckler-feat-4', FEATS.twirling_throw)).join(), /prerequisite/);
  const reactions = swash({ level: 3 }).doc().json.stat_block.defense.reactive_abilities.map((a) => a.name);
  assert.ok(reactions.includes('Opportune Riposte'));
  assert.ok(swash({ feats: [FEATS.plummeting_roll] }).doc().json.stat_block.defense.reactive_abilities.some((a) => a.name === 'Plummeting Roll'));
});

// Levels 6 to 10 (fc82.99), each in its own level's slot.
const later = (name, o = {}) => swash({ level: 10, ...o, more: [[at(`swashbuckler-feat-${LATER[name].feat.level}`), refOf(LATER[name])]] });

test('levels 6 to 10: each is read and in its slot with no mark, and what it says is print\'s', () => {
  const plain = (x) => x.replace(/[*\u2019]/g, (c) => (c === '*' ? '' : "'")).replace(/\s+/g, ' ');
  for (const [k, f] of Object.entries(LATER)) {
    const r = later(k);
    assert.deepEqual([wrong(r).filter((m) => !m.startsWith('prerequisite')), unread(r).length], [[], k === 'vivacious_bravado' ? 1 : 0], k);
    const said = texts(r)[f.name];
    assert.equal(said !== undefined, ['agile_maneuvers', 'precise_finisher', 'buckler_dance', 'derring-do', 'reflexive_riposte'].includes(k), k);
    for (const s of (said ?? '').split(/(?<=\.) /).map((x) => x.replace(/^While you're in this stance, y/, 'Y')).filter(Boolean)) assert.ok(plain(f.feat.text).includes(plain(s)), `${k}: ${s}`);
  }
});

test('Combination Finisher: -4 and -8 on a finisher, -3 and -6 if agile; Dual Finisher: -2 if not agile', () => {
  const equip = [ITEMS.dagger, ITEMS.longsword];
  const maps = (r, strike, ...s) => ['map2', 'map3'].map((m) => r.n(`${strike}.${m}`, ...s) - r.n(`${strike}.attack`, ...s));
  const r = later('combination_finisher', { equip, feats: [FEATS.flying_blade] });
  const [dagger, sword] = ['dagger', 'longsword'].map((w) => r.graph.names().find((n) => n.endsWith('.melee.attack') && r.graph.explain(n).data.weapon === w).replace(/\.attack$/, ''));
  assert.deepEqual([maps(r, dagger), maps(r, dagger, FINISHER), maps(r, dagger.replace('melee', 'thrown'), FINISHER)], [[-4, -8], [-3, -6], [-3, -6]]);
  assert.deepEqual(maps(r, sword, FINISHER), [-5, -10], 'not one a finisher can use');
  // A finesse weapon that isn't agile.
  const made = swash({ level: 10, equip: [ITEMS.rapier], feats: [LATER.combination_finisher] });
  const rapier = made.graph.names().find((n) => n.endsWith('.melee.attack') && made.graph.explain(n).data.weapon === 'rapier').replace(/\.attack$/, '');
  assert.deepEqual([maps(made, rapier), maps(made, rapier, FINISHER)], [[-5, -10], [-4, -8]]);
  const d = later('dual_finisher', { equip });
  assert.deepEqual([dagger, sword].map((n) => d.n(`${n}.attack`, 'for the second Strike of Dual Finisher') - d.n(`${n}.attack`)), [0, -2]);
  const roll = later('flashy_roll');
  assert.deepEqual(['saves.reflex', 'ac'].map((n) => roll.n(n, 'with Flashy Dodge, against the triggering effect') - roll.n(n)), [2, 0]);
});
