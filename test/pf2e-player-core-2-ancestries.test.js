// Player Core 2's ancestries, their heritages and their ancestry feats of levels 1 to 5 (fc82.114), built on the real root from copies of the
// published records: Catfolk, Hobgoblin, Kobold and Tengu (pp. 8-10, 12-14, 20-22, 32-35).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES, UNCOMMON_LANGUAGES } from '../pf2e/rules.js';
import { degreeOf } from '../pf2e/degrees.js';
import { OVERLAYS } from '../pf2e/records/index.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const HERITAGES = {
  catfolk: 'clawed hunting jungle liminal nine_lives sharp-eared winter',
  hobgoblin: 'elfbane runtboss shortshanks smokeworker warmarch warrenbred',
  kobold: 'cavernstalker dragonscaled elementheart spellhorn strongjaw tunnelflood venomtail',
  tengu: 'dogtooth jinxed mountainkeeper skyborn stormtossed taloned wavediver',
};
// The feats with something on the sheet, by the start of each one's entry id.
const feats = `d6fad003 7059767e cd0e4b8f 87f67c8f 734776f0 d5704218 41f87345 dcbcb79f
  d101830f c126c789 31ff2e16 aa15bdb4
  ae65e398 95c0688e c3917812 a735acba 2971b737 21048913 33a69f34 3acc99f5 acf673a9 73c8e60b 08322d86
  e63f7f57 a0c13218 ab5dd646 10d19384 f12027d8 2f890780 a8188819`.split(/\s+/).map((x) => OVERLAYS.find((o) => o.entry_id?.startsWith(x)));
