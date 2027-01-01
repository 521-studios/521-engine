// The general, skill, Fighter, human and elf feats up to 5th level (fc82.39), each on the level 1 example Fighter, given with its real
// overlay at a chosen character level: Str +4, Dex +1, Con +2, Int +0, Wis +1; trained in Intimidation and Athletics.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { characterDocument, play } from '../pf2e/character.js';
import { checkUserRecord } from '../src/user.js';
import { NO_RULES, OVERLAYS } from '../pf2e/records/index.js';
import generalAndSkill from '../pf2e/records/feat/general_and_skill.js';
import fighterHumanElf from '../pf2e/records/feat/fighter_human_elf.js';
import rogueFeats from '../pf2e/records/feat/rogue.js';
import wizardFeats from '../pf2e/records/feat/wizard.js';
import { degreeOf } from '../pf2e/degrees.js';
import { FEAT_REFS } from '../pf2e/feat-refs.js';
import { mergeOverlay, overlayFor } from '../pf2e/records.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { MODULES, RECORDS } from './fixtures/character/pf2e-records.js';

const F1 = JSON.parse(readFileSync(new URL('../schemas/examples/pf2e-fighter-1.json', import.meta.url), 'utf8'));
const byKey = new Map(RECORDS.map((r) => [r.source?.game_id ?? r.id, r]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: [...COMMON_LANGUAGES, 'aklo', 'necril', 'wildsong'], uncommon_weapons: ['elven_curve_blade', 'sawtooth_saber'] };
const G = (n) => `01JG4ZG00000000000000000${String(n).padStart(2, '0')}`;
const id = (start) => { const o = [...new Set(OVERLAYS.map((x) => x.entry_id).filter((x) => x?.startsWith(start)))]; assert.equal(o.length, 1, `${start}: ${o}`); return o[0]; };
const record = (entry_id, name = 'F') => mergeOverlay({ name, type: 'feat', 'entry-id': entry_id, feat: { level: 1, text: '', traits: [{ name: 'General' }] } }, overlayFor({ entry_id }));
// picks: { choice id: value or values }; more: further steps.
const on = (start, level, picks = {}, more = []) => {
  const entry_id = id(start);
  const steps = [...F1.steps.map((s) => (s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: level } } } : s)),
    { kind: 'give', id: G(1), v: 1, params: { record: { entry_id }, level: 1 } },
    ...Object.entries(picks).flatMap(([c, v]) => [v].flat().map((value) => [c, value])).map(([c, value], i) => ({ kind: 'choice', id: G(10 + i), v: 1, params: { slot: `${G(1)}/${c}`, pick: { value } } })), ...more];
  const r = build(byKey.get('pf2e:rules:character'), steps, (ref) => (ref.entry_id && !byKey.has(ref.game_id) ? record(ref.entry_id, ref.name) : byKey.get(ref.game_id ?? ref.id)), { registry: REGISTRY, lists: LISTS });
  return Object.assign(r, { n: (x) => r.graph.resolve(x), own: r.marks.filter((m) => m.code !== 'given').map((m) => [m.code, m.kind, m.reason]),
    when: (label, x) => r.graph.view([label]).resolve(x) - r.graph.resolve(x) });
};

test('Arcane Sense (Player Core p. 252): detect magic at 1st rank, 3rd for a master in Arcana and 4th once legendary, whatever the level (fc82.94)', () => {
  const at = (rank) => { const r = on('373a', 20, {}, rank ? [{ kind: 'give', id: G(40), v: 1, params: { record: { json: { name: 'Mine', effects: [{ target: 'rank.skills.arcana', op: 'rank', value: rank }] } } } }] : []);
    assert.equal(r.n('rank.skills.arcana'), rank);
    return characterDocument(r, { name: 'X' }).json.stat_block.offense.offensive_actions.filter((a) => a.spells).map(({ spells: s }) => [s.name, s.spell_list.map((l) => [l.cantrips, l.level, l.spells.map((e) => e.name)])]); };
  assert.deepEqual([0, 1, 2, 3, 4].map(at), [1, 1, 1, 3, 4].map((r) => [['Arcane Innate Spells', [[true, r, ['detect magic']]]]]));
});

test('every one builds with no fault, at 1st and 20th level, and writes a document', () => {
  for (const o of [...generalAndSkill, ...fighterHumanElf, ...rogueFeats, ...wizardFeats]) for (const level of [1, 20]) {
    const r = on(o.entry_id, level);
    assert.deepEqual(r.marks.filter((m) => m.kind === 'fault'), [], o.entry_id);
    characterDocument(r, { name: 'X' });
  }
  const ids = [...NO_RULES, ...OVERLAYS.filter((o) => o.entry_id)].map((o) => o.entry_id);
  assert.equal(new Set(ids).size, ids.length, 'a feat is reviewed once: an overlay or the needs-nothing list');
});

test('Canny Acumen: each option has its own effects; expert, master from 17th; a value off the list changes nothing and says so', () => {
  const c = 'proficiency';
  for (const [pick, node] of [['will', 'rank.saves.will'], ['fortitude', 'rank.saves.fortitude'], ['reflex', 'rank.saves.reflex'], ['perception', 'rank.perception']]) {
    const mine = (l) => on('10da', l, { [c]: pick }).graph.explain(node).modifiers.filter((m) => String(m.source).endsWith(G(10))).map((m) => m.value);
    assert.deepEqual([mine(16), mine(17)], [[2], [2, 3]], pick);
  }
  assert.equal(on('10da', 1, { [c]: 'will' }).n('rank.saves.will'), 2);
  assert.deepEqual(on('10da', 1, { [c]: 'arcana' }).own, [['off_list', 'rule', 'not in options; it changes nothing']]);
});

test('Specialty Crafting and Terrain Expertise: only the picked option\'s switch, +2 from master', () => {
  const wood = { situation: 'to Craft wooden goods and structures' };
  const r = on('2d09', 1, { specialty: 'woodworking' });
  assert.deepEqual([r.when(wood, 'skills.crafting'), r.graph.switches(['skills.crafting']).length], [1, 1]);
  const master = r.graph.copy();
  master.addModifier({ source: 'x', target: 'rank.skills.crafting', op: 'rank', value: 3, level: 1 });
  assert.equal(master.view([wood]).resolve('skills.crafting') - master.resolve('skills.crafting'), 2);
  assert.equal(on('4696', 1, { terrain: 'forest' }).when({ situation: 'in forest terrain' }, 'skills.survival'), 1);
  assert.deepEqual(on('4696', 1, { terrain: 'jungle' }).own, [['off_list', 'rule', 'not in options; it changes nothing']]);
});

test('Untrained Improvisation: level - 2, - 1 from 5th, the level from 7th, only while a skill is untrained', () => {
  const arcana = (l) => on('396a', l).n('skills.arcana') - on('594b', l).n('skills.arcana');
  assert.deepEqual([3, 4, 5, 6, 7, 20].map(arcana), [1, 2, 4, 5, 7, 20]);
  assert.equal(on('396a', 7).n('skills.intimidation'), on('594b', 7).n('skills.intimidation'), 'a trained skill is as it was');
});

