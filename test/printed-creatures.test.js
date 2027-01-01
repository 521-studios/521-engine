// Templates against print (qn7m4, from pfsrd2-data-api's golden_test.go, odq2): a template on a printed creature, compared
// with the creature Paizo published with that template on. The one check here that isn't the engine's or Go's own output.
//
// test/fixtures/golden/<case> has base.json, template.json and published.json as pfsrd2-data had them, and case.json:
//   selections          the GM's choices, read off the published block
//   gate_numbers        Elite and Weak: every number must match. On other templates a number that differs isn't checked
//   known               differences we know of, each with its bead or reason
//   trimmed             by field: what print cut for space and the engine keeps (Devon, kdmm)
//   variant_authored    by field: what Paizo added to this creature that the template doesn't print
// Any other difference fails, and so does a listed one that no longer occurs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyTemplate } from '../pf2e/templates.js';

const read = (path) => JSON.parse(readFileSync(new URL(`fixtures/golden/${path}.json`, import.meta.url), 'utf8'));
const CASES = [
  'cyclops_zombie',   'ghost_commoner',   'ghostly_guard',   'ghoul_antipaladin',   'ghoul_crocodile',   'harpy_skeleton',
  'hunter_wight',   'mythic_gogiteth',   'mythic_griffon',   'mythic_ogre_boss',   'ofalth_zombie',   'quoppopak_mummy',
  'skeletal_knight',   'skeletal_rat_swarm',   'skeletal_tiger_lord',   'skeletal_woolly_rhinoceros',   'skeleton_guard',
  'starved_staff',   'tyrannosaurus_skeleton',   'vampire_mastermind',   'vampire_servant',   'wolf_skeleton',   'zombie_chuul',
  'zombie_mammoth',   'zombie_owlbear',
];

// Rarity, alignment and sanctification are the GM's or the author's choice, not the template's.
const IGNORED = new Set(['common', 'uncommon', 'rare', 'unique', 'good', 'evil', 'lawful', 'chaotic', 'neutral', 'holy', 'unholy']);
const list = (v) => (Array.isArray(v) ? v : []);
const names = (items) => list(items).flatMap((x) => (typeof x?.name === 'string' ? [x.name.toLowerCase().trim()] : []));
const joined = (xs) => [...new Set(xs)].sort();
// Every ability's name in the stat block, but not the copies of universal abilities and links.
const abilities = (v) => (Array.isArray(v) ? v.flatMap(abilities) : typeof v !== 'object' || v === null ? []
  : [...(v.subtype === 'ability' ? names([v]) : []), ...Object.entries(v).flatMap(([k, c]) => (['universal_monster_ability', 'links', 'link', 'family'].includes(k) ? [] : abilities(c)))]);

// What is compared: sets of names by field, and the numbers.
function facts({ stat_block: sb }) {
  const ct = sb.creature_type;
  const hps = list(sb.defense?.hitpoints);
  const all = {
    hp: hps.filter((h) => typeof h.hp === 'number').at(-1)?.hp, ac: sb.defense?.ac?.value, fort: sb.defense?.saves?.fort?.value, ref: sb.defense?.saves?.ref?.value,
    will: sb.defense?.saves?.will?.value, perception: sb.senses?.perception?.value,
  };
  return {
    sets: {
      level: typeof ct.level === 'number' ? [String(ct.level)] : [],
      size: [String(ct.size).toLowerCase()],
      traits: joined(names(ct.traits).filter((t) => !IGNORED.has(t))),
      immunities: joined(hps.flatMap((h) => names(h.immunities))),
      resistances: joined(hps.flatMap((h) => names(h.resistances))),
      weaknesses: joined(hps.flatMap((h) => names(h.weaknesses))),
      senses: joined(names(sb.senses?.special_senses)),
      'speed types': joined(list(sb.offense?.speed?.movement).map((m) => String(m.movement_type))),
      abilities: joined(abilities(sb)),
    },
    numbers: Object.fromEntries(Object.entries(all).filter(([, v]) => typeof v === 'number')),
  };
}

