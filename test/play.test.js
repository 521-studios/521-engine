// fc82.21 (b): play(), the sheet for play (521-Architect's design on the bead, item 10). Node-only, as the fixture replay
// is (it md5s refs and reads files); switches.test.js covers the DAG parts in goja, and the bench runs play() there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { characterDocument, play } from '../pf2e/character.js';
import { RECORDS, MODULES, REFS } from './fixtures/character/pf2e-records.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const F1 = read('../schemas/examples/pf2e-fighter-1.json');
const byKey = new Map(RECORDS.map((r) => [r.source?.game_id ?? r.id, r]));
const ROOT = byKey.get('pf2e:rules:character');
const REGISTRY = new Registry();
for (const [id, fn] of Object.entries(MODULES)) REGISTRY.addModule(id, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: ['common', 'draconic', 'dwarven', 'elven', 'gnomish'] };
const give = (id, record) => ({ kind: 'give', id, v: 1, params: { record } });
const G = (n) => `01JG4ZG00000000000000000${String(n).padStart(2, '0')}`;
const SWORD = REFS.longsword.game_id;
const sword = byKey.get(SWORD);
const SW = F1.steps.find((s) => s.params.item?.game_id === SWORD).id;
const D = `strikes.${SW}.melee.damage`;
// F1, with extra steps, and the longsword's record given more effects (runes aren't in 0.1: fixture records stand in).
const built = (extra = [], swordEffects = [], more = {}) => {
  const swap = { ...more, ...(swordEffects.length ? { [SWORD]: { ...sword, effects: [...sword.effects, ...swordEffects] } } : {}) };
  const r = build(ROOT, [...F1.steps, ...extra], (ref) => swap[ref.game_id ?? ref.lab?.id ?? ref.id] ?? byKey.get(ref.game_id ?? ref.id), { registry: REGISTRY, lists: LISTS });
  assert.equal(r.status, 'done');
  assert.deepEqual(r.marks.filter((m) => m.kind === 'fault'), [], 'a fixture mistake (two appends from one record) would drop a Strike quietly');
  return r;
};
const at = (paths, node) => Object.entries(paths).filter(([, p]) => p.node === node);
const firstStrike = (doc) => doc.stat_block.offense.offensive_actions[0].attack;
const VITALIZING = { target: 'strikes.{app}.melee.damage', op: 'append', against: 'undead', value: { count: 1, die: 6, type: 'vitality', persistent: true } };

test('play with nothing set is the document: same json, no play or off in paths', () => {
  const r = built();
  const doc = characterDocument(r, { name: 'X' });
  const p = play(r, { name: 'X' });
  assert.deepEqual(p.drawn, doc.json);
  assert.deepEqual(p.paths, doc.paths);
  assert.deepEqual(p.switches, { situations: [], damage_types: [{ type: 'bludgeoning', on: true }, { type: 'slashing', on: true }], unused: [] });
});

test('a situational +1 Dexterity, on, reaches AC and the saves with an empty play.parts; a homemade one is red only while on', () => {
  const r = built([give(G(1), { json: { name: 'Cat eyes', effects: [{ target: 'attributes.dex', value: 1, situation: 'in dim light' }] } })]);
  const before = JSON.stringify(characterDocument(r, { name: 'X' }));
  const off = play(r);
  const on = play(r, { on: [{ situation: 'in dim light' }] });
  const [[dex, d]] = at(on.paths, 'attributes.dex');
  const [part] = d.play.parts;
  assert.ok(part.source.endsWith(`@${G(1)}`), part.source);
  assert.deepEqual(d.play, { from: r.graph.resolve('attributes.dex'), parts: [{ source: part.source, value: 1, situation: 'in dim light' }] });
  assert.equal(at(on.paths, 'ac')[0][1].play.from + 1, r.graph.view([{ situation: 'in dim light' }]).resolve('ac'));
  for (const n of ['ac', 'saves.reflex']) assert.deepEqual(at(on.paths, n)[0][1].play.parts, [], `${n}: the change came through Dexterity`);
  assert.equal(at(on.paths, 'saves.will')[0][1].play, undefined, 'Will reads Wisdom');
  assert.ok(d.rule, 'red while on');
  assert.equal(at(off.paths, 'attributes.dex')[0][1].rule, undefined, 'not red while off');
  assert.equal(at(off.paths, 'attributes.dex')[0][1].play, undefined);
  assert.equal(on.drawn.stat_block.defense.ac.value, off.drawn.stat_block.defense.ac.value + 1);
  assert.equal(dex, '/stat_block/statistics/dex');
  assert.deepEqual(on.switches.situations, [{ situation: 'in dim light', on: true, sources: [d.play.parts[0].source] }]);
  assert.equal(JSON.stringify(characterDocument(r, { name: 'X' })), before, 'the exported document is the same after play()');
});