test('Additional Lore: trained, and its own increase at 3rd, 7th and 15th', () => {
  assert.deepEqual([1, 3, 7, 15].map((l) => on('63c7', l, { lore: 'legal_lore' }).n('rank.skills.legal_lore')), [1, 2, 3, 4]);
  assert.deepEqual([on('63c7', 1, { lore: 'sailing_lore' }).own, on('63c7', 8, { lore: 'athletics' }).own], [[], [['off_list', 'rule', 'not a new skill']]], 'a core skill is no Lore');
});

test('Multilingual: two languages, a third at Society master; common and uncommon are on its list, others ask the GM', () => {
  assert.deepEqual(on('c31c', 1, { languages: ['aklo', 'necril'] }).own, []);
  assert.deepEqual(on('c31c', 1, { languages: ['aklo', 'necril', 'fey'] }).own, [['over_count', 'rule', undefined]]);
  assert.deepEqual(on('c31c', 1, { languages: ['wildsong', 'aklo'] }).own, [['off_list', 'ask', 'needs access, ask your GM']]);
  const g = on('c31c', 1).graph.copy();
  const node = `feat.${G(1)}.languages`;
  const at = (value) => { g.addModifier({ source: `s${value}`, target: 'rank.skills.society', op: 'rank', value, level: 1 }); return g.resolve(node); };
  assert.deepEqual([g.resolve(node), at(2), at(3), at(4)], [2, 2, 3, 4]);
});

test('Armor and Weapon Proficiency: a type out of turn is marked; expert from 13th and 11th', () => {
  assert.deepEqual(['light', 'heavy'].map((armor) => on('6897', 1, { armor }).own), [[['nothing_new', 'info', undefined]], [['nothing_new', 'info', undefined]]], 'in turn, but the Fighter has every armor');
  assert.deepEqual([on('9aef', 1, { weapons: 'martial' }).own.map((m) => m[0]), on('6897', 13, { armor: 'heavy' }).own.map((m) => m[0])], [['nothing_new'], ['nothing_new']], 'a Fighter is expert in it from 11th');
  const heavy = (l) => on('6897', l, { armor: 'heavy' }).graph.explain('rank.armor.heavy').modifiers.filter((m) => String(m.source).endsWith(G(10))).map((m) => m.value);
  assert.deepEqual([heavy(12), heavy(13)], [[1], [1, 2]]);
  const r = on('9aef', 1, { weapons: 'advanced_weapon' });
  assert.deepEqual([r.own, r.n('rank.weapons.advanced')], [[], on('594b', 1).n('rank.weapons.advanced')], 'one weapon, never the category');
  assert.match(r.not_encoded.find((x) => x.app === G(1)).rules[0], /still shows as untrained/);
});

test('switches: Incredible Initiative shares Battlefield Surveyor\'s label and doesn\'t stack; Intimidating Prowess, Breath Control, Wary Disarmament', () => {
  const init = { situation: 'for initiative' };
  assert.deepEqual([on('033d', 1).when(init, 'perception'), on('033d', 7).when(init, 'perception')], [2, 2]);
  const menace = { situation: 'to Coerce or Demoralize a target you can physically menace' };
  const g = on('a54116fc', 1).graph.copy();
  const add = () => g.view([menace]).resolve('skills.intimidation') - g.resolve('skills.intimidation');
  const got = [add()];
  g.addModifier({ source: 'm', target: 'rank.skills.intimidation', op: 'rank', value: 3, level: 1 }); got.push(add());
  g.addModifier({ source: 's', target: 'attributes.str', value: 5 - g.resolve('attributes.str') }); got.push(add());
  assert.deepEqual(got, [1, 1, 2], 'master alone isn\'t enough; Strength +5 too');
  const breath = on('ccda', 1);
  assert.equal(breath.when({ against: 'inhaled threats' }, 'saves.fortitude'), 1);
  assert.ok(breath.held['degrees.saves.reflex'].some((e) => e.id === 'breath-control'));
  assert.equal(on('ece5', 1).when({ situation: 'against a device or trap you trigger while disarming it' }, 'ac'), 2);
  for (const n of ['ac', 'saves.will']) assert.equal(on('30fe', 1).when({ situation: 'against a spell you critically succeeded at recognizing' }, n), 1);
  assert.equal(on('b866', 1).when({ situation: 'against a disease or poison successfully treated on you' }, 'saves.fortitude'), 4);
  assert.equal(play(breath, { on: [{ against: 'inhaled threats' }] }).switches.unused?.length ?? 0, 0);
});

test('Fleet, Adopted Ancestry, Automatic Knowledge', () => {
  assert.equal(on('594b', 1).n('speed') - on('de0c', 1).n('speed'), 5);
  const r = on('8c34', 1, { ancestry: 'dwarf' });
  assert.ok(r.held['ancestry.feat_traits'].some((e) => e.id === 'dwarf' && e.name === 'Dwarf'));
  assert.deepEqual(on('8aff', 1, { 'pet-abilities': ['scent', 'speech'] }).own, [['off_list', 'ask', 'needs access, ask your GM; it changes nothing']]);
  assert.deepEqual(on('8c34', 1, { ancestry: 'kholo' }).own, [['off_list', 'ask', 'needs access, ask your GM']]);
  assert.deepEqual(on('a2f2', 1, { skill: 'athletics' }).own, [['off_list', 'rule', 'not in options']]);
  assert.deepEqual(on('a2f2', 1, { skill: 'arcana' }).own, [['off_list', 'rule', 'needs rank.skills.arcana at 2 or more']]);
});

test('a user record\'s option can\'t carry effects', () => {
  for (const [more, why] of [[{ made: 'skill' }, "made isn't allowed"], [{ when: { node: 'ac', min: 1 } }, "when isn't allowed"], [{ distinct: 'assurance' }, 'distinct has the wrong shape']]) {
    assert.deepEqual(checkUserRecord({ name: 'x', choices: [{ id: 'c', options: ['a'], ...more }] }).errors, [`choices/0: ${why}`]);
  }
  const { ok, errors } = checkUserRecord({ name: 'x', choices: [{ id: 'c', options: [{ id: 'a', effects: [{ target: 'ac', value: 1 }] }] }] });
  assert.deepEqual([ok, errors], [false, ["choices/0: an option can't carry effects; use the choice's"]]);
  for (const access of [true, [], [1], 'rare']) assert.equal(checkUserRecord({ name: 'x', choices: [{ id: 'c', options: [{ id: 'a', access }] }] }).ok, false);
  assert.equal(checkUserRecord({ name: 'x', choices: [{ id: 'c', options: [{ id: 'a', access: ['rare'] }] }] }).ok, true);
});

