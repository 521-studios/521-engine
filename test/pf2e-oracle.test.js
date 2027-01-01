// The Oracle: its features, repertoire, mysteries and oracular curse, and its feats of levels 1 to 10 (Player Core 2 pp. 128-141, fc82.98.7, fc82.99), on the
// real root from copies of the published records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { characterDocument, gaining, play } from '../pf2e/character.js';
import { VALUED_CONDITIONS } from '../pf2e/conditions.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const all = (dir, names) => Object.fromEntries(names.split(' ').map((n) => [n, read(`${dir}/${n}`)]));
const CLASS = read('classes/player_core_2/oracle');
const MYSTERIES = { ...all('subclasses/player_core_2', 'ancestors battle bones cosmos flames life lore tempest'), ...all('subclasses/divine_mysteries', 'ash blight time'), old: read('subclasses/advanced_players_guide/bones') };
const NEW = Object.keys(MYSTERIES).filter((m) => m !== 'old');
const GIFTS = all('feats/player_core_2', 'whispers_of_weakness oracular_warning nudge_the_scales foretell_harm glean_lore divine_aegis domain_acumen meddling_futures knowledge_of_shapes thousand_visions');
const LATER = all('feats/player_core_2', 'advanced_revelation gifted_power spiritual_sense water_walker');
const SPELLS = all('spells/player_core', 'goblin_pox mask_of_terror guidance bane fear fireball');
const DOMAINS = all('domains/player_core', 'death sun');
const DEITIES = all('deities/player_core', 'urgathoa_the_pallid_princess abadar_master_of_the_first_vault');
const ADAPTED = read('feats/player_core/adapted_cantrip');
const GEAR = all('weapons/player_core', 'fist dagger shortbow');
const published = new Map([CLASS, ADAPTED, ...[MYSTERIES, GIFTS, LATER, SPELLS, DOMAINS, DEITIES, GEAR].flatMap(Object.values)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref), { variant: ref.variant }) : ownRecord(ref));
const id = (n) => `01JG4ZK000000000000000${String(n).padStart(4, '0')}`;
const at = (feature) => `${id(2)}/${feature}`;

// feats: given outright. more: [slot, pick], the 4th step on. effects: a homemade record's. steps: more, after the rest.
function oracle({ level = 1, mystery = 'bones', more = [], feats = [], equip = [], effects = [], steps = [] } = {}) {
  const picks = [['root/level', { number: level }], ['root/class', refOf(CLASS)], ...(mystery ? [[at('mystery/mystery'), refOf(MYSTERIES[mystery])]] : []), ...more];
  const r = withPrerequisites(build(ROOT, [...picks.map(([slot, pick]) => ({ kind: 'choice', params: { slot, pick } })),
    ...(effects.length ? [{ kind: 'give', params: { record: { json: { name: 'Homemade', effects } } } }] : []),
    ...feats.map((f) => ({ kind: 'give', params: { record: refOf(f) } })), ...equip.map((w) => ({ kind: 'equip', params: { item: refOf(w) } })), ...steps].map((s, i) => ({ id: id(i + 1), v: 1, ...s })), recordFor, { registry: REGISTRY, lists: LISTS }));
  return Object.assign(r, { n: (x, ...on) => r.graph.view(on.map((situation) => ({ situation }))).resolve(x), doc: () => characterDocument(r, { name: 'X' }) });
}
const wrong = (r) => r.marks.filter((m) => !['empty', 'unfilled', 'missing', 'homemade', 'given'].includes(m.code)).map((m) => `${m.code}: ${m.reason ?? m.text ?? ''}`);
const unread = (r) => r.not_encoded.flatMap((x) => x.rules);
const texts = (r) => Object.fromEntries((r.doc().json.stat_block.defense.automatic_abilities ?? []).map((a) => [a.name, a.text]));
const bound = (value, ...rest) => ({ conditions: [{ name: 'cursebound', value }, ...rest] });
// A sheet in play: numbers by node, what changed each, its weaknesses and its switches.
function look(r, options) {
  const { drawn, paths, switches } = play(r, options);
  const by = (node) => Object.entries(paths).filter(([, p]) => p.node === node);
  const get = (pointer) => pointer.split('/').slice(1).reduce((o, k) => o?.[k.replaceAll('~1', '/')], drawn);
  return { switches, paths, drawn, n: (node) => get(by(node)[0]?.[0] ?? '/none'), parts: (node) => by(node)[0]?.[1].play?.parts,
    weak: Object.fromEntries((drawn.stat_block.defense.hitpoints[0].weaknesses ?? []).map((w) => [w.name, w.value])) };
}
const tiers = (r, f) => [0, 1, 2, 3, 4].map((v) => f(look(r, bound(v))));

