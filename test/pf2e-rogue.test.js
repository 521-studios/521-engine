// The Rogue and its Player Core rackets (Player Core pp. 164-169, fc82.41), built on the real root from copies of the
// published records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord, printedRules } from '../pf2e/records.js';
import { characterDocument, play } from '../pf2e/character.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { NOT_OFF_GUARD, OFF_GUARD } from '../pf2e/strikes.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const PC = (kind, names) => Object.fromEntries(names.split(' ').map((n) => [n, read(`${kind}/player_core/${n}`)]));
const [CLASSES, RACKETS] = [PC('classes', 'fighter rogue'), { ...PC('subclasses', 'mastermind ruffian scoundrel thief'), avenger: read('subclasses/war_of_immortals/avenger') }];
const GEAR = { ...PC('weapons', 'club dagger elven_curve_blade flail longspear longsword sawtooth_saber shortbow'), acid_flask: read('equipment/gm_core/acid_flask') };
const FEATS = PC('feats', 'analyze_weakness far_throw gang_up light_step sly_disarm bullseye improved_poison_weapon nimble_roll predictive_purchase_rogue sly_striker methodical_debilitations precise_debilitations tactical_debilitations vicious_debilitations sneak_adept nimble_dodge prescient_planner prescient_consumable');
const HUMAN = read('ancestries/player_core/human');
const GUARD = read('backgrounds/player_core/guard');
const published = new Map([read('weapons/player_core/fist'), HUMAN, GUARD, ...[CLASSES, RACKETS, GEAR, FEATS].flatMap(Object.values)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref), { variant: ref.variant })
  : ref.entry_id ? mergeOverlay({ name: ref.name, type: 'feat', 'entry-id': ref.entry_id, feat: { level: 1, text: '', traits: [] } }, overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH00000000000000000${String(n).padStart(2, '0')}`;
const choice = (n, slot, pick) => ({ kind: 'choice', id: id(n), v: 1, params: { slot, pick } });
const give = (n, effects) => ({ kind: 'give', id: id(n), v: 1, params: { record: { json: { name: 'Mine', effects } } } });
const CLASS = id(4);
const FEATURE = `${CLASS}/rogues-racket`;
const on = { against: OFF_GUARD };

// racket, its own choices, the four 1st-level boosts, one weapon, extra steps. Str +0 and Dex +2 unless said.
function rogue(racket, { level = 1, key = 'dex', boosts = ['dex'], gear, more = [], cls = 'rogue' } = {}) {
  const item = GEAR[gear];
  const r = build(ROOT, [choice(1, 'root/level', { number: level }), choice(2, 'root/ancestry', refOf(HUMAN)), choice(4, 'root/class', refOf(CLASSES[cls])),
    ...(racket ? [choice(5, `${FEATURE}/racket`, refOf(RACKETS[racket]))] : []), ...(key ? [choice(6, `${CLASS}/key-attribute`, { value: key })] : []),
    ...boosts.map((b, i) => choice(10 + i, 'root/boosts-1', { value: b })),
    ...(item ? [{ kind: 'equip', id: id(20), v: 1, params: { item: { ...refOf(item), ...(gear === 'acid_flask' ? { variant: 'Acid Flask (Lesser)' } : {}) } } }] : []), ...more], recordFor, { registry: REGISTRY, lists: LISTS });
  const strike = (kind = 'melee') => `strikes.${item ? id(20) : 'root/fist'}.${kind}`;
  return Object.assign(r, {
    n: (x) => r.graph.resolve(x), doc: () => characterDocument(r, { name: 'X' }), strike,
    // Sneak attack's dice on the Strike while the target is off-guard, and critical specialization then and otherwise.
    sneak: (kind) => /(\d+)d6 precision/.exec(r.graph.view([on]).explain(`${strike(kind)}.damage`).formula)?.[1] ?? '0',
    crit: (kind) => [r.graph.resolve(`${strike(kind)}.critical_specialization`), r.graph.view([on]).resolve(`${strike(kind)}.critical_specialization`)],
    flat: (kind) => r.graph.resolve(`${strike(kind)}.damage.0.flat`),
  });
}
const autos = (r) => (r.doc().json.stat_block.defense.automatic_abilities ?? []).map((a) => a.name);
const bad = (r) => r.marks.map((m) => [m.code, m.reason]);

test('every named feature up to 20th level is granted, the printed lines are all read, and its slots are print\'s', () => {
  const rules = printedRules(CLASSES.rogue);
  const { grants, encodes } = overlayFor({ entry_id: CLASSES.rogue['entry-id'] });
  const names = [...new Set(rules.features.map((f) => f.name.toLowerCase().replace(/ \d+d\d+$/, '')))].sort();
  assert.deepEqual(grants.map((g) => g.feature).sort(), names);
  for (const g of grants) {
    assert.equal(g.level, rules.features.find((f) => f.name.toLowerCase().startsWith(g.feature)).level, g.id);
    assert.ok(CLASSES.rogue.class.features.some((f) => f.name === ownRecord(g.ref).feature), g.id);
  }
  assert.deepEqual([...rules.not_encoded].sort(), [...encodes].sort());
  assert.equal(recordFor(refOf(CLASSES.rogue)).not_encoded, undefined);
  const count = (x) => rules.choices.filter((c) => c.id.startsWith(x)).length;
  assert.deepEqual(['rogue-feat', 'skill-feat', 'general-feat', 'skill-increase'].map(count), [11, 20, 5, 19]);
  for (const racket of ['mastermind', 'ruffian', 'scoundrel', 'thief']) for (const level of [1, 20]) {
    const r = rogue(racket, { level, gear: 'dagger' });
    assert.deepEqual([r.marks, r.doc().skipped], [[], undefined], `${racket} ${level}`);
  }
});

test('ranks at 1st, 5th, 7th, 9th, 11th, 13th, 17th and 19th', () => {
  const NODES = ['perception', 'saves.fortitude', 'saves.reflex', 'saves.will', 'class_dc', 'weapons.martial', 'weapons.advanced', 'armor.light', 'armor.medium', 'armor.unarmored'];
  for (const [level, rank] of [[1, 1], [5, 2], [13, 3]]) assert.deepEqual(['simple', 'martial', 'unarmed'].map((w) => rogue('thief', { level }).n(`rank.weapons.${w}`)), [rank, rank, rank], `weapons ${level}`);
  const at = (racket) => Object.fromEntries([1, 5, 7, 9, 11, 13, 17, 19].map((level) => { const r = rogue(racket, { level }); return [level, NODES.map((x) => r.n(`rank.${x}`)).join('')]; }));
  assert.deepEqual(at('thief'), { 1: '2122110101', 5: '2122120101', 7: '3132120101', 9: '3232120101', 11: '3232220101', 13: '4242230202', 17: '4243230202', 19: '4243330303' });
  assert.deepEqual([1, 12, 13, 18, 19].map((level) => rogue('ruffian', { level }).n('rank.armor.medium')), [1, 1, 2, 2, 3]);
  assert.deepEqual([rogue('thief').n('hp_max'), rogue('thief', { level: 7 }).n('weapon_specialization'), rogue('thief', { level: 15 }).n('weapon_specialization')], [16, 1, 2]);
});

test('the racket in the document: its own list, with what its choices hold; the feature stays in class_features', () => {
  const r = rogue('mastermind', { more: [choice(7, `${id(5)}/skill`, { value: 'occultism' })] });
  const { json } = r.doc();
  assert.equal(json.character.subclasses.length, 1);
  const [s] = json.character.subclasses;
  assert.deepEqual([s.level, s.kind, s.subclass.entry_id, s.slot], [1, 'racket', RACKETS.mastermind['entry-id'], `${FEATURE}/racket`]);
  assert.ok(JSON.stringify(s.picks).includes('occultism'));
  assert.ok(json.character.class_features.some((f) => f.name === "Rogue's Racket"));
  assert.deepEqual([r.n('rank.skills.society'), r.n('rank.skills.occultism'), r.n('rank.skills.arcana')], [1, 1, 0]);
  assert.equal(rogue(undefined, { cls: 'fighter', key: 'str' }).doc().json.character.subclasses, undefined);
  // Only a racket of the Rogue's; the Avenger's needs its archetype (pf2e-class-archetypes.test.js).
  assert.deepEqual(bad(rogue('avenger')), [['off_list', 'for Avengers, ask your GM']]);
  assert.equal(bad(rogue(undefined, { more: [choice(5, `${FEATURE}/racket`, refOf(GUARD))] }))[0][0], 'off_list');
});

test('key attribute: Dexterity always, the racket\'s own while it is the racket; a pick it no longer allows is marked', () => {
  // when marks a pick and never blocks it (doc 14): its boost stays, off_list.
  const OWN = { mastermind: 'int', ruffian: 'str', scoundrel: 'cha' };
  for (const racket of ['mastermind', 'ruffian', 'scoundrel', 'thief']) for (const key of ['str', 'dex', 'con', 'int', 'wis', 'cha']) {
    const r = rogue(racket, { key, boosts: [] });
    assert.deepEqual(bad(r), key === 'dex' || OWN[racket] === key ? [] : [['off_list', 'not in options']], `${racket} ${key}`);
    assert.equal(r.n(`attributes.${key}`), 1);
  }
});

test('skills: the racket\'s are the class\'s, so one trained before gives one more free pick', () => {
  const slots = (racket, ...more) => rogue(racket, { more }).n(`class.${CLASS}.skill_slots`);
  const guard = choice(8, 'root/background', refOf(GUARD)); // trained in Intimidation
  assert.deepEqual([slots('ruffian'), slots('ruffian', guard), slots('thief', guard)], [7, 8, 7]);
  assert.deepEqual(['stealth', 'deception', 'diplomacy'].map((s) => rogue('scoundrel').n(`rank.skills.${s}`)), [1, 1, 1]);
  const society = give(30, [{ target: 'rank.skills.society', op: 'rank', value: 1 }, { target: 'skills.before_class.society', op: 'rank', value: 1 }]);
  assert.deepEqual([slots('mastermind'), slots('mastermind', society), rogue('mastermind').n('skills.class_trains.society')], [7, 8, 1]);
  for (const s of ['arcana', 'nature', 'occultism', 'religion']) {
    const r = rogue('mastermind', { more: [choice(7, `${id(5)}/skill`, { value: s })] });
    assert.deepEqual([r.marks, r.n(`rank.skills.${s}`)], [[], 1], s);
  }
  // Elven Lore reads the shared count.
  assert.deepEqual([rogue('thief').n('skills.class_trains.thievery'), rogue('thief').n('class.rogue.trains.thievery')], [1, 1]);
});

test('sneak attack: only while the target is off-guard, on the Strikes print names; 1d6 to 4d6', () => {
  assert.deepEqual([1, 4, 5, 10, 11, 16, 17].map((level) => rogue('thief', { level }).sneak()), ['1', '1', '2', '2', '3', '3', '4']);
  const r = rogue('thief', { gear: 'dagger' });
  assert.ok(!r.graph.explain(`${r.strike()}.damage`).formula.includes('precision'));
  assert.deepEqual([r.sneak('melee'), r.sneak('thrown')], ['1', '1']);
  const reach = (racket, gear, kind) => rogue(racket, { gear }).sneak(kind);
  assert.deepEqual([['shortbow', 'ranged'], ['acid_flask', 'ranged'], ['elven_curve_blade'], ['longsword'], ['club'], ['club', 'thrown'], ['longspear'], ['flail']].map(([g, k]) => reach('thief', g, k)), ['1', '1', '1', '0', '0', '0', '0', '0']);
  // In the file it's a note, never in the damage a reader adds up.
  const { damage } = r.doc().json.stat_block.offense.offensive_actions.find((a) => a.attack.weapon === 'dagger').attack;
  assert.deepEqual([damage.length, damage[0].notes], [1, '+1d6 precision vs. off-guard creatures']);
  // Nor does a homemade effect on every damage component put precision damage on a Strike without sneak attack.
  const wild = give(30, [{ target: 'strikes.*.*.damage.*.flat', value: 2 }, { target: 'strikes.*.*.damage.*.count', value: 1 }]);
  for (const x of [rogue(undefined, { cls: 'fighter', key: 'str', gear: 'dagger', more: [wild] }), rogue('thief', { gear: 'longsword', more: [wild] })]) {
    const row = (d) => d.stat_block.offense.offensive_actions.find((a) => ['dagger', 'longsword'].includes(a.attack.weapon));
    assert.ok(!JSON.stringify([row(x.doc().json), row(play(x, {}).drawn)]).includes('precision'));
    assert.ok(!x.graph.view([on]).explain(`${x.strike()}.damage`).formula.includes('precision'));
  }
  // The sheet: the switch is offered only where it does something.
  const offers = (x) => play(x, {}).switches.situations.some((s) => s.against === OFF_GUARD);
  assert.deepEqual([offers(r), offers(rogue(undefined, { cls: 'fighter', key: 'str', gear: 'longsword', level: 5 }))], [true, false]);
  assert.ok(!JSON.stringify(rogue(undefined, { cls: 'fighter', key: 'str', gear: 'dagger' }).doc()).includes('precision'));
});

test('Ruffian: any weapon within the die limit, after changes to the die; not an unarmed attack, nor a finesse weapon over it for his benefit', () => {
  const reach = (gear, more) => { const r = rogue('ruffian', { gear, more }); return [r.sneak(), ...r.crit()]; };
  assert.deepEqual([reach('club'), reach('longspear'), reach('flail'), reach('longsword')], [['1', 0, 1], ['1', 0, 1], ['1', 0, 1], ['0', 0, 0]]);
  // Finesse, d8, martial: sneak attack by the normal rule, his critical specialization not.
  assert.deepEqual(reach('elven_curve_blade'), ['1', 0, 0]);
  assert.deepEqual(reach(undefined), ['1', 0, 0], 'the Fist: agile, and no weapon');
  const die = (n) => [give(30, [{ target: `strikes.${id(20)}.melee.damage.0.die`, op: 'set', value: n }])];
  assert.deepEqual([reach('club', die(8)), reach('club', die(10)), reach('flail', die(8))], [['1', 0, 1], ['0', 0, 0], ['0', 0, 0]]);
  assert.deepEqual([reach('longspear', die(10)), reach('longsword', die(6))], [['0', 0, 0], ['1', 0, 1]]);
});

test('Weapon Tricks: critical specialization with agile or finesse against an off-guard creature, once; not a bow', () => {
  const crit = (racket, gear, kind, level = 5) => rogue(racket, { gear, level }).crit(kind);
  assert.deepEqual([crit('thief', 'dagger'), crit('thief', 'dagger', 'thrown'), crit('thief'), crit('thief', 'shortbow', 'ranged'), crit('thief', 'longsword'), crit('thief', 'dagger', 'melee', 4)],
    [[0, 1], [0, 1], [0, 1], [0, 0], [0, 0], [0, 0]]);
  assert.deepEqual(crit('ruffian', 'dagger'), [0, 1], 'both grants, once');
});

test('Thief: the better of Strength and Dexterity to a finesse melee Strike\'s damage, not a thrown one; clumsy and enfeebled follow it', () => {
  const r = rogue('thief', { gear: 'dagger' }); // Str +0, Dex +2
  assert.deepEqual([r.flat('melee'), r.flat('thrown'), rogue('ruffian', { gear: 'dagger' }).flat('melee')], [2, 0, 0]);
  assert.equal(rogue('thief', { gear: 'club' }).flat('melee'), 0);
  assert.equal(rogue('thief', { gear: 'dagger', key: null, boosts: ['str'] }).flat('melee'), 1, 'she can, so the better');
  const with_ = (racket, conditions, opts = {}) => {
    const x = rogue(racket, { gear: 'dagger', ...opts });
    const p = play(x, { conditions });
    const row = p.drawn.stat_block.offense.offensive_actions.find((a) => a.attack.weapon === 'dagger' && a.attack.attack_type === 'melee');
    return row.attack.damage[0].formula.slice(3) || '+0';
  };
  const c = (name, value) => ({ name, value });
  assert.deepEqual([[], [c('clumsy', 1)], [c('clumsy', 3)], [c('enfeebled', 1)], [c('clumsy', 2), c('enfeebled', 1)]].map((x) => with_('thief', x)), ['+2', '+1', '+0', '+2', '+0']);
  assert.deepEqual([[c('clumsy', 1)], [c('enfeebled', 1)]].map((x) => with_('ruffian', x)), ['+0', '-1']);
});

test('what the sheet says: the text features, the racket\'s rule, the two triggered free actions, and saves\' degrees', () => {
  assert.deepEqual([autos(rogue('mastermind')), autos(rogue('scoundrel', { level: 3 })), autos(rogue('thief', { level: 20 }))],
    [['Mastermind', 'Surprise Attack'], ['Deny Advantage', 'Scoundrel', 'Surprise Attack'], ['Deny Advantage', 'Double Debilitation', 'Greater Rogue Reflexes', 'Surprise Attack']]);
  const printed = (r, name) => r.doc().json.stat_block.defense.automatic_abilities.find((a) => a.name === name).text;
  assert.equal(printed(rogue('thief', { level: 3 }), 'Deny Advantage'), CLASSES.rogue.class.features.find((f) => f.name === 'Deny Advantage').text);
  assert.ok(CLASSES.rogue.class.features.find((f) => f.name === 'Greater Rogue Reflexes').text.includes(printed(rogue('thief', { level: 13 }), 'Greater Rogue Reflexes')));
  // A class record whose features aren't a list: the feature adds nothing, and nothing throws.
  const odd = rogue('thief', { level: 9 });
  odd.applications = odd.applications.map((a) => (a.record.type === 'class' ? { ...a, record: { ...a.record, json: { ...a.record.json, class: { features: 7 } } } } : a));
  assert.deepEqual(characterDocument(odd, { name: 'X' }).json.stat_block.defense.reactive_abilities, undefined);
  for (const k of ['mastermind', 'scoundrel']) assert.ok(RACKETS[k].subclass.text.includes(printed(rogue(k), RACKETS[k].name)), k);
  const reactive = (level) => (rogue('thief', { level }).doc().json.stat_block.defense.reactive_abilities ?? []).map((a) => [a.name, a.action_type.name, a.links[0].aonid]);
  assert.deepEqual([reactive(8), reactive(20)], [[], [['Debilitating Strike', 'Free Action', 2258], ['Master Strike', 'Free Action', 2259]]]);
  const degrees = (save, level) => rogue('thief', { level }).held[`degrees.saves.${save}`].map((e) => `${e.from}>${e.to}`).sort();
  assert.deepEqual([degrees('reflex', 6), degrees('reflex', 7), degrees('reflex', 13), degrees('fortitude', 9), degrees('will', 17)],
    [[], ['success>critical_success'], ['critical_failure>failure', 'success>critical_success'], ['success>critical_success'], ['success>critical_success']]);
});

test('Martial Experience at 11th: a class not trained in every weapon is trained in advanced ones', () => {
  const feat = { kind: 'give', id: id(40), v: 1, params: { record: { entry_id: 'bc7bb768-d3b0-447f-ac33-395a73fb3fce' }, level: 1 } };
  const rank = (level, more) => { const r = rogue('thief', { level, gear: 'sawtooth_saber', more }); return [r.n('rank.weapons.advanced'), r.n(`${r.strike()}.attack`)]; };
  // Dex +2: the level alone as the bonus at 10th, 2 + level when trained.
  assert.deepEqual([rank(10, [feat]), rank(11, [feat]), rank(11)], [[0, 12], [1, 15], [0, 2]]);
});

test('skill increases: master before 7th level is marked (Player Core, Skill Increases)', () => {
  const up = (...levels) => rogue('thief', { level: 7, more: levels.map((l, i) => choice(30 + i, `${CLASS}/skill-increase-${l}`, { value: 'stealth' })) });
  const over = (r) => [r.n('rank.skills.stealth'), ...r.marks.filter((m) => m.code === 'over_rank').map((m) => [m.step, m.rank, m.needs])];
  assert.deepEqual([up(2, 3), up(2, 7)].map(over), [[3, [id(31), 3, 7]], [3]]);
});

// Feats of levels 6 to 10 (Player Core pp. 172-175, fc82.99), each in its own level's slot, or given outright.
const later = (name, { level = 10, racket = 'thief', gear = 'dagger', more = [], ...o } = {}) => rogue(racket, { level, gear, ...o, more: [choice(40, `${CLASS}/rogue-feat-${FEATS[name].feat.level}`, refOf(FEATS[name])), ...more] });
const damage = (r, kind, ...on) => r.graph.view(on).explain(`${r.strike(kind)}.damage`).formula;
const d6s = (r, kind, ...on) => [...damage(r, kind, ...on).matchAll(/(\d+)d6 precision/g)].map((m) => Number(m[1])).reduce((a, b) => a + b, 0);

test('levels 6 to 10: each is read and in its slot with no mark, and what it says is print\'s', () => {
  const plain = (x) => x.replace(/[*\u2019]/g, (c) => (c === '*' ? '' : "'")).replace(/\s+/g, ' ');
  for (const [k, f] of Object.entries(FEATS).filter(([, x]) => x.feat.level >= 6 && !x.name.startsWith('Prescient'))) {
    const r = later(k);
    assert.deepEqual([r.marks.filter((m) => m.slot?.startsWith(`${CLASS}/rogue-feat`)), r.not_encoded.flatMap((x) => x.rules).filter((l) => l.startsWith(f.name))], [[], []], k);
    const said = (r.doc().json.stat_block.defense.automatic_abilities ?? []).find((a) => a.name.includes(f.name.replace(/ \(Rogue\)$/, '')))?.text;
    assert.equal(said === undefined, ['analyze_weakness', 'bullseye', 'nimble_roll', 'sly_striker'].includes(k), k);
    for (const s of (said ?? '').split(/(?<=\.) /).map((x) => x.replace(/^Or: /, '')).filter((x) => x && x !== 'Or:')) assert.ok(plain(f.feat.text).includes(plain(s)), `${k}: ${s}`);
  }
  const bought = later('predictive_purchase_rogue').doc().json.character.feats.map((x) => x.feat.name);
  for (const n of ['Prescient Planner', 'Prescient Consumable']) assert.ok(bought.includes(n), n);
});

test('Analyze Weakness: 2d6 more sneak attack, 3d6 at 11th level and 4d6 at 17th, only when there is sneak attack', () => {
  const W = { situation: 'with Analyze Weakness, the next time you deal sneak attack damage to that creature' };
  const more = (level, o) => { const r = later('analyze_weakness', { level, ...o }); return d6s(r, 'melee', on, W) - d6s(r, 'melee', on); };
  assert.deepEqual([6, 10, 11, 16, 17].map((l) => more(l)), [2, 2, 3, 3, 4]);
  assert.equal(d6s(later('analyze_weakness'), 'melee', W), 0, 'not off-guard');
  // "If you would normally deal 3d6 or more": Sly Striker doesn't count these dice. Here a 14th-level character with 1d6 of sneak attack.
  const little = { kind: 'give', id: id(41), v: 1, params: { record: { json: { name: 'Little', type: 'feat', effects: [{ target: 'sneak_attack.dice', value: -2 }] } } } };
  const r = later('analyze_weakness', { level: 14, more: [little, choice(42, `${CLASS}/rogue-feat-8`, refOf(FEATS.sly_striker))] });
  assert.deepEqual([d6s(r, 'melee', on), d6s(r, 'melee', on, W), d6s(r, 'melee', { against: NOT_OFF_GUARD }, W)], [1, 4, 1]);
  assert.equal(more(10, { gear: 'longsword' }), 0);
});

test('Sly Striker: 1d6 if the target isn\'t off-guard, 2d6 at 14th level, on what sneak attack works with', () => {
  const sly = (level, o, kind = 'melee') => { const r = later('sly_striker', { level, ...o }); return [d6s(r, kind), d6s(r, kind, { against: NOT_OFF_GUARD }), d6s(r, kind, on)]; };
  assert.deepEqual([8, 13, 14, 20].map((l) => sly(l)), [[0, 1, 2], [0, 1, 3], [0, 2, 3], [0, 2, 4]]);
  assert.deepEqual([sly(10, { gear: 'longsword' }), sly(10, { gear: 'shortbow' }, 'ranged')], [[0, 0, 0], [0, 1, 2]]);
  // The Ruffian's: a simple weapon up to d8, and a martial one up to d6.
  assert.deepEqual(['longspear', 'longsword', 'flail'].map((gear) => sly(10, { racket: 'ruffian', gear })), [[0, 1, 2], [0, 0, 0], [0, 1, 2]]);
  // Without the feat, no such switch.
  assert.ok(!play(rogue('thief', { level: 10, gear: 'dagger' }), {}).switches.situations.some((s) => s.against === NOT_OFF_GUARD));
});

test('Precise Debilitations, Bullseye and Nimble Roll', () => {
  const r = later('precise_debilitations', { gear: 'longsword' });
  const target = { situation: 'against a target with the 2d6 debilitation of Precise Debilitations' };
  assert.deepEqual([d6s(r, 'melee'), d6s(r, 'melee', target)], [0, 2], 'any attack of yours');
  const B = { situation: 'with Bullseye, on your next Strike with a thrown weapon' };
  const aim = (gear, kind) => { const x = later('bullseye', { gear }); return x.graph.view([B]).resolve(`${x.strike(kind)}.attack`) - x.graph.resolve(`${x.strike(kind)}.attack`); };
  assert.deepEqual([aim('dagger', 'thrown'), aim('dagger', 'melee'), aim('shortbow', 'ranged')], [1, 0, 0]);
  const n = later('nimble_roll', { more: [{ kind: 'give', id: id(41), v: 1, params: { record: refOf(FEATS.nimble_dodge) } }] });
  const D = { situation: 'with Nimble Dodge, against the triggering effect' };
  assert.deepEqual(['ac', 'saves.reflex', 'saves.will'].map((x) => n.graph.view([D]).resolve(x) - n.n(x)), [0, 2, 0]);
});
