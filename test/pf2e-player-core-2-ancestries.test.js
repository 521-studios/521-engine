// Player Core 2's ancestries, their heritages and their ancestry feats of levels 1 to 5 (fc82.114), built on the real root from copies of the
// published records: the Catfolk, Hobgoblin, Kholo, Kobold, Lizardfolk, Ratfolk, Tengu
// and Tripkee (pp. 8-38).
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
  kholo: 'ant cave dog great sweetbreath winter witch',
  kobold: 'cavernstalker dragonscaled elementheart spellhorn strongjaw tunnelflood venomtail',
  lizardfolk: 'cliffscale cloudleaper frilled sandstrider unseen wetlander woodstalker',
  ratfolk: 'deep desert longsnout sewer shadow snow tunnel',
  tengu: 'dogtooth jinxed mountainkeeper skyborn stormtossed taloned wavediver',
  tripkee: 'poisonhide riverside snaptongue stickytoe thickskin windweb',
};
// The feats with something on the sheet, by the start of each one's entry id.
const feats = `d6fad003 7059767e cd0e4b8f 87f67c8f 734776f0 d5704218 41f87345 dcbcb79f
  d101830f c126c789 31ff2e16 aa15bdb4
  24076ffa a756d3f9 bb96f135 23da1a05 c7fd759e f73fc21b 14d0841f 5f81b5a1 b5eba8aa d92ad389 d6c4f720
  0c5015d3 2859ffaf 0eb6be87 d62b35f6 0ed89f26 5a3f3560 bef23abd b2b52ddb b3a645c2 3d42ef91 bb9dafbc
  e6c11cbf 7b00b849 c11110b5 7fa6eca6 1a217ea2 18b4dcfe ff946ba2 b6b21d2e 32899a6f e77310ce fc4f5e77
  c47377ff a2bc1924 8f552a40 7e94226e a1dcb274 2a003a67 0de60ce1 e9c54601 5df7e171
  0df5100a 0d881ec9 e4269d0c 23e66f4e 68bdc810 25b5c184 64e8c871 1d9db11f f916aa53
  7bb23d1d 4b1e4ecf 7820e4b6 6533ec77 a6c64551 e9ed0ee9 4f7be117 bb64ca9c 38928cce f9af50b7 22296a57 556ac79e 1578024c
  be0dcd40 dd9f067f 0550e5e2 29fcd3e3 78dfac19 d189c1ce bb4bdb52 8ddf92df 872670e4
  ae65e398 95c0688e c3917812 a735acba 2971b737 21048913 33a69f34 3acc99f5 acf673a9 73c8e60b 08322d86
  e63f7f57 a0c13218 ab5dd646 10d19384 f12027d8 2f890780 a8188819`.split(/\s+/).map((x) => OVERLAYS.find((o) => o.entry_id?.startsWith(x)));
// The versatile heritages, each on an ancestry without low-light vision and one with it.
const VERSATILE = { dhampir: 'hobgoblin', dragonblood: 'lizardfolk', duskwalker: 'catfolk' };
const ANCESTRIES = Object.fromEntries(Object.keys(HERITAGES).map((a) => [a, read(`ancestries/player_core_2/${a}`)]));
const OWN = Object.fromEntries(Object.entries(HERITAGES).flatMap(([a, names]) => names.split(' ').map((n) => [n === 'winter' ? `${n}_${a}` : n, [a, read(`heritages/player_core_2/${n}_${a === 'ratfolk' ? 'rat' : a}`)]])).concat(Object.entries(VERSATILE).map(([h, a]) => [h, [a, read(`heritages/player_core_2/${h}`)]])));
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
    kholo: [8, 25, 'Medium', '1,0,0,1,-1,0', 1, 'low_light_vision', 'humanoid,kholo', 'common,kholo', ''],
    kobold: [6, 25, 'Small', '0,1,-1,0,0,1', 1, 'darkvision', 'humanoid,kobold', 'common,sakvroth', ''],
    lizardfolk: [8, 25, 'Medium', '1,0,0,-1,1,0', 1, '', 'humanoid,lizardfolk', 'common,iruxi', ''],
    ratfolk: [6, 25, 'Small', '-1,1,0,1,0,0', 1, 'low_light_vision', 'humanoid,ratfolk', 'common,ysoki', ''],
    tengu: [6, 25, 'Medium', '0,1,0,0,0,0', 1, 'low_light_vision', 'humanoid,tengu', 'common,tengu', ''],
    tripkee: [6, 25, 'Small', '-1,1,0,0,1,0', 1, 'low_light_vision', 'humanoid,tripkee', 'common,tripkee', ''],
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
    const o = overlayFor({ entry_id: p['entry-id'] }) ?? {}; // none for one that needs nothing
    const text = flat(strings(p.heritage).join(' '));
    for (const q of [...(o.effects ?? []).map((e) => e.entry?.text), ...(o.not_encoded ?? []).map((t) => /"([^"]+)"/.exec(t)?.[1])].filter(Boolean)) {
      for (const s of flat(q).split(/(?<=[.:]) /)) if (!/^(one action|requirements)/.test(s)) assert.ok(text.includes(s.replace(/^\S+ /, '').replace(/\.$/, '')), `${h}: ${s}`);
    }
  }
});