test('the class: every named feature at its printed level, its ranks, and nothing left unread', () => {
  const own = overlayFor({ entry_id: CLASS['entry-id'] });
  const SHARED = ['ancestry and background', 'attribute boosts', 'initial proficiencies', 'skill feats', 'oracle feats', 'general feats', 'skill increases', 'ancestry feats'];
  assert.deepEqual(own.grants.map((g) => `${ownRecord(g.ref).name} ${g.level}`.toLowerCase()).sort(), CLASS.class.features.filter((f) => !SHARED.includes(f.name.toLowerCase())).map((f) => `${f.name} ${f.level}`.toLowerCase()).sort());
  const ranks = (level) => { const r = oracle({ level }); return ['perception', 'saves.fortitude', 'saves.reflex', 'saves.will', 'weapons.simple', 'weapons.unarmed', 'armor.light', 'armor.unarmored', 'spellcasting.oracle', 'class_dc'].map((n) => r.n(`rank.${n}`)).join(''); };
  assert.deepEqual([1, 7, 9, 11, 13, 15, 17, 19].map(ranks), ['1112111111', '1113111121', '1213111121', '2213221121', '2223222221', '2223222231', '2224222231', '2224222241']);
  for (const mystery of NEW) for (const level of [1, 20]) { const r = oracle({ level, mystery }); assert.deepEqual([wrong(r), unread(r)], [[], []], `${mystery} ${level}`); }
});

test('the repertoire: five cantrips and a spell for each slot to pick, the granted ones on top; slots from the table', () => {
  // Each rank's picks are its slots, at every level.
  const { choices } = ownRecord({ id: 'pf2e:class-feature:oracle:spell-repertoire' });
  const picks = (level, rank) => choices.filter((c) => c.level <= level && c.adds?.rank === rank).reduce((n, c) => n + c.count, 0);
  for (let level = 1; level <= 20; level += 1) { const o = oracle({ level }); for (let rank = 1; rank <= 9; rank += 1) assert.equal(picks(level, rank), o.n(`spellcasting.oracle.slots.${rank}`), `level ${level}, rank ${rank}`); }
  const slots = (r) => r.open.filter((s) => s.includes('/repertoire-')).map((s) => s.split('/').at(-1));
  assert.deepEqual([slots(oracle()), slots(oracle({ level: 3 }))], [['repertoire-cantrips', 'repertoire-level-1'], ['repertoire-cantrips', 'repertoire-level-1', 'repertoire-level-2', 'repertoire-level-3']]);
  const r = oracle({ level: 5 });
  assert.deepEqual([r.n('spellcasting.oracle.cantrip_picks'), [1, 2, 3].map((n) => r.n(`spellcasting.oracle.slots.${n}`)), r.n('focus_points')], [5, [4, 4, 3], 1]);
  const known = (level, mystery) => oracle({ level, mystery }).held['spellcasting.oracle.learned'].map((e) => e.name.toLowerCase()).sort();
  assert.deepEqual([known(1, 'bones'), known(5, 'bones'), known(20, 'tempest')], [['grim tendrils', 'void warp'], ['false vitality', 'ghostly weapon', 'grim tendrils', 'void warp'], ['chain lightning', 'electric arc', 'hydraulic torrent', 'thunderstrike']]);
  assert.deepEqual(oracle().held['spells.focus'].map((e) => [e.name, e.block]), [['soul siphon', 'Oracle Revelation Spells']]);
});

