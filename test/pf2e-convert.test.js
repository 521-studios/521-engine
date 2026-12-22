import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG, Registry } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { convertCreature } from '../pf2e/convert.js';

const registry = new Registry();
for (const [id, fn] of Object.entries(MODULES)) registry.addModule(id, fn);

// A small stat block: only the fields a case needs.
const block = (statBlock) => ({ name: 'X', 'game-id': 'abc', aonid: 1, stat_block: statBlock });
const strike = (weapon, attack_type, bonuses, traits = []) => ({
  offensive_action_type: 'attack',
  attack: { weapon, attack_type, bonus: { bonuses }, traits: traits.map((name) => ({ name })) },
});

test('attack names are unique: a repeated weapon gets a numbered suffix', () => {
  const obj = convertCreature(block({ offense: { offensive_actions: [strike('Claw', 'melee', [5]), strike('claw', 'ranged', [4])] } }));
  assert.deepEqual(Object.keys(obj.nodes).filter((n) => n.startsWith('attacks.')), ['attacks.claw.bonus', 'attacks.claw_2.bonus']);
});

test('melee reads Str, finesse melee reads the higher of Str and Dex, ranged reads Dex', () => {
  const obj = convertCreature(block({
    statistics: { str: 1, dex: 3 },
    offense: { offensive_actions: [strike('fist', 'melee', [5]), strike('rapier', 'melee', [7], ['Finesse']), strike('bow', 'ranged', [6])] },
  }));
  const reads = (n) => obj.effects.find((e) => e.target === n).from;
  assert.deepEqual(['fist', 'rapier', 'bow'].map((a) => reads(`attacks.${a}.bonus`)), ['attributes.str', 'attributes.dex', 'attributes.dex']);
});

test('missing sections and non-numeric values are left alone', () => {
  const doc = block({ offense: { speed: { movement: [{ movement_type: 'walk', value: null }, { movement_type: 'fly', value: 20 }] } } });
  const obj = convertCreature(doc);
  assert.deepEqual(Object.keys(obj.nodes), ['speed.fly']);
  const dag = new DAG();
  dag.load(obj, registry);
  assert.deepEqual(dag.applyTo(doc), doc);
});
