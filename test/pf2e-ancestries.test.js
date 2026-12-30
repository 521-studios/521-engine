// The Dwarf, Gnome, Goblin, Halfling, Leshy and Orc, their heritages, and the versatile Changeling, Nephilim and Dromaar
// (Player Core pp. 43-83, fc82.40), built on the real root from copies of the published records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAG, Registry, build } from '../src/index.js';
import { checkUserRecord } from '../src/user.js';
import { MODULES } from '../pf2e/modules.js';
import { entryId, mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES, UNCOMMON_LANGUAGES } from '../pf2e/rules.js';
import { degreeOf } from '../pf2e/degrees.js';
import { OVERLAYS } from '../pf2e/records/index.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const load = (kind, names) => Object.fromEntries(names.trim().split(/\s+/).map((n) => [n, read(`${kind}/player_core/${n}`)]));
const ANCESTRIES = load('ancestries', 'dwarf elf gnome goblin halfling human leshy orc');
const HERITAGES = load('heritages', `
  aiuvarin ancient-blooded_dwarf ancient_elf arctic_elf badlands_orc battle-ready_orc cactus_leshy cavern_elf chameleon_gnome changeling
  charhide_goblin death_warden_dwarf deep_orc dromaar fey-touched_gnome forge_dwarf fruit_leshy fungus_leshy gourd_leshy grave_orc
  gutsy_halfling hillock_halfling hold-scarred_orc irongut_goblin jinxed_halfling leaf_leshy lotus_leshy nephilim nomadic_halfling
  rainfall_orc razortooth_goblin rock_dwarf root_leshy seaweed_leshy seer_elf sensate_gnome skilled_human snow_goblin strong-blooded_dwarf
  twilight_halfling umbral_gnome unbreakable_goblin versatile_human vine_leshy wellspring_gnome whisper_elf wildwood_halfling winter_orc
  woodland_elf`);
const FIST = read('weapons/player_core/fist');
const published = new Map([FIST, ...Object.values(ANCESTRIES), ...Object.values(HERITAGES)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: [...COMMON_LANGUAGES, ...UNCOMMON_LANGUAGES] };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: 'Player Core', page: p.sources[0].page });
// A feat isn't in the fixtures: its overlay on a stand-in.
const STAND_INS = { 'plant-feat': { id: 'plant-feat', name: 'Plant Feat', type: 'feat', level: 1, traits: ['plant'] },
  'needs-plant': { id: 'needs-plant', choices: [{ id: 'feat', level: 1, from: { type: 'feat', any_trait: { list: 'traits' } } }] } };
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : STAND_INS[ref.id] ? STAND_INS[ref.id] : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref))
  : ref.entry_id ? mergeOverlay({ name: ref.name, type: 'feat', 'entry-id': ref.entry_id, feat: { level: 1, text: '', traits: [] } }, overlayFor(ref)) : ownRecord(ref));
const HER = '01JG4ZH0000000000000000003';
const id = (n) => `01JG4ZH00000000000000000${n}`;
const choice = (n, slot, pick) => ({ kind: 'choice', id: id(n), v: 1, params: { slot, pick } });
function on(ancestry, heritage, level = 1, more = []) {
  const r = build(ROOT, [choice('01', 'root/level', { number: level }), choice('02', 'root/ancestry', refOf(ANCESTRIES[ancestry])),
    ...(heritage ? [choice('03', 'root/heritage', refOf(HERITAGES[heritage]))] : []), ...more], recordFor, { registry: REGISTRY, lists: LISTS });
  return Object.assign(r, { n: (x) => r.graph.resolve(x), ids: (l) => r.held[l].map((e) => e.id), doc: characterDocument(r, { name: 'X' }),
    when: (label, x) => r.graph.view([label]).resolve(x) - r.graph.resolve(x), rules: r.not_encoded.filter((x) => x.app === HER).flatMap((x) => x.rules) });
}
// Each heritage with its own ancestry; a versatile one on a Human.
const OWN = Object.entries(HERITAGES).map(([k, p]) => [p.heritage.ancestry ? entryId(p.heritage.ancestry.name) : 'human', k]);
const autos = (r) => (r.doc.json.stat_block.defense.automatic_abilities ?? []).map((a) => a.name);

