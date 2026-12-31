// Class archetypes (fc82.66): the Ranger's Vindicator (War of Immortals p. 64), built on the real root from copies of the published records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build, refsOf } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { characterDocument } from '../pf2e/character.js';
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
const SHIELD_BLOCK = read('feats/player_core/shield_block');
const [DEDICATION, SIMPLICITY, INITIATE, INITIATE_WARDEN] = ['war_of_immortals/vindicator_dedication', 'player_core/deadly_simplicity', 'player_core/domain_initiate', 'player_core/initiate_warden'].map((p) => read(`feats/${p}`));
const INTERROGATE = read('feats/war_of_immortals/interrogate');
const SUN = read('domains/player_core/sun');
const SABER = read('weapons/player_core/sawtooth_saber');
const published = new Map([read('weapons/player_core/fist'), RANGER, FIGHTER, SHIELD_BLOCK, VINDICATOR, AVENGER, ELEMENTALIST, DEDICATION, SIMPLICITY, INITIATE, INITIATE_WARDEN, INTERROGATE, SUN, SABER, ...Object.values(EDGE), ...Object.values(DEITY)].map((p) => [p['entry-id'], p]));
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
  const unread = (r) => r.not_encoded.flatMap((x) => x.rules).filter((l) => /archetype|Avenger|Elementalist/.test(l));
  const [a, e] = [AVENGER, ELEMENTALIST].map((archetype) => ranger({ archetype, deity: null }));
  assert.deepEqual([a.said, unread(a)], [[['off_list', 'rule', 'class is not ranger']], ["Avenger: its rules aren't read yet"]]);
  assert.deepEqual([e.said, unread(e)], [[['off_list', 'ask', 'needs access, ask your GM: its prerequisite']], ["Elementalist: its rules aren't read yet"]]);
  assert.deepEqual([a, e].map((r) => [skills(r)[0], r.c.class_archetype.archetype.name]), [[1, 'Avenger'], [1, 'Elementalist']]);
});

test('every archetype\'s drops and fixes name parts of its own class, and a fix is the record it names', () => {
  const CLASSES = { [VINDICATOR['entry-id']]: RANGER };
  const all = OVERLAYS.filter((o) => o.drops || o.fixes);
  assert.deepEqual(all.map((o) => o.entry_id), Object.keys(CLASSES));
  for (const o of all) {
    const cls = recordFor(refOf(CLASSES[o.entry_id]));
    for (const d of o.drops) assert.ok(d.grant ? cls.grants.some((g) => g.id === d.grant) : d.effects.every((t) => cls.effects.some((e) => e.target === t)), d.name);
    for (const f of o.fixes) {
      const [grant, slot] = f.slot.includes('/') ? f.slot.split('/') : [undefined, f.slot];
      const at = grant ? recordFor(cls.grants.find((g) => g.id === grant).ref) : cls;
      assert.ok(at.choices.some((c) => c.id === slot), f.slot);
      assert.deepEqual(f.ref, refOf(published.get(f.ref.entry_id)));
    }
  }
});

test('on another class it\'s marked, and nothing is a fault', () => {
  for (const level of [1, 5]) {
    const r = withPrerequisites(build(ROOT, [choice(1, 'root/level', { number: level }), choice(4, 'root/class', FIGHTER), choice(5, `${CLASS}/class-archetype`, VINDICATOR), choice(6, `${ARCH}/deity`, DEITY.sarenrae)], recordFor, { registry: REGISTRY, lists: LISTS }));
    assert.deepEqual(r.marks.map((m) => [m.code, m.kind, m.reason]), [['off_list', 'rule', 'class is not fighter']]);
    assert.equal(r.graph.resolve('rank.skills.religion'), 1);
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
