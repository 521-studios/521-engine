// fc82.2: list nodes. A record declares { list: true }; an add with an entry adds { id, name?, ...data }; one id is one
// entry, with every source that adds it; an instead reads another list. Kinds don't mix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG } from '../src/index.js';
import { entryId, mergeOverlay, overlayFor, publishedEffects } from '../pf2e/records.js';
import { OVERLAYS } from '../pf2e/records/index.js';

const root = { id: 'root', nodes: { languages: { list: true }, senses: { list: true }, 'ancestry.senses': { list: true }, hp: { base: 0 } } };
const add = (target, entry, extra = {}) => ({ target, op: 'add', entry, ...extra });
const graph = (...objs) => {
  const g = new DAG();
  for (const [i, o] of [root, ...objs].entries()) g.load(o, undefined, { app: `a${i}` });
  return g;
};

test('a list holds each id once, with its sources in load order, the first name and data given', () => {
  const g = graph(
    { id: 'human', effects: [add('languages', { id: 'common', name: 'Common' })] },
    { id: 'pick', effects: [add('languages', { id: 'common' }), add('languages', { id: 'draconic' })] },
  );
  assert.deepEqual(g.resolve('languages'), [
    { id: 'common', name: 'Common', sources: ['human@a1', 'pick@a2'] },
    { id: 'draconic', sources: ['pick@a2'] },
  ], 'a pick with no name shows the grant\'s');
  assert.equal(g.explain('languages').conflicts, undefined);
  assert.deepEqual(g.lists(), ['languages', 'senses', 'ancestry.senses']);
  assert.ok(!('languages' in g.resolveAll()), 'resolveAll is numbers only');
  const odd = graph({ id: 'x', effects: [add('languages', { id: 'common', name: 'Common' })] }, { id: 'y', effects: [add('languages', { id: 'common', name: 'Taldane' })] });
  assert.deepEqual(odd.resolve('languages')[0].name, 'Common', 'the first source in load order');
  assert.deepEqual(odd.explain('languages').conflicts, [{ id: 'common', field: 'name', source: 'y@a2' }]);
});

test('instead: the other entry when the list it reads has the id', () => {
  const dhampir = { id: 'dhampir', effects: [add('senses', { id: 'low_light_vision', name: 'Low-Light Vision' }, { instead: { has: 'low_light_vision', in: 'ancestry.senses', entry: { id: 'darkvision', name: 'Darkvision' } } })] };
  const ids = (g) => g.resolve('senses').map((e) => e.id);
  assert.deepEqual(ids(graph(dhampir)), ['low_light_vision'], 'a Human: low-light vision');
  const elf = { id: 'elf', effects: [add('senses', { id: 'low_light_vision' }), add('ancestry.senses', { id: 'low_light_vision' })] };
  assert.deepEqual(ids(graph(elf, dhampir)), ['darkvision', 'low_light_vision'], 'an Elf: darkvision');
  assert.deepEqual(ids(graph(dhampir, elf)), ['darkvision', 'low_light_vision'], 'whatever the load order');
  const feat = { id: 'feat', effects: [add('senses', { id: 'low_light_vision' })] };
  assert.deepEqual(ids(graph(feat, dhampir)), ['low_light_vision'], "a feat's low-light vision isn't the ancestry's");
});