test('heritages: Hit Points, Speeds, resistances, senses and saves', () => {
  assert.deepEqual([on('kobold').n('hp_max'), on('dragonscaled').n('hp_max'), on('tunnelflood').n('speed.swim')], [6, 10, 15]);
  assert.deepEqual([1, 5, 20].map((l) => on('winter_catfolk', l).n('resistances.cold')), [1, 2, 10]);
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
    assert.deepEqual([degrees(groomed, { traits: ['disease'] }), degrees(groomed, {})], [['critical_success', 'failure'], ['success', 'failure']], s);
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

test('Kholo and Lizardfolk heritages', () => {
  assert.deepEqual([on('great').n('hp_max'), on('ant').doc.json.stat_block.creature_type.size, on('cave').ids('senses').includes('darkvision'), on('wetlander').n('speed.swim')], [10, 'Small', true, 15]);
  assert.equal(on('dog').when({ situation: 'with both hands free, running on all fours' }, 'speed'), 5);
  for (const [h, type] of [['winter_kholo', 'cold'], ['sandstrider', 'fire']]) assert.deepEqual([1, 5, 20].map((l) => on(h, l).n(`resistances.${type}`)), [1, 2, 10], h);
  assert.deepEqual(['ant', 'sweetbreath'].map((h) => on(h)).map((r) => [r.n('rank.skills.deception'), r.n('rank.skills.diplomacy'), r.open.includes(`${HER}/skill`)]), [[1, 0, false], [0, 1, false]]);
  assert.equal(on('ant').when({ situation: 'for initiative' }, 'skills.deception'), 1);
  assert.deepEqual(innate(on('witch', 3)), [['Occult', [['figment', true, 2]]]]);
  const wood = on('woodstalker');
  assert.deepEqual([wood.open.some((s) => s.includes('terrain')), wood.wrong, wood.picks.some((p) => p.value === 'underbrush')], [false, [], true]);
  assert.ok(on('lizardfolk').applications.some((a) => a.path.endsWith('/breath-control')));
  // Crossing out the heritage's line gives the printed size back.
  const line = overlayFor({ entry_id: OWN.ant[1]['entry-id'] }).effects.find((e) => e.target === 'size.small');
  assert.equal(on('ant', 1, { more: [{ kind: 'cross', id: id('90'), v: 1, params: { on: { app: HER, line } } }] }).doc.json.stat_block.creature_type.size, 'Medium');
});

test("crossing out a feat that improves an attack, or the attack itself, leaves one that isn't crossed out", () => {
  const live = (who, feat, app, more = []) => {
    const r = on(who, 5, { feat, more: [...more, { kind: 'cross', id: id('90'), v: 1, params: { on: { app } } }] });
    return r.doc.json.stat_block.offense.offensive_actions.flatMap((a, i) => (a.attack && a.attack.weapon.toLowerCase() !== 'fist' && !r.doc.paths[`/stat_block/offense/offensive_actions/${i}`]?.crossed ? [a.attack.damage[0].formula] : []));
  };
  assert.deepEqual([live('ratfolk', 'e77310ce', FEAT), live('ratfolk', 'e77310ce', `${FEAT}/vicious-incisors`)], [['1d4-1'], ['1d4-1']]);
  const claws = [choice('11', `${FEAT}/armament`, { value: 'claws' })];
  assert.deepEqual([live('kholo', '24076ffa', FEAT), live('kholo', '24076ffa', `${FEAT}/crunch`)], [['1d6+1'], ['1d6+1']]);
  // A crossed-out feat's picks still count (doc 14), so the improved claws stay until their own attack is crossed out.
  assert.deepEqual([live('lizardfolk', '2859ffaf', FEAT, claws), live('lizardfolk', '2859ffaf', `${FEAT}/claws`, claws)], [['1d6+1'], ['1d4+1']]);
});

test('Shed Tail: a penalty to Balance until the tail grows back', () => {
  assert.equal(on('lizardfolk', 5, { feat: 'd62b35f6' }).when({ situation: 'to Balance, until your shed tail grows back' }, 'skills.acrobatics'), -2);
});

test("Crunch and Iruxi Armaments: an improved attack takes the ancestry's place, for that ancestry only; critical specialization at 5th", () => {
  const JAWS = ['jaws', '1d6+1', 'piercing', 'Unarmed'];
  const CLAW = ['claw', '1d4+1', 'slashing', 'Agile,Finesse,Unarmed'];
  assert.deepEqual([attacks(on('kholo')), attacks(on('kholo', 1, { feat: '24076ffa' })), attacks(on('hobgoblin', 1, { feat: '24076ffa' }))], [[JAWS], [['jaws', '1d8+1', 'piercing', 'Grapple,Unarmed']], []]);
  const armed = (who, pick, level = 1) => on(who, level, { feat: '2859ffaf', more: [choice('11', `${FEAT}/armament`, { value: pick })] });
  assert.deepEqual(['claws', 'fangs', 'tail'].map((x) => attacks(armed('lizardfolk', x))), [[['claw', '1d6+1', 'slashing', 'Agile,Finesse,Unarmed,Versatile']], [CLAW, ['fangs', '1d8+1', 'piercing', 'Unarmed']], [CLAW, ['tail', '1d6+1', 'bludgeoning', 'Sweep,Unarmed']]]);
  assert.deepEqual(attacks(armed('hobgoblin', 'claws')), []);
  const critical = (level) => { const r = armed('lizardfolk', 'tail', level); return r.graph.names().filter((n) => n.endsWith('.critical_specialization') && r.n(n) > 0).map((n) => n.split('.')[1]); };
  assert.deepEqual([critical(4), critical(5).length > 0, critical(5).every((a) => a.startsWith(FEAT))], [[], true, true]);
  // "You can take this feat multiple times, choosing a different unarmed attack option each time."
  const twice = (second) => on('lizardfolk', 1, { feat: '2859ffaf', more: [choice('11', `${FEAT}/armament`, { value: 'tail' }), { kind: 'give', id: id('12'), v: 1, params: { record: { entry_id: feats.find((o) => o.entry_id.startsWith('2859ffaf')).entry_id }, level: 1 } }, choice('13', `${id('12')}/armament`, { value: second })] }).wrong;
  assert.deepEqual([twice('fangs'), twice('tail')], [[], ['not_distinct']]);
});

test('Kholo and Lizardfolk feats', () => {
  const pack = on('kholo', 1, { feat: 'f73fc21b' });
  assert.deepEqual(['perception', 'skills.athletics'].map((n) => pack.when({ situation: 'to Aid' }, n)), [2, 2]);
  const resist = on('kholo', 5, { feat: '5f81b5a1' });
  assert.deepEqual(['diseases', 'poisons'].map((against) => resist.when({ against }, 'saves.fortitude')), [1, 1]);
  assert.deepEqual(['disease', 'poison', 'fear'].map((t) => degreeOf({ total: 12, dc: 10, die: 10, adjustments: resist.held['degrees.saves.will'], traits: [t] })), ['critical_success', 'critical_success', 'success']);
  assert.deepEqual(innate(on('witch', 5, { feat: 'b5eba8aa' })), [['Occult', [['ventriloquism', undefined, 1], ['figment', true, 3]]]]);
  const medicine = 'to Administer First Aid, Treat Disease, or Treat Wounds with blood from your right side';
  assert.equal(on('kholo', 5, { feat: 'd6c4f720' }).when({ situation: medicine }, 'skills.medicine'), 1);
  const swim = (h) => on(h, 5, { feat: 'bb9dafbc' }).n('speed.swim');
  assert.deepEqual([swim('unseen'), swim('wetlander')], [15, 25]);
  const grip = (h) => { const r = on(h, 5, { feat: '3d42ef91' }); return [r.graph.names().includes('speed.climb') ? r.n('speed.climb') : 0, autos(r).includes("Gecko's Grip"), r.wrong]; };
  assert.deepEqual([grip('unseen'), grip('cliffscale')], [[0, true, []], [15, false, []]]);
  const lore = on('lizardfolk', 1, { feat: '0ed89f26', more: [choice('11', `${FEAT}/trained`, { value: 'occultism' }), choice('12', `${FEAT}/lore`, { value: 'astrology_lore' })] });
  assert.deepEqual([['survival', 'occultism', 'nature', 'astrology_lore'].map((s) => lore.n(`rank.skills.${s}`)), lore.wrong], [[1, 1, 0, 1], []]);
  const detect = refOf([...published.values()].find((p) => p.name.toLowerCase() === 'detect magic'));
  const bone = on('lizardfolk', 1, { feat: '0c5015d3', more: [choice('11', `${FEAT}/tradition`, { value: 'primal' }), choice('12', `${FEAT}/cantrip`, detect)] });
  assert.deepEqual([innate(bone), bone.wrong], [[['Primal', [['detect magic', true, 1]]]], []]);
});

test('Ratfolk and Tripkee heritages', () => {
  assert.deepEqual([on('thickskin').n('hp_max'), on('riverside').n('speed.swim'), on('deep').ids('senses').includes('darkvision')], [8, 15, true]);
  assert.deepEqual([1, 5, 20].map((l) => on('snow', l).n('resistances.cold')), [1, 2, 10]);
  assert.equal(on('desert').when({ situation: 'with both hands free, running on all fours' }, 'speed'), 5);
  const nose = on('longsnout');
  assert.deepEqual([nose.held.senses.find((e) => e.id === 'scent').range, nose.when({ situation: 'to Seek a creature or object within the range of your scent' }, 'perception')], [30, 2]);
  for (const h of ['sewer', 'thickskin']) assert.deepEqual(['diseases', 'poisons'].map((against) => on(h).when({ against }, 'saves.fortitude')), [1, 1], h);
  assert.deepEqual(['disease', 'poison', 'fear'].map((t) => degreeOf({ total: 12, dc: 10, die: 10, adjustments: on('sewer').held['degrees.saves.fortitude'], traits: [t] })), ['critical_success', 'critical_success', 'success']);
  assert.deepEqual([on('shadow').n('rank.skills.intimidation'), on('shadow').wrong], [1, []]);
  assert.ok(on('tunnel').applications.some((a) => a.path === `${HER}/quick-squeeze`));
  assert.deepEqual(['fortitude', 'reflex', 'will'].map((s) => on('stickytoe').when({ situation: 'for your DC against Disarm, Shove, Reposition, or Trip' }, `saves.${s}`)), [2, 2, 0]);
  assert.equal(on('tripkee').when({ situation: 'to Climb' }, 'skills.athletics'), 2, 'Natural Climber');
  assert.ok(on('poisonhide').doc.json.stat_block.defense.reactive_abilities.some((a) => a.name === 'Toxic Skin'));
});

test('Ratfolk and Tripkee feats', () => {
  const jaws = (who, feat) => attacks(on(who, 1, { feat }));
  assert.deepEqual([jaws('ratfolk'), jaws('ratfolk', 'e77310ce'), jaws('tripkee', 'e77310ce')],
    [[['jaws', '1d4-1', 'piercing', 'Agile,Finesse,Unarmed']], [['jaws', '1d6-1', 'piercing', 'Agile,Backstabber,Finesse,Unarmed']], []]);
  const lab = on('ratfolk', 5, { feat: '1a217ea2' });
  assert.deepEqual([lab.when({ against: 'poisons' }, 'saves.will'), degreeOf({ total: 12, dc: 10, die: 10, adjustments: lab.held['degrees.saves.will'], traits: ['poison'] })], [1, 'critical_success']);
  // Two such sources on one save: +1, not +2.
  assert.equal(on('sewer', 5, { feat: '1a217ea2' }).when({ against: 'poisons' }, 'saves.will'), 1);
  assert.deepEqual(innate(on('ratfolk', 5, { feat: 'ff946ba2' })), [['Primal', [['animal messenger', undefined, 2]]]]);
  const tinker = on('ratfolk', 1, { feat: '32899a6f' });
  assert.deepEqual([tinker.n('rank.skills.crafting'), tinker.when({ situation: 'to Repair an item when you have a repair toolkit' }, 'skills.crafting'), tinker.wrong], [1, 1, []]);
  assert.equal(on('ratfolk', 1, { feat: 'fc4f5e77' }).n('rank.skills.survival'), 1);
  assert.ok(on('ratfolk', 1, { feat: '18b4dcfe' }).applications.some((a) => a.path === `${FEAT}/familiar`));
  const climb = (h) => on(h, 5, { feat: '0de60ce1' }).n('speed.climb');
  assert.deepEqual([climb('windweb'), climb('stickytoe')], [10, 20]);
  assert.ok(on('tripkee', 1, { feat: '2a003a67' }).ids('senses').includes('darkvision'));
});

const MOUNTAIN_STANCE = '21c7c4cc-d859-4336-a93e-6157d4d6e975';
const exemplar = (name) => choice('04', `${HER}/exemplar`, { value: name });
test('Dragonblood: its exemplar gives Draconic Resistance its type and the breath its shape, and a lineage limits which one fits', () => {
  const plain = on('dragonblood');
  assert.deepEqual([plain.open.includes(`${HER}/exemplar`), plain.held.traits.some((x) => x.id === 'dragonblood'), plain.ids('ancestry.feat_traits').includes('dragonblood')], [false, true, true]);
  assert.equal(degreeOf({ total: 12, dc: 10, die: 10, adjustments: plain.held['degrees.saves.will'], traits: ['fear'] }), 'critical_success');
  const resist = (name, level, more = []) => on('dragonblood', level, { feat: 'e9ed0ee9', more: [exemplar(name), ...more] });
  for (const [name, type] of [['conspirator', 'poison'], ['diabolic', 'fire'], ['empyreal', 'spirit'], ['fortune', 'force'], ['mirage', 'mental']]) assert.deepEqual([1, 5, 20].map((l) => resist(name, l).n(`resistances.${type}`)), [1, 2, 10], name);
  const open = (r) => r.open.includes(`${FEAT}/damage`);
  assert.deepEqual([open(resist('adamantine', 1)), open(resist('diabolic', 1))], [true, false]);
  for (const type of ['bludgeoning', 'acid', 'cold', 'fire', 'electricity', 'sonic']) {
    const r = resist('adamantine', 6, [choice('11', `${FEAT}/damage`, { value: type })]);
    assert.deepEqual([r.n(`resistances.${type}`), r.wrong], [3, []], type);
  }
  assert.ok(!autos(on('dragonblood', 1, { more: [exemplar('omen')] })).includes('Breath of the Dragon'));
  const breath = on('dragonblood', 1, { feat: '4b1e4ecf', more: [exemplar('omen')] }).held['abilities.automatic'].find((x) => x.id === 'breath_of_the_dragon');
  assert.match(breath.text, /15-foot cone of mental damage with a basic Will save/);
  const LINEAGES = { arcane: ['7bb23d1d', 'arcana', 'fortune'], divine: ['6533ec77', 'religion', 'diabolic'], occult: ['f9af50b7', 'occultism', 'omen'], primal: ['22296a57', 'nature', 'horned'] };
  for (const [tradition, [feat, skill, dragon]] of Object.entries(LINEAGES)) for (const [other, [, , theirs]] of Object.entries(LINEAGES)) {
    const r = on('dragonblood', 1, { feat, more: [exemplar(theirs)] });
    assert.deepEqual([r.n(`rank.skills.${skill}`), r.wrong], [1, tradition === other ? [] : ['off_list']], `${tradition} ${theirs} ${dragon}`);
  }
});

test('Dragonblood feats: Draconic and Deadly Aspect, Scaly Hide, Traditional Resistances', () => {
  const give = (n, name) => ({ kind: 'give', id: id(n), v: 1, params: { record: { entry_id: feats.find((o) => o.entry_id.startsWith(name)).entry_id }, level: 1 } });
  const aspect = (pick, more = []) => attacks(on('dragonblood', 5, { feat: 'a6c64551', more: [choice('11', `${FEAT}/attack`, { value: pick }), ...more] })).filter(([, , , t]) => /Forceful|Sweep|Agile.*Finesse/.test(t));
  const CLAW = ['claw', '1d4+1', 'slashing', 'Agile,Finesse,Unarmed']; // the Lizardfolk's own
  const deadly = give('12', '7820e4b6');
  assert.deepEqual([aspect('jaws'), aspect('jaws', [deadly])], [['Forceful,Unarmed'], ['Deadly,Forceful,Unarmed']].map(([t]) => [CLAW, ['jaws', '1d6+1', 'piercing', t]]));
  assert.deepEqual(aspect('tail', [deadly]).at(-1), ['tail', '1d6+1', 'bludgeoning', 'Deadly,Sweep,Trip,Unarmed']);
  const ac = (level) => on('dragonblood', level, { feat: '556ac79e' }).n('ac') - on('dragonblood', level).n('ac');
  assert.deepEqual([1, 4, 5, 20].map(ac), [1, 1, 2, 2]);
  // In Mountain Stance the higher item bonus counts, with the stance's own cap: the scales change nothing.
  const stance = (level, scales, dex) => {
    const r = on('dragonblood', level, { ...(scales ? { feat: '556ac79e' } : {}), more: [{ kind: 'give', id: id('13'), v: 1, params: { record: { entry_id: MOUNTAIN_STANCE }, level: 1 } },
      { kind: 'give', id: id('14'), v: 1, params: { record: { json: { name: 'Quick', effects: [{ target: 'attributes.dex', value: dex }] } }, level: 1 } }] });
    return r.graph.view([{ situation: 'in Mountain Stance' }]).resolve('ac');
  };
  for (const [level, dex] of [[1, 2], [5, 3], [10, 4], [20, 6]]) assert.equal(stance(level, true, dex), stance(level, false, dex), `${level} ${dex}`);
  const both = on('dragonblood', 5, { feat: '7bb23d1d', more: [give('12', '1578024c')] });
  assert.deepEqual(['arcane spells and other arcane magical effects', 'arcane sleep and paralysis effects', 'divine spells and other divine magical effects'].map((against) => [both.when({ against }, 'ac'), both.when({ against }, 'saves.will')]), [[1, 1], [2, 2], [0, 0]]);
});

test('Dhampir and Duskwalker', () => {
  assert.deepEqual([on('duskwalker').ids('senses').includes('darkvision'), on('dragonblood', 1, { feat: 'bb64ca9c' }).ids('senses')], [true, ['low_light_vision']]);
  assert.deepEqual([1, 5, 6, 20].map((l) => innate(on('dhampir', l, { feat: '0df5100a' }))), [1, 3, 3, 10].map((r) => [['Divine', [['charm', undefined, r]]]]));
  assert.deepEqual(attacks(on('dhampir', 1, { feat: 'e4269d0c' })), [['fangs', '1d6', 'piercing', 'Grapple,Unarmed']]);
  const bones = on('dhampir', 5, { feat: '23e66f4e' });
  assert.deepEqual([bones.when({ against: 'diseases' }, 'saves.fortitude'), degreeOf({ total: 12, dc: 10, die: 10, adjustments: bones.held['degrees.saves.fortitude'], traits: ['disease'] })], [2, 'critical_success']);
  const slayer = on('dhampir', 5, { feat: '64e8c871' });
  const flat = slayer.graph.names().find((x) => /^strikes\..*\.damage\.0\.flat$/.test(x));
  assert.deepEqual(['undead creatures', 'undead creatures with the vampire trait'].map((against) => slayer.when({ against }, flat)), [1, 2]);
  const ward = on('duskwalker', 5, { feat: '872670e4' });
  assert.deepEqual(['death effects', 'diseases', 'effects from undead or sahkils', "an undead or sahkil's death effect or disease"].map((against) => ward.when({ against }, 'saves.will')), [1, 1, 1, 2]);
  const life = on('duskwalker', 5, { feat: 'bb4bdb52' }).held.senses.find((s) => s.id === 'lifesense');
  assert.deepEqual([life.acuity, life.range], ['imprecise', 10]);
});
