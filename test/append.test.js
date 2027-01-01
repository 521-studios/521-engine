import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG, diff } from '../src/index.js';

const host = () => ({ attack: { damage: [{ formula: '2d8+4', damage_type: 'piercing' }, { effect: 'Grab' }] } });
const jaws = () => ({ pointer: '/attack/damage', components: [{ count: 2, die: 8, flat: 4, type: 'piercing' }, { passthrough: true }] });
const fire = { source: 'fire-aura', target: 'jaws.damage', op: 'append', value: { count: 1, die: 6, type: 'fire' } };

test('append adds a component whose count, die and flat are number nodes named after its source; flat defaults to 0', () => {
  const dag = new DAG();
  dag.addDamage('jaws.damage', jaws());
  dag.addModifier(fire);
  const e = dag.explain('jaws.damage');
  assert.equal(e.formula, '2d8+4 piercing plus 1d6 fire');
  const c = e.components[2];
  assert.deepEqual([c.type, c.formula, c.source], ['fire', '1d6', 'fire-aura']);
  assert.deepEqual(c.flat, dag.explain('jaws.damage.fire-aura.flat'));
  assert.deepEqual(['count', 'die', 'flat'].map((k) => dag.resolve(`jaws.damage.fire-aura.${k}`)), [1, 6, 0]);
  assert.equal(e.components[0].source, undefined, 'a host component has no source');
  assert.equal(dag.resolveAll()['jaws.damage.fire-aura.die'], 6);
});

test('later effects target an appended component by name or by where', () => {
  const dag = new DAG();
  dag.addDamage('jaws.damage', jaws());
  dag.addModifier(fire);
  dag.addModifier({ source: 'elite', target: 'jaws.damage.fire-aura.flat', value: 2 });
  dag.addModifier({ source: 'cold', target: 'jaws.damage.*.count', where: { type: 'fire' }, value: -1, bonus_type: 'status' });
  assert.equal(dag.explain('jaws.damage').formula, '2d8+4 piercing plus 2 fire');
  assert.equal(dag.resolve('jaws.damage.0.count'), 2, 'where kept the piercing count out');
});

test('a modifier aimed at an appended component stays with it as others are appended or removed', () => {
  const dag = new DAG();
  dag.addDamage('jaws.damage', jaws());
  dag.addModifier({ ...fire, source: 'a', value: { count: 1, die: 6, type: 'fire' } });
  dag.addModifier({ ...fire, source: 'b', value: { count: 1, die: 4, type: 'cold' } });
  dag.addModifier({ source: 'elite', target: 'jaws.damage.b.flat', value: 2 });
  dag.removeModifiersBySource('a');
  dag.addModifier({ ...fire, source: 'c', value: { count: 1, die: 8, type: 'acid' } });
  assert.equal(dag.explain('jaws.damage').formula, '2d8+4 piercing plus 1d4+2 cold plus 1d8 acid');
  dag.removeModifiersBySource('b');
  assert.equal(dag.explain('jaws.damage').formula, '2d8+4 piercing plus 1d8 acid', 'the +2 left with cold');
});