// Backgrounds that give a feat with its choice made (fc82.39 PR 2b), in the printed shape of Scholar and Returned.
const BG_ANSWER = F1.steps.find((s) => s.params.slot === 'root/background');
const BG_STEP = BG_ANSWER.id;
const BG_REF = BG_ANSWER.params.pick;
const AONID = (name) => Object.entries(FEAT_REFS.remastered).find(([, r]) => r.name === name)[0];
const background = (feat, note, skills = [], text = '') => ({ name: 'B', type: 'background', edition: 'remastered', 'entry-id': 'b',
  background: { benefits: { text, training: { skills: skills.map((names) => ({ choices: names.map((name) => ({ name })) })), feats: [{ choices: [{ name: feat, note, link: { aonid: Number(AONID(feat)) } }] }] } } } });
const withBackground = (published, more = [], load) => {
  const steps = [...F1.steps.filter((s) => !String(s.params.slot).startsWith(`${BG_STEP}/`)), ...more];
  const r = build(byKey.get('pf2e:rules:character'), steps, (ref) => (ref.game_id === BG_REF.game_id ? load ?? mergeOverlay(published) : ref.entry_id && !byKey.has(ref.game_id) ? record(ref.entry_id, ref.name) : byKey.get(ref.game_id ?? ref.id)), { registry: REGISTRY, lists: LISTS });
  return Object.assign(r, { feat: characterDocument(r, { name: 'X' }).json.character.feats.find((f) => f.slot?.startsWith(`${BG_STEP}/`)), mine: r.marks.filter((m) => JSON.stringify(m).includes(BG_STEP) || more.some((s) => s.id === m.step)).map((m) => [m.code, m.step ?? m.app]), waits: r.open.filter((s) => s.startsWith(BG_STEP)) });
};
const pickOf = (slot, value, n) => ({ kind: 'choice', id: G(n), v: 1, params: { slot: `${BG_STEP}/${slot}`, pick: { value } } });

test('a fixed answer: Assurance with Athletics, Additional Lore for Boneyard Lore', () => {
  const a = withBackground(background('Assurance', 'with Athletics', [], 'You gain the Assurance skill feat with Athletics.'));
  assert.deepEqual([a.feat.picks, a.mine, a.waits], [{ skill: [{ id: 'athletics', name: 'Athletics' }] }, [], []]);
  assert.ok(!a.not_encoded.some((n) => n.app === BG_STEP), 'nothing left to quote');
  assert.deepEqual(a.picks.filter((p) => p.grant).map((p) => [p.grant, p.step, p.value]), [[`${BG_STEP}/assurance`, undefined, 'athletics']]);
  assert.ok(!a.steps.some((s) => s.id.includes('assurance')), 'an answer is no step');
  const l = withBackground(background('Additional Lore', 'for Boneyard Lore'));
  assert.deepEqual([l.feat.picks.lore, l.graph.resolve('rank.skills.boneyard_lore'), l.graph.explain('rank.skills.boneyard_lore').data.label, l.mine], [[{ id: 'boneyard_lore', name: 'Boneyard Lore' }], 1, 'Boneyard Lore', []]);
  assert.deepEqual(withBackground(background('Assurance', 'with Piloting Lore')).mine, [], 'a granted Lore is not off the list');
  // A step that needs the Lore an answer makes applies after it, wherever it is stored.
  const raise = { kind: 'give', id: G(5), v: 1, params: { record: { entry_id: id('63c7') }, level: 1 } };
  assert.equal(withBackground(background('Additional Lore', 'for Boneyard Lore'), [raise, { kind: 'choice', id: G(6), v: 1, params: { slot: `${G(5)}/lore`, pick: { value: 'boneyard_lore' } } }]).steps.find((s) => s.id === G(6)).status, 'applied');
});

test('an answer that takes the background\'s own pick: open until it is made, and the pick that counts', () => {
  const scholar = background('Assurance', 'in your chosen skill', [['Arcana', 'Nature'], ['Academia Lore']]);
  const none = withBackground(scholar);
  assert.deepEqual([none.waits, none.feat.picks, none.mine], [[`${BG_STEP}/skill`], undefined, []], 'only the granting slot is open');
  assert.deepEqual(withBackground(scholar, [pickOf('skill', 'nature', 1)]).feat.picks, { skill: [{ id: 'nature', name: 'Nature' }] });
  for (const more of [[pickOf('skill', 'arcana', 2), pickOf('skill', 'nature', 1)], [pickOf('skill', 'nature', 1), pickOf('skill', 'arcana', 2)]]) {
    const two = withBackground(scholar, more);
    assert.deepEqual([two.feat.picks.skill.map((p) => p.id), two.mine], [['nature'], [['over_count', G(2)]]], 'the smallest step id, whatever the stored order');
  }
  const own = withBackground(scholar, [pickOf('skill', 'nature', 2), pickOf('assurance/skill', 'athletics', 1)]);
  assert.deepEqual([own.feat.picks.skill.map((p) => p.id), own.mine], [['nature', 'athletics'], [['over_count', G(1)]]], 'the grant\'s answer comes first, though its pick is later');
  // Raised by Belief: any skill, with its new for a Lore, is still the chosen skill.
  const belief = background('Assurance', 'with that skill', [[]]);
  assert.deepEqual([withBackground(belief, [pickOf('skill', 'nature', 1)]).feat.picks.skill[0].id, withBackground(belief).waits], ['nature', [`${BG_STEP}/skill`]]);
  assert.deepEqual(withBackground(background('Assurance', 'with the chosen lore', [['Acrobatics'], ['Driving Lore', 'Piloting Lore']]), [pickOf('skill', 'driving_lore', 1)]).feat.picks.skill[0].id, 'driving_lore');
});

test('a note that names no answer is quoted and the slot stays open; answers that can\'t work are marked; user records can\'t have them', () => {
  for (const [feat, note, slot] of [['Assurance', 'with a skill of your deity', 'assurance/skill'], ['Terrain Expertise', 'with underground terrain', 'terrain_expertise/terrain']]) {
    const r = withBackground(background(feat, note));
    assert.deepEqual([r.waits, r.not_encoded.find((n) => n.app === BG_STEP).rules], [[`${BG_STEP}/${slot}`], [`B: ${feat} "${note}": not on the sheet`]]);
  }
  const by = (answers) => withBackground(undefined, [], { ...mergeOverlay(background('Assurance', 'with Athletics')), grants: [{ id: 'assurance', level: 1, ref: FEAT_REFS.remastered[AONID('Assurance')], answers }] }).marks.filter((m) => m.app === `${BG_STEP}/assurance`).map((m) => m.code);
  assert.deepEqual([{ nope: 'x' }, { skill: { pick: 'root/level' } }, { skill: { pick: '{app}/nope' } }, { skill: 'Not A Name' }].map(by), [['bad_reference'], ['bad_record'], ['bad_reference'], ['bad_reference']]);
  assert.equal(checkUserRecord({ name: 'x', grants: [{ id: 'g', ref: { id: 'y' }, answers: { skill: 'athletics' } }] }).ok, false);
});