test('each mystery: its skill, its oracle feat and its curse in words', () => {
  const SKILLS = { ancestors: 'society', battle: 'athletics', bones: 'medicine', cosmos: 'nature', flames: 'acrobatics', life: 'medicine', lore: 'occultism', tempest: 'nature', ash: 'occultism', blight: 'nature', time: 'occultism' };
  for (const m of NEW) {
    const r = oracle({ mystery: m });
    assert.equal(r.n(`rank.skills.${SKILLS[m]}`), 1, m);
    const feat = MYSTERIES[m].subclass.sections.find((s) => s.name === 'Oracle Feat').text.trim();
    assert.ok(r.applications.some((a) => a.how === 'granted' && a.record.type === 'feat' && a.record.name === feat), `${m}: ${feat}`);
    assert.ok(Object.keys(texts(r)).some((n) => n.startsWith('Curse of ')), m);
  }
  assert.match(texts(oracle())['Curse of Living Death'], /Cursebound 1: You gain weakness 2 .* Cursebound 4: /);
  assert.match(texts(oracle())['Oracular Curse'], /by any means other than Refocusing/);
  const lore = oracle({ mystery: 'lore', more: [[`${id(3)}/lore`, { value: 'akashic_lore' }]] });
  assert.deepEqual([wrong(lore), lore.n('rank.skills.akashic_lore')], [[], 1]);
  const healing = (level) => Object.entries(texts(oracle({ level, mystery: 'life' }))).filter(([n]) => n === 'Healing while cursebound').map(([, t]) => t);
  assert.deepEqual([healing(1), healing(7)].map((x) => [x.length, /restores (\d+) fewer/.exec(x[0])[1]]), [[1, '1'], [1, '7']]);
  const old = oracle({ mystery: 'old' });
  assert.ok(unread(old).some((l) => /before the remaster/.test(l)) && unread(old).some((l) => /^Bones: Curse of Living Death/i.test(l)), unread(old).join('\n'));
});

test('the curse: each tier replaces the last, with its own bonus type', () => {
  const bones = oracle({ level: 5 });
  assert.deepEqual(tiers(bones, (x) => [x.weak, x.n('saves.fortitude') - bones.n('saves.fortitude')]), [[{}, 0], [{ vitality: 2, void: 2 }, 0], [{ vitality: 2, void: 2 }, -1], [{ vitality: 10, void: 10 }, -1], [{ vitality: 10, void: 10 }, -2]]);
  assert.deepEqual(look(bones, bound(3)).parts('weaknesses.void').map((p) => [p.condition, p.value]), [['cursebound', 10]]);
  const battle = oracle({ level: 5, mystery: 'battle' });
  assert.deepEqual(tiers(battle, (x) => x.weak), [{}, { spells: 2 }, { spells: 2 }, { spells: 5 }, { spells: 5 }]);
  const spells = { ...bound(4), on: [{ against: 'spells' }] };
  assert.deepEqual([look(battle, bound(4)).n('saves.will'), look(battle, spells).n('saves.will')], [battle.n('saves.will'), battle.n('saves.will') - 2]);
  const lore = oracle({ mystery: 'lore', level: 5 });
  const dc = 'spellcasting.oracle.dc';
  assert.deepEqual(tiers(lore, (x) => [x.n('perception') - lore.n('perception'), x.n('saves.will') - lore.n('saves.will'), x.n(dc) - lore.n(dc)]), [[0, 0, 0], [-1, -1, 0], [-2, -2, 0], [-3, -3, 0], [-4, -4, -1]]);
  const tempest = oracle({ mystery: 'tempest', level: 5, equip: [GEAR.shortbow, GEAR.dagger] });
  const bow = `strikes.${id(4)}.ranged.attack`;
  const knife = `strikes.${id(5)}.melee.attack`;
  assert.deepEqual(tiers(tempest, (x) => [x.weak.electricity ?? 0, x.n(bow) - tempest.n(bow), x.n(knife) - tempest.n(knife)]), [[0, 0, 0], [2, 0, 0], [2, -2, 0], [10, -2, 0], [10, -2, 0]]);
  const speed = (v) => play(oracle({ mystery: 'tempest', effects: [{ target: 'speed', value: 25 }] }), bound(v)).drawn.stat_block.offense.speed.movement[0].value;
  assert.deepEqual([3, 4].map(speed), [25, 15]);
  const spell = (on) => look(tempest, { ...bound(2), on }).n('spellcasting.oracle.attack');
  assert.equal(spell([]) - spell([{ situation: 'with a ranged spell attack' }]), 2);
  const blight = oracle({ mystery: 'blight', level: 5 });
  assert.deepEqual(tiers(blight, (x) => x.weak.poison ?? 0), [0, 2, 2, 10, 10]);
});