test('vitalizing: off by default, on, and on with vitality turned off; the drawn Strike lists it either way, never as a note', () => {
  const r = built([], [VITALIZING]);
  const doc = characterDocument(r, { name: 'X' });
  assert.deepEqual(firstStrike(doc.json).damage.map((c) => [c.formula, c.damage_type, c.notes]), [['1d8+4', 'slashing', '+1d6 persistent vitality vs. undead']]);
  const pointer = (p) => Object.keys(p.paths).filter((k) => k.startsWith('/stat_block/offense/offensive_actions/0/attack/damage/')).sort();
  const off = play(r);
  assert.deepEqual(firstStrike(off.drawn).damage.map((c) => [c.formula, c.damage_type, c.persistent, c.notes]), [['1d8+4', 'slashing', undefined, undefined], ['1d6', 'vitality', true, undefined]]);
  assert.deepEqual(pointer(off).map((k) => off.paths[k].off), [undefined, { against: 'undead' }]);
  const on = play(r, { on: [{ against: 'Undead' }] });
  assert.deepEqual(pointer(on).map((k) => on.paths[k].off), [undefined, undefined]);
  assert.deepEqual(on.switches.situations, [{ against: 'undead', on: true, sources: [`${sword.id}@${SW}`] }]);
  const dark = play(r, { on: [{ against: 'undead' }], off: ['vitality'] });
  assert.deepEqual(pointer(dark).map((k) => dark.paths[k].off), [undefined, { type: 'vitality' }]);
  assert.deepEqual(dark.switches.damage_types, [{ type: 'bludgeoning', on: true }, { type: 'slashing', on: true }, { type: 'vitality', on: false }]);
  assert.deepEqual(characterDocument(r, { name: 'X' }), doc);
});

test('holy: 1d4 spirit becomes 2d4 in one component, with play.from and the keyed line', () => {
  const r = built([], [{ target: 'strikes.{app}.melee.damage', op: 'append', value: { count: 1, die: 4, type: 'spirit' } },
    { target: `strikes.{app}.melee.damage.${sword.id}@{app}.count`, value: 1, against: 'unholy targets' }]);
  const p = play(r, { on: [{ against: 'unholy targets' }] });
  assert.deepEqual(firstStrike(p.drawn).damage.map((c) => [c.formula, c.damage_type, c.notes]), [['1d8+4', 'slashing', undefined], ['2d4', 'spirit', undefined]]);
  const k = '/stat_block/offense/offensive_actions/0/attack/damage/1/formula';
  assert.deepEqual(p.paths[k].play, { from: '1d4', parts: [{ source: `${sword.id}@${SW}`, value: 1, against: 'unholy targets' }] });
  assert.deepEqual(firstStrike(play(r).drawn).damage[1].notes, '2d4 vs. unholy targets', 'off, it is a note as in the document');
});

test('fire off covers persistent fire on every Strike, and touches no other number', () => {
  const r = built([give(G(1), { json: { name: 'Burning', effects: [{ target: 'strikes.*.*.damage', op: 'append', value: { count: 1, die: 4, type: 'fire', persistent: true } }] } })],
    [{ target: 'strikes.{app}.melee.damage', op: 'append', value: { count: 1, die: 6, type: 'fire' } }]);
  const p = play(r, { off: ['fire'] });
  const fire = Object.entries(p.paths).filter(([k]) => k.endsWith('/formula')).map(([k, x]) => [k, x.off]);
  const types = Object.fromEntries(p.drawn.stat_block.offense.offensive_actions.flatMap((a, i) => a.attack.damage.map((c, j) => [`/stat_block/offense/offensive_actions/${i}/attack/damage/${j}/formula`, c.damage_type])));
  // The longsword's plain and persistent fire, and the fist's persistent fire.
  assert.deepEqual(fire.filter(([k]) => types[k] === 'fire').map(([k]) => k.split('/')[4]), ['0', '0', '1']);
  for (const [k, off] of fire) assert.deepEqual(off, types[k] === 'fire' ? { type: 'fire' } : undefined, k);
  assert.equal(Object.values(p.paths).some((x) => x.play), false);
});

