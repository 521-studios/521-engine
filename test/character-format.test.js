// Format 0.1 (labs.md §7, §13 step 3): the schema, and a hand-made fighter at levels 1 and 5 replayed through the DAG.
// The replay here is the test's own, small and enough for this build: the engine's build() (doc 14 §5) is §13 step 4.
// It follows doc 14's rules where this build reaches them: application paths, grants by level, {pick} filled in, and a
// rank as the highest grant plus increases, which holds for this fighter but not in general (doc 14 §3's fold does).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAG, Registry } from '../src/index.js';
import { validate } from './helpers/json-schema.js';
import { RECORDS, MODULES } from './fixtures/character/pf2e-records.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const SCHEMA = read('../schemas/lab-record-0.1.schema.json');
const EXAMPLES = { 1: read('../schemas/examples/pf2e-fighter-1.json'), 5: read('../schemas/examples/pf2e-fighter-5.json') };
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_');

const byKey = new Map(RECORDS.map((r) => [r.source?.game_id ?? r.id, r]));
const recordFor = (ref) => byKey.get(ref.game_id ?? ref.id);

function replay(file) {
  const steps = file.steps.filter((s) => s.on !== false);
  const level = Math.max(1, ...steps.filter((s) => s.params.slot === 'root/level').map((s) => s.params.pick.number));
  const apps = new Map();
  const picks = [];
  const addApp = (path, record, at) => {
    assert.ok(record, `no record for the application ${path}`);
    apps.set(path, { record, level: at });
    for (const g of record.grants ?? []) if (g.level <= level) addApp(`${path}/${g.id}`, recordFor(g.ref), Math.max(g.level, at));
  };
  addApp('root', byKey.get('pf2e:rules:character'), 0);

  let waiting = steps;
  for (let progress = true; progress;) {
    const before = waiting.length;
    waiting = waiting.filter((step) => {
      if (step.kind === 'equip') {
        addApp(step.id, recordFor(step.params.item), 1);
        return false;
      }
      const { slot, pick } = step.params;
      const app = apps.get(slot.slice(0, slot.lastIndexOf('/')));
      const choice = app?.record.choices?.find((c) => c.id === slot.slice(slot.lastIndexOf('/') + 1));
      if (!choice || choice.level > level) return true;
      const at = Math.max(choice.level, app.level);
      if ('value' in pick) picks.push({ slot, choice, app, value: pick.value, level: at });
      else if (!('number' in pick)) addApp(step.id, recordFor(pick), at);
      return false;
    });
    progress = waiting.length < before;
  }

  // Load in a fixed order (doc 14 §5): by level, then by path.
  const json = file.json;
  const has = (pointer) => pointer.split('/').slice(1).reduce((o, k) => (o != null && Object.hasOwn(o, k) ? o[k] : undefined), json) !== undefined;
  const skillAt = Object.fromEntries(json.stat_block.statistics.skills.map((s, i) => [`skills.${slug(s.name)}`, `/stat_block/statistics/skills/${i}/value`]));
  const place = (nodes = {}) => Object.fromEntries(Object.entries(nodes).map(([name, n]) => {
    if (n.pointer) return [name, n];
    // A skill or a rank is listed only when trained (the schema's rule), so only a listed one has a place.
    const pointer = skillAt[name] ?? (name.startsWith('rank.') ? `/character/proficiencies/${name.slice(5).replaceAll('.', '/')}` : undefined);
    return [name, pointer && has(pointer) ? { ...n, pointer } : n];
  }));
  const effects = (list = [], value) => list.filter((e) => (e.level ?? 0) <= level).map(({ level: _, op, ...e }) => {
    const fill = (s) => (s === undefined || value === undefined ? s : s.replace('{pick}', value));
    const out = { ...e, target: fill(e.target), ...(e.from ? { from: fill(e.from) } : {}) };
    if (op === 'rank') return { ...out, bonus_type: 'rank' };
    if (op === 'increase') return { ...out, value: 1 };
    return op ? { ...out, op } : out;
  });
  const order = (a, b) => a.level - b.level || (a.key < b.key ? -1 : 1);
  const objects = [
    ...[...apps].map(([path, { record, level: at }]) => ({ key: path, level: at, obj: {
      id: `${record.id}@${path}`, stacking: record.stacking, nodes: place(record.nodes), damage: record.damage, effects: effects(record.effects),
    } })),
    ...picks.map((p) => ({ key: `${p.slot}:${p.value}`, level: p.level, obj: { id: `${p.app.record.id}@${p.slot}:${p.value}`, effects: effects(p.choice.effects, p.value) } })),
  ].sort(order);

  const reg = new Registry();
  for (const [id, fn] of Object.entries(MODULES)) reg.addModule(id, fn);
  const dag = new DAG();
  dag.registerStackingRule('rank', 'highest');
  for (const { obj } of objects) dag.load(obj, reg);
  dag.addModifier({ source: 'root/level', target: 'level', op: 'set', value: level });
  return { dag, apps, picks, waiting, level };
}