test("the curse through another condition: clumsy's own rules, once with a clumsy from elsewhere, named as the curse's", () => {
  const r = oracle({ mystery: 'ancestors', level: 5, equip: [GEAR.dagger], effects: [{ target: 'boosts.dex', value: 3 }] });
  const ac = (...c) => look(r, { conditions: c }).n('ac') - r.n('ac');
  const C = (value) => ({ name: 'cursebound', value });
  const clumsy = (value) => ({ name: 'clumsy', value });
  assert.deepEqual([ac(C(2)), ac(clumsy(1), C(2)), ac(C(1), clumsy(3)), ac(C(2), clumsy(2))], [-2, -2, -3, -2]);
  const knife = `strikes.${id(5)}.melee.attack`;
  assert.equal(look(r, bound(2)).n(knife), look(r, { conditions: [clumsy(2)] }).n(knife), 'a finesse attack');
  const named = (...c) => look(r, { conditions: c }).parts('saves.reflex').filter((p) => p.value).map(({ condition, as }) => [condition, as]);
  assert.deepEqual([named(C(2)), named(clumsy(2), C(1))[0]], [[['cursebound', 'clumsy']], ['clumsy', undefined]]);
  // On a tie, the host's, in either order (521-Architect).
  for (const pair of [[clumsy(2), C(2)], [C(2), clumsy(2)]]) {
    assert.deepEqual([ac(...pair), look(r, { conditions: pair }).n(knife) - r.n(knife), look(r, { conditions: pair }).n('saves.reflex') - r.n('saves.reflex')], [-2, -2, -2]);
    assert.deepEqual(named(...pair)[0], ['clumsy', undefined]);
  }
  const cosmos = oracle({ mystery: 'cosmos', level: 5, equip: [GEAR.dagger], effects: [{ target: 'boosts.str', value: 3 }] });
  const melee = `strikes.${id(5)}.melee`;
  const hit = (...conditions) => {
    const { n, paths } = look(cosmos, { conditions });
    const lost = Object.entries(paths).filter(([k]) => /damage\/0\/formula$/.test(k)).map(([, p]) => p).find((p) => p.node.startsWith(melee)).play.parts.filter((q) => q.condition);
    return [n(`${melee}.attack`) - cosmos.n(`${melee}.attack`), lost.filter((q) => !q.dropped).reduce((s, q) => s + q.value, 0)];
  };
  const weak = (value) => ({ name: 'enfeebled', value });
  assert.deepEqual([hit(C(2)), hit(weak(2)), hit(C(2), weak(1)), hit(C(2), weak(2)), hit(C(2), weak(3))], [[-2, -2], [-2, -2], [-2, -2], [-2, -2], [-3, -3]], 'enfeebled once on a finesse Strike');
  const cs = (o) => look(cosmos, o);
  assert.deepEqual([cs(bound(3)).n('skills.athletics') - cosmos.n('skills.athletics'), cs({ ...bound(3), on: [{ against: 'forced movement' }] }).n('saves.reflex') - cosmos.n('saves.reflex')], [-3, -3]);
});

test('a suppressed resistance is not shown, and comes back without the curse', () => {
  const resists = (mystery, type, v) => { const r = oracle({ mystery, effects: [{ target: `resistances.${type}`, value: 5, bonus_type: 'resistance' }] }); return play(r, bound(v)).drawn.stat_block.defense.hitpoints[0].resistances?.map((x) => x.name) ?? []; };
  assert.deepEqual([resists('bones', 'void', 0), resists('bones', 'void', 1), resists('flames', 'fire', 1), resists('tempest', 'electricity', 1)], [['void'], [], [], ['electricity']]);
});

