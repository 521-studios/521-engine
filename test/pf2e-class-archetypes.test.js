// Class archetypes (fc82.66): the Ranger's Vindicator (War of Immortals p. 64), built on the real root from copies of the published records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build, refsOf } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { characterDocument, play } from '../pf2e/character.js';
import { HUNTED_PREY, OFF_GUARD } from '../pf2e/strikes.js';
import { OVERLAYS } from '../pf2e/records/index.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { validate } from './helpers/json-schema.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
const RANGER = read('classes/player_core/ranger');
const [VINDICATOR, AVENGER, ELEMENTALIST] = ['war_of_immortals/vindicator', 'war_of_immortals/avenger', 'rage_of_elements/elementalist'].map((p) => read(`archetypes/${p}`));
const EDGE = Object.fromEntries([['vindication', 'war_of_immortals'], ['flurry', 'player_core']].map(([n, b]) => [n, read(`subclasses/${b}/${n}`)]));
const DEITY = { ...Object.fromEntries(['sarenrae_the_dawnflower', 'urgathoa_the_pallid_princess', 'shelyn_the_eternal_rose', 'abadar_master_of_the_first_vault'].map((n) => [n.split('_')[0], read(`deities/player_core/${n}`)])), jezelda: read('deities/divine_mysteries/jezelda_mistress_of_the_hungry_moon') };
// No copied deity has a simple weapon with a small die, nor an advanced one.
const armed = (entry, name, aonid) => { const d = JSON.parse(JSON.stringify(DEITY.sarenrae)); d['entry-id'] = entry; d.deity.devotee_benefits.favored_weapon = [{ name, aonid }]; return d; };
Object.assign(DEITY, { sickle: armed('00000000-0000-4000-8000-000000000011', 'sickle', 364), saber: armed('00000000-0000-4000-8000-000000000012', 'sawtooth saber', 423) });
const FIGHTER = read('classes/player_core/fighter');
const [RANGER_FEAT, ROGUE, RACKET, RUFFIAN, AVENGER_FEAT] = ['feats/player_core/ranger_dedication', 'classes/player_core/rogue', 'subclasses/war_of_immortals/avenger', 'subclasses/player_core/ruffian', 'feats/war_of_immortals/avenger_dedication'].map(read);
const [FLAIL, DAGGER] = ['flail', 'dagger'].map((w) => read(`weapons/player_core/${w}`));
const SHIELD_BLOCK = read('feats/player_core/shield_block');
const [DEDICATION, SIMPLICITY, INITIATE, INITIATE_WARDEN] = ['war_of_immortals/vindicator_dedication', 'player_core/deadly_simplicity', 'player_core/domain_initiate', 'player_core/initiate_warden'].map((p) => read(`feats/${p}`));
const INTERROGATE = read('feats/war_of_immortals/interrogate');
const SUN = read('domains/player_core/sun');
const SABER = read('weapons/player_core/sawtooth_saber');
const WARRIOR = read('archetypes/war_of_immortals/warrior_of_legend');
const [WARRIOR_FEAT, DIEHARD, GLAIVE, DEFIANCE] = ['feats/war_of_immortals/warrior_of_legend_dedication', 'feats/player_core/diehard', 'weapons/player_core/glaive', 'feats/war_of_immortals/heroic_defiance'].map(read);
const LATER = Object.fromEntries(['pathfinder_218_titanbane/griefs_fury', 'pathfinder_218_titanbane/hero-gods_bond', 'pathfinder_218_titanbane/martyrs_parry', 'player_core_2/clear_the_way', 'player_core_2/unbalancing_sweep',
  ...['know_thy_doom', 'only_my_doom_may_claim_me', 'piercing_doom', 'razors_edge', 'spear_of_doom'].map((n) => `war_of_immortals/${n}`)].map((p) => [p.split('/')[1], read(`feats/${p}`)]));
