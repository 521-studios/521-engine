// Effects active now (fc82.102; 521-Architect's active-effects.md): elixirs, potions and spells passed to play(), on the real root from copies of the published records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { characterDocument, play } from '../pf2e/character.js';
import { activeRecords } from '../pf2e/active.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const SORCERER = read('classes/player_core_2/sorcerer');
const FIST = read('weapons/player_core/fist');
const ITEMS = Object.fromEntries(['player_core_2/antidote', 'player_core_2/antiplague', 'player_core_2/bravos_brew', 'player_core_2/cheetahs_elixir', 'player_core_2/eagle-eye_elixir', 'player_core_2/elixir_of_life', 'player_core_2/shielding_salve', 'player_core_2/tricky_liniment',
  'gm_core/gecko_potion', 'gm_core/potion_of_flying', 'gm_core/potion_of_resistance', 'gm_core/potion_of_swimming', 'gm_core/dragon_turtle_scale', 'player_core_2/cognitive_mutagen', 'player_core_2/sea_touch_elixir',
  ...['bestial', 'drakeheart', 'juggernaut', 'quicksilver', 'serene', 'silvertongue'].map((m) => `player_core_2/${m}_mutagen`)].map((p) => [p.split('/')[1], read(`equipment/${p}`)]));
const SPELLS = Object.fromEntries(['heroism', 'bless', 'courageous_anthem', 'mystic_armor'].map((n) => [n, read(`spells/player_core/${n}`)]));
const published = new Map([SORCERER, FIST, ...Object.values(ITEMS), ...Object.values(SPELLS)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref), { variant: ref.variant }) : ownRecord(ref));
const id = (n) => `01JG4ZH000000000000000${String(n).padStart(4, '0')}`;

const at = (level, effects = [], steps = []) => build(ROOT, [['root/level', { number: level }], ['root/class', refOf(SORCERER)]].map(([slot, pick], i) => ({ kind: 'choice', id: id(i + 1), v: 1, params: { slot, pick } }))
  .concat(effects.length ? [{ kind: 'give', id: id(3), v: 1, params: { record: { json: { name: 'Mine', effects } }, level: 1 } }] : [], steps), recordFor, { registry: REGISTRY, lists: LISTS });
const RESULT = at(5, [{ target: 'attributes.dex', value: 3 }, { target: 'speed', value: 25 }]);
// use(name, grade or rank, more): one entry of active.
const use = (name, which, more = {}) => ({ id: name, ref: refOf(ITEMS[name] ?? SPELLS[name]), ...(typeof which === 'string' ? { variant: which } : which ? { rank: which } : {}), ...more });
const playing = (active, { result = RESULT, ...opts } = {}) => play(result, { active, recordFor, ...opts });
// The number at a node on the sheet.
const number = (sheet, node) => { const [pointer] = Object.entries(sheet.paths).find(([, p]) => p.node === node) ?? []; return pointer?.slice(1).split('/').reduce((o, k) => o?.[k], sheet.drawn); };
const change = (active, node, opts) => number(playing(active, opts), node) - number(playing([], opts), node);
const text = (p) => JSON.stringify(p).replace(/<[^>]+>|\*/g, '');

