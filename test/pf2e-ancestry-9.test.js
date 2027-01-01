// Ancestry feats of level 9 (Player Core pp. 45-81, Player Core 2 pp. 11-49; fc82.99), from copies of the published records, on the level 1 example
// Fighter raised to 9th: Str +4, Con +2, trained in Intimidation and Athletics, in heavy armor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { characterDocument, play } from '../pf2e/character.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { NO_RULES, OVERLAYS } from '../pf2e/records/index.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { RECORDS } from './fixtures/character/pf2e-records.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const F1 = JSON.parse(readFileSync(new URL('../schemas/examples/pf2e-fighter-1.json', import.meta.url), 'utf8'));
const PC = `accursed_claws bark_and_tendril cautious_curiosity cave_climber celestial_magic cooperative_soul divine_countermeasures divine_wings expert_longevity fiendish_magic first_world_adept hardy_traveler
  incredible_improvisation irrepressible lucky_keepsake mountains_stoutness multitalented occult_resistance otherworldly_acumen pervasive_superstition solar_rejuvenation stonewalker thorned_seedpod tree_climber undying_ferocity unhampered_passage
  vivacious_conduit battle_cry toughness stonemasons_eye first_world_magic ancestral_longevity prescient_consumable prescient_planner fighter_dedication`.split(/\s+/);
const PC2 = `aggravating_scratch between_the_scales big_mouth bloodletting_fangs breath_like_honey duskwalker_magic evade_doom evolved_spellhorn fell_rider formidable_breath grandmothers_wisdom hone_claws laughing_kholo moisture_bath
  night_magic quietus_strikes soaring_form squad_tactics terrain_advantage tongue_tether true_dragons_flight uncanny_cheeks wind_gods_fan breath_of_the_dragon`.split(/\s+/);
const GUTSY = '23ee24be-b683-4c07-bdfb-d8088f867ac3';
const WELLSPRING = OVERLAYS.find((o) => o.choices?.some((c) => c.id === 'tradition' && String(c.options) === 'arcane,divine,occult')).entry_id;
const SPELLS = [...['blur', 'invisibility', 'acid_grip'].map((n) => `spells/player_core/${n}`), 'spells/player_core/detect_magic', 'spells/player_core/fear'];
const tryRead = (p) => { try { return read(p); } catch { return undefined; } };
const FEATS = Object.fromEntries([...PC.map((n) => [n, `feats/player_core/${n}`]), ...PC2.map((n) => [n, `feats/player_core_2/${n}`])].map(([n, p]) => [n, tryRead(p)]));
const SPELL = Object.fromEntries(SPELLS.map((p) => [p.split('/').pop(), tryRead(p)]));
const known = new Map(RECORDS.map((r) => [r.source?.game_id ?? r.id, r]));
const published = new Map([...Object.values(FEATS), ...Object.values(SPELL)].filter(Boolean).map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const id = (n) => `01JG4ZN00000000000000000${String(n).padStart(2, '0')}`;
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'] });
const stand = (entry_id) => mergeOverlay({ name: 'F', type: 'feat', 'entry-id': entry_id, feat: { level: 1, text: '', traits: [] } }, overlayFor({ entry_id }));
const recordFor = (ref) => (published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : known.get(ref.game_id) ?? known.get(ref.id) ?? (ref.entry_id ? stand(ref.entry_id) : ownRecord(ref)));
// gives: feats by name, or an entry id; picks: [which give, slot, value or published record]; raise: { node: rank }.
const on = (gives, { level = 9, picks = [], raise = {} } = {}) => {
  const steps = [...F1.steps.map((s) => (s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: level } } } : s)),
    ...[gives].flat().map((g, i) => ({ kind: 'give', id: id(1 + i), v: 1, params: { record: FEATS[g] ? refOf(FEATS[g]) : { entry_id: g }, level: 1 } })),
    ...picks.map(([at, slot, pick], i) => ({ kind: 'choice', id: id(20 + i), v: 1, params: { slot: `${id(1 + at)}/${slot}`, pick: typeof pick === 'string' ? { value: pick } : refOf(pick) } })),
    ...(Object.keys(raise).length ? [{ kind: 'give', id: id(50), v: 1, params: { record: { json: { name: 'Mine', effects: Object.entries(raise).map(([target, value]) => ({ target, op: 'rank', value })) } } } }] : [])];
  const r = build(known.get('pf2e:rules:character'), steps, recordFor, { registry: REGISTRY, lists: LISTS });
  return Object.assign(r, { n: (x) => r.graph.resolve(x), when: (s, x) => r.graph.view([s]).resolve(x) - r.graph.resolve(x), doc: characterDocument(r, { name: 'X' }),
    wrong: r.marks.filter((m) => m.code !== 'given' && m.kind !== 'info').map((m) => m.code) });
};
const text = (r, name) => r.doc.json.stat_block.defense.automatic_abilities?.filter((a) => a.name === name).map((a) => a.text);
const innate = (r) => r.doc.json.stat_block.offense.offensive_actions.filter((a) => a.spells?.spell_type === 'Innate Spells')
  .map(({ spells: s }) => [s.spell_tradition, s.spell_list.flatMap((l) => l.spells.map((e) => [e.name.toLowerCase(), l.level, e.count ?? 1]))]);