test('the six ancestries, from print: Hit Points, Speed, size, attributes, senses, traits, languages', () => {
  const got = Object.fromEntries(['dwarf', 'gnome', 'goblin', 'halfling', 'leshy', 'orc'].map((a) => {
    const r = on(a);
    assert.deepEqual(r.marks, [], a);
    return [a, [r.n('hp_max'), r.n('speed'), r.doc.json.stat_block.creature_type.size, ['str', 'dex', 'con', 'int', 'wis', 'cha'].map((x) => r.n(`attributes.${x}`)).join(), r.n('ancestry.boosts.free'),
      r.ids('senses').join(), r.ids('traits').join(), r.ids('languages').join()]];
  }));
  assert.deepEqual(got, {
    dwarf: [10, 20, 'Medium', '0,0,1,0,1,-1', 1, 'darkvision', 'dwarf,humanoid', 'common,dwarven'],
    gnome: [8, 25, 'Small', '-1,0,1,0,0,1', 1, 'low_light_vision', 'gnome,humanoid', 'common,fey,gnomish'],
    goblin: [6, 25, 'Small', '0,1,0,0,-1,1', 1, 'darkvision', 'goblin,humanoid', 'common,goblin'],
    halfling: [6, 25, 'Small', '-1,1,0,0,1,0', 1, '', 'halfling,humanoid', 'common,halfling'],
    leshy: [8, 25, 'Small', '0,0,1,-1,1,0', 1, 'low_light_vision', 'leshy,plant', 'common,fey'],
    orc: [10, 25, 'Medium', '0,0,0,0,0,0', 2, 'darkvision', 'humanoid,orc', 'common,orcish'],
  });
});