test('every grade, rank, number and duration is the one print has', () => {
  const words = (b) => [...(b.effects ?? []).filter((e) => Number.isInteger(e.value) && !e.target.startsWith('rank.')).map((e) => e.value), ...(b.effects ?? []).filter((e) => Number.isInteger(e.args?.value)).map((e) => e.args.value)];
  const seen = [];
  for (const p of [...Object.values(ITEMS), ...Object.values(SPELLS)]) {
    const { active } = recordFor(refOf(p));
    if (!active) continue;
    seen.push(p['entry-id']);
    const variants = p.stat_block?.variants ?? [];
    assert.deepEqual(Object.keys(active.grades ?? {}), variants.map((v) => v.name), p.name);
    for (const [i, [name, b]] of Object.entries(active.grades ?? {}).entries()) {
      const own = `${text(p.stat_block.text)} ${text(variants[i].text ?? '')}`;
      for (const n of words(b)) assert.match(own, new RegExp(`(\\+|resistance )${n}\\b|${n}[- ]f(oo|ee)t`), `${name} ${n}`);
      for (const t of [b.duration ?? active.duration, b.once?.healing].filter(Boolean)) assert.ok(own.includes(t) || (t.startsWith('1 ') && own.includes(`next ${t.slice(2)}`)), `${name}: ${t}`);
    }
    if (active.ranks) {
      const own = text(p.spell);
      assert.deepEqual(Object.keys(active.ranks).map(Number), [p.spell.rank, ...p.spell.heightened.map((h) => h.level)], p.name);
      for (const [rank, b] of Object.entries(active.ranks)) { const printed = Number(rank) === p.spell.rank ? own : text(p.spell.heightened.find((h) => h.level === Number(rank))); for (const n of words(b)) assert.match(printed, new RegExp(`\\+${n}\\b`), `${p.name} ${rank}`); }
    }
    if (!active.grades) { assert.ok(text(p).includes(active.duration), p.name); for (const n of words(active)) assert.match(text(p), new RegExp(`\\+${n}\\b`), p.name); }
  }
  assert.deepEqual(seen.sort(), activeRecords().map((r) => r.entry_id).sort());
});

test('an elixir and a spell: the numbers, what changed them, and nothing saved', () => {
  const before = JSON.stringify([RESULT.graph.names().map((n) => RESULT.graph.resolve(n)), characterDocument(RESULT, { name: 'X' })]);
  const sheet = playing([use('cheetahs_elixir', "Cheetah's Elixir (Moderate)"), use('heroism', 7)]);
  const [pointer] = Object.entries(sheet.paths).find(([, p]) => p.node === 'speed');
  assert.deepEqual(sheet.paths[pointer].play.parts.map((x) => [x.active, x.value]), [['cheetahs_elixir', 10]]);
  assert.deepEqual(sheet.switches.active, [{ id: 'cheetahs_elixir', name: "Cheetah's Elixir (Moderate)", duration: '10 minutes' }, { id: 'heroism', name: 'Heroism', duration: '10 minutes' }]);
  for (const node of ['perception', 'saves.will', 'skills.stealth', 'spellcasting.sorcerer.attack']) assert.equal(change([use('heroism', 7)], node), 2, node);
  assert.deepEqual([undefined, 3, 5, 6, 9, 10].map((rank) => change([use('heroism', rank)], 'saves.will')), [1, 1, 1, 2, 3, 3]);
  assert.equal(change([use('heroism')], 'ac'), 0);
  assert.equal(JSON.stringify([RESULT.graph.names().map((n) => RESULT.graph.resolve(n)), characterDocument(RESULT, { name: 'X' })]), before);
  assert.ok(!('active' in playing([]).switches));
  const flier = at(5, [{ target: 'speed', value: 25 }, { target: 'speed.fly', value: 30, bonus_type: 'speed' }]);
  assert.deepEqual(['speed', 'speed.fly'].map((n) => change([use('cheetahs_elixir', "Cheetah's Elixir (Moderate)")], n, { result: flier })), [10, 0], '"Speed" alone is the land Speed');
  assert.equal(playing([{ ...use('heroism'), variant: 'Other' }]).switches.active[0].name, 'Heroism');
});

test('a bonus against something is a switch, and types stack as any other', () => {
  const antidote = use('antidote', 'Antidote (Lesser)');
  const sheet = playing([antidote]);
  assert.ok(sheet.switches.situations.some((s) => s.against === 'poisons' && !s.on));
  assert.deepEqual([change([antidote], 'saves.fortitude'), change([antidote], 'saves.fortitude', { on: [{ against: 'poisons' }] })], [0, 2]);
  const fear = { on: [{ against: 'effects with the fear trait' }] };
  const brew = use('bravos_brew', "Bravo's Brew (Lesser)");
  assert.deepEqual([change([brew], 'saves.will'), change([brew], 'saves.will', fear), change([brew, use('courageous_anthem'), use('heroism')], 'saves.will', fear)], [1, 2, 3], 'item and status add, status and status do not');
  const gear = at(5, [{ target: 'perception', value: 2, bonus_type: 'item' }]);
  assert.deepEqual([[1, 'Lesser'], [3, 'Greater']].map(([, g]) => change([use('eagle-eye_elixir', `Eagle-Eye Elixir (${g})`)], 'perception', { result: gear })), [0, 1]);
});