test('crossing out a granted feat takes its answer with it, and a person\'s pick stays (Returned, Boneyard Lore)', () => {
  const returned = background('Additional Lore', 'for Boneyard Lore');
  const cross = (app, on = true) => ({ kind: 'cross', id: G(7), v: 1, on, params: { on: { app } } });
  const feat = `${BG_STEP}/additional_lore`;
  const lore = (more) => { const r = withBackground(returned, more); return [r.graph.resolve('rank.skills.boneyard_lore'), Object.hasOwn(characterDocument(r, { name: 'X' }).json.character.proficiencies.skills, 'boneyard_lore')]; };
  assert.deepEqual([lore([]), lore([cross(feat)]), lore([cross(feat, false)])], [[1, true], [0, false], [1, true]]);
  const own = withBackground(returned, [pickOf('additional_lore/lore', 'legal_lore', 1), cross(feat)]);
  assert.deepEqual(['boneyard_lore', 'legal_lore'].map((l) => own.graph.resolve(`rank.skills.${l}`)), [0, 1]);
  const alone = withBackground(returned, [cross(`${feat}/lore`)]);
  assert.deepEqual([alone.steps.find((x) => x.id === G(7)), alone.graph.resolve('rank.skills.boneyard_lore')], [{ id: G(7), status: 'waiting', reason: 'an answer a grant gives: cross out the feat' }, 1]);
  // What a person put into the Lore themselves stays applied.
  const mine = [{ kind: 'give', id: G(5), v: 1, params: { record: { entry_id: id('63c7') }, level: 1 } }, { kind: 'choice', id: G(6), v: 1, params: { slot: `${G(5)}/lore`, pick: { value: 'boneyard_lore' } } }];
  const kept = withBackground(returned, [...mine, cross(feat)]);
  assert.deepEqual([kept.steps.find((x) => x.id === G(6)).status, kept.graph.resolve('rank.skills.boneyard_lore')], ['applied', 1]);
});

test('an answer read from another answer, and one whose smaller step waits on a Lore an answer makes', () => {
  const assurance = (pick) => ({ id: 'assurance', level: 1, ref: FEAT_REFS.remastered[AONID('Assurance')], answers: { skill: { pick } } });
  const skill = { id: 'skill', level: 1, from: { list: 'skills' }, effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1 }] };
  const base = mergeOverlay(background('Assurance', 'with Athletics'));
  const B = { id: 'feat-b', name: 'B', type: 'feat', choices: [skill], grants: [assurance('{app}/skill')] };
  byKey.set('feat-b', B);
  const chain = withBackground(undefined, [], { ...base, grants: [{ id: 'b', level: 1, ref: { id: 'feat-b' }, answers: { skill: 'athletics' } }] });
  byKey.delete('feat-b');
  assert.deepEqual(chain.picks.filter((p) => p.grant).map((p) => [p.grant.slice(BG_STEP.length), p.value]), [['/b', 'athletics'], ['/b/assurance', 'athletics']]);
  const lore = { id: 'additional_lore', level: 1, ref: FEAT_REFS.remastered[AONID('Additional Lore')], answers: { lore: 'boneyard_lore' } };
  for (const grants of [[lore, assurance('{app}/skill')], [assurance('{app}/skill'), lore]]) {
    const r = withBackground(undefined, [pickOf('skill', 'nature', 2), pickOf('skill', 'boneyard_lore', 1)], { ...base, choices: [skill], grants });
    assert.equal(r.picks.find((p) => p.grant?.endsWith('/assurance')).value, 'boneyard_lore', 'the pick that counts');
  }
  assert.equal(mergeOverlay(background('Assurance', 'with Piloting Lore or Driving Lore')).grants[0].answers, undefined, 'two Lores name no answer');
});

// Lores in skill choices, a feat's second copy, and picks that give nothing new (fc82.45, fc82.44). withBackground is
// Player Core's Skilled Human Fighter; the background is the one under test.
const HERITAGE = F1.steps.find((s) => s.params.slot === 'root/heritage').id;
const CLASS = F1.steps.find((s) => s.params.slot === 'root/class').id;
const SKILLED = F1.steps.find((s) => s.params.slot === `${HERITAGE}/skill`).id;
const swapped = (published, step, pick, more = [], level = 1) => {
  const steps = F1.steps.filter((s) => !String(s.params.slot).startsWith(`${BG_STEP}/`))
    .map((s) => (s.id === step ? { ...s, params: { ...s.params, pick } } : s.params.slot === 'root/level' ? { ...s, params: { ...s.params, pick: { number: level } } } : s));
  const r = build(byKey.get('pf2e:rules:character'), [...steps, ...more], (ref) => (ref.game_id === BG_REF.game_id ? mergeOverlay(published) : ref.entry_id && !byKey.has(ref.game_id) ? record(ref.entry_id, ref.name) : byKey.get(ref.game_id ?? ref.id)), { registry: REGISTRY, lists: LISTS });
  return Object.assign(r, { got: r.marks.filter((m) => !['given', 'over_count', 'repeated'].includes(m.code)).map((m) => [m.step, m.code]) });
};
const giving = (n, start, choice, pick, level = 1) => [{ kind: 'give', id: G(n), v: 1, params: { record: { entry_id: id(start) }, level } }, { kind: 'choice', id: G(n + 1), v: 1, params: { slot: `${G(n)}/${choice}`, pick } }];

test('a Lore in any skill choice is made, applied and unmarked, and keeps its printed name', () => {
  const sea = { value: 'sailing_lore', name: 'Sailing Lore' };
  const plain = background('Quick Repair');
  const human = swapped(plain, SKILLED, sea, [], 5);
  assert.deepEqual([human.got, human.graph.resolve('rank.skills.sailing_lore')], [[], 2]);
  const cls = F1.steps.find((s) => s.params.slot === `${CLASS}/skills`).id;
  const raised = swapped(plain, cls, sea, [{ kind: 'choice', id: '01JG4Z00000000000000000001', v: 1, params: { slot: `${CLASS}/skill-increase-3`, pick: { value: 'sailing_lore' } } }], 3);
  assert.deepEqual([raised.got, raised.graph.resolve('rank.skills.sailing_lore'), raised.graph.explain('rank.skills.sailing_lore').data.label], [[], 2, 'Sailing Lore'], 'the increase has the smaller step id, but no name');
  assert.deepEqual(swapped(plain, SKILLED, { value: 'athletcs' }).got, [[SKILLED, 'off_list']]);
});