test("kinds don't mix, and instead can't loop", () => {
  const g = new DAG();
  g.load(root, undefined, {});
  assert.throws(() => g.load({ id: 'x', effects: [add('hp', { id: 'a' })] }), /only a list takes an entry, and hp is not one/);
  assert.throws(() => g.load({ id: 'x', effects: [{ target: 'languages', value: 1 }] }), /a list takes only an add with an entry/);
  assert.throws(() => g.load({ id: 'x', effects: [add('languages', { id: 'a' }, { value: 1 })] }), /an entry is an add with only entry, instead and where/);
  assert.throws(() => g.load({ id: 'x', effects: [add('languages', { id: '' })] }), /non-empty string id/);
  assert.throws(() => g.load({ id: 'x', effects: [add('languages', { id: 'a' }, { where: { k: 1 } })] }), /a list has no data for where to read/);
  assert.throws(() => g.load({ id: 'x', effects: [add('languages', { id: 'a' }, { instead: { has: 'b', in: 'senses' } })] }), /instead needs has, in and entry/);
  assert.throws(() => g.load({ id: 'x', nodes: { languages: { base: 0 } } }), /node languages already exists/);
  assert.throws(() => g.load({ id: 'x', nodes: { l2: { list: true, base: 1 } } }), /list l2 takes only list: true/);
  assert.deepEqual(g.lists(), ['languages', 'senses', 'ancestry.senses'], 'a load that throws adds no list');
  const loop = (a, b) => [add(a, { id: 'x' }, { instead: { has: 'y', in: b, entry: { id: 'z' } } }), add(b, { id: 'x' }, { instead: { has: 'y', in: a, entry: { id: 'z' } } })];
  assert.throws(() => g.load({ id: 'loop', effects: loop('senses', 'ancestry.senses') }), /instead/);
  const reader = new DAG();
  reader.load(root);
  reader.load({ id: 'r', effects: [add('senses', { id: 'x' }, { instead: { has: 'y', in: 'ancestry.senses', entry: { id: 'z' } } })] });
  assert.throws(() => reader.load({ id: 's', effects: [add('ancestry.senses', { id: 'x' }, { instead: { has: 'y', in: 'languages', entry: { id: 'z' } } })] }), /is read by r's instead, so it can't take one/);
  // A wildcard reaches both kinds: each lists what it can't take, kept: false.
  const w = new DAG();
  w.load({ id: 'root', nodes: { 'x.list': { list: true }, 'x.num': { base: 2 } } });
  w.load({ id: 'e', effects: [add('x.*', { id: 'a' }), { target: 'x.*', value: 1 }] });
  assert.deepEqual(w.resolve('x.list'), [{ id: 'a', sources: ['e'] }]);
  assert.deepEqual(w.explain('x.list').modifiers, [{ source: 'e', op: 'add', target: 'x.*', kept: false, reason: 'add: x.list is a list' }]);
  assert.equal(w.resolve('x.num'), 3);
  assert.deepEqual(w.explain('x.num').modifiers.at(-1), { source: 'e', entry: { id: 'a' }, target: 'x.*', kept: false, reason: 'entry: x.num is not a list' });
  assert.throws(() => graph({ id: 'f', effects: [{ target: 'hp', from: 'languages' }] }).resolve('hp'), /unknown node: languages/, 'a from can\'t read a list');
});

test('entryId, publishedEffects and mergeOverlay', () => {
  assert.deepEqual(["D'ziriak", 'Mi-Go', 'Low-Light Vision', 'Common', 'Charau-ka', '[Magical Tradition]', 'Hex-KM'].map(entryId),
    ['dziriak', 'mi_go', 'low_light_vision', 'common', 'charau_ka', 'magical_tradition', 'hex_km']);
  const elf = { ancestry: {
    traits: [{ name: 'Uncommon' }, { name: 'Elf' }, { name: 'Humanoid' }],
    languages: { granted: [{ name: 'Common' }, { name: 'Elven' }] },
    senses: [{ name: 'Low-Light Vision' }],
  } };
  assert.deepEqual(publishedEffects(elf).map((e) => `${e.target}:${e.entry.id}:${e.entry.name}`), [
    'languages:common:Common', 'languages:elven:Elven', 'traits:elf:Elf', 'traits:humanoid:Humanoid',
    'senses:low_light_vision:Low-Light Vision', 'ancestry.senses:low_light_vision:Low-Light Vision',
  ], 'rarity left out; senses to both lists');
  assert.deepEqual(publishedEffects({ heritage: { traits: [{ name: 'Uncommon' }] } }), [], "a heritage's printed traits are only a rarity");
  const merged = mergeOverlay(elf, { id: 'elf', effects: [{ target: 'hp', value: 6 }] });
  assert.deepEqual([merged.json, merged.effects[0], merged.effects.length], [elf, { target: 'hp', value: 6 }, 7], "the overlay's effects first");
  assert.throws(() => mergeOverlay(elf, { id: 'elf', effects: [add('languages', { id: 'elven' })] }), /elf: the overlay adds elven to languages, which the published record gives/);
});