test('Speeds and resistance: given ones, a copy of the land Speed, and the choice print asks', () => {
  const fly = playing([use('potion_of_flying', 'Potion of Flying')]);
  assert.ok(fly.drawn.stat_block.offense.speed.movement.some((m) => m.movement_type === 'fly' && m.value === 40));
  const swim = (...active) => number(playing(active), 'speed.swim');
  const land = 25;
  assert.deepEqual([swim(use('potion_of_swimming', 'Potion of Swimming')), swim(use('potion_of_swimming', 'Potion of Swimming'), use('cheetahs_elixir', "Cheetah's Elixir (Lesser)")), swim(use('dragon_turtle_scale', 'Dragon Turtle Scale'))], [land, land + 5, Math.floor(land / 2)]);
  const potion = (picks) => use('potion_of_resistance', 'Potion of Resistance (Lesser)', picks ? { picks } : {});
  assert.equal(number(playing([potion({ type: 'fire' })]), 'resistances.fire'), 5);
  for (const picks of [undefined, { type: 'mental' }]) {
    const open = playing([potion(picks)]);
    assert.deepEqual([open.switches.active[0].open.map((c) => c.id), number(open, 'resistances.fire')], [['type'], undefined]);
  }
  const two = playing([{ ...potion({ type: 'fire' }), id: 'a' }, { ...potion({ type: 'cold' }), id: 'b' }]);
  assert.deepEqual([number(two, 'resistances.fire'), number(two, 'resistances.cold'), two.switches.unused], [5, 5, []], 'two potions of two types');
  const unpicked = playing([{ ...potion(), id: 'a' }, { ...potion(), id: 'b' }]).switches;
  assert.deepEqual([unpicked.active.length, unpicked.unused], [2, []], 'they may be two types');
});

test('Mystic Armor: its bonus and its Dexterity cap, by rank, and none of it in armor', () => {
  const dex = (n, suit) => at(5, [{ target: 'attributes.dex', value: n }, ...(suit ? [{ target: 'armor.suit', value: 1 }] : [])]);
  assert.deepEqual([[3, 1], [7, 1], [3, 6], [3, 10]].map(([d, rank]) => change([use('mystic_armor', rank)], 'ac', { result: dex(d) })), [1, -1, 2, 3]);
  assert.deepEqual([1, 4, 6, 8, 10].map((rank) => change([use('mystic_armor', rank)], 'saves.will')), [0, 1, 1, 2, 3]);
  assert.equal(change([use('mystic_armor', 10)], 'ac', { result: dex(7, true) }), 0);
});

test('what happens once, and what counts for nothing says why', () => {
  const life = playing([use('elixir_of_life', 'Elixir of Life (Lesser)')]);
  assert.deepEqual(life.switches.active[0].once, { healing: '3d6+6' });
  const why = (...active) => playing(active).switches.unused;
  assert.deepEqual(why(use('antidote')), [{ active: 'antidote', reason: 'grade needed' }]);
  assert.deepEqual(why(use('antidote', 'Antidote (Huge)')), [{ active: 'antidote', reason: 'grade needed' }]);
  assert.deepEqual(why({ id: 'fist', ref: refOf(FIST) }), [{ active: 'fist', reason: 'no rules yet' }]);
  const twice = (a, b) => [{ ...use('heroism', a), id: 'a' }, { ...use('heroism', b), id: 'b' }];
  assert.deepEqual([why(...twice(3, 6)), why(...twice(6, 3)), why(...twice(3, 3))], [['a'], ['b'], ['b']].map(([x]) => [{ active: x, reason: 'weaker' }]));
  assert.equal(change(twice(3, 6), 'saves.will'), 2);
});