test('a skill two choices train: the background\'s and the class\'s give another pick (Player Core p. 92), the rest are marked', () => {
  const bg = (names) => background('Quick Repair', undefined, names.map((n) => [n]));
  // Athletics is the class's own (its choice of two), so neither the background nor the class pick is wasted.
  assert.deepEqual(swapped(bg(['Athletics']), SKILLED, { value: 'stealth' }).got, []);
  assert.deepEqual(swapped(bg([]), SKILLED, { value: 'athletics' }).got, []);
  for (const [level, marks] of [[1, [[SKILLED, 'nothing_new']]], [4, [[SKILLED, 'nothing_new']]], [5, []]]) {
    assert.deepEqual(swapped(bg(['Stealth']), SKILLED, { value: 'stealth' }, [], level).got, marks, `expert from 5th: ${level}`);
  }
  // Before the class, so the class's free pick of Medicine is the wasted one, though its step id is smaller.
  assert.deepEqual(swapped(bg([]), SKILLED, { value: 'medicine' }).got.map(([, c]) => c), ['nothing_new']);
  // A Lore has no other pick to give, whether the background trains it or a feat it grants does.
  const lore = { value: 'boneyard_lore' };
  assert.deepEqual(swapped(bg(['Boneyard Lore']), SKILLED, lore).got, [[SKILLED, 'nothing_new']]);
  assert.deepEqual(swapped(background('Additional Lore', 'for Boneyard Lore'), SKILLED, lore).got, [[SKILLED, 'nothing_new']]);
});

test('Assurance needs a trained skill; Automatic Knowledge takes an expert Lore', () => {
  assert.deepEqual([on('a0d9', 1, { skill: 'athletics' }).own, on('a0d9', 1, { skill: 'legal_lore' }).own], [[], []]);
  assert.deepEqual([on('a0d9', 1, { skill: 'arcana' }).own, on('a0d9', 1, { skill: 'sailing_lore' }).own], [[['off_list', 'rule', 'needs rank.skills.arcana at 1 or more']], [['off_list', 'rule', 'not on list skills']]]);
  const expert = giving(5, '63c7', 'lore', { value: 'sailing_lore' });
  assert.deepEqual([on('a2f2', 3, { skill: 'sailing_lore' }, expert).own, on('a2f2', 2, { skill: 'sailing_lore' }, expert).own], [[], [['off_list', 'rule', 'needs rank.skills.sailing_lore at 2 or more']]]);
});

test('a Lore Assurance takes shows its printed name, and an empty name is none', () => {
  const steps = (name) => [...giving(3, '52e2', 'skill', { value: 'mi_go_lore', name }), ...giving(5, '52e2', 'skill', { value: 'mi_go_lore', name: 'Mi-Go Lore' }), ...giving(7, 'a0d9', 'skill', { value: 'mi_go_lore' })];
  for (const name of ['', null, undefined]) {
    const { character, stat_block } = characterDocument(swapped(background('Quick Repair'), SKILLED, { value: 'stealth' }, steps(name)), { name: 'X' }).json;
    assert.deepEqual([character.feats.filter((f) => f.picks?.skill).at(-1).picks.skill, stat_block.statistics.skills.some((s) => s.name === 'Mi-Go Lore')], [[{ id: 'mi_go_lore', name: 'Mi-Go Lore' }], true], String(name));
  }
});

test('a second copy of a feat takes a different pick, across editions, with one mark', () => {
  const again = (start, choice, first, second, other = start) => on(start, 7, { [choice]: first }, giving(5, other, choice, { value: second })).marks.filter((m) => m.step).map((m) => [m.code, m.step, m.by]);
  const same = (n) => [['not_distinct', G(n), n === 6 ? G(10) : G(6)]];
  assert.deepEqual([again('a0d9', 'skill', 'athletics', 'athletics', '960d'), again('a0d9', 'skill', 'athletics', 'survival')], [same(10), []], 'legacy Assurance too');
  assert.deepEqual(again('52e2', 'skill', 'arcana', 'arcana'), same(10), 'Skill Training: no nothing_new beside it');
  assert.deepEqual(again('63c7', 'lore', 'sea_lore', 'sea_lore'), same(10));
  assert.deepEqual(again('4696', 'terrain', 'forest', 'forest'), same(10));
  assert.deepEqual(again('84c9', 'terrain', 'snow', 'snow'), same(10));
});

test('a grant\'s answer is in the group and never marked; under a feat crossed out whole it isn\'t in it', () => {
  const athletics = background('Assurance', 'with Athletics');
  const answer = `${BG_STEP}/assurance`;
  const cross = { kind: 'cross', id: G(20), v: 1, params: { on: { app: answer } } };
  const mine = giving(5, 'a0d9', 'skill', { value: 'athletics' });
  const marks = (more, pub = athletics) => swapped(pub, SKILLED, { value: 'stealth' }, more).marks.filter((m) => m.code === 'not_distinct').map((m) => [m.step, m.by]);
  assert.deepEqual([marks(mine), marks([...mine, cross])], [[[G(6), `${answer}/skill`]], []]);
  const own = { kind: 'choice', id: G(8), v: 1, params: { slot: `${answer}/skill`, pick: { value: 'survival' } } };
  assert.deepEqual(marks([own, cross, ...giving(5, 'a0d9', 'skill', { value: 'survival' })]), [[G(8), G(6)]], 'a person\'s own pick there still counts');
  const twice = { ...athletics, background: { benefits: { text: '', training: { skills: [], feats: [0, 1].flatMap(() => athletics.background.benefits.training.feats) } } } };
  assert.deepEqual([swapped(twice, SKILLED, { value: 'stealth' }).picks.filter((p) => p.grant).length, marks([], twice)], [2, []]);
});

// Fighter, human and elf feats (fc82.39 PR 3).
const SWORD_ID = F1.steps.find((s) => s.params.item?.name === 'Longsword').id;
const swordly = (r, situation) => { const v = r.graph.view([{ situation }]); return [v.resolve(`strikes.${SWORD_ID}.melee.attack`) - r.n(`strikes.${SWORD_ID}.melee.attack`), v.explain(`strikes.${SWORD_ID}.melee.damage`).components[0].formula, v.explain('strikes.root/fist.melee.damage').components[0].formula]; };