const [SENESCHAL, WITCH, SENESCHAL_FEAT, SHADOW] = ['archetypes/war_of_immortals/seneschal', 'classes/player_core/witch', 'feats/war_of_immortals/seneschal_witch_dedication', 'subclasses/player_core/starless_shadow'].map(read);
const [HARBINGER, CLERIC, CREED, HARBINGER_FEAT] = ['archetypes/divine_mysteries/battle_harbinger', 'classes/player_core/cleric', 'subclasses/divine_mysteries/battle_creed', 'feats/divine_mysteries/battle_harbinger_dedication'].map(read);
const [WAR_MAGE, WIZARD, BATTLE_MAGIC, WAR_MAGE_FEAT] = ['archetypes/battlecry/war_mage', 'classes/player_core/wizard', 'subclasses/player_core/school_of_battle_magic', 'feats/battlecry/war_mage_dedication'].map(read);
const [RUNELORD, RUNE_MAGIC, RUNE_FEAT, SCHOOL_FEAT] = ['archetypes/rival_academies/runelord', 'subclasses/rival_academies/school_of_thassilonian_rune_magic', 'feats/rival_academies/runelord_dedication', 'feats/player_core/advanced_school_spell'].map(read);
const FLEXIBLE = read('archetypes/secrets_of_magic/flexible_spellcaster');
const [WELLSPRING, BARD] = ['archetypes/secrets_of_magic/wellspring_mage', 'classes/player_core/bard'].map(read);
const published = new Map([...Object.values(LATER), WELLSPRING, BARD, read('feats/secrets_of_magic/wellspring_mage_dedication'), FLEXIBLE, read('feats/secrets_of_magic/flexible_spellcaster_dedication'), read('feats/rage_of_elements/elementalist_dedication'), RUNELORD, RUNE_MAGIC, RUNE_FEAT, SCHOOL_FEAT, WAR_MAGE, WIZARD, BATTLE_MAGIC, WAR_MAGE_FEAT, HARBINGER, CLERIC, CREED, HARBINGER_FEAT, SENESCHAL, WITCH, SENESCHAL_FEAT, SHADOW, WARRIOR, WARRIOR_FEAT, DIEHARD, GLAIVE, DEFIANCE, RANGER_FEAT, ROGUE, RACKET, RUFFIAN, AVENGER_FEAT, FLAIL, DAGGER, read('weapons/player_core/fist'), RANGER, FIGHTER, SHIELD_BLOCK, VINDICATOR, AVENGER, ELEMENTALIST, DEDICATION, SIMPLICITY, INITIATE, INITIATE_WARDEN, INTERROGATE, SUN, SABER, ...Object.values(EDGE), ...Object.values(DEITY)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES, weapons: [['scimitar', 'Martial'], ['scythe', 'Martial'], ['glaive', 'Martial'], ['crossbow', 'Simple'], ['sickle', 'Simple'], ['sawtooth_saber', 'Advanced']].map(([w, category]) => ({ id: w, name: w, category })) };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH00000000000000000${String(n).padStart(2, '0')}`;
const choice = (n, slot, pick) => ({ kind: 'choice', id: id(n), v: 1, params: { slot, pick: pick.sources ? refOf(pick) : pick } });
const CLASS = id(4);
const ARCH = id(5);
const cross = { kind: 'cross', id: id(60), v: 1, params: { on: { app: ARCH } } };

function ranger({ archetype = VINDICATOR, deity = 'sarenrae', level = 1, more = [], reverse = false } = {}) {
  const steps = [choice(1, 'root/level', { number: level }), choice(4, 'root/class', RANGER), ...(archetype ? [choice(5, `${CLASS}/class-archetype`, archetype)] : []), ...(deity ? [choice(6, `${ARCH}/deity`, DEITY[deity])] : []), ...more];
  const r = withPrerequisites(build(ROOT, reverse ? steps.reverse() : steps, recordFor, { registry: REGISTRY, lists: LISTS }));
  const doc = characterDocument(r, { name: 'X' }).json;
  assert.deepEqual(validate(schema.$defs.pf2e_character_section, doc.character, schema), []);
  return Object.assign(r, { n: (x) => r.graph.resolve(x), doc, c: doc.character, said: r.marks.filter((m) => m.kind !== 'info').map((m) => [m.code, m.kind, m.text ?? m.reason ?? m.slot]) });
}
const skills = (r) => ['nature', 'religion', 'survival', 'medicine'].map((s) => r.n(`rank.skills.${s}`));
const warden = (r) => r.doc.stat_block.offense.offensive_actions.filter((a) => a.spells).map((a) => [a.name, a.spells.spell_tradition, a.spells.spell_list[0].spells.map((s) => s.name).sort()]);

test('a Vindicator at 1st level: its edge is filled in, Religion for Nature, a deity with no divine skill, divine warden spells', () => {
  const plain = ranger({ archetype: null, deity: null });
  const r = ranger();
  assert.deepEqual([r.status, r.said, skills(plain), skills(r)], ['done', [], [1, 0, 1, 0], [0, 1, 1, 0]]);
  // As many skills of its own to pick, and its edge isn't waiting.
  const count = (x) => x.n(`class.${CLASS}.skill_slots`);
  assert.equal(count(r), count(plain));
  assert.deepEqual([plain, r].map((x) => x.open.includes(`${CLASS}/hunters-edge/edge`)), [true, false]);
  assert.deepEqual(r.c.subclasses.map((s) => [s.subclass.name, s.slot]), [['Vindication', `${CLASS}/hunters-edge/edge`]]);
  assert.deepEqual(warden(r), [['Ranger Warden Spells', 'Divine', ["vindicator's mark"]]]);
  assert.deepEqual(r.c.class_archetype, { archetype: refOf(VINDICATOR), slot: `${CLASS}/class-archetype`, replaced: ['Nature'] });
  assert.equal(plain.c.class_archetype, undefined);
  assert.deepEqual(r.c.deities.map((d) => d.deity.name), [DEITY.sarenrae.name]);
  assert.ok(!r.not_encoded.some((x) => x.rules.some((l) => /aren't (on the sheet|read yet)/.test(l) && /indicator/.test(l))));
});

test('its deity: sanctification, and no pick of a divine skill', () => {
  const r = ranger({ deity: 'urgathoa' });
  assert.deepEqual([r.held.traits.some((t) => t.id === 'unholy'), r.n('rank.skills.intimidation')], [true, 0]);
  // Shelyn lists two skills, for a cleric to pick one of.
  assert.ok(!ranger({ deity: 'shelyn' }).open.some((s) => s.endsWith('/divine-skill')));
  assert.ok(ranger({ deity: null }).open.includes(`${ARCH}/deity`));
  // Crossed out, the archetype doesn't ask for one, or check the one picked (fc82.96).
  const under = (r) => [...r.open, ...r.marks.map((m) => m.slot)].filter((s) => s?.startsWith(`${ARCH}/`));
  assert.deepEqual([null, 'sarenrae'].map((deity) => under(ranger({ deity, more: [cross] }))), [[], []]);
});

test('the favored weapon: an advanced one is as good as martial ones; Deadly Simplicity only for a simple weapon or unarmed attack under d6', () => {
  const saber = (archetype, level) => ranger({ archetype, deity: archetype ? 'saber' : null, level, more: [{ kind: 'equip', id: id(40), v: 1, params: { item: refOf(SABER) } }] }).n(`strikes.${id(40)}.melee.rank`);
  assert.deepEqual([1, 4, 5, 12, 13, 20].map((l) => saber(VINDICATOR, l)), [1, 1, 2, 2, 3, 3]);
  assert.equal(saber(null, 5), 0);
  const has = (deity) => ranger({ deity }).c.feats.some((f) => f.feat.name === 'Deadly Simplicity');
  assert.deepEqual(['sarenrae', 'abadar', 'sickle', 'jezelda', 'saber'].map(has), [false, false, true, true, false]);
  // Abadar's crossbow is simple but a d8: no bigger die.
  assert.deepEqual(['abadar', 'sickle'].map((d) => ranger({ deity: d }).n('favored.die_step')), [0, 2]);
});

test('2nd level: Vindicator Dedication is the class feat, and another in its place is marked and stays', () => {
  const r = ranger({ level: 2 });
  assert.deepEqual([r.said, r.open.includes(`${CLASS}/ranger-feat-2`)], [[], false]);
  assert.deepEqual(r.c.feats.filter((f) => f.level === 2).map((f) => [f.feat.name, f.kind, f.slot]), [['Vindicator Dedication', 'class', `${CLASS}/ranger-feat-2`]]);
  assert.ok(!ranger().c.feats.some((f) => f.feat.name === 'Vindicator Dedication'));
  // A person who picks it themselves has it once, with no mark.
  const own = ranger({ level: 2, more: [choice(20, `${CLASS}/ranger-feat-2`, DEDICATION)] });
  assert.deepEqual([own.said, own.c.feats.filter((f) => f.level === 2).length], [[], 1]);
  const other = ranger({ level: 2, more: [choice(20, `${CLASS}/ranger-feat-2`, INITIATE_WARDEN)] });
  assert.deepEqual([other.said, other.c.feats.filter((f) => f.level === 2).map((f) => f.feat.name)], [[['off_list', 'rule', 'Vindicator gives Vindicator Dedication']], ['Initiate Warden']]);
  // The feat needs the archetype.
  assert.deepEqual(ranger({ archetype: null, deity: null, level: 2, more: [choice(20, `${CLASS}/ranger-feat-2`, DEDICATION)] }).said.filter(([c]) => c === 'prerequisite'), [['prerequisite', 'rule', 'Vindicator']]);
});

test('another edge is marked and stays', () => {
  const r = ranger({ more: [choice(20, `${CLASS}/hunters-edge/edge`, EDGE.flurry)] });
  assert.deepEqual([r.said, r.c.subclasses.map((s) => s.subclass.name)], [[['off_list', 'rule', 'Vindicator gives Vindication']], ['Flurry']]);
});

test('Trackless Journey at 5th: urban or natural, in place of the class\'s', () => {
  const at = `${ARCH}/trackless-journey/terrain`;
  const says = (r) => (r.doc.stat_block.defense.automatic_abilities ?? []).filter((a) => a.name === 'Trackless Journey').map((a) => a.text);
  assert.deepEqual([4, 5].map((level) => ranger({ level }).open.includes(at)), [false, true]);
  const r = ranger({ level: 5, more: [choice(20, at, { value: 'urban' })] });
  assert.deepEqual([r.said, says(ranger({ level: 5 })), says(r).length, /^When you move through urban terrains/.test(says(r)[0])], [[], [], 1, true]);
  assert.deepEqual([r.c.class_archetype.replaced, r.c.class_features.filter((f) => f.name === 'Trackless Journey').length], [['Nature', 'Trackless Journey'], 1]);
  assert.ok(RANGER.class.features.some((f) => f.text === says(ranger({ level: 5, more: [choice(20, at, { value: 'natural' })] }))[0]), 'the class\'s own words');
});

test('a domain spell is a warden spell', () => {
  const domain = [{ kind: 'give', id: id(20), v: 1, params: { record: refOf(INITIATE), level: 1 } }, choice(21, `${id(20)}/domain`, SUN)];
  const r = ranger({ more: domain });
  assert.deepEqual([warden(r), r.n('focus_points')], [[['Ranger Warden Spells', 'Divine', ['dazzling flash', "vindicator's mark"]]], 2]);
  // For anyone else it's the cleric's.
  assert.deepEqual(ranger({ archetype: null, deity: null, more: domain }).held['spells.focus'].map((e) => e.class), ['cleric']);
});

test('crossed out, it replaces nothing and fixes nothing', () => {
  const r = ranger({ level: 5, more: [cross] });
  assert.deepEqual([skills(r).slice(0, 2), r.open.includes(`${CLASS}/hunters-edge/edge`), r.open.includes(`${CLASS}/ranger-feat-2`), r.c.subclasses, r.c.class_archetype.replaced], [[1, 0], true, true, undefined, undefined]);
  assert.ok(r.doc.stat_block.defense.automatic_abilities.some((a) => a.name === 'Trackless Journey'));
  // The feat it gave has gone, so one that needs it is marked.
  const at4 = (more) => ranger({ level: 4, more: [choice(22, `${CLASS}/ranger-feat-4`, INTERROGATE), ...more] }).said.filter(([c]) => c === 'prerequisite').length;
  assert.deepEqual([at4([]), at4([cross])], [0, 1]);
});

test('the order of the steps changes nothing, and refsOf names what it fixes', () => {
  const more = [choice(20, `${ARCH}/trackless-journey/terrain`, { value: 'urban' })];
  assert.deepEqual(ranger({ level: 5, more: [...more], reverse: true }).c, ranger({ level: 5, more }).c);
  const refs = refsOf(ROOT, [choice(4, 'root/class', RANGER), choice(5, `${CLASS}/class-archetype`, VINDICATOR)], recordFor).map((x) => x.name);
  assert.ok(['Vindication', 'Vindicator Dedication'].every((n) => refs.includes(n)), refs.join());
});

test('an archetype of another class is marked; one whose prerequisite isn\'t a class is an ask; both say they aren\'t read', () => {
  const unread = (r) => r.not_encoded.flatMap((x) => x.rules).filter((l) => /archetype|Unread|Loose/.test(l));
  const mine = { ...JSON.parse(JSON.stringify(AVENGER)), name: 'Unread', 'entry-id': '00000000-0000-4000-8000-000000000014' }; // any Rogue's nobody has read
  published.set(mine['entry-id'], mine);
  // A made-up one: every published one of that kind may be read some day.
  const loose = { ...JSON.parse(JSON.stringify(ELEMENTALIST)), name: 'Loose', 'entry-id': '00000000-0000-4000-8000-000000000021', 'game-id': 'f'.repeat(32) };
  published.set(loose['entry-id'], loose);
  const [a, e] = [mine, loose].map((archetype) => ranger({ archetype, deity: null }));
  assert.deepEqual([a.said, unread(a)], [[['off_list', 'rule', 'class is not ranger']], ["Unread: its rules aren't read yet"]]);
  assert.deepEqual([e.said, unread(e)], [[['off_list', 'ask', 'needs access, ask your GM: its prerequisite']], ["Loose: its rules aren't read yet"]]);
  assert.deepEqual([a, e].map((r) => [skills(r)[0], r.c.class_archetype.archetype.name]), [[1, 'Unread'], [1, 'Loose']]);
});

test('every archetype\'s drops and fixes name parts of its own class, and a fix is the record it names', () => {
  const CLASSES = { [VINDICATOR['entry-id']]: RANGER, [AVENGER['entry-id']]: ROGUE, [WARRIOR['entry-id']]: FIGHTER, [SENESCHAL['entry-id']]: WITCH, [HARBINGER['entry-id']]: CLERIC, [WAR_MAGE['entry-id']]: WIZARD, [RUNELORD['entry-id']]: WIZARD, [ELEMENTALIST['entry-id']]: WIZARD, [FLEXIBLE['entry-id']]: WIZARD, [WELLSPRING['entry-id']]: BARD };
  const AT = { 'patron/patron': SHADOW, 'deity/deity': DEITY.sarenrae };
  const all = OVERLAYS.filter((o) => o.drops || o.fixes);
  assert.deepEqual(all.map((o) => o.entry_id), Object.keys(CLASSES));
  for (const o of all) {
    const cls = recordFor(refOf(CLASSES[o.entry_id]));
    // One for several classes names each one's parts: here, this class's.
    const others = ['cleric', 'druid', 'witch', 'wizard'].filter((c) => c !== CLASSES[o.entry_id].name.toLowerCase()).map((c) => `${c}-`);
    const ours = (x) => !others.some((c) => x?.startsWith(c));
    for (const d of (o.drops ?? []).filter((x) => ours(x.grant))) {
      const grant = d.grant && cls.grants.find((g) => g.id === d.grant);
      assert.ok(!d.grant || grant, d.name);
      // at: the record a player picks there, a patron or a deity; not every patron has a choice of spell.
      if (d.at) { assert.ok(AT[d.at] && (d.choice === 'lesson-spell' || d.effects.every((t) => recordFor(refOf(AT[d.at])).effects.some((e) => e.target === t)))); continue; }
      const on = d.grant && (d.effects || d.choice) ? recordFor(grant.ref) : cls;
      assert.ok((d.effects ?? []).every((t) => on.effects.some((e) => e.target === t)) && (!d.choice || on.choices.some((c) => c.id === d.choice)), d.name);
    }
    for (const f of o.fixes.filter((x) => ours(x.slot))) {
      const [grant, slot] = f.slot.includes('/') ? f.slot.split('/') : [undefined, f.slot];
      const at = grant ? recordFor(cls.grants.find((g) => g.id === grant).ref) : cls;
      assert.ok(at.choices.some((c) => c.id === slot), f.slot);
      assert.deepEqual(f.ref, refOf(published.get(f.ref.entry_id)));
    }
  }
});

test('crossed out, every archetype leaves its class as it was: nothing it gave, filled in or replaced', () => {
  for (const [arch, cls] of [[VINDICATOR, RANGER], [AVENGER, ROGUE], [WARRIOR, FIGHTER], [SENESCHAL, WITCH], [HARBINGER, CLERIC], [WAR_MAGE, WIZARD], [RUNELORD, WIZARD], [ELEMENTALIST, WIZARD], [FLEXIBLE, WIZARD], [WELLSPRING, BARD]]) {
    const make = (...more) => build(ROOT, [choice(1, 'root/level', { number: 9 }), choice(4, 'root/class', cls), ...more], recordFor, { registry: REGISTRY, lists: LISTS });
    const see = (r) => [r.applications.filter((a) => !a.ended && a.path !== ARCH).map((a) => a.path).sort(), r.graph.names().filter((n) => n.startsWith('rank.') && !n.endsWith('_lore')).map((n) => [n, r.graph.resolve(n)]), r.open.filter((s) => !s.startsWith(`${ARCH}/`))];
    assert.ok(JSON.stringify(see(make(choice(5, `${CLASS}/class-archetype`, arch)))) !== JSON.stringify(see(make())), arch.name);
    assert.deepEqual(see(make(choice(5, `${CLASS}/class-archetype`, arch), cross)), see(make()), arch.name);
  }
});

test('on another class it\'s marked, and nothing is a fault', () => {
  for (const level of [1, 5]) {
    const r = withPrerequisites(build(ROOT, [choice(1, 'root/level', { number: level }), choice(4, 'root/class', FIGHTER), choice(5, `${CLASS}/class-archetype`, VINDICATOR), choice(6, `${ARCH}/deity`, DEITY.sarenrae)], recordFor, { registry: REGISTRY, lists: LISTS }));
    assert.deepEqual(r.marks.map((m) => [m.code, m.kind, m.reason]), [['off_list', 'rule', 'class is not fighter']]);
    assert.equal(r.graph.resolve('rank.skills.religion'), 1);
    for (const other of [HARBINGER, WAR_MAGE, RUNELORD]) {
      const h = withPrerequisites(build(ROOT, [choice(1, 'root/level', { number: level }), choice(4, 'root/class', FIGHTER), choice(5, `${CLASS}/class-archetype`, other)], recordFor, { registry: REGISTRY, lists: LISTS }));
      assert.deepEqual(h.marks.map((m) => [m.code, m.kind, m.reason]), [...(other === WAR_MAGE ? [['repeated', 'rule', undefined]] : []), ['off_list', 'rule', 'class is not fighter']]); // Shield Block, a Fighter's too
    }
  }
});

test('the dedication\'s prerequisite is the archetype, not the edge of the same name', () => {
  const dedication = choice(20, `${CLASS}/ranger-feat-2`, DEDICATION);
  const lacks = (o) => ranger({ level: 2, ...o }).said.filter(([c]) => c === 'prerequisite').length;
  assert.equal(lacks({ archetype: null, deity: null, more: [dedication, choice(21, `${CLASS}/hunters-edge/edge`, EDGE.vindication)] }), 1);
  assert.equal(lacks({ more: [dedication, choice(21, `${CLASS}/hunters-edge/edge`, EDGE.flurry)] }), 0);
});

test('given without a slot, it does all it does when picked', () => {
  const give = { kind: 'give', id: ARCH, v: 1, params: { record: refOf(VINDICATOR), level: 1 } };
  const r = ranger({ archetype: null, level: 2, more: [give] });
  assert.deepEqual([r.said, skills(r), r.c.class_archetype.replaced, r.c.class_archetype.slot], [[['given', 'rule', undefined]], [0, 1, 1, 0], ['Nature'], undefined]);
  assert.deepEqual([r.c.subclasses.map((s) => s.subclass.name), r.c.feats.filter((f) => f.level === 2).map((f) => f.feat.name)], [['Vindication'], ['Vindicator Dedication']]);
});

test('of two archetypes the first step\'s is the sheet\'s, whatever the order; a second copy names nothing twice', () => {
  const two = (reverse, second) => ranger({ more: [choice(7, `${CLASS}/class-archetype`, second)], reverse }).c.class_archetype;
  assert.deepEqual([two(false, AVENGER), two(true, AVENGER)].map((x) => [x.archetype.name, x.replaced]), [['Vindicator', ['Nature']], ['Vindicator', ['Nature']]]);
  assert.deepEqual(two(false, VINDICATOR).replaced, ['Nature']);
});

test('on a class that isn\'t a Ranger, a domain spell stays the cleric\'s', () => {
  const r = build(ROOT, [choice(1, 'root/level', { number: 1 }), choice(4, 'root/class', FIGHTER), choice(5, `${CLASS}/class-archetype`, VINDICATOR), { kind: 'give', id: id(20), v: 1, params: { record: refOf(INITIATE), level: 1 } }, choice(21, `${id(20)}/domain`, SUN)], recordFor, { registry: REGISTRY, lists: LISTS });
  assert.deepEqual(r.held['spells.focus'].filter((e) => /dazzling/.test(e.name)).map((e) => e.class), ['cleric']);
});

test('a deity whose divine skill print doesn\'t name says nothing of it to a Vindicator', () => {
  const odd = JSON.parse(JSON.stringify(DEITY.sarenrae));
  odd['entry-id'] = '00000000-0000-4000-8000-000000000013';
  odd.deity.devotee_benefits.divine_skill = [{ name: 'Lore' }];
  published.set(odd['entry-id'], odd);
  DEITY.odd = odd;
  assert.ok(recordFor(refOf(odd)).not_encoded.some((l) => l.includes('divine skill')));
  assert.ok(!ranger({ deity: 'odd' }).not_encoded.some((x) => x.rules.some((l) => l.includes('divine skill'))));
});

// The Avenger (War of Immortals p. 58). wields: a weapon's record; favored: the deity's, by name.
const favoring = (name, aonid) => { const d = armed(`00000000-0000-4000-8000-0000000000${20 + aonid % 10}`, name, aonid); published.set(d['entry-id'], d); return d; };
function rogue({ archetype = AVENGER, deity = DEITY.sarenrae, level = 1, wields, more = [], reverse = false } = {}) {
  const steps = [choice(1, 'root/level', { number: level }), choice(4, 'root/class', ROGUE), ...(archetype ? [choice(5, `${CLASS}/class-archetype`, archetype)] : []), ...(deity ? [choice(6, `${ARCH}/deity`, deity)] : []),
    ...(wields ? [{ kind: 'equip', id: id(20), v: 1, params: { item: refOf(wields) } }] : []), ...more];
  const r = withPrerequisites(build(ROOT, reverse ? steps.reverse() : steps, recordFor, { registry: REGISTRY, lists: LISTS }));
  const doc = characterDocument(r, { name: 'X' }).json;
  assert.deepEqual(validate(schema.$defs.pf2e_character_section, doc.character, schema), []);
  return Object.assign(r, { n: (x) => r.graph.resolve(x), doc, c: doc.character, said: r.marks.filter((m) => m.kind !== 'info').map((m) => [m.code, m.kind, m.text ?? m.reason ?? m.slot]) });
}
const trained = (r) => Object.keys(SKILL_ATTRIBUTES).filter((s) => r.n(`rank.skills.${s}`) > 0);
const slots = (r) => r.n(`class.${CLASS}.skill_slots`);

test('an Avenger at 1st level: its skills for the Rogue\'s, its racket filled in, Hunt Prey for Surprise Attack', () => {
  const r = rogue();
  assert.deepEqual([r.status, r.said, trained(r), slots(r)], ['done', [], ['intimidation', 'medicine', 'religion', 'stealth'], 3]);
  assert.equal(slots(rogue({ archetype: null, deity: null })), 7);
  // Urgathoa's skill is Intimidation, which it already has: another of its choice.
  const same = rogue({ deity: DEITY.urgathoa });
  assert.deepEqual([trained(same), slots(same)], [['intimidation', 'religion', 'stealth'], 4]);
  assert.deepEqual(r.c.class_archetype, { archetype: refOf(AVENGER), slot: `${CLASS}/class-archetype`, replaced: ['Surprise Attack'] });
  assert.deepEqual(r.c.subclasses.map((s) => s.subclass.name), ['Avenger']);
  const names = (x) => x.doc.stat_block.defense.automatic_abilities.map((a) => a.name);
  assert.deepEqual([names(r).includes('Hunt Prey'), names(r).includes('Surprise Attack'), names(rogue({ archetype: null, deity: null })).includes('Surprise Attack')], [true, false, true]);
  // Hunt Prey again, as Ranger Dedication gives it, is no more and no mark.
  const twice = rogue({ level: 4, more: [choice(30, `${CLASS}/rogue-feat-4`, RANGER_FEAT)] });
  assert.ok(twice.c.feats.some((f) => f.feat.name === 'Ranger Dedication'));
  assert.deepEqual([twice.said.filter(([c]) => c === 'repeated'), names(twice).filter((n) => n === 'Hunt Prey').length], [[], 1]);
  // No sanctification, which print gives only the Vindicator; its anathema stays.
  assert.deepEqual([same.held.traits.some((t) => t.id === 'unholy'), names(same).includes('Sanctification'), names(same).includes('Anathema')], [false, false, true]);
  assert.ok(!r.open.some((s) => s.endsWith('/sanctification')));
  assert.ok(r.c.deities.length === 1 && !r.not_encoded.some((x) => x.rules.some((l) => /aren't (on the sheet|read yet)/.test(l))));
  const reversed = rogue({ reverse: true });
  assert.deepEqual([trained(reversed), slots(reversed), reversed.c.class_archetype], [trained(r), slots(r), r.c.class_archetype]);
});

test('its racket: Strength, medium armor and the favored weapon\'s rank, at the levels the Rogue raises them', () => {
  const ranks = (level) => { const r = rogue({ level }); return ['armor.medium', 'armor.light', 'weapons.favored', 'weapons.martial'].map((n) => r.n(`rank.${n}`)); };
  assert.deepEqual([1, 4, 5, 12, 13, 18, 19].map(ranks), [[1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 2, 2], [1, 1, 2, 2], [2, 2, 3, 3], [2, 2, 3, 3], [3, 3, 3, 3]]);
  const str = { kind: 'choice', id: id(21), v: 1, params: { slot: `${CLASS}/key-attribute`, pick: { value: 'str' } } };
  assert.deepEqual(rogue({ more: [str] }).said, []);
  const r = rogue({ level: 2 });
  assert.deepEqual([r.said, r.c.feats.map((f) => f.feat.name)], [[], ['Avenger Dedication']]);
});

test('its favored weapon: sneak attack only against off-guard prey, and critical specialization against anyone off-guard', () => {
  const [guard, prey] = [{ against: OFF_GUARD }, { against: HUNTED_PREY }];
  const at = `strikes.${id(20)}.melee`;
  const dice = (r, on) => /(\d)d6 precision/.exec(r.graph.view(on).explain(`${at}.damage`).formula)?.[1] ?? '0';
  const all = (r) => [[], [guard], [prey], [guard, prey]].map((on) => `${dice(r, on)} ${r.graph.view(on).resolve(`${at}.critical_specialization`)}`);
  const flail = favoring('flail', 1);
  assert.deepEqual(all(rogue({ deity: flail, wields: FLAIL, level: 5 })), ['0 0', '0 1', '0 0', '2 1']);
  assert.deepEqual(all(rogue({ wields: FLAIL, level: 5 })), ['0 0', '0 0', '0 0', '0 0'], 'not the deity\'s weapon');
  // Analyze Weakness's dice (fc82.99) come only with sneak attack's own.
  const lines = (effects) => [{ kind: 'give', id: id(60), v: 1, params: { record: { json: { name: 'Mine', effects } } } }];
  const more = { target: 'sneak_attack.more', value: 2 };
  assert.deepEqual([[more], [more, { target: 'sneak_attack.dice', value: -2 }]].map((e) => dice(rogue({ deity: flail, wields: FLAIL, level: 5, more: lines(e) }), [guard, prey])), ['4', '0']);
  // One it reaches anyway doesn't get the dice twice.
  assert.deepEqual(all(rogue({ deity: favoring('dagger', 2), wields: DAGGER, level: 1 })), ['0 0', '1 1', '0 0', '1 1']);
  const offered = (r) => play(r, {}).switches.situations.map((s) => s.against).filter(Boolean);
  assert.ok(offered(rogue({ deity: flail, wields: FLAIL })).includes(HUNTED_PREY));
  assert.ok(!offered(rogue({ wields: FLAIL })).includes(HUNTED_PREY));
});

test('the Avenger racket is for Avengers, and another racket on one is the player\'s', () => {
  const racket = (r) => choice(21, `${CLASS}/rogues-racket/racket`, r);
  assert.deepEqual(rogue({ archetype: null, deity: null, more: [racket(RACKET)] }).said.map(([c, k]) => [c, k]), [['off_list', 'ask']]);
  const ruffian = rogue({ more: [racket(RUFFIAN)] });
  assert.deepEqual([ruffian.said, ruffian.c.subclasses.map((s) => s.subclass.name)], [[['off_list', 'rule', 'Avenger gives Avenger']], ['Ruffian']]);
  const off = rogue({ more: [cross] });
  // Its deity goes with it.
  assert.deepEqual([off.c.deities, off.n('rank.weapons.favored')], [undefined, 0]);
  assert.deepEqual([trained(off), slots(off), off.open.includes(`${CLASS}/rogues-racket/racket`)], [['stealth'], 7, true]);
  // On a class that isn't a Rogue, nothing of the Rogue's.
  const fighter = build(ROOT, [choice(1, 'root/level', { number: 2 }), choice(4, 'root/class', FIGHTER), choice(5, `${CLASS}/class-archetype`, AVENGER)], recordFor, { registry: REGISTRY, lists: LISTS });
  assert.deepEqual([fighter.marks.filter((m) => m.kind === 'fault'), fighter.graph.resolve(`class.${CLASS}.skill_slots`)], [[], 3]);
});

// The Warrior of Legend (War of Immortals p. 66), a Fighter's.
function warrior({ level = 1, more = [], archetype = WARRIOR, cls = FIGHTER, weakness = 'slashing', wields = GLAIVE } = {}) {
  const steps = [choice(1, 'root/level', { number: level }), choice(4, 'root/class', cls), ...(archetype ? [choice(5, `${CLASS}/class-archetype`, archetype)] : []),
    ...(archetype && weakness ? [choice(6, `${ARCH}/cursed-weakness`, { value: weakness })] : []), { kind: 'equip', id: id(20), v: 1, params: { item: refOf(wields) } }, ...more];
  const r = withPrerequisites(build(ROOT, steps, recordFor, { registry: REGISTRY, lists: LISTS }));
  const doc = characterDocument(r, { name: 'X' }).json;
  assert.deepEqual(validate(schema.$defs.pf2e_character_section, doc.character, schema), []);
  return Object.assign(r, { n: (x) => r.graph.resolve(x), doc, c: doc.character, weak: doc.stat_block.defense.hitpoints[0].weaknesses?.map((w) => [w.name, w.value]), abilities: (doc.stat_block.defense.automatic_abilities ?? []),
    said: r.marks.filter((m) => m.kind !== 'info').map((m) => [m.code, m.kind, m.reason]) });
}
const armor = (r) => ['light', 'medium', 'unarmored', 'heavy'].map((a) => r.n(`rank.armor.${a}`));
const groups = (r) => ['spear', 'polearm', 'sword'].map((g) => `${r.n(`rank.weapon_groups.${g}`)}/${r.n(`rank.weapon_groups_advanced.${g}`)}`);

test('a Warrior of Legend: no heavy armor or Shield Block, both skills, its cursed weakness and Diehard', () => {
  const r = warrior();
  assert.deepEqual([r.said, armor(r), trained(r), slots(r)], [[], [1, 1, 1, 0], ['acrobatics', 'athletics'], 3]);
  assert.deepEqual(r.c.class_archetype.replaced, ['Heavy armor', 'Shield Block', 'Acrobatics or Athletics']);
  assert.deepEqual(r.c.feats.map((f) => f.feat.name), ['Diehard']);
  assert.ok(!r.open.includes(`${CLASS}/class-skill`));
  assert.ok(warrior({ weakness: null }).open.includes(`${ARCH}/cursed-weakness`));
  // Half your level, at least 1.
  assert.deepEqual([1, 3, 4, 20].map((level) => warrior({ level }).weak), [[['slashing', 1]], [['slashing', 1]], [['slashing', 2]], [['slashing', 10]]]);
  assert.match(r.abilities.find((a) => a.name === 'Cursed Weakness').text, /doomed 2 whenever you take damage from your cursed weakness, slashing/);
  assert.deepEqual([11, 17].map((level) => armor(warrior({ level }))), [[2, 2, 2, 0], [3, 3, 3, 0]]);
  assert.equal(warrior({ archetype: null }).weak, undefined);
  // Shield Block as a general feat is the only one they have; a Fighter who isn't a Warrior has it twice.
  const block = (archetype) => warrior({ level: 3, archetype, more: [choice(30, `${CLASS}/general-feat-3`, SHIELD_BLOCK)] }).said.map(([c]) => c);
  assert.deepEqual([block(WARRIOR), block(null)], [[], ['repeated']]);
});

test('its weapon groups: spears and polearms both, and another is the player\'s, marked', () => {
  assert.deepEqual([4, 5, 13].map((level) => groups(warrior({ level }))), [['0/0', '0/0', '0/0'], ['3/2', '3/2', '0/0'], ['4/3', '4/3', '0/0']]);
  const five = warrior({ level: 5 });
  assert.deepEqual([five.said, five.open.filter((s) => /group|feat-2$/.test(s) && !s.includes('skill'))], [[], []]);
  const sword = warrior({ level: 5, more: [choice(30, `${CLASS}/weapon-mastery/group`, { value: 'sword' })] });
  assert.deepEqual([groups(sword)[2], sword.said], ['3/2', [['off_list', 'rule', 'Warrior Of Legend replaces Weapon group']]]);
  // Weapon Legend's too, at 13th.
  const legend = warrior({ level: 13, more: [choice(30, `${CLASS}/weapon-legend/group`, { value: 'sword' })] });
  assert.deepEqual([groups(legend)[2], legend.said], ['4/3', [['off_list', 'rule', 'Warrior Of Legend replaces Weapon group']]]);
  // An answer to the skill it replaces gives nothing, and so no other skill in its place.
  const skill = warrior({ more: [choice(30, `${CLASS}/class-skill`, { value: 'athletics' })] });
  assert.deepEqual([trained(skill), slots(skill), skill.said], [['acrobatics', 'athletics'], 3, [['off_list', 'rule', 'Warrior Of Legend replaces Acrobatics or Athletics']]]);
});

test('its dedication: damage equal to its doomed value, the highest on, and parrying', () => {
  const doomed = (r, ...values) => r.graph.view(values.map((v) => ({ situation: `while doomed ${v}` }))).explain(`strikes.${id(20)}.melee.damage`).formula;
  const r = warrior({ level: 2 });
  assert.deepEqual(r.c.feats.map((f) => f.feat.name).sort(), ['Diehard', 'Warrior Of Legend Dedication']);
  assert.deepEqual([doomed(r), doomed(r, 2), doomed(r, 1, 2), doomed(r, 3), doomed(r, 4)], ['1d8 slashing', '1d8+2 slashing', '1d8+2 slashing', '1d8+3 slashing', '1d8+4 slashing']);
  assert.equal(doomed(warrior({ level: 2, wields: FLAIL }), 2), '1d6 bludgeoning');
  const ac = (...situations) => r.graph.view(situations.map((situation) => ({ situation }))).resolve('ac') - r.n('ac');
  const [plain, has] = ['a spear or polearm', 'a spear or polearm that has parry'].map((w) => `parrying with ${w}, without heavy armor or a shield`);
  assert.deepEqual([ac(plain), ac(has), ac(plain, has)], [1, 2, 2]);
  const four = warrior({ level: 4, more: [choice(30, `${CLASS}/fighter-feat-4`, DEFIANCE)] });
  const saves = (on) => ['fortitude', 'reflex', 'will'].map((s) => four.graph.view(on).resolve(`saves.${s}`) - four.n(`saves.${s}`));
  assert.deepEqual(saves([{ situation: 'with Heroic Defiance' }]), [1, 1, 1]);
});

test("the Warrior of Legend's later feats: read, and Spear of Doom, Only My Doom and Grief's Fury on the sheet (fc82.93)", () => {
  const give = (n, p) => ({ kind: 'give', id: id(n), v: 1, params: { record: refOf(p) } });
  const has = (level, names, o = {}) => warrior({ level, more: [...names.map((k, i) => give(40 + i, LATER[k])), ...(o.more ?? [])], ...o.as });
  for (const [k, p] of Object.entries(LATER)) assert.ok(!has(20, [k]).not_encoded.some((x) => x.rules.some((l) => /aren't read yet/.test(l))), p.name);
  const at = (r, node, ...situations) => r.graph.view(situations.map((situation) => ({ situation }))).resolve(node);
  const stance = 'in Spear of Doom stance';
  const spear = has(13, ['spear_of_doom']);
  assert.deepEqual([spear.weak, at(spear, 'weaknesses.slashing'), at(spear, 'weaknesses.slashing', stance), at(spear, 'weaknesses.piercing', stance)], [[['slashing', 6]], 6, 13, 0]);
  assert.ok(play(spear, {}).switches.situations.some((s) => s.situation === stance), 'its switch is offered');
  assert.ok(!play(has(13, []), {}).switches.situations.some((s) => s.situation === stance), 'only with the feat');
  // Half your level to physical types but the cursed one, and to nothing until the attack is a weapon's or unarmed.
  const doom = has(15, ['only_my_doom_may_claim_me']);
  const types = ['bludgeoning', 'piercing', 'slashing'];
  const against = 'against weapon and unarmed attacks';
  assert.deepEqual([types.map((t) => at(doom, `resistances.${t}`, against)), types.map((t) => at(doom, `resistances.${t}`)), doom.doc.stat_block.defense.hitpoints[0].resistances], [[7, 7, 0], [0, 0, 0], undefined]);
  assert.deepEqual(types.map((t) => at(has(15, ['only_my_doom_may_claim_me'], { as: { weakness: 'piercing' } }), `resistances.${t}`, against)), [7, 0, 7]);
  assert.equal(at(has(15, []), 'resistances.piercing', against), 0);
  const fury = has(10, ['griefs_fury', 'hero-gods_bond']);
  const attack = `strikes.${id(20)}.melee.attack`;
  assert.equal(at(fury, attack, "with Grief's Fury, against a creature that attacked or dealt damage to your partner in the last minute") - fury.n(attack), 2);
  // Print's own words, the apostrophes aside.
  const flat = (t) => t.replaceAll('’', "'").replace(/\s+/g, ' ');
  assert.ok(flat(LATER['hero-gods_bond'].feat.text).includes(flat(fury.abilities.find((a) => a.name === "Hero-God's Bond").text).split('bonded partner. ')[1].split(' You can change')[0]));
  assert.ok(fury.not_encoded.some((x) => x.rules.some((l) => /to a maximum of doomed 3/.test(l))));
  assert.deepEqual([[fury, "Hero-God's Bond"], [doom, 'Only My Doom May Claim Me']].map(([r, name]) => r.abilities.some((a) => a.name === name)), [true, true]);
});

test('crossed out, the Fighter is as before; on another class nothing is a fault', () => {
  const [off, plain] = [warrior({ level: 5, more: [cross] }), warrior({ level: 5, archetype: null })];
  assert.deepEqual([armor(off), trained(off), groups(off), off.weak], [armor(plain), trained(plain), groups(plain), undefined]);
  assert.ok(['class-skill', 'weapon-mastery/group'].every((s) => off.open.includes(`${CLASS}/${s}`)));
  const other = warrior({ level: 13, cls: RANGER });
  assert.deepEqual([other.marks.filter((m) => m.kind === 'fault').map((m) => m.code), groups(other)], [[], ['0/0', '0/0', '0/0']]);
});

test("the Avenger's and the Wellspring Mage's later feats are read (War of Immortals p. 59, Secrets of Magic p. 249; fc82.93)", () => {
  const said = (path) => { const p = read(`feats/${path}`); return mergeOverlay(p, overlayFor({ entry_id: p['entry-id'] })).not_encoded ?? []; };
  for (const n of ['war_of_immortals/zealous_inevitability', 'war_of_immortals/silence_the_profane_avenger', 'war_of_immortals/slay', 'secrets_of_magic/urgent_upwelling', 'secrets_of_magic/interfering_surge']) assert.deepEqual(said(n), [], n);
  assert.deepEqual(said('war_of_immortals/shadow_of_death').map((l) => l.slice(0, 16)), ['Shadow of Death:']);
});