const SAVES = ['fortitude', 'reflex', 'will'];
const against = (r, label) => SAVES.map((s) => r.when({ against: label }, `saves.${s}`));
const situation = (label) => ({ situation: label });

test('every one is published, builds with no fault at 9th and 20th level, and each is reviewed once', () => {
  assert.deepEqual(Object.entries({ ...FEATS, ...SPELL }).filter(([, p]) => !p).map(([n]) => n), []);
  const reviewed = [...OVERLAYS, ...NO_RULES].map((o) => o.entry_id);
  for (const p of Object.values(FEATS).filter((x) => x.name !== 'Fighter Dedication')) assert.equal(reviewed.filter((x) => x === p['entry-id']).length, 1, p.name);
  for (const n of Object.keys(FEATS)) for (const level of [9, 20]) assert.deepEqual(on(n, { level }).marks.filter((m) => m.kind === 'fault'), [], n);
});

test('innate spells once a day: each feat\'s spells, tradition and rank', () => {
  for (const [feat, want] of [['bark_and_tendril', ['primal', [['entangling flora', 2, 1], ['oaken resilience', 2, 1]]]], ['stonewalker', ['divine', [['one with stone', 3, 1]]]], ['unhampered_passage', ['primal', [['unfettered movement', 4, 1]]]],
    ['breath_like_honey', ['occult', [['enthrall', 3, 1]]]], ['grandmothers_wisdom', ['occult', [['augury', 2, 2]]]], ['duskwalker_magic', ['divine', [['augury', 2, 1], ['peaceful rest', 2, 1]]]], ['night_magic', ['divine', [['animal form', 2, 1], ['mist', 2, 1]]]]]) {
    assert.deepEqual(innate(on(feat)).map(([t, l]) => [t.toLowerCase(), l]), [want], feat);
  }
});

test('a gnome feat\'s spells: primal, or a Wellspring Gnome\'s tradition, also next to First World Magic', () => {
  const names = (r) => innate(r).map(([t, l]) => [t.toLowerCase(), l.map((x) => x[0]).sort()]);
  assert.deepEqual(names(on(['first_world_adept', 'first_world_magic'])), [['primal', ['invisibility', 'revealing light']]]);
  assert.deepEqual(names(on(['first_world_adept', 'cautious_curiosity', WELLSPRING], { picks: [[2, 'tradition', 'occult']] })), [['occult', ['disguise magic', 'invisibility', 'revealing light', 'silence']]]);
});

test('Celestial and Fiendish Magic: two different spells of the six', () => {
  const r = on('celestial_magic', { picks: [[0, 'spell', 'clear_mind'], [0, 'spell', 'share_life']] });
  assert.deepEqual([innate(r).map(([t, l]) => [t.toLowerCase(), l.map((x) => x[0]).sort()]), r.wrong], [[['divine', ['clear mind', 'share life']]], []]);
  assert.notDeepEqual(on('fiendish_magic', { picks: [[0, 'spell', 'shatter'], [0, 'spell', 'shatter']] }).wrong, []);
  assert.deepEqual(on('fiendish_magic', { picks: [[0, 'spell', 'share_life']] }).wrong, ['off_list']);
});

test('Otherworldly Acumen and Evolved Spellhorn: a common arcane spell of the printed rank', () => {
  const r = on('otherworldly_acumen', { picks: [[0, 'spell', SPELL.acid_grip]] });
  assert.deepEqual([innate(r).map(([t, l]) => [t.toLowerCase(), l]), r.wrong], [[['arcane', [['acid grip', 2, 1]]]], []]);
  for (const s of ['fear', 'detect_magic']) assert.ok(on('otherworldly_acumen', { picks: [[0, 'spell', SPELL[s]]] }).wrong.length, s);
  const both = on('evolved_spellhorn', { picks: [[0, 'spell-1', SPELL.fear], [0, 'spell-2', SPELL.invisibility]] });
  assert.deepEqual([innate(both)[0][1], both.wrong], [[['invisibility', 2, 1], ['fear', 1, 1]], []]);
});

test('saves: divine, occult, and spells and magical effects; emotion, and a Gutsy Halfling\'s critical failure', () => {
  for (const [feat, label] of [['divine_countermeasures', 'divine effects'], ['occult_resistance', 'occult effects'], ['lucky_keepsake', 'spells and magical effects'], ['pervasive_superstition', 'spells and magical effects']]) assert.deepEqual(against(on(feat), label), [1, 1, 1], feat);
  const lines = (r) => r.held['degrees.saves.will'].filter((e) => String(e.id).startsWith('irrepressible')).map((e) => [e.from, e.to]);
  assert.deepEqual([lines(on('irrepressible')), lines(on(['irrepressible', GUTSY]))], [[['success', 'critical_success']], [['success', 'critical_success'], ['critical_failure', 'failure']]]);
});