test('play says who can be cursebound, and how far; on anyone else it changes nothing', () => {
  const s = (r, o) => play(r, o).switches;
  assert.deepEqual([1, 11, 17].map((level) => s(oracle({ level }), {}).cursebound), [{ max: 2, value: 0 }, { max: 3, value: 0 }, { max: 4, value: 0 }]);
  assert.deepEqual(s(oracle(), bound(3)).cursebound, { max: 2, value: 3 }, 'past the maximum is applied as passed');
  const cut = (app) => ({ kind: 'cross', params: { on: { app } } });
  for (const r of [oracle({ mystery: 'old' }), oracle({ mystery: null }), oracle({ level: 11, steps: [cut(at('mystery/oracular-curse'))] }), oracle({ steps: [cut(id(3))] })]) {
    const { switches, drawn } = play(r, bound(2));
    assert.deepEqual([switches.cursebound, switches.unused], [undefined, [{ condition: 'cursebound' }]]);
    assert.deepEqual(drawn, play(r).drawn);
  }
  assert.ok(!VALUED_CONDITIONS.includes('cursebound'));
  assert.equal(gaining(oracle(), 'cursebound', 1).value, 1);
  for (const value of [-1, 1.5, undefined]) assert.throws(() => play(oracle(), bound(value)), /Cursebound needs a whole number/);
  assert.ok(!JSON.stringify(oracle().doc().json).includes('"cursebound"'), 'not in the file');
});

test("Divine Access: a deity with one of the mystery's domains, and only its spells", () => {
  const deity = (d, ...more) => oracle({ level: 11, more: [[at('divine-access/deity'), refOf(d)], ...more.map((s) => [at('divine-access/spells'), refOf(s)])] });
  const urgathoa = DEITIES.urgathoa_the_pallid_princess;
  const r = deity(urgathoa, SPELLS.goblin_pox);
  assert.deepEqual([wrong(r), unread(r)], [[], []]);
  assert.ok(r.held['spellcasting.oracle.learned'].some((e) => e.name === 'Goblin Pox'));
  assert.deepEqual([r.n('rank.weapons.favored'), r.held['deity.font'] ?? [], Object.keys(texts(r)).includes('Anathema')], [0, [], false], 'nothing else of the deity');
  const { character } = r.doc().json;
  assert.ok(character.class && !character.deities, 'not a deity the character follows');
  // Nor is its weapon the favored one, when something else gives that rank.
  const ranked = oracle({ level: 11, more: [[at('divine-access/deity'), refOf(urgathoa)]], effects: [{ target: 'rank.weapons.favored', op: 'rank', value: 2 }] });
  assert.ok(ranked.n('rank.weapons.favored') === 2 && !JSON.stringify(ranked.doc().json).includes('"favored_weapon":{'));
  assert.match(wrong(deity(DEITIES.abadar_master_of_the_first_vault)).join(), /^off_list: grants none of your mystery’s domains/);
  assert.match(wrong(deity(urgathoa, SPELLS.bane)).join(), /^off_list: not a spell that deity grants/);
  assert.match(wrong(deity(urgathoa, SPELLS.mask_of_terror)).join(), /^off_list: level 7/, 'once you can cast that rank');
});

