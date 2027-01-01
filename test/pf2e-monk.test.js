// The Monk (Player Core 2 pp. 114-121, fc82.98.2), levels 1 to 5, as pf2e-champion.test.js. Its numbers come from print.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord, printedRules } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const MONK = read('classes/player_core_2/monk');
const FEATS = Object.fromEntries('crane_stance dragon_stance monastic_archer_stance monastic_weaponry mountain_stance qi_spells stumbling_stance tiger_stance wolf_stance dancing_leaf elemental_fist shooting_stars_stance cobra_stance guarded_movement harmonize_self flying_kick stunning_blows'.split(' ').map((n) => [n, read(`feats/player_core_2/${n}`)]));
const [INNER_UPHEAVAL, QI_RUSH, FIST, KAMA, LONGBOW, SHORTBOW, CLUB, LONGSWORD, CLOTHES, CHAIN, WRAPS] = ['spells/player_core_2/inner_upheaval', 'spells/player_core_2/qi_rush', 'weapons/player_core/fist', 'weapons/player_core/kama', 'weapons/player_core/longbow', 'weapons/player_core/shortbow', 'weapons/player_core/club', 'weapons/player_core/longsword', 'armor/player_core/explorers_clothing', 'armor/player_core/chain_mail', 'equipment/gm_core/handwraps_of_mighty_blows'].map(read);
const published = new Map([MONK, INNER_UPHEAVAL, QI_RUSH, FIST, KAMA, LONGBOW, SHORTBOW, CLUB, LONGSWORD, CLOTHES, CHAIN, WRAPS, ...Object.values(FEATS)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref), { variant: ref.variant }) : ownRecord(ref));
const id = (n) => `01JG4ZM000000000000000${String(n).padStart(4, '0')}`;
const CLASS = id(2);

// feats: a name takes the next feat slot; [name, { choice: pick }] answers the feat's own choices too. gear: [item, variant] or an item.
function monk({ level = 1, boosts = ['str', 'dex', 'con', 'wis'], feats = [], more = [], gear = [] } = {}) {
  const picks = [['root/level', { number: level }], ['root/class', MONK], ...boosts.map((b) => ['root/boosts-1', { value: b }]), ...more];
  const steps = picks.map(([slot, p], i) => ({ kind: 'choice', id: id(i + 1), v: 1, params: { slot, pick: p.sources ? refOf(p) : p } }));
  feats.forEach((f, i) => {
    const [name, own = {}] = [f].flat();
    steps.push({ kind: 'choice', id: id(100 + i * 10), v: 1, params: { slot: `${CLASS}/monk-feat-${[1, 2, 4][i]}`, pick: refOf(FEATS[name]) } });
    Object.entries(own).forEach(([slot, pick], j) => steps.push({ kind: 'choice', id: id(101 + i * 10 + j), v: 1, params: { slot: `${id(100 + i * 10)}/${slot}`, pick: pick.sources ? refOf(pick) : { value: pick } } }));
  });
  gear.forEach((g, i) => { const [p, variant] = [g].flat(); steps.push({ kind: 'equip', id: id(200 + i), v: 1, params: { item: refOf(p), ...(variant ? { variant } : {}) } }); });
  const r = build(ROOT, steps, recordFor, { registry: REGISTRY, lists: LISTS });
  const at = (situation) => r.graph.view(situation ? [{ situation }] : []);
  return Object.assign(r, { n: (x, s) => at(s).resolve(x), doc: () => characterDocument(r, { name: 'X' }).json });
}
const wrong = (r) => r.marks.filter((m) => m.kind !== 'info').map((m) => [m.code, m.text ?? m.reason]);
const autos = (r) => Object.fromEntries((r.doc().stat_block.defense.automatic_abilities ?? []).map((a) => [a.name, a.text]));
// Each Strike: its first attack bonus and its damage.
const strikes = (r) => Object.fromEntries(r.doc().stat_block.offense.offensive_actions.filter((a) => a.attack).map(({ attack: a }) => [a.weapon, [a.bonus.bonuses[0], ...a.damage.map((d) => `${d.formula} ${d.damage_type}${d.persistent ? ' persistent' : ''}`)]]));
const path = (name, save) => [`${CLASS}/${name}/save`, { value: save }];