test('a bad list throws, and carrying a potion says it isn\'t counted', () => {
  for (const active of [{}, [null], [{ id: 'a' }], [{ ...use('heroism'), rank: 11 }], [{ ...use('heroism'), id: '' }], [use('heroism'), use('heroism')]]) assert.throws(() => playing(active), /active/);
  assert.throws(() => play(RESULT, { active: [use('heroism')] }), /recordFor/);
  const carried = at(5, [], [{ kind: 'equip', id: id(9), v: 1, params: { item: { ...refOf(ITEMS.antidote), variant: 'Antidote (Lesser)' } } }]);
  assert.match(carried.not_encoded.flatMap((x) => x.rules).join(), /isn't counted until it's used/);
});

// Each mutagen's lines at 5th level, [Lesser, Moderate, Greater, Major], with the drawback in each.
const grades = (name) => ['Lesser', 'Moderate', 'Greater', 'Major'].map((g) => use(name, `${ITEMS[name].name} (${g})`));
const EVERYTHING = at(5, [{ target: 'attributes.dex', value: 3 }, { target: 'speed', value: 25 }, { target: 'rank.skills.deception', op: 'rank', value: 1 }]);
const each = (name, node, opts = {}) => grades(name).map((g) => change([g], node, { result: EVERYTHING, ...opts }));
const recall = { on: [{ situation: 'to Recall Knowledge' }] };

test('each mutagen: benefit and drawback, by grade', () => {
  for (const [name, node, want, opts] of [
    ['bestial_mutagen', 'skills.athletics', [1, 2, 3, 4]], ['bestial_mutagen', 'saves.reflex', [-2, -2, -2, -2]], ['bestial_mutagen', 'skills.stealth', [-2, -2, -2, -2]],
    ['cognitive_mutagen', 'skills.arcana', [1, 2, 3, 4]], ['cognitive_mutagen', 'skills.nature', [0, 0, 0, 0]], ['cognitive_mutagen', 'skills.nature', [1, 2, 3, 4], recall], ['cognitive_mutagen', 'skills.acrobatics', [-2, -2, -2, -2]],
    ['drakeheart_mutagen', 'ac', [3, 4, 5, 6]], ['drakeheart_mutagen', 'perception', [1, 2, 3, 4]], ['drakeheart_mutagen', 'saves.will', [-1, -1, -1, -1]], ['drakeheart_mutagen', 'skills.nature', [-1, -1, -1, -1], recall],
    ['juggernaut_mutagen', 'saves.fortitude', [1, 2, 3, 4]], ['juggernaut_mutagen', 'perception', [-2, -2, -2, -2]],
    ['quicksilver_mutagen', 'speed', [5, 10, 15, 20]], ['quicksilver_mutagen', 'saves.reflex', [1, 2, 3, 4]], ['quicksilver_mutagen', 'saves.fortitude', [-2, -2, -2, -2]],
    ['serene_mutagen', 'saves.will', [1, 2, 3, 4]], ['serene_mutagen', 'saves.will', [2, 3, 4, 4], { on: [{ against: 'mental effects' }] }], ['serene_mutagen', 'spellcasting.sorcerer.attack', [-1, -1, -1, -1]],
    ['silvertongue_mutagen', 'skills.diplomacy', [1, 2, 3, 4]], ['silvertongue_mutagen', 'skills.society', [-2, -2, -2, -2]],
  ]) assert.deepEqual(each(name, node, opts), want, `${name} ${node}`);
  const once = (name) => grades(name).map((g) => playing([g], { result: EVERYTHING }).switches.active[0]);
  assert.deepEqual(once('juggernaut_mutagen').map((e) => e.once.temp_hp), [5, 10, 30, 45]);
  assert.deepEqual(once('quicksilver_mutagen').map((e) => e.once.damage), [10, 10, 10, 10], 'twice your level');
  assert.deepEqual(once('bestial_mutagen').map((e) => e.duration), ['1 minute', '10 minutes', '1 hour', '1 hour']);
});