// The differences that count, and the numbers that differ but don't.
function differences(got, want, gateNumbers) {
  const sets = Object.keys(want.sets).filter((k) => got.sets[k].join(', ') !== want.sets[k].join(', '))
    .map((k) => `${k}: engine [${got.sets[k].join(', ')}] != published [${want.sets[k].join(', ')}]`);
  const numbers = Object.keys(want.numbers).filter((k) => got.numbers[k] !== want.numbers[k]).map((k) => `${k}: engine ${got.numbers[k] ?? 0} != published ${want.numbers[k]}`);
  return gateNumbers ? [[...sets, ...numbers].sort(), []] : [sets.sort(), numbers.sort()];
}

// Takes each listed name off the side that has it; returns the ones that don't fit their rule any more.
function standing(got, want, { trimmed = {}, variant_authored = {} }) {
  const take = (rule, lists, from, other) => Object.entries(lists).flatMap(([field, xs]) => xs.flatMap((n) => {
    if (other.sets[field].includes(n) || !from.sets[field].includes(n)) return [`${rule} ${field} "${n}" no longer fits its rule (take it out of case.json)`];
    from.sets[field] = from.sets[field].filter((x) => x !== n);
    return [];
  }));
  return [...take('trimmed', trimmed, got, want), ...take('variant_authored', variant_authored, want, got)];
}

const apply = (name) => applyTemplate(read(`${name}/base`), read(`${name}/template`), read(`${name}/case`).selections ?? []);

for (const name of CASES) {
  test(`against print: ${name.replaceAll('_', ' ')}`, () => {
    const c = read(`${name}/case`);
    const [got, want] = [facts(apply(name)), facts(read(`${name}/published`))];
    const problems = standing(got, want, c);
    assert.deepEqual([...differences(got, want, c.gate_numbers === true)[0], ...problems].sort(), Object.keys(c.known ?? {}).sort());
  });
}

test('the comparison catches a published block that is wrong', () => {
  const made = apply('starved_staff');
  assert.deepEqual(differences(facts(made), facts(made), true), [[], []]);
  const hp = (sb) => sb.defense.hitpoints[0];
  for (const [field, change] of Object.entries({
    level: (sb) => { sb.creature_type.level = 99; },
    size: (sb) => { sb.creature_type.size = 'Gargantuan'; },
    traits: (sb) => { sb.creature_type.traits.push({ name: 'Fiend' }); },
    immunities: (sb) => { hp(sb).immunities = []; },
    resistances: (sb) => { hp(sb).resistances = [{ name: 'bogus' }]; },
    weaknesses: (sb) => { hp(sb).weaknesses = [{ name: 'bogus' }]; },
    senses: (sb) => { sb.senses.special_senses.push({ name: 'bogus' }); },
    'speed types': (sb) => { sb.offense.speed.movement.push({ movement_type: 'bogus' }); },
    abilities: (sb) => { hp(sb).automatic_abilities = [...list(hp(sb).automatic_abilities), { subtype: 'ability', name: 'Bogus Aura' }]; },
    hp: (sb) => { hp(sb).hp = 1; },
    ac: (sb) => { sb.defense.ac.value = 1; },
    fort: (sb) => { sb.defense.saves.fort.value = 99; },
    ref: (sb) => { sb.defense.saves.ref.value = 99; },
    will: (sb) => { sb.defense.saves.will.value = 99; },
    perception: (sb) => { sb.senses.perception.value = 99; },
  })) {
    const bad = JSON.parse(JSON.stringify(made));
    change(bad.stat_block);
    const [gated] = differences(facts(made), facts(bad), true);
    assert.deepEqual(gated.map((d) => d.slice(0, d.indexOf(':'))), [field]);
  }
  // A listed name that no longer fits: both have it, or neither.
  const f = () => facts(made);
  assert.equal(standing(f(), f(), { trimmed: { traits: f().sets.traits.slice(0, 1) } }).length, 1);
  assert.equal(standing(f(), f(), { variant_authored: { traits: ['bogus'] } }).length, 1);
});