test('the class: every named feature is granted at its level, and nothing is left unread', () => {
  const printed = printedRules(MONK).features.map((f) => ({ ...f, name: f.name.toLowerCase() }));
  const { grants, encodes } = overlayFor({ entry_id: MONK['entry-id'] });
  const named = new Set(grants.map((g) => `${g.feature} (level ${g.level})`));
  const left = printed.map((f) => `${f.name} (level ${f.level})`).filter((f) => !named.has(f));
  assert.deepEqual(left.filter((f) => !encodes.includes(f)), []);
  for (const g of grants) assert.ok(printed.some((f) => f.name === g.feature && f.level === g.level), `${g.feature} at ${g.level}`);
  assert.deepEqual(monk({ level: 20 }).not_encoded.filter((x) => x.rules.some((l) => /aren't read|level \d/.test(l))), []);
});

test('ranks by level, from the class table', () => {
  const at = (level) => { const r = monk({ level }); return ['weapons.unarmed', 'weapons.simple', 'weapons.martial', 'armor.unarmored', 'armor.light', 'perception', 'class_dc', 'spellcasting.monk'].map((n) => r.n(`rank.${n}`)).join(''); };
  assert.deepEqual([1, 5, 9, 13, 17].map(at), ['11020110', '22020210', '22020220', '33030220', '33040230']);
  const r = monk();
  assert.deepEqual([r.n('hp_max'), r.n('ac'), r.n('saves.fortitude'), r.n('saves.reflex'), r.n('saves.will')], [11, 16, 6, 6, 6]);
});

test('Powerful Fist: a d6 fist, whatever the handwraps', () => {
  assert.deepEqual(strikes(monk()).fist, [4, '1d6+1 bludgeoning']);
  assert.deepEqual(strikes(monk({ gear: [[WRAPS, 'Handwraps of Mighty Blows (+2 greater striking)'], CLUB] })), { fist: [6, '3d6+1 bludgeoning'], club: [4, '1d6+1 bludgeoning'] });
});

test('Incredible Movement: +10 feet at 3rd and 5 more every 4 levels, not in armor; Explorer\'s Clothing isn\'t armor', () => {
  const gain = (level, gear) => monk({ level, gear }).n('speed') - monk({ gear }).n('speed');
  assert.deepEqual([1, 2, 3, 6, 7, 11, 15, 19, 20].map((l) => gain(l)), [0, 0, 10, 10, 15, 20, 25, 30, 30]);
  assert.deepEqual([gain(19, [CLOTHES]), gain(19, [CHAIN])], [30, 0]);
});

test('Expert Strikes: critical specialization with brawling unarmed attacks', () => {
  const crit = (level, feats = [], gear = []) => { const r = monk({ level, feats, gear }); return Object.fromEntries(r.graph.names().filter((n) => n.endsWith('.critical_specialization') && n.startsWith('strikes.')).map((n) => [r.graph.explain(n).data.weapon, r.n(n)])); };
  assert.deepEqual([crit(4), crit(5)], [{ fist: 0 }, { fist: 1 }]);
  assert.deepEqual(crit(5, [], [KAMA, CLUB]), { fist: 1, kama: 0, club: 0 });
  assert.deepEqual([crit(4, ['monastic_weaponry'], [KAMA, CLUB]), crit(5, ['monastic_weaponry'], [KAMA, CLUB])], [{ fist: 0, kama: 0, club: 0 }, { fist: 1, kama: 1, club: 0 }]);
});

test('the paths to perfection: two different saves to master, and the third makes one of them legendary', () => {
  const r = monk({ level: 15, more: [path('path-to-perfection', 'will'), path('second-path-to-perfection', 'reflex'), path('third-path-to-perfection', 'will')] });
  assert.deepEqual(wrong(r), []);
  assert.deepEqual(['fortitude', 'reflex', 'will'].map((s) => r.n(`rank.saves.${s}`)), [2, 3, 4]);
  assert.deepEqual(['fortitude', 'reflex', 'will'].map((s) => r.held[`degrees.saves.${s}`].map((e) => e.to).sort()), [[], ['critical_success'], ['critical_success', 'failure']]);
  assert.match(autos(r)['Third Path to Perfection'], /failure on a Will save against an effect that deals damage/);
  assert.equal(wrong(monk({ level: 11, more: [path('path-to-perfection', 'will'), path('second-path-to-perfection', 'will')] })).length, 1, 'the same save twice');
  assert.deepEqual(wrong(monk({ level: 15, more: [path('path-to-perfection', 'will'), path('second-path-to-perfection', 'reflex'), path('third-path-to-perfection', 'fortitude')] })).map(([, t]) => t), ['not one you chose for your first two paths']);
});

test('stances: each one\'s attack as printed, beside the fist', () => {
  const all = (...feats) => { const { fist: _, ...rest } = strikes(monk({ level: 4, boosts: ['str', 'con', 'wis', 'cha'], feats })); return rest; };
  assert.deepEqual(all('crane_stance', 'dragon_stance', 'mountain_stance'), { 'crane wing': [7, '1d6+1 bludgeoning'], 'dragon tail': [7, '1d10+1 bludgeoning'], 'falling stone': [7, '1d8+1 bludgeoning'] });
  assert.deepEqual(all('tiger_stance', 'wolf_stance', 'cobra_stance'), { 'tiger claw': [7, '1d8+1 slashing'], 'wolf jaw': [7, '1d8+1 piercing'], 'cobra fang': [7, '1d4+1 piercing', '1 poison persistent'] });
  assert.deepEqual(all('stumbling_stance'), { 'stumbling swing': [7, '1d8+1 bludgeoning'] });
  const fang = (v) => strikes(monk({ level: 4, feats: ['cobra_stance'], gear: [[WRAPS, `Handwraps of Mighty Blows (${v})`]] }))['cobra fang'].slice(1);
  assert.deepEqual([fang('+1 striking'), fang('+2 greater striking')], [['2d4+1 piercing', '1 poison persistent'], ['3d4+1 piercing', '2 poison persistent']]);
});

test('stances: their numbers are switches', () => {
  const r = monk({ level: 4, boosts: ['dex', 'str', 'con', 'wis'], feats: ['crane_stance', 'mountain_stance', 'cobra_stance'] });
  const change = (s, ...nodes) => nodes.map((n) => r.n(n, s) - r.n(n));
  assert.deepEqual(change('in Crane Stance', 'ac', 'saves.reflex'), [1, 0]);
  // +4, and the +1 Dexterity gives no longer.
  assert.deepEqual(change('in Mountain Stance', 'ac', 'speed', 'speed.fly'), [3, -5, 0]);
  assert.deepEqual(change('in Mountain Stance, against Reposition, Shove, Trip, and other forced movement effects', 'ac', 'saves.fortitude', 'saves.reflex'), [2, 2, 2]);
  assert.deepEqual(change('in Cobra Stance', 'saves.fortitude', 'resistances.poison'), [1, 2]);
  assert.deepEqual([monk({ level: 1, feats: ['stumbling_stance'] })].flatMap((m) => [m.n('skills.deception', 'to Feint, in Stumbling Stance') - m.n('skills.deception')]), [1]);
  const guard = monk({ level: 4, feats: ['guarded_movement'] });
  assert.equal(guard.n('ac', 'against reactions triggered by your movement') - guard.n('ac'), 4);
});

test('Monastic Weaponry and Monastic Archer Stance: the weapons they name, trained, then with the strikes', () => {
  const rank = (level, feats, gear) => { const r = monk({ level, feats, gear: [gear] }); return r.n(r.graph.names().find((n) => n.startsWith('strikes.') && n.endsWith('.rank') && r.graph.explain(n).data.weapon === gear.name.toLowerCase())); };
  const ranks = (feats, gear) => [1, 5, 13].map((l) => rank(l, feats, gear));
  assert.deepEqual([ranks([], KAMA), ranks(['monastic_weaponry'], KAMA), ranks(['monastic_weaponry'], LONGSWORD)], [[0, 0, 0], [1, 2, 3], [0, 0, 0]]);
  assert.deepEqual([ranks(['monastic_archer_stance'], LONGBOW), ranks(['monastic_archer_stance'], SHORTBOW), ranks(['monastic_archer_stance'], KAMA)], [[1, 2, 3], [1, 2, 3], [0, 0, 0]]);
});

test('qi spells: a tradition, a spell, Wisdom, and the ranks of Monk Expertise and Graceful Legend', () => {
  const take = (level, ...feats) => monk({ level, feats: [['qi_spells', { tradition: 'occult', spell: QI_RUSH }], ...feats] });
  const block = (r) => r.doc().stat_block.offense.offensive_actions.find((a) => a.name === 'Monk Qi Spells')?.spells;
  const r = take(1);
  assert.deepEqual(wrong(r), []);
  assert.deepEqual(r.doc().character.spellcasting, [{ class: 'Monk', tradition: 'occult', rank: 1, attribute: 'wis', attack: 4, dc: 14 }]);
  assert.deepEqual([block(r).focus_points, block(r).spell_type, block(r).spell_list[0].spells.map((s) => s.name)], [1, 'Monk Qi Spells', ['qi rush']]);
  const two = take(4, 'dancing_leaf', 'harmonize_self');
  assert.deepEqual([block(two).focus_points, block(two).spell_list[0].spells.map((s) => s.name).sort()], [2, ['harmonize self', 'qi rush']]);
  assert.deepEqual([8, 9, 17].map((l) => take(l).n('rank.spellcasting.monk')), [1, 2, 3]);
  assert.deepEqual([monk({ level: 9 }).doc().character.spellcasting, block(monk({ level: 9 }))], [undefined, undefined], 'no qi spells, no numbers');
});

test('Qi Spells taken twice: a second spell and Focus Point, one tradition, no marks; the same spell twice is marked', () => {
  const two = (spell, own = {}) => monk({ level: 2, feats: [['qi_spells', { tradition: 'occult', spell: QI_RUSH }], ['qi_spells', { spell, ...own }]] });
  const r = two(INNER_UPHEAVAL);
  assert.deepEqual(wrong(r), []);
  const block = r.doc().stat_block.offense.offensive_actions.find((a) => a.name === 'Monk Qi Spells').spells;
  assert.deepEqual([block.focus_points, block.spell_list[0].spells.map((s) => s.name).sort(), r.doc().character.spellcasting.map((s) => s.tradition)], [2, ['inner upheaval', 'qi rush'], ['occult']]);
  assert.deepEqual(wrong(two(QI_RUSH)).map(([code]) => code), ['repeated', 'not_distinct']);
  // Nobody has answered: both ask. Either answer will do.
  const asks = (a, b) => monk({ level: 2, feats: [['qi_spells', { ...a, spell: QI_RUSH }], ['qi_spells', { ...b, spell: INNER_UPHEAVAL }]] }).open.filter((slot) => slot.endsWith('/tradition')).length;
  assert.deepEqual([asks({}, {}), asks({ tradition: 'divine' }, {}), asks({}, { tradition: 'divine' })], [2, 0, 0]);
  assert.deepEqual(wrong(two(INNER_UPHEAVAL, { tradition: 'divine' })).map(([code]) => code), ['over_count', 'over_count'], 'two saved answers');
});

test('prerequisites: Shooting Stars Stance needs Monastic Weaponry, Harmonize Self Qi Spells; a focus spell or class feature you have is met, one you lack is asked', () => {
  const checks = (...feats) => { const r = withPrerequisites(monk({ level: 4, feats })); return [r.marks.filter((m) => /prereq/i.test(m.code ?? '')).length, r.prerequisites.flatMap((p) => p.unread).length]; };
  const qi = (spell) => ['qi_spells', { tradition: 'divine', spell }];
  assert.deepEqual([checks('crane_stance', 'shooting_stars_stance'), checks('monastic_weaponry', 'shooting_stars_stance')], [[1, 0], [0, 0]]);
  assert.deepEqual([checks('crane_stance', 'dancing_leaf', 'harmonize_self'), checks(qi(QI_RUSH), 'dancing_leaf', 'harmonize_self')], [[1, 0], [0, 0]]);
  assert.deepEqual([checks(qi(QI_RUSH), 'elemental_fist'), checks(qi(INNER_UPHEAVAL), 'elemental_fist'), checks('crane_stance', 'stunning_blows')], [[0, 1], [0, 0], [0, 0]]);
});

test('what has no number is said, and a reviewed feat leaves no line', () => {
  const r = monk({ level: 4, feats: ['wolf_stance', 'elemental_fist', 'flying_kick'] });
  const a = autos(r);
  assert.match(a['Flurry of Blows'], /^Make two unarmed Strikes\./);
  assert.match(a['Wolf Stance'], /gain the trip trait\.$/);
  assert.match(a['Elemental Fist'], /water cold/);
  assert.deepEqual(r.not_encoded.flatMap((x) => x.rules).filter((l) => /^(Wolf|Elemental|Flying)/.test(l)), []);
});