test('Fighter feats on a Strike: extra dice at 1st, 10th and 18th, a die step, and a weapon\'s line never reaches the Fist', () => {
  const vicious = (l) => swordly(on('bb79', l), 'with Vicious Swing').slice(1).map((f) => f.split('+')[0]);
  assert.deepEqual([1, 9, 10, 18].map(vicious), [['2d8', '2d4'], ['2d8', '2d4'], ['3d8', '3d4'], ['4d8', '4d4']]);
  assert.deepEqual(swordly(on('b73d', 1), 'with Dual-Handed Assault, a one-handed weapon without two-hand'), [0, '1d10+4', '1d4+4']);
  const slice = on('1d8a', 1);
  const second = "for the second Strike of Double Slice, if its weapon isn't agile";
  assert.deepEqual([swordly(slice, second)[0], slice.when({ situation: second }, 'strikes.root/fist.melee.attack')], [-2, 0]);
  // A ranged weapon's lines reach the shortbow and not the longsword.
  byKey.set('shortbow', mergeOverlay(JSON.parse(readFileSync(new URL('./fixtures/character/published/weapons/player_core/shortbow.json', import.meta.url), 'utf8')), null));
  const bow = (start, situation) => {
    const r = on(start, 1, {}, [{ kind: 'equip', id: G(30), v: 1, params: { item: { id: 'shortbow' } } }]);
    const node = r.graph.names().find((n) => n.startsWith(`strikes.${G(30)}.`) && n.endsWith('.attack')).replace(/attack$/, '');
    const dice = r.graph.view([{ situation }]).explain(`${node}damage`).components[0].formula;
    return [r.when({ situation }, `${node}attack`), dice, swordly(r, situation).slice(0, 2)];
  };
  assert.deepEqual(bow('98ca', 'with Double Shot, a weapon with reload 0'), [-2, '1d6', [0, '1d8+4']]);
  assert.deepEqual(bow('82b8', 'in Point Blank Stance, within the first range increment, a weapon without volley'), [0, '1d6+2', [0, '1d8+4']]);
  // A thrown dagger is a ranged weapon, and an Acid Flask's 1 acid damage is main damage, so the stance's bonus is on both (fc82.109); a Glue Bomb has none.
  const reached = (file, variant) => {
    byKey.set(file, mergeOverlay(JSON.parse(readFileSync(new URL(`./fixtures/character/published/${file}.json`, import.meta.url), 'utf8')), null, { variant }));
    const r = on('82b8', 1, {}, [{ kind: 'equip', id: G(30), v: 1, params: { item: { id: file } } }]);
    return r.graph.switches(r.graph.damages().filter((n) => n.startsWith(`strikes.${G(30)}.`))).length;
  };
  assert.deepEqual([reached('weapons/player_core/dagger'), reached('equipment/gm_core/acid_flask', 'Acid Flask (Lesser)'), reached('equipment/gm_core/glue_bomb', 'Glue Bomb (Moderate)')], [1, 1, 0]);
  assert.deepEqual([on('91d2', 1).when({ situation: 'with Dueling Parry' }, 'ac'), on('c79c', 1).when({ situation: 'with Twin Parry' }, 'ac'), on('c79c', 1).when({ situation: 'with Twin Parry, a weapon with parry' }, 'ac')], [2, 1, 2]);
  const both = on('c79c', 1).graph;
  assert.equal(both.view([{ situation: 'with Twin Parry' }, { situation: 'with Twin Parry, a weapon with parry' }]).resolve('ac') - both.resolve('ac'), 2, 'both on: the higher');
});

test('human and elf feats: checks in a situation, Speed, a granted feat, a feat slot', () => {
  const recall = 'to Recall Knowledge after Combat Assessment critically hits';
  assert.deepEqual(['skills.arcana', 'skills.legal_lore', 'skills.medicine', 'skills.athletics'].map((n) => on('6980', 1).when({ situation: recall }, n)), [2, 2, 2, 0]);
  assert.deepEqual(['perception', 'skills.legal_lore', `strikes.${SWORD_ID}.melee.attack`, 'ac'].map((n) => on('29c2', 1).when({ situation: 'to Aid' }, n)), [4, 4, 4, 0]);
  assert.deepEqual(['perception', 'skills.stealth'].map((n) => on('fdf9d', 5).when({ situation: 'when you spend twice as much time as normal' }, n)), [2, 2]);
  assert.equal(on('b046', 1).n('speed') - on('de0c', 1).n('speed'), 5);
  assert.equal(on('7330', 5).n('skills.arcana') - on('de0c', 5).n('skills.arcana'), 4, 'Untrained Improvisation');
  assert.ok(on('96a5', 1).open.includes(`${G(1)}/general-feat`));
});

test('degrees on a save: control needs the caller\'s words, sleep is one degree better at each', () => {
  const degree = (start, die, more) => degreeOf({ total: die, dc: 20, adjustments: on(start, 5).held['degrees.saves.will'], ...more });
  const control = { against: ['effects that would control you'] };
  assert.deepEqual([degree('a77b', 20, control), degree('a77b', 20), degree('5c6a', 20, { ...control, traits: ['mental'] }), degree('5c6a', 20, { traits: ['mental'] }), degree('5c6a', 20, control)],
    ['critical_success', 'success', 'critical_success', 'success', 'success']);
  assert.deepEqual([degree('8f0d', 20, { traits: ['emotion'] }), degree('8f0d', 20)], ['critical_success', 'success']);
  assert.deepEqual([10, 11, 20, 30].map((t) => degree('4c68', t, { traits: ['sleep'] })), ['failure', 'success', 'critical_success', 'critical_success']);
  assert.equal(on('a77b', 5).when({ against: 'effects that would control you' }, 'saves.will'), 2);
});

test('Elven Lore: another skill for each it would have been trained in anyway, and Elf Lore', () => {
  const lore = (names, ...picks) => {
    const r = swapped(background('Quick Repair', undefined, names.map((n) => [n])), SKILLED, { value: 'stealth' }, [{ kind: 'give', id: G(5), v: 1, params: { record: { entry_id: id('1c1b') }, level: 1 } },
      ...picks.map((value, i) => ({ kind: 'choice', id: G(6 + i), v: 1, params: { slot: `${G(5)}/skill`, pick: { value } } }))]);
    return [r.graph.resolve(`feat.${G(5)}.replaced`), r.open.includes(`${G(5)}/skill`), ['arcana', 'nature', 'elf_lore', 'society'].map((s) => r.graph.resolve(`rank.skills.${s}`)), r.marks.filter((m) => m.kind !== 'info' && m.code !== 'given').map((m) => m.code)];
  };
  assert.deepEqual(lore([]), [0, false, [1, 1, 1, 0], []]);
  assert.deepEqual(lore(['Arcana']), [1, true, [1, 1, 1, 0], []]);
  assert.deepEqual(lore(['Arcana'], 'society'), [1, false, [1, 1, 1, 1], []]);
  assert.deepEqual(lore([], 'society')[3], ['over_count']);
  assert.equal(on('1c1b', 1).graph.explain('rank.skills.elf_lore').data.label, 'Elf Lore');
});

test('Natural Skill: two different skills, trained before the class, so the class gives another for one it trains', () => {
  const slots = (...skills) => on('2dbd', 1, { skills }).n(`class.${CLASS}.skill_slots`);
  assert.equal(slots('athletics', 'arcana') - slots('society', 'arcana'), 1, 'the Fighter trains Athletics');
  assert.deepEqual(on('2dbd', 1, { skills: ['arcana', 'sailing_lore'] }).own, []);
  // At 5th the class is long chosen: no other pick, and Athletics gives nothing.
  const late = (...skills) => on('2dbd', 5, {}, [...giving(20, '2dbd', 'skills', { value: skills[0] }, 5), { kind: 'choice', id: G(22), v: 1, params: { slot: `${G(20)}/skills`, pick: { value: skills[1] } } }]);
  const [a, b] = [late('athletics', 'arcana'), late('society', 'arcana')];
  assert.deepEqual([a.n(`class.${CLASS}.skill_slots`) - b.n(`class.${CLASS}.skill_slots`), a.marks.filter((m) => m.code === 'nothing_new').map((m) => m.step)], [0, [G(21)]]);
  assert.deepEqual(on('2dbd', 1, { skills: ['arcana', 'arcana'] }).own.map((m) => m[0]), ['not_distinct']);
});