const strikesOf = (sheet) => sheet.drawn.stat_block.offense.offensive_actions.map(({ attack: a }) => [a.weapon, a.bonus.bonuses, a.damage.map((d) => `${d.formula} ${d.damage_type}`).join()]);
test('Bestial Mutagen gives a claw and jaws for as long as it lasts', () => {
  const fist = strikesOf(playing([]));
  const now = (g) => strikesOf(playing([grades('bestial_mutagen')[g]]));
  // 5th level, trained in unarmed attacks, Strength +0: 7 and the item bonus.
  assert.deepEqual(now(0).slice(0, 2).concat([now(0).at(-1)]).filter(([w]) => w !== 'fist'), [['claw', [8, 4, 0], '1d4 slashing'], ['jaws', [8, 3, -2], '1d6 piercing']]);
  assert.deepEqual([1, 2, 3].map((g) => now(g).filter(([w]) => w !== 'fist').map(([, , d]) => d)), [['2d6 slashing', '2d8 piercing'], ['3d8 slashing', '3d10 piercing'], ['4d8 slashing', '4d10 piercing']]);
  assert.deepEqual(strikesOf(playing([])), fist);
  assert.equal(now(0).length, fist.length + 2);
});

test('attack drawbacks, Dexterity attacks, and a skill you lose or gain', () => {
  const fist = (...active) => strikesOf(playing(active, { result: EVERYTHING })).find(([w]) => w === 'fist');
  const [plain, plainDamage] = [fist()[1][0], fist()[2]];
  assert.deepEqual([fist(grades('cognitive_mutagen')[0])[1][0], fist(grades('quicksilver_mutagen')[1])[1][0]].map((n) => n - plain), [-2, 2], 'the fist is finesse, and Dexterity is the higher');
  const strong = at(5, [{ target: 'attributes.str', value: 3 }]);
  assert.deepEqual(strikesOf(playing([grades('quicksilver_mutagen')[1]], { result: strong })), strikesOf(playing([], { result: strong })), 'not with Strength');
  assert.equal(fist(grades('serene_mutagen')[0])[1][0] - plain, -1, 'every attack roll, not only a spell\'s');
  assert.match(playing([grades('serene_mutagen')[0]]).switches.active[0].text.join(), /can also be read as spell attacks only/);
  assert.deepEqual([plainDamage, fist(grades('serene_mutagen')[0])[2]], ['1d4 bludgeoning', '1d4-1 bludgeoning']);
  const tongue = (picks) => ({ ...grades('silvertongue_mutagen')[0], ...(picks ? { picks } : {}) });
  const open = playing([tongue()], { result: EVERYTHING }).switches.active[0].open[0];
  assert.ok(open.options.includes('deception') && !open.options.includes('thievery'), open.options.join());
  assert.equal(change([tongue({ untrained: 'deception' })], 'skills.deception', { result: EVERYTHING }), 1 - 7);
  const mind = { ...grades('cognitive_mutagen')[2], picks: { trained: 'society' } };
  assert.equal(change([mind], 'skills.society', { result: EVERYTHING }), 3 + 7);
});

test('Drakeheart in armor: the better item bonus, and the lower Dexterity cap', () => {
  const armor = (item, cap) => at(5, [{ target: 'attributes.dex', value: 4 }, { target: 'armor.worn', value: 1 }, { target: 'armor.suit', value: 1 }, { target: 'armor.dex_cap', value: cap }, { target: 'ac', value: item, bonus_type: 'item' }, { target: 'ac', value: Math.min(4, cap), bonus_type: 'ability' }]);
  const [drake] = grades('drakeheart_mutagen');
  assert.deepEqual([[4, 1], [2, 3]].map(([i, c]) => change([drake], 'ac', { result: armor(i, c) })), [0, 1]);
});