for (const [L, file] of Object.entries(EXAMPLES)) {
  test(`the level ${L} fighter matches the schema`, () => {
    assert.deepEqual(validate(SCHEMA, file), []);
  });

  test(`the level ${L} fighter's steps all apply, and the engine gives back its numbers`, () => {
    const { dag, waiting, level } = replay(file);
    assert.deepEqual(waiting.map((s) => s.params.slot), []);
    assert.equal(level, Number(L));
    assert.deepEqual(dag.applyTo(file.json), file.json);
  });

  test(`the level ${L} fighter lists every trained skill and weapon group, and only those`, () => {
    const { dag } = replay(file);
    const all = dag.resolveAll();
    const trained = (prefix) => Object.keys(all).filter((n) => n.startsWith(prefix) && all[n] > 0).map((n) => n.slice(prefix.length)).sort();
    const { proficiencies } = file.json.character;
    assert.deepEqual(Object.keys(proficiencies.skills).sort(), trained('rank.skills.'));
    assert.deepEqual(Object.keys(proficiencies.weapon_groups).sort(), trained('rank.weapon_groups.'));
    assert.deepEqual(file.json.stat_block.statistics.skills.map((s) => slug(s.name)).sort(), trained('rank.skills.'));
  });

  test(`the level ${L} fighter's character section is what its steps chose`, () => {
    const { apps, picks } = replay(file);
    const c = file.json.character;
    const top = (choice) => file.steps.find((s) => s.params.slot === `root/${choice}`).params.pick;
    assert.deepEqual([c.ancestry, c.heritage, c.background, c.class], ['ancestry', 'heritage', 'background', 'class'].map(top));
    const byLevel = (a, b) => a.level - b.level || (a.slot < b.slot ? -1 : a.slot > b.slot ? 1 : 0);
    const boosts = picks.filter((p) => p.choice.effects.some((e) => e.target === 'attributes.{pick}'))
      .map((p) => ({ level: p.level, slot: p.slot, attribute: p.value }));
    assert.deepEqual([...c.attribute_boosts].sort(byLevel), boosts.sort(byLevel));
    assert.equal(c.key_attribute, picks.find((p) => p.choice.id === 'key-attribute').value);
    const feats = [...apps].filter(([, a]) => a.record.type === 'feat').map(([path, a]) => {
      const step = file.steps.find((s) => s.id === path);
      return { level: a.level, slot: step ? step.params.slot : path, game_id: a.record.source.game_id };
    });
    assert.deepEqual(c.feats.map((f) => ({ level: f.level, slot: f.slot, game_id: f.feat.game_id })).sort(byLevel), feats.sort(byLevel));
    const features = [...apps].filter(([, a]) => a.record.type === 'class_feature').map(([slot, a]) => ({ level: a.level, slot, name: a.record.name }));
    assert.deepEqual([...c.class_features].sort(byLevel), features.sort(byLevel));
    const ac = file.json.stat_block.defense.ac;
    assert.equal(ac.modifiers[0].name, `${ac.value + 2} with shield raised`);
  });
}

test('the schema refuses a malformed slot, a value pick that is not a node name, and a ref without its book', () => {
  const file = structuredClone(EXAMPLES[1]);
  file.steps[1].params.slot = 'root/ancestry.x';
  file.steps[5].params.pick = { value: 'Str' };
  delete file.steps[2].params.pick.book;
  const errors = validate(SCHEMA, file);
  assert.ok(errors.some((e) => e.startsWith('/steps/1/params/slot')), errors.join('\n'));
  assert.ok(errors.some((e) => e.startsWith('/steps/5/params/pick')), errors.join('\n'));
  assert.ok(errors.some((e) => e.startsWith('/steps/2/params/pick')), errors.join('\n'));
});

test('a waiting answer: a level 5 choice in a level 1 build does not apply', () => {
  const file = structuredClone(EXAMPLES[5]);
  file.steps[0].params.pick = { number: 1 };
  assert.ok(replay(file).waiting.some((s) => s.params.slot.endsWith('/fighter-feat-4')));
});
