import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { DAG, Registry, diff } from '../src/index.js';
import { PF2E_STACKING } from '../pf2e/rules.js';
import { MODULES } from '../pf2e/modules.js';
import { convertCreature } from '../pf2e/convert.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), 'utf8'));

const registry = new Registry();
for (const [id, fn] of Object.entries(MODULES)) registry.addModule(id, fn);

function load(doc) {
  const dag = new DAG();
  dag.load(PF2E_STACKING);
  dag.load(convertCreature(doc), registry);
  return dag;
}

const kept = (e) => e.modifiers.filter((m) => m.kept).map((m) => [m.bonus_type, m.from ?? m.module, m.value]);

test('the converted Wolf resolves to its published stat block', () => {
  const wolf = fixture('wolf');
  assert.deepEqual(diff(wolf, load(wolf).applyTo(wolf)), []);
});

test('the game object carries the creature\'s identity', () => {
  const wolf = fixture('wolf');
  const obj = convertCreature(wolf);
  assert.equal(obj.id, `pf2e:creature:${wolf['game-id']}`);
  assert.equal(obj.type, 'creature');
  assert.equal(obj.name, 'Wolf');
  assert.deepEqual(obj.source, { game_id: wolf['game-id'], aonid: wolf.aonid });
  const id = '3f2a9c10-41d6-4a7e-9b1c-2e5f8d7c6b4a';
  assert.deepEqual(convertCreature({ ...wolf, 'entry-id': id }).source, { game_id: wolf['game-id'], entry_id: id, aonid: wolf.aonid }, 'entry_id beside game_id (quck)');
});

test('Wolf: each stat is a stored remainder plus its live attribute modifier', () => {
  const dag = load(fixture('wolf'));
  const split = (node) => { const e = dag.explain(node); return [e.base, kept(e)]; };
  assert.deepEqual(split('ac'), [11, [['ability', 'attributes.dex', 4]]]);
  assert.deepEqual(split('saving_throws.fortitude'), [5, [['ability', 'attributes.con', 1]]]);
  assert.deepEqual(split('saving_throws.reflex'), [5, [['ability', 'attributes.dex', 4]]]);
  assert.deepEqual(split('saving_throws.will'), [3, [['ability', 'attributes.wis', 2]]]);
  assert.deepEqual(split('perception'), [5, [['ability', 'attributes.wis', 2]]]);
  assert.deepEqual(split('skills.acrobatics'), [3, [['ability', 'attributes.dex', 4]]]);
  assert.deepEqual(split('skills.athletics'), [4, [['ability', 'attributes.str', 2]]]);
  assert.deepEqual(split('skills.survival'), [5, [['ability', 'attributes.wis', 2]]]);
  assert.deepEqual(split('attacks.jaws.bonus'), [7, [['ability', 'attributes.str', 2]]]);
  assert.deepEqual(split('attacks.jaws.bonus_2nd'), [-5, [['untyped', 'attacks.jaws.bonus', 9]]]);
  assert.deepEqual(split('attacks.jaws.bonus_3rd'), [-10, [['untyped', 'attacks.jaws.bonus', 9]]]);
  assert.equal(dag.resolve('rules_level'), 1);
  assert.equal(dag.resolve('speed.walk'), 35);
});

test('Wolf: HP is a remainder plus Con x rules_level', () => {
  const dag = load(fixture('wolf'));
  const e = dag.explain('hp_max');
  assert.equal(e.base, 23);
  assert.deepEqual(e.modifiers.map((m) => [m.reads, m.value]), [[['attributes.con', 'rules_level'], 1]]);
  dag.addModifier({ source: 'elite', target: 'rules_level', value: 1 });
  assert.equal(dag.resolve('hp_max'), 25);
});

test('Wolf: a Dex penalty reaches every Dex-based stat and nothing else', () => {
  const wolf = fixture('wolf');
  const dag = load(wolf);
  dag.addModifier({ source: 'clumsy', target: 'attributes.dex', value: -2, bonus_type: 'status' });
  const changed = diff(wolf, dag.applyTo(wolf)).map((op) => [op.path, op.value]);
  assert.deepEqual(changed, [
    ['/stat_block/defense/ac/value', 13],
    ['/stat_block/defense/saves/ref/value', 7],
    ['/stat_block/statistics/dex', 2],
    ['/stat_block/statistics/skills/0/value', 5],
    ['/stat_block/statistics/skills/2/value', 5],
  ]);
});