test('the kind check on a new node sees modifiers added after it was first asked, and not ones removed since', () => {
  const g = new DAG();
  g.addNode('a');
  g.addModifier({ source: 's', target: 'x', op: 'add', entry: { id: 'common' } });
  assert.throws(() => g.addNode('x'), /only a list takes entries/);
  g.removeModifiersBySource('s');
  g.addNode('x');
  g.addModifier({ source: 't', target: 'y', op: 'add', value: 1 });
  assert.throws(() => g.addNode('y', { list: true }), /a list takes only entries/);
  g.removeNode('x');
  g.addModifier({ source: 'u', target: 'x', op: 'add', entry: { id: 'common' } });
  assert.throws(() => g.addNode('x'), /only a list takes entries/);
});

test('an instead that reads the list it adds to is refused when added', () => {
  const g = new DAG();
  g.addNode('senses', { list: true });
  assert.throws(() => g.addModifier({ source: 's', target: 'senses', op: 'add', entry: { id: 'a' }, instead: { has: 'b', in: 'senses', entry: { id: 'c' } } }), /the list it adds to/);
});

test('damage is refused on a list name; an entry field named constructor merges like any other; sources is refused', () => {
  const g = new DAG();
  g.addNode('l', { list: true });
  assert.throws(() => g.addDamage('l', { components: [] }), /damage l already exists/);
  g.addModifier({ source: 'a', target: 'l', op: 'add', entry: { id: 'x', constructor: 'c' } });
  g.addModifier({ source: 'b', target: 'l', op: 'add', entry: { id: 'x', constructor: 'c' } });
  const { resolved, conflicts } = g.explain('l');
  assert.deepEqual([resolved, conflicts], [[{ id: 'x', sources: ['a', 'b'], constructor: 'c' }], undefined]);
  assert.throws(() => g.addModifier({ source: 'c', target: 'l', op: 'add', entry: { id: 'y', sources: ['z'] } }), /no sources/);
});

test('overlayFor: an overlay by entry_id, else by id; null for none (doc 14 §6)', () => {
  const root = overlayFor({ id: 'pf2e:rules:character' });
  assert.equal(root.id, 'pf2e:rules:character');
  assert.ok(OVERLAYS.includes(root));
  assert.ok(root.nodes['rank.skills.athletics'] && root.choices.some((c) => c.id === 'ancestry'));
  assert.equal(overlayFor({ id: 'pf2e:rules:none' }), null);
  assert.equal(overlayFor({ entry_id: 'no-such-entry' }), null);
  assert.equal(overlayFor(undefined), null);
  const ids = OVERLAYS.flatMap((o) => [o.entry_id, o.id].filter(Boolean));
  assert.equal(new Set(ids).size, ids.length, 'no two overlays share a key');
});

test('a compute reads a list\'s entries; a from that names a list is still a missing node', () => {
  const g = new DAG();
  g.addNode('spells', { list: true });
  g.addNode('count', { base: 0 });
  g.addNode('copy', { base: 0 });
  for (const id of ['a', 'b']) g.addModifier({ target: 'spells', source: id, op: 'add', entry: { id } });
  g.addModifier({ target: 'count', source: 'r', compute: ({ graph }) => graph.resolve('spells').length });
  g.addModifier({ target: 'copy', source: 'r', from: 'spells' });
  assert.equal(g.resolve('count'), 2);
  assert.deepEqual(g.explain('count').modifiers[0].reads, ['spells']);
  // Its own copy: changing it changes nothing for anyone else.
  g.addNode('greedy', { base: 0 });
  g.addModifier({ target: 'greedy', source: 'r', compute: ({ graph }) => { const l = graph.resolve('spells'); l[0].id = 'x'; l.pop(); return l.length; } });
  const all = ['greedy', 'count'].map((n) => g.resolve(n));
  assert.deepEqual([all, g.resolve('spells').map((e) => e.id)], [[1, 2], ['a', 'b']]);
  assert.throws(() => g.resolve('copy'), (e) => e.code === 'missing_node');
});
