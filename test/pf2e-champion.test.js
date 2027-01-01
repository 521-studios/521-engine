// The Champion (Player Core 2 pp. 86-95, fc82.98.1), levels 1 to 5, as pf2e-cleric.test.js. Its deity, causes and numbers come from print.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord, printedRules } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const CHAMPION = read('classes/player_core_2/champion');
const DEITIES = Object.fromEntries(Object.entries({ sarenrae: 'sarenrae_the_dawnflower', urgathoa: 'urgathoa_the_pallid_princess', abadar: 'abadar_master_of_the_first_vault', gozreh: 'gozreh_the_wind_and_the_waves', irori: 'irori_master_of_masters', jezelda: '../divine_mysteries/jezelda_mistress_of_the_hungry_moon' }).map(([k, p]) => [k, read(`deities/player_core/${p}`)]));
const CAUSES = Object.fromEntries('desecration_unholy grandeur_holy iniquity_unholy justice liberation obedience redemption_holy'.split(' ').map((n) => [n.split('_')[0], read(`subclasses/player_core_2/${n}`)]));
const FEATS = Object.fromEntries('deitys_domain faithful_steed divine_grace divine_health aura_of_courage aura_of_despair cruelty mercy security brilliant_flash vicious_vengeance'.split(' ').map((n) => [n, read(`feats/player_core_2/${n}`)]));
const LATER = Object.fromEntries('smite advanced_deitys_domain greater_cruelty greater_mercy greater_security heal_mount second_blessing radiant_armament spectral_advance loyal_warhorse imposing_destrier'.split(' ').map((n) => [n, read(`feats/player_core_2/${n}`)]));
const [NIMBLE, HORSE] = [read('companion_advancements/player_core/nimble'), read('animal_companions/player_core/horse')];
const [SUN, SHIELD_BLOCK, LONGSWORD, CROSSBOW, FIST] = ['domains/player_core/sun', 'feats/player_core/shield_block', 'weapons/player_core/longsword', 'weapons/player_core/crossbow', 'weapons/player_core/fist'].map(read);
const published = new Map([CHAMPION, SUN, SHIELD_BLOCK, LONGSWORD, CROSSBOW, FIST, ...Object.values(DEITIES), ...Object.values(CAUSES), ...Object.values(FEATS), ...Object.values(LATER), NIMBLE, HORSE].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES, weapons: [['longsword', 'Martial'], ['crossbow', 'Simple'], ['scimitar', 'Martial'], ['scythe', 'Martial'], ['trident', 'Martial']].map(([w, category]) => ({ id: w, name: w, category })) };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH000000000000000${String(n).padStart(4, '0')}`;
const CLASS = id(2);
const DEITY = id(3);

function champion(deity, { level = 1, cause, more = [], gear, give = [] } = {}) {
  const picks = [['root/level', { number: level }], ['root/class', CHAMPION], [`${CLASS}/deity/deity`, DEITIES[deity]], ...(cause ? [[`${CLASS}/cause/cause`, CAUSES[cause]]] : []), ...more];
  const steps = picks.map(([slot, p], i) => ({ kind: 'choice', id: id(i + 1), v: 1, params: { slot, pick: p.sources ? refOf(p) : p } }));
  if (gear) steps.push({ kind: 'equip', id: id(50), v: 1, params: { item: refOf(gear) } });
  give.forEach((x, i) => steps.push(x.includes('attack') ? { kind: 'equip', id: id(60 + i), v: 1, params: { item: { id: x } } } : { kind: 'give', id: id(60 + i), v: 1, params: { record: { id: x } } }));
  const r = build(ROOT, steps, recordFor, { registry: REGISTRY, lists: LISTS });
  return Object.assign(r, { n: (x) => r.graph.resolve(x), doc: () => characterDocument(r, { name: 'X' }).json });
}
const feat = (name, slot = 1) => [`${CLASS}/champion-feat-${slot}`, FEATS[name]];
const wrong = (r) => r.marks.filter((m) => m.kind !== 'info').map((m) => [m.code, m.text ?? m.reason]);
const lines = (r) => r.not_encoded.flatMap((x) => x.rules);
const autos = (r) => Object.fromEntries((r.doc().stat_block.defense.automatic_abilities ?? []).map((a) => [a.name, a.text]));
const foci = (r) => (r.held['spells.focus'] ?? []).map((e) => `${e.class}: ${e.name}`).sort();
const spell = (value) => [`${CLASS}/devotion-spells/spell`, { value }];

test('the class: every named feature is granted at its level, or its cause gives it, and nothing is left unread', () => {
  const printed = printedRules(CHAMPION).features;
  const { grants } = overlayFor({ entry_id: CHAMPION['entry-id'] });
  for (const g of grants) assert.equal(g.level, printed.find((f) => f.name.toLowerCase() === g.feature)?.level, g.id);
  assert.deepEqual(printed.map((f) => f.name.toLowerCase()).filter((x) => !grants.some((g) => g.feature === x)), ['relentless reaction', 'exalted reaction']);
  assert.ok(!lines(champion('sarenrae', { level: 20, cause: 'justice' })).some((l) => /\(level \d+\)$|choice of deity|aren't read yet/.test(l)));
});

test('its numbers by level, its favored weapon\'s with them', () => {
  const at = (level) => { const r = champion('sarenrae', { level }); return ['weapons.martial', 'weapons.favored', 'armor.heavy', 'class_dc', 'spellcasting.champion', 'saves.fortitude', 'saves.reflex', 'saves.will', 'perception'].map((n) => r.n(`rank.${n}`)); };
  assert.deepEqual([1, 5, 7, 9, 11, 13, 17].map(at), [[1, 1, 1, 1, 1, 2, 1, 2, 1], [2, 2, 1, 1, 1, 2, 1, 2, 1], [2, 2, 2, 1, 1, 2, 1, 2, 1], [2, 2, 2, 2, 2, 3, 2, 2, 1], [2, 2, 2, 2, 2, 3, 2, 3, 2], [3, 3, 3, 2, 2, 3, 2, 3, 2], [3, 3, 4, 3, 3, 3, 2, 3, 2]]);
});

test('the deity: its skill, what being holy is for a Champion, and a bigger die for a simple favored weapon only', () => {
  assert.equal(champion('sarenrae').n('rank.skills.medicine'), 1);
  const holy = champion('sarenrae', { more: [[`${DEITY}/sanctification`, { value: 'holy' }]] });
  assert.deepEqual([wrong(holy), holy.held.traits.map((e) => e.name)], [[], ['Holy']]);
  assert.match(autos(holy).Holy, /add that trait to any Strikes you make.*Commit murder/);
  assert.equal(autos(champion('sarenrae')).Holy, undefined);
  const die = (deity, gear, mode) => champion(deity, { gear }).n(`strikes.${id(50)}.${mode}.damage.0.die`);
  assert.deepEqual([die('abadar', CROSSBOW, 'ranged'), die('sarenrae', CROSSBOW, 'ranged'), die('sarenrae', LONGSWORD, 'melee')], [10, 8, 8]);
});

test('devotion spells: the deity\'s font says which of two; focus points and a Charisma spell DC', () => {
  assert.deepEqual(foci(champion('sarenrae', { more: [spell('lay_on_hands')] })), ['champion: lay on hands']);
  assert.deepEqual(wrong(champion('sarenrae', { more: [spell('lay_on_hands')] })), []);
  assert.equal(wrong(champion('sarenrae', { more: [spell('touch_of_the_void')] })).length, 1);
  assert.equal(wrong(champion('urgathoa', { more: [spell('lay_on_hands')] })).length, 1);
  for (const s of ['lay_on_hands', 'touch_of_the_void', 'shields_of_the_spirit']) assert.deepEqual(wrong(champion('abadar', { more: [spell(s)] })), [], `Abadar allows both: ${s}`);
  const block = champion('sarenrae', { more: [spell('shields_of_the_spirit')] }).doc().stat_block.offense.offensive_actions.find((a) => a.spells)?.spells;
  assert.deepEqual([block.name, block.spell_tradition, block.focus_points, block.saving_throw.dc], ['Champion Devotion Spells', 'Divine', 1, 13]);
});

test('a cause: its reaction with its link, its edicts and anathema, and the later parts at 9th and 11th', () => {
  const reactions = Object.fromEntries(Object.keys(CAUSES).map((c) => [c, champion('abadar', { cause: c }).held['abilities.reactive'].filter((e) => e.id !== 'shield_block').map((e) => e.name)]));
  assert.deepEqual(reactions, { desecration: ['Selfish Shield'], grandeur: ['Flash of Grandeur'], iniquity: ['Destructive Vengeance'], justice: ['Retributive Strike'], liberation: ['Liberating Step'], obedience: ['Iron Command'], redemption: ['Glimpse of Redemption'] });
  const names = (level) => Object.keys(autos(champion('abadar', { cause: 'justice', level }))).filter((n) => /cause|Reaction/.test(n)).sort();
  assert.deepEqual([names(8), names(9), names(11)], [['Anathema (cause)', 'Edicts (cause)'], ['Anathema (cause)', 'Edicts (cause)', 'Relentless Reaction'], ['Anathema (cause)', 'Edicts (cause)', 'Exalted Reaction', 'Relentless Reaction']]);
  assert.match(autos(champion('abadar', { cause: 'justice', level: 9 }))['Relentless Reaction'], /Charisma modifier\. Damage dealt by your relentless reaction gains any holy or unholy trait you have\.$/);
  const old = { ...CAUSES.justice, name: 'Paladin (Lawful Good)', edition: 'legacy' };
  assert.deepEqual(mergeOverlay(old, null).not_encoded, ["Paladin (Lawful Good): it's from before the remaster, for champions of that alignment. Not checked"]);
  // Grandeur and Redemption need holy, Desecration and Iniquity unholy. Abadar allows both, so it's picked.
  const fits = (sanctification) => Object.keys(CAUSES).filter((c) => !wrong(champion('abadar', { cause: c, more: sanctification ? [[`${DEITY}/sanctification`, { value: sanctification }]] : [] })).length);
  assert.deepEqual([fits('holy'), fits('unholy'), fits()], [['grandeur', 'justice', 'liberation', 'obedience', 'redemption'], ['desecration', 'iniquity', 'justice', 'liberation', 'obedience'], ['justice', 'liberation', 'obedience']]);
  assert.equal(autos(champion('abadar', { cause: 'justice' }))['Edicts (cause)'], 'follow the law, respect legitimate authorities or leadership');
});

test('three causes add spirit damage to Strikes against the creature that set off the reaction', () => {
  const extra = (cause, level) => {
    const attack = champion('abadar', { cause, level, gear: LONGSWORD }).doc().stat_block.offense.offensive_actions.find((a) => a.attack?.weapon === 'longsword').attack;
    return attack.damage.map((d) => /\+(\d+) spirit against the creature that triggered your/.exec(d.notes ?? '')?.[1] ?? null);
  };
  assert.deepEqual([1, 9, 16].map((l) => extra('iniquity', l)), [['2'], ['4'], ['6']]);
  assert.deepEqual(['desecration', 'obedience'].flatMap((c) => [1, 9, 16].map((l) => extra(c, l))), [['1'], ['2'], ['3'], ['1'], ['2'], ['3']]);
  assert.deepEqual(extra('justice', 9), [null]);
});

test('blessings at 3rd level', () => {
  const bless = (value, gear) => champion('abadar', { level: 3, gear, more: [[`${CLASS}/blessing-of-the-devoted/blessing`, { value }]] });
  assert.equal(bless('swiftness').n('speed') - bless('shield').n('speed'), 5);
  assert.deepEqual(wrong(bless('armament')), []);
  const crit = bless('armament', LONGSWORD);
  assert.equal(crit.graph.view([{ situation: 'with your blessed armament' }]).resolve(`strikes.${id(50)}.melee.critical_specialization`) - crit.n(`strikes.${id(50)}.melee.critical_specialization`), 1);
  assert.match(autos(bless('shield'))['Blessed Shield'], /minor reinforcing rune/);
  assert.match(autos(bless('armament'))['Blessed Armament'], /fearsome, ghost touch/);
});

test('feats: each is read; a domain\'s spell is a devotion spell; saves; fear; a steed', () => {
  const read = (name, slot = 1, level = 4) => champion('sarenrae', { level, more: [feat(name, slot)] });
  for (const n of Object.keys(FEATS)) assert.ok(!lines(read(n, 4)).some((l) => l.startsWith(`${FEATS[n].name}: its rules`)), n);
  const domain = champion('sarenrae', { more: [spell('lay_on_hands'), feat('deitys_domain'), [`${id(5)}/domain`, SUN]] });
  assert.deepEqual([foci(domain), domain.n('focus_points'), wrong(domain)], [['champion: dazzling flash', 'champion: lay on hands'], 2, []]);
  const ill = read('divine_health', 2);
  assert.equal(ill.graph.view([{ against: 'diseases and poisons' }]).resolve('saves.will') - ill.n('saves.will'), 2);
  const grace = read('divine_grace', 2);
  assert.equal(grace.graph.view([{ situation: 'against a spell, with Divine Grace' }]).resolve('saves.will') - grace.n('saves.will'), 2);
  assert.equal(read('aura_of_courage', 4).n('condition_gained.frightened'), -1);
  assert.ok(read('faithful_steed').applications.some((a) => a.record.id === 'pf2e:companion'));
});

test('prerequisites: a cause\'s feat with that cause, and not with another', () => {
  const missing = (cause, name) => withPrerequisites(champion('abadar', { cause, more: [feat(name)] })).marks.filter((m) => /prereq/i.test(m.code ?? '') || /cause/.test(m.text ?? '')).length;
  assert.deepEqual([missing('grandeur', 'brilliant_flash'), missing('justice', 'brilliant_flash')], [0, 1]);
});

test('Deific Weapon: an unarmed attack only if it prints a d4, and never a step on top of Powerful Fist\'s', () => {
  // Attacks and features of other records, put on without a slot.
  const dice = (deity, ...given) => {
    const r = champion(deity, { give: given });
    return Object.fromEntries(r.doc().stat_block.offense.offensive_actions.filter((a) => a.attack).map(({ attack: a }) => [`${a.weapon} ${a.damage[0].damage_type}`, a.damage[0].formula.replace(/[+-]\d+$/, '')]));
  };
  assert.deepEqual([dice('sarenrae'), dice('irori'), dice('irori', 'pf2e:class-feature:monk:powerful-fist'), dice('sarenrae', 'pf2e:class-feature:monk:powerful-fist')].map((d) => d['fist bludgeoning']), ['1d4', '1d6', '1d6', '1d6']);
  // Jezelda's claw: Hag Claws' d4 goes up, Slag May's d6 doesn't.
  assert.deepEqual([dice('jezelda', 'pf2e:feat-attack:hag_claws'), dice('jezelda', 'pf2e:feat-attack:slag_may'), dice('sarenrae', 'pf2e:feat-attack:hag_claws')].map((d) => d['claw slashing']), ['1d6', '1d6', '1d4']);
});

// Levels 6 to 10 (fc82.99), each in its own level's slot.
const later = (name, level = 10, { more = [], ...rest } = {}) => champion('sarenrae', { level, ...rest, more: [...(name ? [[`${CLASS}/champion-feat-${LATER[name].feat.level}`, LATER[name]]] : []), ...more] });

test('levels 6 to 10: each is read and in its slot with no mark, and what it says is print\'s', () => {
  const plain = (x) => x.replace(/[*\u2019]/g, (c) => (c === '*' ? '' : "'")).replace(/\s+/g, ' ');
  for (const [k, f] of Object.entries(LATER)) {
    const r = later(k);
    assert.deepEqual([wrong(r), lines(r).filter((l) => l.startsWith(f.name))], [[], []], k);
    for (const s of (autos(r)[f.name] ?? '').split(/(?<=\.) /).filter(Boolean)) assert.ok(plain(f.feat.text).includes(plain(s)), `${k}: ${s}`);
  }
});

test('Smite: +3, +4 as a master with the Strike; +4 and +6 for holy against unholy; the higher, never both', () => {
  const [S, H] = [{ situation: 'with Smite, against its target' }, { situation: 'with Smite, you and its target holy and unholy' }];
  const at = (level, gear, mode) => {
    const r = later('smite', level, { gear });
    const n = `strikes.${id(50)}.${mode}.damage.0.flat`;
    return [[S], [H], [S, H]].map((on) => r.graph.view(on).resolve(n) - r.n(n));
  };
  assert.deepEqual([at(6, LONGSWORD, 'melee'), at(13, LONGSWORD, 'melee'), at(12, CROSSBOW, 'ranged')], [[3, 4, 4], [4, 6, 6], [3, 4, 4]]);
});

test('devotion spells: the domain\'s advanced spell only with Advanced Deity\'s Domain, and Spectral Advance', () => {
  const domain = [spell('lay_on_hands'), feat('deitys_domain'), [`${id(5)}/domain`, SUN]];
  const advanced = `champion: ${SUN.domain.advanced_domain_spell.name.toLowerCase()}`;
  const [without, with_, spectral] = [later(null, 10, { more: domain }), champion('sarenrae', { level: 10, more: [...domain, [`${CLASS}/champion-feat-8`, LATER.advanced_deitys_domain]] }), later('spectral_advance')];
  assert.deepEqual([foci(without).includes(advanced), foci(with_).filter((x) => x === advanced).length, without.n('focus_points'), with_.n('focus_points'), foci(spectral)], [false, 1, 2, 3, ['champion: spectral advance']]);
});

test('Second Blessing: a second, different blessing, where one alone is over the count without it', () => {
  const B = `${CLASS}/blessing-of-the-devoted/blessing`;
  const both = (name, second) => later(name, 10, { more: [[B, { value: 'shield' }], [B, { value: second }]] });
  const r = both('second_blessing', 'swiftness');
  assert.deepEqual([wrong(r), r.n('speed') - later(null).n('speed'), ['Blessed Shield', 'Blessed Swiftness'].filter((n) => autos(r)[n])], [[], 5, ['Blessed Shield', 'Blessed Swiftness']]);
  assert.deepEqual([wrong(both(null, 'swiftness')).length, wrong(both('second_blessing', 'shield')).length], [1, 1]);
});

test('the steed: mature with Loyal Warhorse, then nimble with Imposing Destrier', () => {
  const steed = [feat('faithful_steed'), [`${id(4)}/companion/type`, HORSE]];
  const stage = (...more) => champion('sarenrae', { level: 10, more: [...steed, ...more] }).doc().character.companions[0].stage;
  const [warhorse, destrier] = [[`${CLASS}/champion-feat-6`, LATER.loyal_warhorse], [`${CLASS}/champion-feat-10`, LATER.imposing_destrier]];
  assert.deepEqual([stage(), stage(warhorse), stage(warhorse, destrier, [`${id(7)}/advancement`, NIMBLE])], ['young', 'mature', 'nimble']);
});
