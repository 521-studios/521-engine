// The Fighter's feats, levels 6 to 10 (Player Core pp. 144-148, fc82.99), from their published records. The numbers come from print.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const FIGHTER = read('classes/player_core/fighter');
const FEATS = Object.fromEntries('advanced_weapon_training advantageous_assault disarming_stance disarming_twist reflexive_shield double_shot triple_shot incredible_aim resounding_bravery agile_grace cut_from_the_air fearsome_brute mirror_shield blind-fight'.split(' ').map((n) => [n, read(`feats/player_core/${n}`)]));
const [SABER, LONGSWORD, SHORTBOW, DAGGER, FIST, SHIELD, BUCKLER] = [...'sawtooth_saber longsword shortbow dagger fist'.split(' ').map((n) => `weapons/player_core/${n}`), 'shields/player_core/steel_shield', 'shields/player_core/buckler'].map(read);
const SHIELD_BLOCK = read('feats/player_core/shield_block');
const published = new Map([FIGHTER, SHIELD_BLOCK, SABER, LONGSWORD, SHORTBOW, DAGGER, FIST, SHIELD, BUCKLER, ...Object.values(FEATS)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref), { variant: ref.variant }) : ownRecord(ref));
const id = (n) => `01JG4ZF000000000000000${String(n).padStart(4, '0')}`;
const CLASS = id(2);

// feats: a name takes the next slot from 6th level; [name, { choice: value }] answers its own choice. give: further effects of a made-up record.
function fighter({ level = 10, boosts = ['str', 'dex', 'con', 'wis'], feats = [], gear = [], give = [] } = {}) {
  const steps = [['root/level', { number: level }], ['root/class', refOf(FIGHTER)], ...boosts.map((b) => ['root/boosts-1', { value: b }])].map(([slot, pick], i) => ({ kind: 'choice', id: id(i + 1), v: 1, params: { slot, pick } }));
  feats.forEach((f, i) => {
    const [name, own = {}] = [f].flat();
    steps.push({ kind: 'choice', id: id(100 + i * 10), v: 1, params: { slot: `${CLASS}/fighter-feat-${[6, 8, 10][i]}`, pick: refOf(FEATS[name]) } });
    Object.entries(own).forEach(([slot, value], j) => steps.push({ kind: 'choice', id: id(101 + i * 10 + j), v: 1, params: { slot: `${id(100 + i * 10)}/${slot}`, pick: { value } } }));
  });
  gear.forEach((g, i) => steps.push({ kind: 'equip', id: id(200 + i), v: 1, params: { item: refOf(g) } }));
  if (give.length) steps.push({ kind: 'give', id: id(300), v: 1, params: { record: { json: { name: 'Mine', effects: give } } } });
  const r = withPrerequisites(build(ROOT, steps, recordFor, { registry: REGISTRY, lists: LISTS }));
  const at = (situation) => r.graph.view(situation ? [{ situation }] : []);
  const node = (weapon, part) => r.graph.names().find((n) => n.startsWith('strikes.') && n.endsWith(`.${part}`) && r.graph.explain(n).data?.weapon === weapon);
  return Object.assign(r, { n: (x, s) => at(s).resolve(x), when: (s, x) => at(s).resolve(x) - r.graph.resolve(x), strike: (weapon, part, s) => at(s).resolve(node(weapon, part)),
    doc: () => characterDocument(r, { name: 'X' }).json });
}
const wrong = (r) => r.marks.filter((m) => m.kind !== 'info').map((m) => [m.code, m.text ?? m.reason]);
const gains = (r, weapon, part, s) => r.strike(weapon, part, s) - r.strike(weapon, part);

test('Advanced Weapon Training: an advanced weapon of the group at the martial rank, no other group', () => {
  const rank = (...feats) => fighter({ level: 6, feats, gear: [SABER] }).strike('sawtooth_saber', 'rank');
  assert.deepEqual([rank(), rank(['advanced_weapon_training', { group: 'sword' }]), rank(['advanced_weapon_training', { group: 'axe' }])], [1, 2, 1]);
  const r = fighter({ level: 6, feats: [['advanced_weapon_training', { group: 'sword' }]], gear: [SABER, LONGSWORD] });
  assert.deepEqual([wrong(r), r.strike('sawtooth_saber', 'attack') - r.strike('longsword', 'attack')], [[], 0]);
});

test('Advantageous Assault: a bonus for each weapon die, 2 more in two hands', () => {
  const r = fighter({ feats: ['advantageous_assault'], gear: [LONGSWORD] });
  const dice = (count) => fighter({ feats: ['advantageous_assault'], gear: [LONGSWORD], give: [{ target: 'strikes.*.*.damage.0.count', value: count - 1 }] });
  const [one, two] = ['with Advantageous Assault', 'with Advantageous Assault, the weapon in two hands'];
  assert.deepEqual([gains(r, 'longsword', 'damage.0.flat', one), gains(r, 'longsword', 'damage.0.flat', two)], [1, 3]);
  assert.deepEqual([gains(dice(3), 'longsword', 'damage.0.flat', one), gains(dice(3), 'longsword', 'damage.0.flat', two)], [3, 5]);
});