test('one polymorph effect at a time, and the Mutagenist\'s two', () => {
  const [[b], [j], [q], sea] = [...['bestial_mutagen', 'juggernaut_mutagen', 'quicksilver_mutagen'].map(grades), use('sea_touch_elixir', 'Sea Touch Elixir (Lesser)')];
  const two = at(13, [{ target: 'alchemy.two_mutagens', value: 1 }, { target: 'speed', value: 25 }]);
  const state = (active, result) => { const { active: on, unused } = playing(active, result ? { result } : {}).switches; return [on.map((e) => (e.benefit === false ? `${e.id[0]}-` : e.id[0])).join(' '), unused.map((u) => `${u.active[0]} ${u.reason}`).join()]; };
  assert.deepEqual([state([b, j]), state([b, sea]), state([use('heroism'), b])], [['j', 'b polymorph'], ['s', 'b polymorph'], ['h b', '']]);
  assert.deepEqual(state([{ ...b, together: true }, j]), ['b j', '']);
  assert.deepEqual([state([b, j], two), state([b, j, q], two), state([b, { ...j, benefit: false }, q], two), state([b, j, sea], two), state([b, sea], two)], [['b j', ''], ['b- j q', ''], ['b j- q', ''], ['b- j- s', ''], ['s', 'b polymorph']]);
  assert.deepEqual(state([b, sea, j], two), ['j', 'b polymorph,s polymorph'], 'each ends the one before it');
  const [major, lesser] = [3, 0].map((i) => ({ ...grades('quicksilver_mutagen')[i], id: `${i}q` }));
  assert.deepEqual([state([major, b, lesser]), state([major, lesser]), state([lesser, major])], [['0', '3 polymorph,b polymorph'], ['3', '0 weaker'], ['3', '0 weaker']]);
  const lost = playing([{ ...b, benefit: false }]);
  assert.equal(strikesOf(lost).length, strikesOf(playing([])).length);
  assert.deepEqual([change([{ ...b, benefit: false }], 'saves.reflex'), change([{ ...b, benefit: false }], 'skills.athletics')], [-2, 0], 'only the drawback');
});

test('two Dexterity caps: the lowest counts', () => {
  const feat = (book, n) => { const p = read(`feats/${book}/${n}`); published.set(p['entry-id'], p); return refOf(p); };
  const gives = (...refs) => refs.map((ref, i) => ({ kind: 'give', id: id(20 + i), v: 1, params: { record: ref, level: 5 } }));
  const [drake, mystic] = [grades('drakeheart_mutagen')[0], use('mystic_armor', 1)];
  const sheet = (refs, active, on = []) => number(playing(active, { result: at(5, [{ target: 'attributes.dex', value: 7 }], gives(...refs)), on }), 'ac');
  const bare = sheet([], []);
  // +4 and a cap of +2; +1 and +5; both, +4 and +2.
  assert.deepEqual([[drake], [mystic], [drake, mystic]].map((a) => sheet([], a) - bare), [4 - 5, 1 - 2, 4 - 5]);
  const [scales, stance] = [feat('player_core_2', 'scaly_hide'), feat('player_core_2', 'mountain_stance')];
  const inStance = [{ situation: 'in Mountain Stance' }];
  // Scaly Hide at 5th: +2 and a cap of +3, cumulative with mystic armor; Mountain Stance: +4 and +0. Drakeheart's +4 is an item bonus beside either, so the higher counts.
  assert.deepEqual([[[scales], []], [[scales], [mystic]], [[scales], [drake]]].map(([f, a]) => sheet(f, a) - bare), [2 - 4, 3 - 4, 4 - 5]);
  assert.deepEqual([[[stance], []], [[stance], [mystic]], [[stance], [drake]], [[scales, stance], []], [[scales, stance], [mystic]]].map(([f, a]) => sheet(f, a, inStance) - bare), [4 - 7, 5 - 7, 4 - 7, 4 - 7, 5 - 7]);
});

test('Serene takes 1 off for each die of every damage a Strike deals', () => {
  const now = playing([grades('serene_mutagen')[0], grades('bestial_mutagen')[3]].map((x) => ({ ...x, together: true })));
  assert.deepEqual(strikesOf(now).filter(([w]) => w !== 'fist').map(([, , d]) => d), ['4d8-4 slashing', '4d10-4 piercing']);
  const poi = read('weapons/pathfinder_151_the_show_must_go_on/fire_poi');
  published.set(poi['entry-id'], poi);
  const armed = at(5, [], [{ kind: 'equip', id: id(9), v: 1, params: { item: refOf(poi) } }]);
  const damage = (active) => strikesOf(playing(active, { result: armed })).find(([w]) => w.includes('poi'))[2];
  assert.deepEqual([damage([]), damage([grades('serene_mutagen')[0]])], ['1d4 bludgeoning,1d4 fire', '1d4-1 bludgeoning,1d4-1 fire']);
});