test('Speeds, Hit Points, skills and resistances', () => {
  const none = on([]);
  assert.deepEqual([['cave_climber', 'climb'], ['tree_climber', 'climb'], ['soaring_form', 'fly'], ['true_dragons_flight', 'fly']].map(([f, s]) => on(f).graph.explain(`speed.${s}`).modifiers.map((m) => m.value).find((v) => v > 0)), [10, 10, 20, 20]);
  const wings = on('divine_wings');
  assert.deepEqual([wings.n('speed.fly'), wings.graph.view([situation('with Divine Wings')]).resolve('speed.fly')], [0, wings.n('speed')]);
  assert.equal(on('hardy_traveler').when(situation('during overland travel'), 'speed'), 10);
  assert.equal(on('mountains_stoutness').n('hp_max') - none.n('hp_max'), 9);
  assert.equal(on(['mountains_stoutness', 'toughness']).n('hp_max') - none.n('hp_max'), 18);
  assert.equal(on('incredible_improvisation').when(situation("with Incredible Improvisation, a skill you're untrained in"), 'skills.arcana'), 4);
  assert.equal(on('breath_like_honey').when(situation('to Make an Impression if the target can smell your breath'), 'skills.diplomacy'), 2);
  const bath = on('moisture_bath');
  assert.deepEqual(['fire', 'cold', 'acid'].map((t) => bath.when(situation('for 1 minute after Moisture Bath'), `resistances.${t}`)), [4, 4, 0]);
});

test('Strikes: Hone Claws on a claw only; Quietus Strikes by what the target is', () => {
  const claw = on(['hone_claws', OVERLAYS.find((o) => o.grants?.some?.((g) => g.ref?.id === 'pf2e:feat-attack:hag_claws')).entry_id]);
  const shown = (r, label) => Object.fromEntries(play(r, { on: [label] }).drawn.stat_block.offense.offensive_actions.filter((a) => a.attack).map(({ attack: a }) => [a.weapon.toLowerCase(), a.damage.map((d) => `${d.formula} ${d.damage_type}`)]));
  const honed = shown(claw, situation('with Hone Claws, the next claws Strike that hits'));
  assert.deepEqual([honed.claw.some((d) => d.includes('bleed')), honed.fist.some((d) => d.includes('bleed'))], [true, false]);
  const q = on('quietus_strikes');
  assert.ok(shown(q, { against: 'undead' }).fist.includes('1 vitality') && shown(q, { against: 'living creatures' }).fist.includes('1 void'));
});

test('feats given and picked: Laughing Kholo, Uncanny Cheeks, Multitalented, Expert Longevity', () => {
  const names = (r) => r.applications.map((a) => a.record?.name ?? a.record?.json?.name);
  assert.ok(names(on('laughing_kholo')).includes('Battle Cry'));
  assert.ok(['Prescient Consumable', 'Prescient Planner'].every((n) => names(on('uncanny_cheeks')).includes(n)));
  assert.deepEqual(on('multitalented', { picks: [[0, 'dedication', FEATS.fighter_dedication]] }).wrong, []);
  const both = on(['ancestral_longevity', 'expert_longevity'], { picks: [[0, 'skill', 'arcana'], [1, 'skill', 'athletics']] });
  assert.deepEqual([both.n('rank.skills.arcana'), both.n('rank.skills.athletics'), both.wrong], [1, 2, []]);
  // "a skill in which you are already trained": its own expert rank doesn't count, and Ancestral Longevity's trained one does.
  assert.deepEqual([on('expert_longevity', { picks: [[0, 'skill', 'arcana']] }).wrong, on(['ancestral_longevity', 'expert_longevity'], { picks: [[0, 'skill', 'arcana'], [1, 'skill', 'arcana']] }).wrong], [['off_list'], []]);
});

test('words: Stonewalker with Stonemason\'s Eye, and every feat with only its words', () => {
  assert.deepEqual([text(on('stonewalker'), 'Stonewalker')?.length ?? 0, text(on(['stonewalker', 'stonemasons_eye']), 'Stonewalker').length], [0, 1]);
  for (const n of ['accursed_claws', 'cooperative_soul', 'solar_rejuvenation', 'thorned_seedpod', 'vivacious_conduit', 'aggravating_scratch', 'between_the_scales', 'big_mouth', 'bloodletting_fangs', 'evade_doom', 'formidable_breath', 'squad_tactics', 'terrain_advantage', 'tongue_tether', 'wind_gods_fan'])
    assert.equal(text(on(n), FEATS[n].name)?.length, 1, n);
});