test('the feats: what each changes', () => {
  const gain = (feat, x, ...s) => { const r = oracle({ level: 4, feats: [GIFTS[feat]] }); return r.n(x, ...s) - r.n(x); };
  const fist = 'strikes.root/fist.melee.attack';
  assert.equal(gain('whispers_of_weakness', fist, 'with Whispers of Weakness, on your next attack against that foe this turn'), 2);
  assert.deepEqual([gain('divine_aegis', 'saves.will', 'with Divine Aegis, against non-divine magical effects'), gain('divine_aegis', 'saves.will', 'with Divine Aegis, against divine effects')], [1, -1]);
  const W = 'with Meddling Futures (Warrior)';
  assert.deepEqual([gain('meddling_futures', fist, W), gain('meddling_futures', 'strikes.root/fist.melee.damage.0.flat', W), gain('meddling_futures', 'strikes.root/fist.melee.damage.0.flat', W, `${W}, while at least cursebound 3`), gain('meddling_futures', 'skills.stealth', 'with Meddling Futures (Adept)')], [1, 2, 6, 1]);
  // Nudge the Scales' side, for the day.
  const side = (value) => JSON.stringify(oracle({ more: [[`${id(3)}/oracle-feat/side`, { value }]] }).doc().json.stat_block.defense.hitpoints[0].automatic_abilities ?? []);
  assert.deepEqual([side('death').includes('void healing'), side('life').includes('void healing')], [true, false]);
  const domain = (d) => oracle({ level: 2, more: [[at('oracle-feat-2'), refOf(GIFTS.domain_acumen)], [`${id(4)}/domain`, refOf(d)]] });
  const r = domain(DOMAINS.death);
  assert.deepEqual([wrong(r), r.n('focus_points'), [...new Set(r.held['spells.focus'].map((e) => e.block))]], [[], 2, ['Oracle Revelation Spells']]);
  assert.match(wrong(domain(DOMAINS.sun)).join(), /^off_list: not one of your mystery's domains/);
  for (const f of Object.values(GIFTS)) assert.deepEqual(unread(oracle({ level: 4, feats: [f] })), [], f.name);
});

test('Meddling Futures (the Wanderer) adds to the Speeds the character has, and makes none', () => {
  const r = oracle({ level: 4, feats: [GIFTS.meddling_futures], effects: [{ target: 'speed', value: 25 }, { target: 'speed.fly', value: 30 }, { target: 'speed.swim', value: 15 }] });
  const on = (...situations) => Object.fromEntries(play(r, { on: situations.map((situation) => ({ situation })) }).drawn.stat_block.offense.speed.movement.map((m) => [m.movement_type, m.value]));
  const W = 'with Meddling Futures (Wanderer)';
  assert.deepEqual([on(), on(W), on(W, `${W}, while at least cursebound 3`)], [{ walk: 25, fly: 30, swim: 15 }, { walk: 35, fly: 40, swim: 15 }, { walk: 45, fly: 50, swim: 15 }]);
  // Encumbered, its -10 cancels the bonus, and the least a penalty leaves (5 feet) isn't a climb or burrow Speed (521-Architect).
  const { drawn } = play(r, { on: [{ situation: W }], conditions: [{ name: 'encumbered' }] });
  assert.deepEqual(drawn.stat_block.offense.speed.movement.map((m) => [m.movement_type, m.value]), [['walk', 25], ['swim', 5], ['fly', 30]]);
});

test('signature spells take a granted spell, Oracular Clarity two 10th-rank spells, and Adapted Cantrip an Oracle', () => {
  const grim = oracle().held['spellcasting.oracle.learned'].find((e) => e.name.toLowerCase() === 'grim tendrils');
  const r = oracle({ level: 3, more: [[at('signature-spells/signature-1'), { value: grim.id }]] });
  assert.deepEqual(wrong(r), []);
  assert.ok(r.picks.some((p) => p.value === grim.id));
  const top = oracle({ level: 19 });
  assert.ok(top.open.includes(at('oracular-clarity/repertoire-level-19')));
  assert.equal(top.n('spellcasting.oracle.slots.10'), 1);
  const adapted = oracle({ feats: [ADAPTED] });
  assert.equal(adapted.n('spellcasting.oracle.cantrip_picks'), 4);
  assert.match(unread(adapted).join(), /only a Bard, Cleric, Druid, Oracle, /);
});

test('the Ash and Time curses, number by number', () => {
  const ash = oracle({ mystery: 'ash', level: 5, equip: [GEAR.shortbow], effects: [{ target: 'speed', value: 25 }, { target: 'resistances.fire', value: 5, bonus_type: 'resistance' }] });
  const bow = `strikes.${id(5)}.ranged.attack`;
  assert.deepEqual(tiers(ash, (x) => [x.weak.fire ?? 0, x.n(bow) - ash.n(bow), x.drawn.stat_block.offense.speed.movement[0].value, x.drawn.stat_block.defense.hitpoints[0].resistances?.length ?? 0]), [[0, 0, 25, 1], [2, 0, 25, 0], [2, -2, 25, 0], [10, -2, 25, 0], [10, -2, 15, 0]]);
  const time = oracle({ mystery: 'time' });
  const against = (node, text) => [1, 4].map((v) => look(time, { ...bound(v), on: [{ against: text }] }).n(node) - time.n(node));
  assert.deepEqual([against('ac', 'attacks from reactions or free actions'), against('saves.will', 'effects that would make you fatigued or slowed')], [[-1, -4], [-1, -4]]);
  assert.equal(look(time, bound(4)).n('ac'), time.n('ac'));
});

// Levels 6 to 10 (fc82.99), each in its own level's slot.
const later = (name, o = {}) => oracle({ level: 10, ...o, more: name ? [[at(`oracle-feat-${LATER[name].feat.level}`), refOf(LATER[name])]] : [] });

test('levels 6 to 10: each is read and in its slot with no mark, and what it says is print\'s', () => {
  const plain = (x) => x.replace(/[*\u2019]/g, (c) => (c === '*' ? '' : "'")).replace(/\s+/g, ' ');
  for (const [k, f] of Object.entries(LATER)) {
    const r = later(k);
    assert.deepEqual([wrong(r), unread(r)], [[], []], k);
    const said = texts(r)[f.name];
    assert.equal(said === undefined, k === 'advanced_revelation', k);
    for (const s of (said ?? '').split(/(?<=\.) /).filter(Boolean)) assert.ok(plain(`${f.feat.text} ${f.feat.special ?? ''}`).includes(plain(s)), `${k}: ${s}`);
  }
});

test('Advanced Revelation: each mystery\'s advanced spell, and a Focus Point with it', () => {
  for (const mystery of NEW) {
    const printed = MYSTERIES[mystery].subclass.sections.find((s) => s.name === 'Revelation Spells');
    const [first, next] = ['initial', 'advanced'].map((w) => new RegExp(`${w}: \\*([^*]+)\\*`).exec(printed.text)[1]);
    const foci = (r) => [r.held['spells.focus'].map((e) => e.name).sort(), r.n('focus_points')];
    assert.deepEqual([foci(later(null, { mystery })), foci(later('advanced_revelation', { mystery }))], [[[first], 1], [[first, next].sort(), 2]], mystery);
    assert.equal(later('advanced_revelation', { mystery }).held['spells.focus'].find((e) => e.name === next).aonid, printed.links.find((l) => l.name === next).aonid);
  }
});

test('Gifted Power: one more slot of the highest rank, for the mystery\'s granted spells only', () => {
  const extra = (r) => r.doc().json.character.spellcasting[0].extra_slots;
  for (const mystery of NEW) {
    const printed = MYSTERIES[mystery].subclass.sections.find((s) => s.name.startsWith('Granted'));
    const [slot, ...rest] = extra(later('gifted_power', { mystery }));
    assert.deepEqual([slot.name, slot.slots, slot.rank, rest], ['Gifted Power', 1, 5, []], mystery);
    const ranked = [...printed.text.matchAll(/(\d)(?:st|nd|rd|th):? \*([^*]+)\*/g)].filter((m) => Number(m[1]) <= 5).map((m) => m[2]);
    assert.deepEqual([slot.spells.map((s) => s.name), ranked.length > 0], [ranked, true], mystery);
    assert.equal(extra(later(null, { mystery })), undefined);
  }
  // The Blight's toxic cloud is 5th rank, so it's in the slot from 9th level.
  const cloud = (level) => extra(oracle({ level, mystery: 'blight', more: [[at('oracle-feat-6'), refOf(LATER.gifted_power)]] }))[0].spells.some((s) => s.name === 'toxic cloud');
  assert.deepEqual([6, 8, 9].map(cloud), [false, false, true]);
  assert.deepEqual([later('gifted_power').n('spellcasting.oracle.slots.5'), later(null).n('spellcasting.oracle.slots.5')], [4, 4], 'not in the count of the repertoire\'s picks');
});