test('switches: a line kept off the sheet by where offers none; an outstacked one is offered; what isn\'t on the sheet is unused', () => {
  const r = built([give(G(1), { json: { name: 'Hunter', effects: [
    { target: 'strikes.*.*.attack', where: { group: 'hammer' }, value: 2, bonus_type: 'status', against: 'undead' },
    { target: 'strikes.*.*.attack', where: { group: 'sword' }, value: 1, bonus_type: 'status', against: 'dragons' },
    { target: 'strikes.*.*.attack', where: { group: 'sword' }, value: 2, bonus_type: 'status' }] } })]);
  const p = play(r, { on: [{ against: 'dragons' }, { against: 'giants' }], off: ['acid', 'slashing'] });
  assert.deepEqual(p.switches.situations.map((x) => [x.against, x.on]), [['dragons', true]], 'no hammer: no undead switch; dragons is outstacked by the +2 but offered');
  assert.deepEqual(p.switches.unused, [{ against: 'giants' }, { type: 'acid' }]);
  assert.equal(Object.values(p.paths).some((x) => x.play && x.node?.endsWith('.attack')), false, 'outstacked: no number changes');
  assert.deepEqual(p.switches.damage_types.find((t) => t.type === 'slashing'), { type: 'slashing', on: false });
  assert.throws(() => play(r, { on: [{ vs: 'x' }] }), /a switch is/);
  // A host can pass switches.situations back as they are; unused lists each switch and type once.
  assert.deepEqual(play(r, { on: p.switches.situations }).switches.situations, p.switches.situations);
  assert.deepEqual(play(r, { on: [{ against: 'x' }, { against: 'X' }], off: ['acid', 'acid'] }).switches.unused, [{ against: 'x' }, { type: 'acid' }]);
  assert.throws(() => play(r, { off: 'fire' }), /play takes/);
});

test('review of #134: an off keyed component keeps the note of what its own switch makes it; on, the formula is it', () => {
  const r = built([], [VITALIZING, { target: `strikes.{app}.melee.damage.${sword.id}@{app}.count`, value: 1, against: 'undead' }]);
  assert.equal(firstStrike(characterDocument(r, { name: 'X' }).json).damage[0].notes, '+2d6 persistent vitality vs. undead');
  assert.deepEqual(firstStrike(play(r).drawn).damage.map((c) => [c.formula, c.notes]), [['1d8+4', undefined], ['1d6', '2d6 vs. undead']]);
  assert.deepEqual(firstStrike(play(r, { on: [{ against: 'undead' }] }).drawn).damage.map((c) => [c.formula, c.notes]), [['1d8+4', undefined], ['2d6', undefined]]);
});

test('review of #134: a situational land Speed is offered even when its row is left out at 0', () => {
  // An ancestry with no land Speed, as an aquatic one's (the human's effects without its Speed).
  const human = RECORDS.find((x) => x.id === 'pf2e:ancestry:human');
  const fish = { [human.source?.game_id ?? human.id]: { ...human, effects: human.effects.filter((e) => e.target !== 'speed') } };
  const r = built([give(G(1), { json: { name: 'Fish', effects: [{ target: 'speed.swim', value: 20 }, { target: 'speed', value: 10, situation: 'on land' }] } })], [], fish);
  const off = play(r);
  assert.deepEqual(off.drawn.stat_block.offense.speed.movement.map((m) => m.name), ['swim 20 feet']);
  assert.deepEqual(off.switches.situations.map((x) => [x.situation, x.on]), [['on land', false]]);
  const on = play(r, { on: [{ situation: 'on land' }] });
  assert.deepEqual(on.drawn.stat_block.offense.speed.movement.map((m) => m.name), ['10 feet', 'swim 20 feet']);
  assert.deepEqual(on.paths['/stat_block/offense/speed/movement/0/value'].play.from, 0);
});