// The four elf and human feats with new rules (fc82.39 PR 4). A Fighter: expert in simple and martial weapons, trained in advanced.
const armed = (start, level, weapon, picks, { more = [], edit = (r) => r } = {}) => {
  const json = JSON.parse(readFileSync(new URL(`./fixtures/character/published/weapons/player_core/${weapon}.json`, import.meta.url), 'utf8'));
  byKey.set(weapon, edit(mergeOverlay(json, null)));
  const r = on(start, level, picks, [{ kind: 'equip', id: G(30), v: 1, params: { item: { id: weapon } } }, ...more]);
  const node = r.graph.names().find((n) => n.startsWith(`strikes.${G(30)}.`) && n.endsWith('.rank')).replace(/rank$/, '');
  return Object.assign(r, { strike: (part) => r.n(`${node}${part}`), node });
};

test('Elven Weapon Familiarity: elf and listed weapons count as the next simpler category, with critical specialization at 5th', () => {
  const saber = (l) => armed('0520', l, 'sawtooth_saber');
  assert.deepEqual([saber(1).strike('familiar'), saber(1).strike('rank')], [0, 1], 'not an elf weapon');
  const curve = (l) => armed('0520', l, 'elven_curve_blade');
  assert.ok(curve(1).strike('familiar') > 0);
  assert.deepEqual([1, 4, 5].map((l) => curve(l).strike('critical_specialization') > 0), [false, false, true]);
  const bow = armed('0520', 5, 'longbow');
  assert.ok(bow.strike('familiar') > 0 && bow.strike('critical_specialization') > 0);
  assert.equal(armed('0520', 5, 'dagger').strike('critical_specialization'), 0);
});

test('Unconventional Weaponry: an advanced sword picked counts as martial, so a 5th-level Fighter is a master with it', () => {
  const swords = { kind: 'choice', id: G(40), v: 1, params: { slot: `${CLASS}/weapon-mastery/group`, pick: { value: 'sword' } } };
  const at = (l, weapon) => armed('693e', l, 'sawtooth_saber', weapon ? { weapon } : {}, { more: l === 5 ? [swords] : [] });
  assert.deepEqual([at(1).strike('rank'), at(1, 'sawtooth_saber').strike('rank'), at(5).strike('rank'), at(5, 'sawtooth_saber').strike('rank')], [1, 2, 2, 3]);
  assert.equal(at(5, 'sawtooth_saber').strike('attack') - at(5).strike('attack'), 2);
  const r = at(5, 'sawtooth_saber');
  assert.ok(r.graph.explain(`${r.node}attack`).modifiers.some((m) => m.reads?.includes(`${r.node}rank`)), 'the attack leads to its rank');
  assert.ok(r.graph.explain(`${r.node}rank`).modifiers[0].reads.includes(`${r.node}familiar`), 'and the rank to the feat');
  assert.deepEqual([at(5, 'elven_curve_blade').strike('rank'), at(1, 'dagger').own.map((m) => m[2]), at(1, '*').strike('rank')], [2, ['not on list uncommon_weapons'], 1]);
});

test('Martial Experience: level as the proficiency bonus with a weapon you are untrained in; trained in all of them at 11th', () => {
  // The example Fighter is trained in every weapon, so this Strike's own ranks are taken away.
  const none = (r) => ({ ...r, effects: r.effects.map((e) => (e.args?.ranks ? { ...e, args: { ranks: ['rank.skills.occultism'] } } : e)) });
  const bonus = (start, l, edit) => { const r = armed(start, l, 'sawtooth_saber', {}, { edit }); return r.graph.explain(`${r.node}attack`).modifiers.find((m) => m.module && m.reads.includes(`${r.node}rank`)).value; };
  assert.deepEqual([bonus('bc7b', 5, none), bonus('0520', 5, none), bonus('bc7b', 5)], [5, 0, 7], 'untrained, without the feat, and with a rank of its own');
  const lines = (l) => on('bc7b', l).graph.explain('rank.weapons.advanced').modifiers.filter((m) => m.source.endsWith(`@${G(1)}`)).length;
  assert.deepEqual([lines(10), lines(11)], [0, 1]);
  assert.equal(on('bc7b', 5).graph.explain('strikes.root/fist.melee.attack').modifiers.some((m) => m.reads?.includes('weapons.untrained_level')), false, 'an unarmed attack is no weapon');
});

test('Ancestral Longevity: trained for the day, never a prerequisite, and nothing for an increase to build on', () => {
  const feat = (skill, more) => on('b4fd', 5, { skill }, more);
  const r = feat('occultism');
  const { resolved, lasting, modifiers } = r.graph.explain('rank.skills.occultism');
  assert.deepEqual([resolved, lasting, modifiers.map((m) => [m.temporary, m.kept])], [1, 0, [[true, true]]]);
  assert.equal(r.n('skills.occultism') - on('b4fd', 5).n('skills.occultism'), 7);
  assert.deepEqual(r.own, []);
  assert.ok(on('b4fd', 5).daily.includes(`${G(1)}/skill`));
  // Its entry in the document says it's a daily pick (fc82.40); any other pick has no daily.
  const entry = (x) => characterDocument(x, { name: 'X' }).json.character.feats.find((f) => f.picks?.skill)?.picks.skill;
  assert.deepEqual(entry(r), [{ id: 'occultism', name: 'Occultism', daily: true }]);
  assert.deepEqual(entry(on('52e2', 5, { skill: 'occultism' })), [{ id: 'occultism', name: 'Occultism' }]);
  // A lasting training in the same skill: the daily pick is the one that gives nothing.
  const both = feat('occultism', giving(20, '2dbd', 'skills', { value: 'occultism' }, 5));
  assert.deepEqual([both.n('rank.skills.occultism'), both.marks.filter((m) => m.code === 'nothing_new').map((m) => m.step)], [1, [G(10)]]);
  // Assurance needs a skill you're trained in, for good.
  const assured = OVERLAYS.find((o) => o.choices?.some((c) => c.distinct === 'assurance')).entry_id.slice(0, 4);
  assert.deepEqual(feat('occultism', giving(20, assured, 'skill', { value: 'occultism' }, 5)).own.map((m) => m[0]), ['off_list']);
  // An increase counts from the lasting rank: untrained to trained, not trained to expert.
  const up = { ...record(id('b4fd')), id: 'up', effects: [{ target: 'rank.skills.occultism', op: 'increase' }], choices: [] };
  byKey.set('up', up);
  assert.equal(feat('occultism', [{ kind: 'give', id: G(20), v: 1, params: { record: { id: 'up' }, level: 5 } }]).n('rank.skills.occultism'), 1);
});