test('append refuses a source with dots, a second append from one source, and a name already taken', () => {
  const dag = new DAG();
  dag.addDamage('jaws.damage', jaws());
  assert.throws(() => dag.addModifier({ ...fire, source: '' }), /modifier  on jaws.damage: an append's source names its numbers/);
  assert.throws(() => dag.addModifier({ ...fire, source: 'fire.aura' }), /modifier fire\.aura on jaws.damage: an append's source names its numbers, so it must be one name segment, without dots/);
  assert.throws(() => dag.addModifier({ ...fire, source: '0' }), /damage jaws.damage: node jaws.damage.0.count already exists/);
  dag.addNode('jaws.damage.x.die');
  assert.throws(() => dag.addModifier({ ...fire, source: 'x' }), /damage jaws.damage: node jaws.damage.x.die already exists/);
  dag.addModifier(fire);
  assert.throws(() => dag.addModifier({ ...fire, value: { count: 1, die: 4, type: 'cold' } }), /damage jaws.damage: fire-aura appends to it twice/);
  assert.equal(dag.explain('jaws.damage').formula, '2d8+4 piercing plus 1d6 fire', 'a refused append leaves nothing behind');
  dag.removeModifiersBySource('none'); // throws if the refused effect was kept and fails the rebuild
  for (const n of ['jaws.damage.fire-aura.flat', 'jaws.damage.0.count']) {
    assert.throws(() => dag.addNode(n), new RegExp(`node ${n.replaceAll('.', '\\.')} belongs to damage jaws\\.damage$`));
  }
  assert.equal(dag.resolve('jaws.damage.fire-aura.die'), 6);
  dag.addModifier({ ...fire, source: 'aura', target: '*.damage' });
  dag.addModifier({ ...fire, source: 'aura', target: 'claw.*' });
  assert.throws(() => dag.addDamage('claw.damage', { pointer: '/claw', components: [] }), /damage claw.damage: aura appends to it twice/);
  assert.throws(() => dag.explain('claw.damage'), /unknown node: claw\.damage$/, 'a refused damage node leaves nothing behind');
});

test('applyTo() puts appended components on the end of the host list; diff() reports an add', () => {
  const dag = new DAG();
  dag.addDamage('jaws.damage', jaws());
  dag.addModifier({ ...fire, value: { count: 1, die: 6, flat: 1, type: 'fire', persistent: true } });
  const doc = host();
  const out = dag.applyTo(doc);
  assert.deepEqual(out.attack.damage, [...doc.attack.damage, { formula: '1d6+1', damage_type: 'fire', persistent: true }]);
  assert.equal(doc.attack.damage.length, 2, 'the input is not changed');
  assert.deepEqual(diff(doc, out), [{ op: 'add', path: '/attack/damage/2', value: { formula: '1d6+1', damage_type: 'fire', persistent: true } }]);
  dag.removeModifiersBySource('fire-aura');
  dag.addModifier({ ...fire, value: { count: 1, die: 6, type: 'fire', formula: '9d9', damage_type: 'acid' } });
  assert.deepEqual(dag.applyTo(doc).attack.damage[2], { formula: '1d6', damage_type: 'fire' }, 'the value cannot override formula or damage_type');
  assert.throws(() => dag.applyTo({ attack: { damage: { 0: { formula: '2d8+4' }, 1: {} } } }), /damage jaws.damage pointer \/attack\/damage is not a list/);
});

test('appended components follow the order the effects were added', () => {
  const build = (order) => {
    const dag = new DAG();
    dag.addDamage('jaws.damage', jaws());
    const effects = { cold: { ...fire, source: 'cold', value: { count: 1, die: 4, type: 'cold' } }, fire };
    order.forEach((k) => dag.addModifier(effects[k]));
    return dag.explain('jaws.damage').formula;
  };
  assert.equal(build(['cold', 'fire']), '2d8+4 piercing plus 1d4 cold plus 1d6 fire');
  assert.equal(build(['fire', 'cold']), '2d8+4 piercing plus 1d6 fire plus 1d4 cold');
});

test('a wildcard append reaches every matching damage node, including one added later', () => {
  const dag = new DAG();
  dag.addDamage('attacks.jaws.damage', jaws());
  dag.addModifier({ ...fire, target: 'attacks.*.damage' });
  dag.addDamage('attacks.claw.damage', { pointer: '/claw', components: [{ count: 1, die: 4, flat: 0, type: 'slashing' }] });
  assert.equal(dag.explain('attacks.jaws.damage').formula, '2d8+4 piercing plus 1d6 fire');
  assert.equal(dag.explain('attacks.claw.damage').formula, '1d4 slashing plus 1d6 fire');
  assert.equal(dag.resolve('attacks.claw.damage.fire-aura.die'), 6);
});

test('removing the source removes its component; removing the damage removes appended numbers too', () => {
  const dag = new DAG();
  dag.addDamage('jaws.damage', jaws());
  dag.addModifier(fire);
  assert.throws(() => dag.removeNode('jaws.damage.fire-aura.flat'), /node jaws.damage.fire-aura.flat belongs to damage jaws.damage; remove the damage/);
  dag.removeModifiersBySource('fire-aura');
  assert.equal(dag.explain('jaws.damage').formula, '2d8+4 piercing');
  assert.equal(dag.hasNode('jaws.damage.fire-aura.count'), false);
  dag.addModifier(fire);
  dag.addModifier({ ...fire, source: 'storm', target: '*.damage', value: { count: 1, die: 8, type: 'electricity' } });
  dag.addModifier({ source: 'elite', target: 'jaws.damage.storm.flat', value: 2 });
  dag.removeNode('jaws.damage');
  assert.equal(dag.hasNode('jaws.damage.fire-aura.count'), false);
  dag.addDamage('jaws.damage', jaws());
  assert.equal(dag.explain('jaws.damage').formula, '2d8+4 piercing plus 1d8 electricity', 'like modifiers: the append aimed at the removed name went, the wildcard one stays, and so did the +2 aimed at a removed number');
});

test('append refuses a value that is not one component, and from, compute or bonus_type', () => {
  const dag = new DAG();
  const bad = (value, extra = {}) => () => dag.addModifier({ ...fire, value, ...extra });
  const msg = /modifier fire-aura on jaws.damage: append needs a value \{ count, die, flat\?, type, \.\.\.data \}/;
  assert.throws(bad(3), msg);
  assert.throws(bad({ count: 1, die: 6 }), msg);
  assert.throws(bad({ count: 1, die: 'd6', type: 'fire' }), msg);
  assert.throws(bad({ count: 1, die: 6, flat: NaN, type: 'fire' }), msg);
  assert.throws(bad({ passthrough: true, count: 1, die: 6, type: 'fire' }), msg);
  for (const extra of [{ bonus_type: 'status' }, { from: 'level' }]) {
    assert.throws(bad(fire.value, extra), /modifier fire-aura on jaws.damage: append takes only a value/);
  }
  assert.throws(() => dag.addModifier({ ...fire, value: undefined, from: 'x' }), /append needs a value/);
});

test('load() takes append effects and stays all or nothing', () => {
  const dag = new DAG();
  dag.load({ id: 'beast', damage: { 'jaws.damage': jaws() } });
  dag.load({ id: 'fire-aura', effects: [{ target: 'jaws.damage', op: 'append', value: { count: 1, die: 6, type: 'fire' } }] });
  assert.equal(dag.explain('jaws.damage').components[2].source, 'fire-aura');
  assert.throws(() => dag.load({ id: 'frost', effects: [{ target: 'jaws.damage', op: 'append', value: { count: 1, die: 4, type: 'cold' } }, { target: 'x', op: 'prefix', value: 'Icy ' }] }), /frost: op prefix is not supported yet/);
  assert.equal(dag.explain('jaws.damage').formula, '2d8+4 piercing plus 1d6 fire', 'a refused load appends nothing');
  dag.removeModifiersBySource('none');
  assert.equal(dag.explain('jaws.damage').formula, '2d8+4 piercing plus 1d6 fire', 'nor keeps the effect for the next rebuild');
  assert.equal(dag.hasNode('jaws.damage.frost.count'), false);
});

test('fc82.26: an append added on its own gives what rebuilding every append gives, wildcards, keys and later damage included', () => {
  const dag = new DAG();
  for (const i of [0, 1, 2]) dag.addDamage(`s.k${i}.damage`, { components: [{ count: 1, die: 8, flat: 0, type: 'slashing' }] });
  dag.addModifier({ source: 'a', target: 's.*.damage', op: 'append', value: { count: 1, die: 6, type: 'fire' } });
  dag.addModifier({ source: 'b', target: 's.k1.damage', op: 'append', against: 'undead', value: { count: 1, die: 4, type: 'vitality', persistent: true } });
  dag.addModifier({ source: 'c', target: 's.*.damage', op: 'append', situation: 'in forests', value: { count: 2, die: 6, flat: 1, type: 'cold' } });
  dag.addModifier({ source: 'b-line', target: 's.k1.damage.b.count', value: 1 });
  dag.addDamage('s.k3.damage', { components: [{ count: 1, die: 4, flat: 0, type: 'piercing' }] });
  const read = () => ['s.k0.damage', 's.k1.damage', 's.k2.damage', 's.k3.damage'].map((d) => dag.view([{ against: 'undead' }, { situation: 'in forests' }]).explain(d));
  const one = read();
  dag.removeModifiersBySource('nothing'); // rebuilds every append
  assert.deepEqual(read(), one);
  assert.equal(one[1].formula, '1d8 slashing plus 1d6 fire plus 2d4 vitality plus 2d6+1 cold');
  assert.throws(() => dag.addModifier({ source: 'a', target: 's.k0.damage', op: 'append', value: { count: 1, die: 6, type: 'fire' } }), /damage s.k0.damage: a appends to it twice/);
  assert.deepEqual(read(), one, 'a refused append changes nothing');
  // Data #setNode refuses partway (review of #133): no node is left behind, so the same source can append again.
  const names = dag.names().length;
  assert.throws(() => dag.addModifier({ source: 'x', target: 's.*.damage', op: 'append', value: { count: 1, die: 8, type: 'f', fold: 'rank' } }), /rank node/);
  assert.equal(dag.names().length, names);
  dag.addModifier({ source: 'x', target: 's.k0.damage', op: 'append', value: { count: 1, die: 8, type: 'f' } });
  assert.equal(dag.explain('s.k0.damage').components.length, 4);
});

test('an append\'s where is read against the first printed component, and its needs is a node, whichever comes first (fc82.98.3)', () => {
  const append = { ...fire, target: '*.damage', where: { type: 'piercing', tags: 'agile' }, value: { ...fire.value, needs: 'hot' } };
  const load = [(dag) => dag.addDamage('jaws.damage', { components: [{ count: 2, die: 8, flat: 4, type: 'piercing', tags: ['agile'] }] }),
    (dag) => dag.addDamage('tail.damage', { components: [{ count: 1, die: 6, flat: 0, type: 'bludgeoning', tags: ['agile'] }] }), (dag) => dag.addNode('hot', { base: 0 }), (dag) => dag.addModifier(append)];
  for (const order of [load, [...load].reverse()]) {
    const dag = new DAG();
    order.forEach((f) => f(dag));
    assert.deepEqual(['jaws', 'tail'].map((x) => dag.explain(`${x}.damage`).components.length), [2, 1]);
    assert.equal(dag.explain('jaws.damage').components[1].absent, true);
    dag.addModifier({ source: 'x', target: 'hot', value: 1 });
    assert.equal(dag.explain('jaws.damage').formula, '2d8+4 piercing plus 1d6 fire');
  }
  assert.throws(() => new DAG().addModifier({ ...append, value: { ...fire.value, needs: 1 } }), /needs is a node/);
});