test('Disarming Stance and Disarming Twist: the Twist\'s bonus only with the stance, and never on a bow', () => {
  const r = fighter({ feats: ['disarming_stance', 'blind-fight', 'disarming_twist'], gear: [LONGSWORD, SHORTBOW] });
  assert.deepEqual([r.when('to Disarm, in Disarming Stance', 'skills.athletics'), r.when('for your DC against Disarm, in Disarming Stance', 'saves.reflex')], [1, 2]);
  const twist = 'with Disarming Twist, in Disarming Stance, a one-handed weapon';
  assert.deepEqual([gains(r, 'longsword', 'attack', twist), gains(r, 'shortbow', 'attack', twist)], [1, 0]);
  assert.equal(gains(fighter({ feats: ['blind-fight', 'blind-fight', 'disarming_twist'], gear: [LONGSWORD] }), 'longsword', 'attack', twist), 0);
});

test('Reflexive Shield: the shield\'s own bonus, nothing without one, and a note on the save', () => {
  const on = (...gear) => fighter({ feats: ['reflexive_shield'], gear });
  assert.deepEqual([on(SHIELD), on(BUCKLER), on(SHIELD, BUCKLER), on()].map((r) => r.when('with your shield raised', 'saves.reflex')), [2, 1, 2, 0]);
  assert.deepEqual(on(SHIELD).doc().stat_block.defense.saves.ref.modifiers.map((m) => m.name), ['+2 circumstance with your shield raised']);
  assert.equal(on().doc().stat_block.defense.saves.ref.modifiers, undefined);
  // Elegant Buckler (Player Core 2 p. 163) makes a buckler's +1 a +2, and only a buckler's.
  const elegant = (...gear) => fighter({ feats: ['reflexive_shield'], gear, give: [{ target: 'shields.buckler', value: 1, bonus_type: 'item' }] }).when('with your shield raised', 'saves.reflex');
  assert.deepEqual([elegant(BUCKLER), elegant(SHIELD, BUCKLER), elegant(BUCKLER, BUCKLER), elegant(SHIELD)], [2, 2, 2, 2]);
});

test('ranged Strikes: Triple Shot -4, Incredible Aim +2, on a bow and not a sword', () => {
  const r = fighter({ feats: ['triple_shot', 'incredible_aim'], gear: [SHORTBOW, LONGSWORD] });
  const [triple, aim] = ['with Double Shot for three Strikes, in place of its -2, a weapon with reload 0', 'with Incredible Aim'];
  assert.deepEqual([triple, aim].map((s) => [gains(r, 'shortbow', 'attack', s), gains(r, 'longsword', 'attack', s)]), [[-4, 0], [2, 0]]);
  // With Double Shot's switch on too, still -4.
  const both = fighter({ feats: ['double_shot', 'triple_shot'], gear: [SHORTBOW] });
  const shot = both.graph.names().find((n) => /^strikes\..*\.ranged\.attack$/.test(n));
  const at = (...on) => both.graph.view(on.map((situation) => ({ situation }))).resolve(shot) - both.graph.resolve(shot);
  const double = 'with Double Shot, a weapon with reload 0';
  assert.deepEqual([at(double), at(triple), at(double, triple)], [-2, -4, -4]);
});

test('Resounding Bravery: +1 to every save, +2 from a fear effect', () => {
  const r = fighter({ feats: ['blind-fight', 'resounding_bravery'] });
  for (const s of ['fortitude', 'reflex', 'will']) assert.deepEqual(['with Resounding Bravery', 'with Resounding Bravery, from a fear effect'].map((x) => r.when(x, `saves.${s}`)), [1, 2]);
  assert.match(r.not_encoded.find((x) => x.app === id(110)).rules[0], /temporary Hit Points/);
});

test('Agile Grace: -3 and -6 with an agile weapon or unarmed attack, -5 and -10 with any other', () => {
  const r = fighter({ feats: ['blind-fight', 'blind-fight', 'agile_grace'], gear: [DAGGER, LONGSWORD] });
  const later = (w) => ['map2', 'map3'].map((m) => r.strike(w, m) - r.strike(w, 'attack'));
  assert.deepEqual([later('dagger'), later('fist'), later('longsword')], [[-3, -6], [-3, -6], [-5, -10]]);
});

test('Cut from the Air: +4 to AC', () => {
  assert.equal(fighter({ feats: ['blind-fight', 'blind-fight', 'cut_from_the_air'] }).when('against a physical ranged Strike, with Cut from the Air', 'ac'), 4);
});

test('Fearsome Brute: double the frightened value, triple for a master in Intimidation', () => {
  const at = (rank) => { const r = fighter({ feats: ['blind-fight', 'blind-fight', 'fearsome_brute'], gear: [LONGSWORD], give: [{ target: 'rank.skills.intimidation', op: 'rank', value: rank }] });
    return [1, 2, 3, 4].map((v) => gains(r, 'longsword', 'damage.0.flat', `against a creature that's frightened ${v}`)); };
  assert.deepEqual([at(2), at(3), at(4)], [[2, 4, 6, 8], [3, 6, 9, 12], [3, 6, 9, 12]]);
});

test('Mirror Shield says what isn\'t on the sheet, and a feat that needs nothing there says nothing', () => {
  const r = fighter({ feats: ['blind-fight', 'blind-fight', 'mirror_shield'] });
  assert.match(r.not_encoded.find((x) => x.app === id(120)).rules[0], /highest proficiency with a ranged weapon/);
  assert.equal(r.not_encoded.some((x) => x.app === id(100)), false);
});