test('every Player Core heritage builds with no mark at 1st and 20th level and is read; every printed text on the sheet is the book\'s', () => {
  assert.equal(OWN.length, 49);
  for (const [a, h] of OWN) for (const level of [1, 20]) {
    const r = on(a, h, level);
    assert.deepEqual([r.marks, r.doc.skipped], [[], undefined], h);
    assert.ok(!r.rules.some((x) => /aren't read yet/.test(x)), h);
  }
  // Quoted text: every sentence an overlay repeats is in its record.
  const flat = (s) => s.replace(/\s+/g, ' ').toLowerCase();
  for (const o of OVERLAYS.filter((x) => published.get(x.entry_id)?.heritage)) {
    const text = flat(published.get(o.entry_id).heritage.text);
    const quoted = [...(o.effects ?? []).map((e) => e.entry?.text), ...(o.not_encoded ?? []).filter((t) => t.startsWith('You treat')), ...(o.not_encoded ?? []).map((t) => /"([^"]+)"/.exec(t)?.[1])].filter(Boolean);
    // A sentence that starts mid-sentence in print, or drops a flavour clause, matches without its first word.
    for (const q of quoted) for (const s of flat(q).split(/(?<=\.) /)) assert.ok(text.includes(s.replace(/^\S+ /, '').replace(/\.$/, '')), `${o.entry_id}: ${s}`);
  }
});

test('named ancestry features: their printed text; Keen Eyes is Whisper Elf\'s switch too', () => {
  assert.deepEqual([autos(on('dwarf')), autos(on('halfling')), autos(on('leshy'))], [['Clan Dagger'], ['Keen Eyes'], ['Plant Nourishment']]);
  assert.equal(on('halfling').when({ situation: 'to Seek hidden or undetected creatures within 30 feet' }, 'perception'), 2);
});

test('Hit Points, Speeds and resistances', () => {
  assert.deepEqual([['goblin', 'unbreakable_goblin'], ['leshy', 'root_leshy'], ['orc', 'hold-scarred_orc']].map(([a, h]) => on(a, h).n('hp_max')), [10, 10, 12]);
  const sea = on('leshy', 'seaweed_leshy');
  assert.deepEqual([sea.n('speed'), sea.n('speed.swim')], [20, 20]);
  for (const [a, h, type] of [['dwarf', 'forge_dwarf', 'fire'], ['dwarf', 'strong-blooded_dwarf', 'poison'], ['goblin', 'charhide_goblin', 'fire'], ['goblin', 'snow_goblin', 'cold'], ['orc', 'grave_orc', 'void']]) {
    assert.deepEqual([1, 5, 20].map((l) => on(a, h, l).n(`resistances.${type}`)), [1, 2, 10], h);
  }
});

test('Fungus Leshy: the plant trait goes and fungus comes, whatever the order; crossing out the line brings plant back', () => {
  const r = on('leshy', 'fungus_leshy');
  assert.deepEqual([r.ids('traits'), r.ids('senses')], [['fungus', 'leshy'], ['darkvision', 'low_light_vision']]);
  assert.deepEqual(r.doc.json.stat_block.creature_type.creature_types, ['Fungus', 'Leshy']);
  assert.deepEqual(r.graph.explain('traits').removed.map((e) => [e.id, e.sources.length, e.by.length]), [['plant', 1, 1]]);
  const line = overlayFor({ entry_id: HERITAGES.fungus_leshy['entry-id'] }).effects.find((e) => e.op === 'remove');
  const back = on('leshy', 'fungus_leshy', 1, [{ kind: 'cross', id: id('90'), v: 1, params: { on: { app: HER, line } } }]);
  assert.deepEqual(back.ids('traits'), ['fungus', 'leshy', 'plant']);
  // A pick that needs the plant trait is marked for a Fungus Leshy, not for another leshy.
  const plant = (h) => on('leshy', h, 1, [{ kind: 'give', id: id('50'), v: 1, params: { record: { id: 'needs-plant' }, level: 1 } }, choice('51', `${id('50')}/feat`, { id: 'plant-feat' })]).marks.filter((m) => m.code === 'off_list').map((m) => m.reason);
  assert.deepEqual([plant('fungus_leshy'), plant('leaf_leshy')], [['has no trait of traits'], []]);
});

test('remove: an entry id alone, on a list, never in a user record; one nobody added changes nothing', () => {
  const g = (...effects) => { const d = new DAG(); d.load({ id: 'root', nodes: { l: { list: true }, n: { base: 0 } } }); d.load({ id: 'x', effects }); return d; };
  const remove = (more) => ({ target: 'l', op: 'remove', entry: { id: 'a' }, ...more });
  assert.deepEqual(g(remove(), { target: 'l', op: 'add', entry: { id: 'a' } }).resolve('l'), []);
  assert.deepEqual(g({ target: 'l', op: 'add', entry: { id: 'a' } }, { target: 'l', op: 'add', entry: { id: 'b' } }, remove()).resolve('l').map((e) => e.id), ['b']);
  const two = g(remove());
  for (const id of ['y', 'z']) two.load({ id, effects: [{ target: 'l', op: 'add', entry: { id: 'a' } }] });
  assert.deepEqual([two.resolve('l'), two.explain('l').removed], [[], [{ id: 'a', sources: ['y', 'z'], by: ['x'] }]], 'every source of the entry');
  const none = g(remove()).explain('l');
  assert.deepEqual([none.removed, none.modifiers], [undefined, [{ source: 'x', op: 'remove', entry: { id: 'a' }, kept: false, reason: 'remove: nothing adds a' }]]);
  const named = g(remove(), { target: 'l', op: 'add', entry: { id: 'a', name: 'A' } }, { target: 'l', op: 'add', entry: { id: 'a', name: 'B' } });
  assert.equal(named.explain('l').conflicts, undefined, 'a removed entry has no conflict to mark');
  // A pick can name what goes; its printed name isn't put on the remove.
  const picked = build({ id: 'root', nodes: { l: { list: true } }, effects: [{ target: 'l', op: 'add', entry: { id: 'a' } }],
    choices: [{ id: 'lose', level: 1, options: [{ id: 'a', name: 'Alpha' }], effects: [{ target: 'l', op: 'remove', entry: { id: '{pick}' } }] }] }, [choice('01', 'root/lose', { value: 'a' })], () => null, {});
  assert.deepEqual([picked.marks, picked.held.l], [[], []]);
  // An instead that reads the list sees it without the entry.
  const reads = new DAG();
  reads.load({ id: 'root', nodes: { l: { list: true }, m: { list: true } }, effects: [{ target: 'l', op: 'add', entry: { id: 'a' } }, { target: 'm', op: 'add', entry: { id: 'p' }, instead: { has: 'a', in: 'l', entry: { id: 'q' } } }] });
  assert.deepEqual(reads.resolve('m').map((e) => e.id), ['q']);
  reads.load({ id: 'x', effects: [remove()] });
  assert.deepEqual(reads.resolve('m').map((e) => e.id), ['p']);
  assert.throws(() => g(remove({ target: '*' })), /names its list, with no wildcard/);
  assert.throws(() => g(remove({ entry: { id: 'a', name: 'A' } })), /a remove takes only an entry id/);
  assert.throws(() => g(remove({ entry: undefined, value: 1 })), /takes only an add with an entry/);
  assert.throws(() => g(remove({ target: 'n' })), /only a list takes an entry/);
  assert.deepEqual(checkUserRecord({ name: 'x', effects: [remove({ target: 'traits' })] }).errors, ["effects/0: remove isn't allowed in a user record"]);
});

test('jaws and spine: finesse unarmed Strikes beside the Fist', () => {
  for (const [a, h, name] of [['goblin', 'razortooth_goblin', 'jaws'], ['leshy', 'cactus_leshy', 'spine']]) {
    const strikes = on(a, h).doc.json.stat_block.offense.offensive_actions.map((x) => x.attack);
    assert.deepEqual(strikes.map((s) => s.weapon).sort(), ['fist', name].sort());
    const s = strikes.find((x) => x.weapon === name);
    assert.deepEqual([s.damage.map((d) => [d.formula, d.damage_type]), s.traits.map((t) => t.name).sort()], [[['1d6', 'piercing']], ['Finesse', 'Unarmed']]);
  }
});

test('skills and feats: trained before the class, and granted feats with their choice made', () => {
  const names = (r) => r.doc.json.character.feats.map((f) => [f.feat.name, f.kind, f.picks?.terrain?.[0].name].filter(Boolean));
  const ready = on('orc', 'battle-ready_orc');
  assert.deepEqual([ready.n('rank.skills.intimidation'), ready.n('skills.before_class.intimidation'), names(ready)], [1, 1, [['Intimidating Glare', 'skill']]]);
  const winter = on('orc', 'winter_orc');
  assert.deepEqual([winter.n('rank.skills.survival'), winter.n('skills.before_class.survival')], [1, 1]);
  const deep = on('orc', 'deep_orc');
  assert.deepEqual(names(deep).sort(), [['Combat Climber', 'skill'], ['Terrain Expertise', 'skill', 'Underground']]);
  assert.equal(deep.when({ situation: 'in underground terrain' }, 'skills.survival'), 1);
  assert.deepEqual(names(on('orc', 'hold-scarred_orc')), [['Diehard', 'general']]);
});

test('Nomadic Halfling: two languages, one more for each Multilingual', () => {
  const pick = (n, value) => choice(String(n), `${HER}/languages`, { value });
  const three = [pick(10, 'dwarven'), pick(11, 'elven'), pick(12, 'gnomish')];
  assert.deepEqual(on('halfling', 'nomadic_halfling', 1, three).marks.map((m) => m.code), ['over_count']);
  const multilingual = (n) => ({ kind: 'give', id: id(n), v: 1, params: { record: { name: 'Multilingual', entry_id: 'c31c2ef7-4ef7-40f5-8683-cf1382457bb6' }, level: 1 } });
  const marks = (...more) => on('halfling', 'nomadic_halfling', 1, [...three, pick(13, 'goblin'), ...more]).marks.filter((m) => m.code === 'over_count').map((m) => m.step);
  assert.deepEqual([marks(multilingual(20), multilingual(21)), marks(multilingual(20)), marks()], [[], [id(13)], [id(12), id(13)]], 'twice: four; one taken away: the fourth is marked');
});

test('saves: switches, and successes that become critical successes', () => {
  const up = (r, save, more) => degreeOf({ total: 15, dc: 15, die: 10, adjustments: r.held[`degrees.saves.${save}`], traits: [], ...more });
  const warden = on('dwarf', 'death_warden_dwarf');
  assert.deepEqual([up(warden, 'will', { traits: ['void'] }), up(warden, 'will', { against: ['effects created by undead creatures'] }), up(warden, 'will')], ['critical_success', 'critical_success', 'success']);
  assert.equal(up(on('halfling', 'gutsy_halfling'), 'reflex', { traits: ['emotion'] }), 'critical_success');
  const gut = { against: 'afflictions and the sickened condition, from something you ingested' };
  const iron = on('goblin', 'irongut_goblin');
  assert.deepEqual([iron.when(gut, 'saves.will'), up(iron, 'fortitude', { against: [gut.against] }), up(iron, 'will', { against: [gut.against] })], [2, 'critical_success', 'success']);
  for (const [a, h] of [['dwarf', 'rock_dwarf'], ['leshy', 'root_leshy']]) {
    const r = on(a, h);
    const [dc, save] = [{ situation: 'for your DC against Reposition, Shove, or Trip' }, { against: 'effects that would move you or knock you prone' }];
    assert.deepEqual([r.when(dc, 'saves.reflex'), r.when(dc, 'saves.will'), r.when(save, 'saves.will')], [2, 0, 2], h);
  }
  assert.deepEqual([on('orc', 'grave_orc').when({ against: 'death or void effects' }, 'saves.fortitude'), on('orc', 'rainfall_orc').when({ against: 'diseases' }, 'saves.will'),
    on('orc', 'rainfall_orc').when({ situation: 'to Climb or Swim' }, 'skills.athletics')], [1, 1, 2]);
  const ancient = on('dwarf', 'ancient-blooded_dwarf');
  assert.equal(ancient.when({ situation: 'after Call on Ancient Blood, until the end of the turn' }, 'saves.will'), 1);
  assert.deepEqual(ancient.doc.json.stat_block.defense.reactive_abilities.map((x) => x.name), ['Call on Ancient Blood']);
});

test('senses and versatile heritages: darkvision where the ancestry has low-light vision; their feats', () => {
  for (const [h, trait] of [['changeling', 'changeling'], ['nephilim', 'nephilim']]) {
    assert.deepEqual([on('halfling', h).ids('senses'), on('gnome', h).ids('senses')], [['low_light_vision'], ['darkvision', 'low_light_vision']], h);
    assert.ok(on('halfling', h).ids('traits').includes(trait) && on('halfling', h).ids('ancestry.feat_traits').includes(trait));
  }
  const dromaar = on('human', 'dromaar');
  assert.deepEqual([dromaar.ids('ancestry.feat_traits'), dromaar.ids('senses')], [['dromaar', 'human', 'orc'], ['low_light_vision']]);
  const scent = on('gnome', 'sensate_gnome').doc.json.stat_block.senses.special_senses.find((s) => s.name === 'Scent');
  assert.deepEqual([scent.range.range, scent.modifiers[0].name], [30, 'imprecise']);
});