test('Wolf: the 2nd and 3rd attack bonuses follow the first', () => {
  const dag = load(fixture('wolf'));
  dag.addModifier({ source: 'elite', target: 'attacks.*.bonus', value: 2 });
  assert.deepEqual(['bonus', 'bonus_2nd', 'bonus_3rd'].map((n) => dag.resolve(`attacks.jaws.${n}`)), [11, 6, 1]);
});

test('the converted Ancient Red Dragon resolves to its published stat block', () => {
  const dragon = fixture('ancient_red_dragon');
  const dag = load(dragon);
  assert.deepEqual(diff(dragon, dag.applyTo(dragon)), []);
  assert.equal(dag.explain('hp_max').base, 425 - 8 * 19);
  assert.deepEqual(['walk', 'fly'].map((t) => dag.resolve(`speed.${t}`)), [60, 180]);
  assert.deepEqual(['jaws', 'claw', 'tail', 'wing'].map((a) => dag.resolve(`attacks.${a}.bonus`)), [37, 37, 35, 35]);
});

const corpus = new URL('../../pfsrd2-data/monsters/', import.meta.url);
test('every creature in pfsrd2-data resolves to its published stat block', { skip: !existsSync(corpus) && 'pfsrd2-data not checked out beside 521-engine' }, () => {
  let n = 0;
  let formulas = 0;
  for (const file of readdirSync(corpus, { recursive: true }).filter((f) => f.endsWith('.json'))) {
    const doc = JSON.parse(readFileSync(new URL(file, corpus), 'utf8'));
    assert.deepEqual(diff(doc, load(doc).applyTo(doc)), [], file);
    for (const { pointer, components } of Object.values(convertCreature(doc).damage)) {
      const host = pointer.split('/').slice(1).reduce((o, k) => o[k], doc);
      components.forEach((c, i) => assert.ok(!c.passthrough || host[i].formula === undefined, `${file} ${pointer}/${i}: formula not parsed`));
      formulas += components.filter((c) => !c.passthrough).length;
    }
    n += 1;
  }
  assert.ok(n > 3000, `only ${n} creatures`);
  assert.ok(formulas > 8000, `only ${formulas} damage formulas parsed`);
});

test('Ancient Red Dragon: damage is a stored remainder plus Str, and an Str change reaches every Strike', () => {
  const dragon = fixture('ancient_red_dragon');
  const dag = load(dragon);
  const jaws = dag.explain('attacks.jaws.damage');
  assert.equal(jaws.formula, '4d10+17 piercing plus 3d6 fire');
  assert.deepEqual([jaws.components[0].flat.base, kept(jaws.components[0].flat)], [8, [['ability', 'attributes.str', 9]]]);
  assert.deepEqual(kept(jaws.components[1].flat), [], 'added damage gets no ability modifier');
  dag.addModifier({ source: 'enfeebled', target: 'attributes.str', value: -2, bonus_type: 'status' });
  const formulas = diff(dragon, dag.applyTo(dragon)).filter((op) => op.path.endsWith('/formula')).map((op) => op.value);
  assert.deepEqual(formulas, ['4d10+15', '4d8+15', '4d10+13', '3d8+13']);
});

