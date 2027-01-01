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
  'gm_core/gecko_potion', 'gm_core/potion_of_flying', 'gm_core/potion_of_resistance', 'gm_core/potion_of_swimming', 'gm_core/dragon_turtle_scale', 'player_core_2/cognitive_mutagen'].map((p) => [p.split('/')[1], read(`equipment/${p}`)]));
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
  const words = (b) => [...(b.effects ?? []).filter((e) => Number.isInteger(e.value)).map((e) => e.value), ...(b.effects ?? []).filter((e) => Number.isInteger(e.args?.value)).map((e) => e.args.value)];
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
  assert.deepEqual(why(use('cognitive_mutagen', 'Cognitive Mutagen (Lesser)')), [{ active: 'cognitive_mutagen', reason: 'no rules yet' }]);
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