test('Rogue feats up to 5th: each switch on the numbers print names, and only those', () => {
  const NODES = ['ac', 'perception', 'saves.fortitude', 'saves.reflex', 'saves.will', 'skills.intimidation', 'skills.stealth'];
  const by = (start, label, more) => { const r = on(start, 1, {}, more); return NODES.map((n) => r.when(label, n)).join(); };
  assert.equal(by('16f6', { situation: 'with Nimble Dodge' }), '2,0,0,0,0,0,0');
  assert.equal(by('e4ed', { situation: "to Demoralize with You're Next" }), '0,0,0,0,0,2,0');
  assert.equal(by('fbd6', { situation: 'to Sneak with Underhanded Assault' }), '0,0,0,0,0,0,-2');
  assert.deepEqual(['critical success', 'success', 'critical failure'].map((d) => by('6d89', { situation: `against the target of Predictable!, after a ${d}` })),
    ['2,0,2,2,2,0,0', '1,0,1,1,1,0,0', '-1,0,-1,-1,-1,0,0']);
  // Trap Finder: +1, and +2 from master in Thievery, not at expert.
  const thievery = (value) => { byKey.set('thief', { ...record(id('16f6')), id: 'thief', effects: [{ target: 'rank.skills.thievery', op: 'rank', value }] }); return [{ kind: 'give', id: G(40), v: 1, params: { record: { id: 'thief' }, level: 1 } }]; };
  const traps = (more) => [by('de3e', { against: 'traps' }, more), by('de3e', { situation: 'to find traps' }, more)];
  assert.deepEqual([traps(), traps(thievery(2)), traps(thievery(3)), traps(thievery(4))], [['1,0,1,1,1,0,0', '0,1,0,0,0,0,0'], ['1,0,1,1,1,0,0', '0,1,0,0,0,0,0'], ['2,0,2,2,2,0,0', '0,2,0,0,0,0,0'], ['2,0,2,2,2,0,0', '0,2,0,0,0,0,0']]);
  // Print names each a circumstance bonus or penalty, but for Underhanded Assault's "a –2 penalty" and Avenger Dedication's status bonus.
  for (const o of rogueFeats.slice(0, rogueFeats.findIndex((x) => x.entry_id.startsWith('997516e5')))) for (const e of o.effects ?? []) assert.equal(e.bonus_type, o.entry_id.startsWith('fbd6') ? undefined : o.entry_id.startsWith('d8d6') ? 'status' : 'circumstance', `${o.entry_id} ${e.target}`);
  const line = (start) => rogueFeats.find((o) => o.entry_id.startsWith(start)).not_encoded.join();
  assert.ok(line('e829').includes('"When you Strike with a thrown weapon, the weapon’s range increment increases by 10 feet."'));
  assert.ok(line('9480').includes('"During your daily preparations, you can prepare a number of simple injury poisons equal to your rogue level"') && line('9480').includes('"1d4 poison damage with no saving throw"'));
});

test("Player Core 2's general and skill feats: each number on its switch", () => {
  const ranked = (start, skills, level = 20) => on(start, level, {}, [{ kind: 'give', id: G(40), v: 1, params: { record: { json: { name: 'Mine', effects: Object.entries(skills).map(([k, value]) => ({ target: `rank.skills.${k}`, op: 'rank', value })) } } } }]);
  const perform = (skills) => ranked('7fc4ddad', skills).when({ situation: 'to Perform' }, 'skills.acrobatics');
  assert.deepEqual([perform({ acrobatics: 1 }), perform({ acrobatics: 1, performance: 1 })], [0, 1]);
  assert.deepEqual([2, 3, 4].map((stealth) => ranked('2c75bdd8', { stealth }).n('armor.quiet')), [1, 2, 3]);
  const is = (start, situation, node, value) => assert.equal(on(start, 5).when({ situation }, node), value, `${start} ${node}`);
  is('268d0fcc', 'to Request something of or Coerce members of your own faith', 'skills.religion', 2);
  for (const k of ['deception', 'society']) is('6f77c9ca', 'to Feint or Create a Diversion, the next time within 1 minute of counting what the target has', `skills.${k}`, 1);
  is('6f77c9ca', 'to Decipher Writing that is primarily numerical or mathematical', 'skills.society', 2);
  is('ff6ee386', 'to Decipher Writing that is partially glimpsed, upside down, or reversed', 'skills.society', 1);
  is('40c5adce', 'to Follow the Expert, when your ally is an expert', 'skills.stealth', 3);
  is('40c5adce', 'to Follow the Expert, when your ally is a master', 'skills.stealth', 4);
  is('56f6a8c9', "on the first skill check to act on your connection's favor, after a critical success", 'skills.society', 2);
  is('b4e4896d', 'to Treat Wounds, with Risky Surgery', 'skills.medicine', 2);
  for (const k of ['deception', 'diplomacy', 'intimidation']) {
    is('d4da7fe0', 'when you invoke your rumor, after a success', `skills.${k}`, 1);
    is('d4da7fe0', 'when you invoke your rumor, after a critical success', `skills.${k}`, 2);
  }
  is('d4da7fe0', 'to Sow Rumors about the same subject in the same region, for 1 week after a critical failure', 'skills.deception', -4);
  for (const k of ['fortitude', 'reflex', 'will']) is('420b9fc0', 'against the spells of a creature you Demoralized in the last 24 hours', `saves.${k}`, 1);
  is('0ef5241b', 'to Seek, when Searching at half the usual pace', 'perception', 2);
  is('68b8efd9', 'to Recall Knowledge about a subject you consulted your network on', 'skills.society', 1);
});

test('skill and general feats of level 7 (fc82.99): their switches, a Speed once legendary in Athletics, and the spirits\' skill', () => {
  const s = (label) => ({ situation: label });
  assert.deepEqual([on('9fe2', 7).when(s('to Maneuver in Flight'), 'skills.acrobatics'), on('f1a7', 7).when(s('for Biographical Eye, if you engaged the person in conversation'), 'skills.society'),
    on('f0b3', 7).when(s('to Steal with Tumbling Theft'), 'skills.thievery')], [2, 1, 1]);
  const taste = on('d840', 7);
  assert.deepEqual(['perception', 'skills.nature', 'skills.athletics'].map((n) => taste.when(s(n === 'perception' ? 'to identify something you lick or taste' : 'to Recall Knowledge to identify something you lick or taste'), n)), [2, 2, 0]);
  for (const [start, speed] of [['2acb', 'climb'], ['bd7e', 'swim']]) {
    const at = (value) => on(start, 20, {}, [{ kind: 'give', id: G(40), v: 1, params: { record: { json: { name: 'Mine', effects: [{ target: 'rank.skills.athletics', op: 'rank', value }] } } } }]);
    assert.deepEqual([at(3).n(`speed.${speed}`), at(4).n(`speed.${speed}`) === at(4).n('speed'), at(4).n('speed') > 0], [0, true, true], speed);
  }
  const master = [{ kind: 'give', id: G(40), v: 1, params: { record: { json: { name: 'Mine', effects: [{ target: 'rank.skills.nature', op: 'rank', value: 3 }] } } } }];
  assert.deepEqual(['nature', 'religion', 'arcana'].map((skill) => on('6138', 7, { skill }, master).own.map((m) => m[0]).filter((c) => c !== 'homemade')), [[], ['off_list'], ['off_list']]);
});