test('Ancient Red Dragon: an enfeebled-style selector reaches Str-based attacks, damage and Athletics, and nothing else', () => {
  const dragon = fixture('ancient_red_dragon');
  const dag = load(dragon);
  const str = { where: { attribute: 'str' }, value: -2, bonus_type: 'status' };
  dag.load({ id: 'enfeebled', effects: ['attacks.*.bonus', 'attacks.*.damage.*.flat', 'skills.*'].map((target) => ({ target, ...str })) });
  const changed = diff(dragon, dag.applyTo(dragon)).map((op) => [op.path.replace('/stat_block/', ''), op.value]);
  const before = (path) => path.split('/').reduce((o, k) => o[k], dragon.stat_block);
  const athletics = dragon.stat_block.statistics.skills.findIndex((s) => s.name === 'Athletics');
  assert.ok(changed.some(([p]) => p === `statistics/skills/${athletics}/value`), 'Athletics');
  for (const [path, value] of changed) {
    assert.ok(/^offense\/offensive_actions\/\d+\/attack\/(bonus\/bonuses\/\d|damage\/0\/formula)$|^statistics\/skills\/\d+\/value$/.test(path), path);
    if (path.startsWith('statistics')) assert.equal(value, before(path) - 2, path);
  }
  assert.ok(!changed.some(([p]) => p.endsWith('damage/1/formula')), 'the added fire damage is not Str-based');
  assert.deepEqual(changed.filter(([p]) => p.endsWith('damage/0/formula')).map(([, v]) => v), ['4d10+15', '4d8+15', '4d10+13', '3d8+13']);
  assert.equal(changed.filter(([p]) => p.includes('/bonus/bonuses/')).length, 12, 'four Strikes, three attack bonuses each');
  assert.deepEqual(changed.filter(([p]) => p.startsWith('statistics')).map(([p]) => p), [`statistics/skills/${athletics}/value`]);
});

// sfc6.3: printed situational lines. From Vizmivool (+1 status to all saves vs. magic; Will +4 status vs. mental),
// Einherji (Will +17, +21 vs. fear: absolute), Unicorn (Will +11, +2 vs. mental: relative), and a line naming two
// defenses, which stays text.
test('a relative printed situational line becomes an effect with against; absolute ones stay printed text', () => {
  const mod = (name) => ({ name, subtype: 'modifier', type: 'stat_block_section' });
  const doc = { name: 'V', 'game-id': 'v', stat_block: {
    defense: { ac: { value: 20, modifiers: [mod('22 against prey'), mod('+1 status vs. evil creatures')] },
      saves: { fort: { value: 15 }, ref: { value: 22, modifiers: [mod('+25 vs. damaging effects')] }, will: { value: 20, modifiers: [mod('+4 status vs. mental'), mod('+2 vs. fear')] },
        modifiers: [mod('+1 status to all saves vs. magic'), mod('–1 status penalty to Will saves vs. death effects'), mod('+1 status to AC and all saves vs. unholy effects'),
        mod('+2 status to all saves vs. occult, hidden mind'), mod('+1 status versus fire (+2 vs. divine fire)'), mod('+2 circumstance to all saves vs. Shove, Trip, or being knocked prone')] } },
    senses: { perception: { value: 12, modifiers: [mod('+2 circumstance vs. traps')] } },
    statistics: { skills: [{ name: 'Survival', value: 40, modifiers: [mod('+44 vs. plants')] }, { name: 'Stealth', value: 9, modifiers: [mod('+2 status against sleeping creatures')] }] } } };
  const obj = convertCreature(doc);
  assert.deepEqual(obj.effects.filter((e) => e.against).map((e) => [e.target, e.value, e.bonus_type, e.against]), [
    ['ac', 1, 'status', 'evil creatures'],
    ['saving_throws.*', 1, 'status', 'magic'], ['saving_throws.will', -1, 'status', 'death effects'],
    ['saving_throws.*', 2, 'status', 'occult'], ['saving_throws.*', 1, 'status', 'fire'], ['saving_throws.*', 2, 'circumstance', 'Shove, Trip, or being knocked prone'],
    ['saving_throws.will', 4, 'status', 'mental'], ['saving_throws.will', 2, undefined, 'fear'],
    ['perception', 2, 'circumstance', 'traps'], ['skills.stealth', 2, 'status', 'sleeping creatures'],
  ]);
  const dag = load(doc);
  assert.deepEqual(diff(doc, dag.applyTo(doc)), [], 'the printed numbers, unchanged');
  assert.deepEqual(dag.explain('saving_throws.will').situational.map((x) => [x.against, x.resolved]), [['Shove, Trip, or being knocked prone', 22], ['death effects', 19], ['fear', 22], ['fire', 21], ['magic', 21], ['mental', 24], ['occult', 22]]);
});