const ANCESTRIES = Object.fromEntries(Object.keys(HERITAGES).map((a) => [a, read(`ancestries/player_core_2/${a}`)]));
const OWN = Object.fromEntries(Object.entries(HERITAGES).flatMap(([a, names]) => names.split(' ').map((n) => [n, [a, read(`heritages/player_core_2/${n}_${a}`)]])));
const published = new Map([read('weapons/player_core/fist'), read('spells/player_core/detect_magic'), read('spells/player_core/shield'), ...Object.values(ANCESTRIES), ...Object.values(OWN).map(([, p]) => p)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: [...COMMON_LANGUAGES, ...UNCOMMON_LANGUAGES] };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'] });
// A feat isn't in the fixtures: its overlay on a stand-in.
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref))
  : ref.entry_id ? mergeOverlay({ name: ref.name ?? 'F', type: 'feat', 'entry-id': ref.entry_id, feat: { level: 1, text: '', traits: [] } }, overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZP00000000000000000${n}`;
const choice = (n, slot, pick) => ({ kind: 'choice', id: id(n), v: 1, params: { slot, pick } });
const HER = id('03');
const FEAT = id('10');
const SAVES = ['fortitude', 'reflex', 'will'];
// heritage: a name from HERITAGES, or an ancestry alone; feat: the start of its entry id.
function on(what, level = 1, { feat, more = [] } = {}) {
  const [ancestry, heritage] = OWN[what] ?? [what];
  const r = build(ROOT, [choice('01', 'root/level', { number: level }), choice('02', 'root/ancestry', refOf(ANCESTRIES[ancestry])),
    ...(heritage ? [choice('03', 'root/heritage', refOf(heritage))] : []),
    ...(feat ? [{ kind: 'give', id: FEAT, v: 1, params: { record: { entry_id: feats.find((o) => o.entry_id.startsWith(feat)).entry_id }, level: 1 } }] : []), ...more], recordFor, { registry: REGISTRY, lists: LISTS });
  return Object.assign(r, { n: (x) => r.graph.resolve(x), ids: (l) => r.held[l].map((e) => e.id), doc: characterDocument(r, { name: 'X' }),
    when: (label, x) => r.graph.view([label]).resolve(x) - r.graph.resolve(x), wrong: r.marks.filter((m) => m.code !== 'given' && m.kind !== 'info').map((m) => m.code) });
}
const autos = (r) => (r.doc.json.stat_block.defense.automatic_abilities ?? []).map((a) => a.name);
// Each Strike but the Fist's: its weapon, damage and traits.
const attacks = (r) => r.doc.json.stat_block.offense.offensive_actions.filter((a) => a.attack && a.attack.weapon.toLowerCase() !== 'fist')
  .map(({ attack: a }) => [a.weapon.toLowerCase(), a.damage[0].formula, a.damage[0].damage_type, a.traits.map((t) => t.name).sort().join()]);
const innate = (r) => r.doc.json.stat_block.offense.offensive_actions.filter((a) => a.spells?.spell_type === 'Innate Spells')
  .map(({ spells: s }) => [s.spell_tradition, s.spell_list.flatMap((l) => l.spells.map((e) => [e.name.toLowerCase(), l.cantrips, l.level]))]);

test('the ancestries, from print', () => {
  const got = Object.fromEntries(Object.keys(HERITAGES).map((a) => {
    const r = on(a);
    assert.deepEqual(r.marks, [], a);
    return [a, [r.n('hp_max'), r.n('speed'), r.doc.json.stat_block.creature_type.size, ['str', 'dex', 'con', 'int', 'wis', 'cha'].map((x) => r.n(`attributes.${x}`)).join(), r.n('ancestry.boosts.free'),
      r.ids('senses').join(), r.ids('traits').join(), r.ids('languages').join(), autos(r).join()]];
  }));
  assert.deepEqual(got, {
    catfolk: [8, 25, 'Medium', '0,1,0,0,-1,1', 1, 'low_light_vision', 'catfolk,humanoid', 'amurrun,common', 'Land on Your Feet'],
    hobgoblin: [8, 25, 'Medium', '0,0,1,1,-1,0', 1, 'darkvision', 'hobgoblin,humanoid', 'common,goblin', ''],
    kobold: [6, 25, 'Small', '0,1,-1,0,0,1', 1, 'darkvision', 'humanoid,kobold', 'common,sakvroth', ''],
    tengu: [6, 25, 'Medium', '0,1,0,0,0,0', 1, 'low_light_vision', 'humanoid,tengu', 'common,tengu', ''],
  });
});

test('every heritage builds with no mark at 1st and 20th level and is read, and its words on the sheet are the book\'s', () => {
  const flat = (s) => s.replace(/\*/g, '').replace(/\s+/g, ' ').toLowerCase();
  const strings = (x) => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : []);
  for (const [h, [, p]] of Object.entries(OWN)) {
    for (const level of [1, 20]) {
      const r = on(h, level);
      assert.deepEqual([r.marks, r.doc.skipped], [[], undefined], h);
      assert.ok(!r.not_encoded.some((x) => x.app === HER && x.rules.some((t) => /aren't read yet/.test(t))), h);
    }
    const o = overlayFor({ entry_id: p['entry-id'] });
    const text = flat(strings(p.heritage).join(' '));
    for (const q of [...(o.effects ?? []).map((e) => e.entry?.text), ...(o.not_encoded ?? []).map((t) => /"([^"]+)"/.exec(t)?.[1])].filter(Boolean)) {
      for (const s of flat(q).split(/(?<=[.:]) /)) if (!/^(one action|requirements)/.test(s)) assert.ok(text.includes(s.replace(/^\S+ /, '').replace(/\.$/, '')), `${h}: ${s}`);
    }
  }
});

test('heritages: Hit Points, Speeds, resistances, senses and saves', () => {
  assert.deepEqual([on('kobold').n('hp_max'), on('dragonscaled').n('hp_max'), on('tunnelflood').n('speed.swim')], [6, 10, 15]);
  assert.deepEqual([1, 5, 20].map((l) => on('winter', l).n('resistances.cold')), [1, 2, 10]);
  for (const [element, type] of [['air', 'cold'], ['earth', 'electricity'], ['fire', 'fire'], ['metal', 'sonic'], ['water', 'acid'], ['wood', 'poison']]) {
    assert.deepEqual([1, 5, 20].map((l) => on('elementheart', l, { more: [choice('04', `${HER}/element`, { value: element })] }).n(`resistances.${type}`)), [1, 2, 10], element);
  }
  assert.ok(on('elementheart').open.includes(`${HER}/element`));
  const scent = on('hunting');
  assert.deepEqual(scent.held.senses.find((e) => e.id === 'scent').range, 30);
  assert.equal(scent.when({ situation: "to Track a creature or object you've smelled before" }, 'skills.survival'), 2);
  assert.equal(on('sharp-eared').when({ situation: 'to locate undetected creatures that you could hear within 30 feet with a Seek action' }, 'perception'), 2);
  const DRAGON = { against: 'dragon breath, effects with the sleep trait, and effects that would make you paralyzed' };
  assert.deepEqual(SAVES.map((s) => on('dragonscaled').when(DRAGON, `saves.${s}`)), [1, 1, 1]);
});

test('heritages: unarmed attacks, innate cantrips, a feat and an action', () => {
  assert.deepEqual([attacks(on('clawed')), attacks(on('strongjaw')), attacks(on('catfolk', 1, { feat: 'cd0e' }))], [[['claw', '1d6', 'slashing', 'Agile,Finesse,Unarmed']], [['jaws', '1d6', 'piercing', 'Finesse,Unarmed']], [['jaws', '1d6', 'piercing', 'Unarmed']]]);
  const liminal = on('liminal', 5);
  assert.deepEqual(innate(liminal), [['Occult', [['detect magic', true, 3]]]]);
  assert.equal(liminal.when({ situation: 'to Recall Knowledge about creatures that originated on planes other than the Universe' }, 'skills.occultism'), 1);
  const pick = (name) => on('spellhorn', 1, { more: [choice('04', `${HER}/cantrip`, refOf([...published.values()].find((p) => p.name.toLowerCase() === name)))] });
  assert.deepEqual([innate(pick('shield')), pick('shield').wrong], [[['Arcane', [['shield', true, 1]]]], []]);
  assert.ok(on('nine_lives').applications.some((a) => a.how === 'granted' && a.path === `${HER}/diehard`));
  assert.deepEqual(autos(on('venomtail')), ['Tail Toxin']);
});

test('every feat here builds with no fault at 1st and 20th level, and writes a document', () => {
  for (const o of feats) for (const level of [1, 20]) {
    const r = on('catfolk', level, { feat: o.entry_id });
    assert.deepEqual([r.marks.filter((m) => m.kind === 'fault'), r.doc.skipped], [[], undefined], o.entry_id);
  }
});

test('the Lore feats and Well-Met Traveler', () => {
  for (const [start, skills] of [['d6fa', ['acrobatics', 'survival', 'catfolk_lore']], ['c126', ['stealth', 'thievery', 'kobold_lore']], ['87f6', ['diplomacy']]]) {
    const r = on('catfolk', 1, { feat: start });
    assert.deepEqual([skills.map((s) => r.n(`rank.skills.${s}`)), r.wrong], [skills.map(() => 1), []], start);
  }
  assert.ok(on('catfolk', 1, { feat: '87f6' }).applications.some((a) => a.path === `${FEAT}/hobnobber`));
});

test('Climbing Claws, Well-Groomed and Dragon\'s Presence', () => {
  assert.equal(on('catfolk', 5, { feat: '7347' }).n('speed.climb'), 10);
  const groomed = on('catfolk', 5, { feat: 'dcbc' });
  assert.ok(groomed.not_encoded.some((x) => x.app === FEAT && x.rules.some((t) => /isn't applied/.test(t))), 'its critical failure clause');
  const presence = on('dragonscaled', 1, { feat: 'd101' });
  for (const s of SAVES) {
    assert.equal(groomed.when({ against: 'diseases' }, `saves.${s}`), 2, s);
    const degrees = (r, more) => [12, 8].map((total) => degreeOf({ total, dc: 10, die: 10, adjustments: r.held[`degrees.saves.${s}`], ...more }));
    assert.deepEqual([degrees(groomed, { against: ['diseases'] }), degrees(groomed, {})], [['critical_success', 'failure'], ['success', 'failure']], s);
    assert.deepEqual([degrees(presence, { traits: ['fear'] }), degrees(presence, {})], [['critical_success', 'critical_failure'], ['success', 'failure']], s);
  }
  assert.equal(presence.when({ situation: 'to Demoralize a foe of your level or lower' }, 'skills.intimidation'), 1);
});

test('Hobgoblin and Tengu heritages: resistances, swim, saves, reactions and the beak', () => {
  for (const [h, type] of [['smokeworker', 'fire'], ['stormtossed', 'electricity']]) assert.deepEqual([1, 5, 20].map((l) => on(h, l).n(`resistances.${type}`)), [1, 2, 10], h);
  assert.equal(on('wavediver').n('speed.swim'), 15);
  const elfbane = on('elfbane');
  assert.deepEqual(['a magical', 'an arcane'].map((x) => elfbane.when({ situation: `with Resist Elf Magic, against ${x} effect` }, 'saves.will')), [1, 2]);
  assert.ok(elfbane.doc.json.stat_block.defense.reactive_abilities.some((a) => a.name === 'Resist Elf Magic'));
  for (const [h, feat] of [['runtboss', 'group-coercion'], ['shortshanks', 'ride']]) assert.ok(on(h).applications.some((a) => a.path === `${HER}/${feat}`), h);
  const BEAK = ['beak', '1d6', 'piercing', 'Finesse,Unarmed'];
  assert.deepEqual([attacks(on('tengu')), attacks(on('dogtooth')), attacks(on('taloned'))], [[BEAK], [['beak', '1d6', 'piercing', 'Deadly,Finesse,Unarmed']], [BEAK, ['talons', '1d4', 'slashing', 'Agile,Finesse,Unarmed,Versatile']]]);
  const jinxed = on('jinxed').held['degrees.saves.will'];
  assert.deepEqual(['curse', 'misfortune', 'fear'].map((t) => degreeOf({ total: 12, dc: 10, die: 10, adjustments: jinxed, traits: [t] })), ['critical_success', 'critical_success', 'success']);
  assert.deepEqual(innate(on('mountainkeeper', 3)), [['Primal', [['vitality lash', true, 2]]]]);
});

test('Hobgoblin and Tengu feats: saves, perception, innate cantrips and Runtsage', () => {
  const cantorian = on('hobgoblin', 1, { feat: '95c0688e' });
  assert.deepEqual(['disease', 'poison', 'fear'].map((t) => degreeOf({ total: 12, dc: 10, die: 10, adjustments: cantorian.held['degrees.saves.fortitude'], traits: [t] })), ['critical_success', 'critical_success', 'success']);
  const stone = on('hobgoblin', 1, { feat: '3acc99f5' });
  assert.deepEqual([...SAVES.map((s) => stone.when({ against: 'effects with the fear trait' }, `saves.${s}`)), stone.when({ situation: 'for your DC against Intimidation skill actions, such as Demoralize' }, 'saves.will')], [1, 1, 1, 2]);
  assert.equal(on('tengu', 1, { feat: 'ab5dd646' }).when({ situation: 'to locate objects (including secret doors and hazards) you search for within 30 feet with a Seek action' }, 'perception'), 2);
  assert.deepEqual(innate(on('tengu', 5, { feat: 'e63f7f57' })), [['Primal', [['ignition', true, 3]]]]);
  assert.deepEqual(innate(on('tengu', 1, { feat: 'a0c13218' })), [['Primal', [['electric arc', true, 1]]]]);
  const runtsage = on('tengu', 5, { feat: '08322d86' });
  assert.deepEqual([runtsage.ids('ancestry.adopted'), runtsage.open.includes(`${FEAT}/ancestry-feat`), runtsage.wrong], [['goblin'], true, []]);
});

test('Alchemical Scholar: Alchemical Crafting and a formula for each level, or another Crafting feat if you have it already', () => {
  const start = 'ae65e398';
  const formulas = feats.find((o) => o.entry_id.startsWith(start)).choices.filter((c) => c.adds === 'formulas');
  assert.deepEqual(formulas.map((c) => [c.level, c.count, c.from.level.min, c.from.level.max]), Array.from({ length: 20 }, (_, i) => [i + 1, 1, i + 1, i + 1]), 'one of each level');
  const alone = on('hobgoblin', 1, { feat: start });
  assert.deepEqual([alone.applications.some((a) => a.path === `${FEAT}/alchemical-crafting`), alone.open.includes(`${FEAT}/crafting-feat`)], [true, false]);
  const both = on('hobgoblin', 1, { feat: start, more: [{ kind: 'give', id: id('05'), v: 1, params: { record: { entry_id: '29922731-ff7e-4c83-9d7d-b728b0930133', name: 'Alchemical Crafting' }, level: 1 } }] });
  assert.deepEqual([both.open.includes(`${FEAT}/crafting-feat`), both.wrong], [true, []]);
});
