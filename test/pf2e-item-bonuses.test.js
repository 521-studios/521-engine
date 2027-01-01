// Permanent items that print an item bonus (fc82.101, pf2e/records/item/bonuses.js), on the example Fighter: each version's numbers, what it says, and that
// item bonuses don't add up. The table is checked against all of pfsrd2-data when it's written; these are copies of seven of its items.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { characterDocument } from '../pf2e/character.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor } from '../pf2e/records.js';
import bonuses from '../pf2e/records/item/bonuses.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { RECORDS } from './fixtures/character/pf2e-records.js';

const fighter = JSON.parse(readFileSync(new URL('../schemas/examples/pf2e-fighter-1.json', import.meta.url), 'utf8'));
const gearOf = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/equipment/${p}.json`, import.meta.url), 'utf8'));
const HANDWRAPS = gearOf('gm_core/handwraps_of_mighty_blows');
const LONGSWORD = JSON.parse(readFileSync(new URL('./fixtures/character/published/weapons/player_core/longsword.json', import.meta.url), 'utf8'));
const [GOGGLES, INSTRUMENT, HAT, BRACELET, BOOTS, AEON, TOOLKIT] = ['gm_core/obsidian_goggles', 'gm_core/maestros_instrument', 'gm_core/mages_hat', 'gm_core/bracelet_of_dashing', 'gm_core/arboreal_boots', 'gm_core/aeon_stone', 'player_core/artisans_toolkit'].map(gearOf);
const items = new Map([HANDWRAPS, LONGSWORD, GOGGLES, INSTRUMENT, HAT, BRACELET, BOOTS, AEON, TOOLKIT].map((p) => [p['entry-id'], p]));
const byId = new Map(RECORDS.map((r) => [r.source?.game_id ?? r.id, r]));
const registry = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) registry.addModule(hash, fn);
// worn: [item, version] each.
const wear = (...worn) => {
  const steps = worn.map(([p, variant], i) => ({ kind: 'equip', id: `01JG4ZT00000000000000000${String(10 + i)}`, v: 1, params: { item: { name: p.name, entry_id: p['entry-id'] }, ...(variant ? { variant } : {}) } }));
  const r = build(byId.get('pf2e:rules:character'), [...fighter.steps, ...steps], (ref) => (items.has(ref.entry_id) ? mergeOverlay(items.get(ref.entry_id), overlayFor(ref), { variant: ref.variant }) : byId.get(ref.game_id) ?? byId.get(ref.id)),
    { registry, lists: { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES } });
  assert.deepEqual(r.marks.filter((m) => m.kind !== 'info'), []);
  return { r, n: (x) => r.graph.resolve(x), when: (situation, x) => r.graph.view([{ situation }]).resolve(x) - r.graph.resolve(x), lines: r.not_encoded.flatMap((x) => x.rules).filter((l) => worn.some(([p]) => l.startsWith(p.name.split(' ')[0]) || l.startsWith('Choose'))) };
};
const bare = wear();

test('each version has its own bonus, a switch where print limits it, and item bonuses don\'t add up', () => {
  const sight = (v) => wear([GOGGLES, v]).when('involving sight', 'perception');
  assert.deepEqual([undefined, 'Obsidian Goggles', 'Obsidian Goggles (Greater)', 'Obsidian Goggles (Major)'].map(sight), [1, 1, 2, 3], 'no version named is the item\'s own name');
  assert.equal(wear([GOGGLES]).n('perception'), bare.n('perception'), 'only with the switch on');
  const acrobatics = (...w) => wear(...w).n('skills.acrobatics') - bare.n('skills.acrobatics');
  assert.deepEqual([acrobatics([BRACELET]), acrobatics([BOOTS, 'Arboreal Boots (Greater)']), acrobatics([BRACELET], [BOOTS, 'Arboreal Boots (Greater)']), acrobatics([BRACELET], [BOOTS])], [1, 2, 2, 1]);
  assert.equal(wear([BRACELET]).when("for 1 minute after the Bracelet of Dashing's Jangling Dash, once per day", 'speed'), 10);
  const craft = "to Craft with the sterling artisan's toolkit";
  assert.deepEqual([wear([TOOLKIT, "Artisan's Toolkit (Sterling)"]).when(craft, 'skills.crafting'), wear([TOOLKIT]).when(craft, 'skills.crafting')], [1, 0]);
});

test('an item with no version of its own name waits for one; a version with no row is quoted whole', () => {
  const none = wear([INSTRUMENT]);
  assert.deepEqual([none.when('while playing music with this instrument', 'skills.performance'), none.lines.length], [0, 1]);
  assert.match(none.lines[0], /^Choose a version \(Maestro's Instrument \(Lesser\), .*\(Greater\)\)/);
  assert.equal(wear([INSTRUMENT, "Maestro's Instrument (Greater)"]).when('while playing music with this instrument', 'skills.performance'), 3);
  assert.ok(wear([AEON, 'Aeon Stone (Smoothing)']).lines.some((l) => l.startsWith('Aeon Stone (Smoothing): "This spherical piece of silvery stone')));
  assert.equal(wear([AEON, 'Aeon Stone (Repairing)']).when('to Craft', 'skills.crafting'), 1);
});

test('it says it must be invested, and quotes its activations, the version\'s own too; its innate cantrip is on the sheet', () => {
  const hat = wear([HAT, "Mage's Hat (Greater)"]);
  assert.equal(hat.lines.filter((l) => l.includes('invested, and you can invest 10 items a day')).length, 1);
  assert.ok(hat.lines.some((l) => l.startsWith("Mage's Hat (Greater): Activate Hat Spell (cast a spell; once per day): \"You doff the hat")));
  assert.ok(!wear([HAT]).lines.some((l) => l.includes('Hat Spell')));
  assert.ok(wear([GOGGLES]).lines.some((l) => l.includes('Activate Darkvision (One Action; manipulate; once per day): "')));
  assert.ok(wear([GOGGLES, 'Obsidian Goggles (Major)']).lines.some((l) => l.includes('Activate Darkvision (One Action; manipulate; once per day), as Obsidian Goggles has it; where this version says otherwise, it counts: "')));
  assert.ok(wear([BRACELET]).lines.some((l) => /Activate Jangling Dash \(One Action; concentrate; once per day\): ".*" Its bonus is a switch on the sheet, at this version's size$/.test(l)), 'a switch says its cost too');
  assert.ok(!wear([TOOLKIT]).lines.some((l) => l.includes('invested')));
  const spells = characterDocument(hat.r, { name: 'X' }).json.stat_block.offense.offensive_actions.filter((a) => a.spells?.spell_type === 'Innate Spells').map((a) => [a.spells.spell_tradition, a.spells.spell_list[0].spells[0].name.toLowerCase()]);
  assert.deepEqual(spells, [['Arcane', 'prestidigitation']]);
});

test('every bonus in the table is an item bonus of 1 to 3, except the ones print gives another type', () => {
  const lines = bonuses.flatMap((o) => Object.values(o.versions)).flatMap((v) => v.effects).filter((e) => 'value' in e);
  assert.ok(lines.length > 60);
  assert.deepEqual([...new Set(lines.filter((e) => e.bonus_type !== 'item').map((e) => `${e.target} ${e.bonus_type} ${e.value}`))].sort(), ['saves.fortitude circumstance 1', 'saves.reflex circumstance 1', 'saves.will circumstance 1', 'speed status 10', 'strikes.*.*.damage.0.count striking 1', 'strikes.*.*.damage.0.count striking 2', 'strikes.*.*.damage.0.count striking 3']);
  assert.ok(lines.every((e) => e.bonus_type !== 'item' || [1, 2, 3].includes(e.value)));
});

test('Handwraps of Mighty Blows (fc82.103): potency and striking on every unarmed attack, not on a weapon, and two pairs don\'t add up', () => {
  const wraps = (v) => [HANDWRAPS, `Handwraps of Mighty Blows (${v})`];
  // Each Strike's first attack bonus and main damage, by weapon.
  const strikes = (...w) => Object.fromEntries(characterDocument(wear(...w).r, { name: 'X' }).json.stat_block.offense.offensive_actions.filter((a) => a.attack).map(({ attack: a }) => [`${a.weapon} ${a.attack_type}`, [a.bonus.bonuses[0], a.damage[0].formula]]));
  const before = strikes([LONGSWORD]);
  const [hit, damage] = before['fist melee'];
  const change = (...w) => { const [h, d] = strikes(...w)['fist melee']; return [h - hit, d]; };
  const dice = (n) => damage.replace(/^1d/, `${n}d`);
  assert.deepEqual(['+1', '+1 striking', '+2 striking', '+2 greater striking', '+3 greater striking', '+3 major striking'].map((v) => change(wraps(v))), [[1, dice(1)], [1, dice(2)], [2, dice(2)], [2, dice(3)], [3, dice(3)], [3, dice(4)]]);
  assert.deepEqual(change(wraps('+1 striking'), wraps('+2 greater striking')), [2, dice(3)]);
  assert.deepEqual(strikes([LONGSWORD], wraps('+3 major striking'))['longsword melee'], before['longsword melee']);
  assert.deepEqual(change([HANDWRAPS]), [0, damage], 'no version named');
});
