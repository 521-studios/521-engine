// The Barbarian (Player Core 2 pp. 70-78, fc82.98.3), levels 1 to 10, as pf2e-monk.test.js. Its numbers come from print.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord, printedRules } from '../pf2e/records.js';
import { characterDocument, play } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const BARBARIAN = read('classes/player_core_2/barbarian');
const INSTINCTS = Object.fromEntries('animal dragon fury giant spirit superstition'.split(' ').map((n) => [n, read(`subclasses/player_core_2/${n}_instinct`)]));
INSTINCTS.bloodrager = read('subclasses/war_of_immortals/bloodrager_instinct');
const FEATS = Object.fromEntries('acute_vision acute_scent supernatural_senses adrenaline_rush draconic_arrogance raging_intimidation raging_thrower second_wind oversized_throw raging_athlete scars_of_steel animal_skin giants_stature nocturnal_senses animalistic_brutality follow-up_assault furious_bully invulnerable_rager renewed_vigor come_and_get_me cleave scaly_hide'.split(' ').map((n) => [n, read(`feats/player_core_2/${n}`)]));
const [GLARE, SCARE, FIST, LONGSWORD, DAGGER, LONGBOW, CHAIN, JAVELIN] = ['feats/player_core/intimidating_glare', 'feats/player_core/scare_to_death', 'weapons/player_core/fist', 'weapons/player_core/longsword', 'weapons/player_core/dagger', 'weapons/player_core/longbow', 'armor/player_core/chain_mail', 'weapons/player_core/javelin'].map(read);
const published = new Map([BARBARIAN, GLARE, SCARE, FIST, LONGSWORD, DAGGER, LONGBOW, CHAIN, JAVELIN, ...Object.values(INSTINCTS), ...Object.values(FEATS)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref), { variant: ref.variant }) : ownRecord(ref));
const id = (n) => `01JG4ZM000000000000000${String(n).padStart(4, '0')}`;
const CLASS = id(2);
const INSTINCT = id(50);
const on = (...labels) => labels.map((s) => (typeof s === 'string' ? { situation: s } : s));

// instinct: [name, { choice: pick }]. feats: as the Monk's. more: [slot, pick] pairs.
function barbarian({ level = 1, boosts = ['str', 'dex', 'con', 'wis'], instinct, feats = [], give = [], more = [], gear = [] } = {}) {
  const pick = (p) => (p.sources ? refOf(p) : typeof p === 'string' ? { value: p } : p);
  const steps = [['root/level', { number: level }], ['root/class', BARBARIAN], ...boosts.map((b) => ['root/boosts-1', b]), ...more].map(([slot, p], i) => ({ kind: 'choice', id: id(i + 1), v: 1, params: { slot, pick: pick(p) } }));
  const add = (n, slot, p) => steps.push({ kind: 'choice', id: id(n), v: 1, params: { slot, pick: pick(p) } });
  if (instinct) {
    const [name, own = {}] = [instinct].flat();
    add(50, `${CLASS}/instinct/instinct`, INSTINCTS[name]);
    Object.entries(own).forEach(([slot, p], j) => add(51 + j, `${INSTINCT}/${slot}`, p));
  }
  feats.forEach((f, i) => add(100 + i, `${CLASS}/barbarian-feat-${[1, 2, 4, 6, 8, 10][i]}`, FEATS[f]));
  give.forEach((f, i) => steps.push({ kind: 'give', id: id(300 + i), v: 1, params: { record: refOf(FEATS[f]), level: 1 } }));
  gear.forEach((p, i) => steps.push({ kind: 'equip', id: id(200 + i), v: 1, params: { item: refOf(p) } }));
  const r = build(ROOT, steps, recordFor, { registry: REGISTRY, lists: LISTS });
  return Object.assign(r, { n: (x, ...labels) => r.graph.view(on(...labels)).resolve(x), doc: () => characterDocument(r, { name: 'X' }).json });
}
const wrong = (r) => r.marks.filter((m) => m.kind !== 'info').map((m) => [m.code, m.text ?? m.reason]);
const autos = (r) => Object.fromEntries((r.doc().stat_block.defense.automatic_abilities ?? []).map((a) => [a.name, a.text]));
// [Strike, its damage with these switches on], as the sheet for play writes it, without what's off.
const list = (r, ...labels) => {
  const { drawn, paths } = play(r, { name: 'X', on: on(...labels) });
  return drawn.stat_block.offense.offensive_actions.flatMap(({ attack: a }, i) => (a ? [[`${a.weapon}${a.attack_type === 'ranged' ? ' (ranged)' : ''}`,
    a.damage.filter((_, j) => !paths[`/stat_block/offense/offensive_actions/${i}/attack/damage/${j}/formula`]?.off).map((d) => `${d.formula} ${d.damage_type}`).join(' + ')]] : []));
};
const damage = (r, ...labels) => Object.fromEntries(list(r, ...labels));
const change = (r, labels, ...nodes) => nodes.map((n) => r.n(n, ...labels) - r.n(n));
const CASTER = { against: 'creatures you have witnessed Casting a Spell within the last hour' };

test('the class: every named feature is granted at its level, and nothing is left unread', () => {
  const printed = printedRules(BARBARIAN).features.map((f) => ({ ...f, name: f.name.toLowerCase() }));
  const { grants } = overlayFor({ entry_id: BARBARIAN['entry-id'] });
  assert.deepEqual(grants.map((g) => `${g.feature} ${g.level}`).sort(), printed.map((f) => `${f.name} ${f.level}`).sort());
  assert.deepEqual(barbarian({ level: 20 }).not_encoded.filter((x) => x.rules.some((l) => /aren't read|level \d/.test(l))), []);
});

test('ranks by level, from the class table', () => {
  const at = (level) => { const r = barbarian({ level }); return ['weapons.unarmed', 'weapons.simple', 'weapons.martial', 'weapons.advanced', 'armor.unarmored', 'armor.medium', 'armor.heavy', 'perception', 'class_dc', 'saves.fortitude', 'saves.reflex', 'saves.will'].map((n) => r.n(`rank.${n}`)).join(''); };
  assert.deepEqual([1, 5, 7, 9, 11, 13, 15, 17, 19].map(at), ['111011021212', '222011021212', '222011021312', '222011021322', '222011022322', '333022022422', '333022022423', '333022032423', '333033033423']);
  const r = barbarian();
  assert.deepEqual([r.n('hp_max'), r.n('ac'), r.n('saves.fortitude'), r.n('class_dc')], [13, 14, 6, 15]);
});

test('Rage: 2 more damage on melee Strikes, half with an agile one, none on ranged', () => {
  const r = barbarian({ gear: [LONGSWORD, DAGGER, LONGBOW] });
  assert.deepEqual(damage(r), { longsword: '1d8+2 slashing', fist: '1d4+2 bludgeoning', dagger: '1d4+2 piercing', 'dagger (ranged)': '1d4+2 piercing', 'longbow (ranged)': '1d8 piercing' });
  assert.deepEqual(damage(r, 'while raging'), { longsword: '1d8+4 slashing', fist: '1d4+3 bludgeoning', dagger: '1d4+3 piercing', 'dagger (ranged)': '1d4+2 piercing', 'longbow (ranged)': '1d8 piercing' });
  assert.match(autos(r).Rage, /^You tap into your inner fury/);
  assert.deepEqual(r.held['abilities.reactive'].map((e) => e.name), ['Quick-Tempered']);
});

test('Furious Footfalls and Brutality', () => {
  const r = barbarian({ level: 5, gear: [LONGSWORD, LONGBOW] });
  assert.deepEqual([r.n('speed') - barbarian({ level: 2 }).n('speed'), change(r, ['while raging'], 'speed')], [5, [5]]);
  const crit = (...s) => Object.fromEntries(r.graph.names().filter((n) => n.startsWith('strikes.') && n.endsWith('.critical_specialization')).map((n) => [r.graph.explain(n).data.weapon, r.n(n, ...s)]));
  assert.deepEqual([crit(), crit('while raging')], [{ fist: 0, longsword: 0, longbow: 0 }, { fist: 1, longsword: 1, longbow: 0 }]);
  const t = barbarian({ level: 5, gear: [DAGGER, JAVELIN] });
  assert.deepEqual(t.graph.names().filter((n) => /^strikes\..*critical_specialization$/.test(n) && t.n(n, 'while raging') > 0).map((n) => `${t.graph.explain(n).data.weapon} ${t.graph.explain(n).data.kind}`).sort(), ['dagger melee', 'dagger ranged', 'fist melee'], 'a thrown dagger is a melee weapon, a javelin is not');
});

// Extra damage of a longsword and a dagger at 1st, 7th and 15th level: what the switches add.
const extra = (instinct, labels, feats) => [1, 7, 15].map((level) => {
  const r = barbarian({ level, instinct, feats, gear: [LONGSWORD, DAGGER] });
  const [off, now] = [damage(r), damage(r, ...labels)];
  return ['longsword', 'dagger', 'dagger (ranged)'].map((w) => {
    const [a, b] = [off, now].map((d) => d[w].split(' + '));
    const flat = (x) => Number(/\+(\d+)/.exec(x)?.[1] ?? 0);
    return [flat(b[0]) - flat(a[0]), ...b.slice(a.length)].join(' ');
  });
});

test('instincts: their extra damage, by level', () => {
  assert.deepEqual(extra('fury', ['while raging']), [['3', '1', '0'], ['7', '3', '0'], ['13', '6', '0']]);
  assert.deepEqual(extra('superstition', ['while raging']), [['3', '1', '0'], ['7', '3', '0'], ['13', '6', '0']]);
  assert.deepEqual(extra('superstition', ['while raging', CASTER]), [['4', '2', '0'], ['8', '4', '0'], ['16', '8', '0']]);
  assert.deepEqual(extra('giant', ['while raging']), [['2', '1', '0'], ['2', '1', '0'], ['2', '1', '0']]);
  assert.deepEqual(extra('giant', ['while raging', 'wielding a larger weapon']), [['6', '3', '0'], ['10', '5', '0'], ['18', '9', '0']]);
  assert.deepEqual(extra('spirit', ['while raging']), [['2', '1', '0'], ['2', '1', '0'], ['2', '1', '0']]);
  assert.deepEqual(extra('spirit', ['while raging', 'while raging, with spirit rage instead']), [['0 3 spirit', '0 1 spirit', '0'], ['0 7 spirit', '0 3 spirit', '0'], ['0 13 spirit', '0 6 spirit', '0']]);
  const red = ['dragon', { dragon: 'diabolic' }];
  assert.deepEqual(extra(red, ['while raging', 'while raging, with draconic rage instead']), [['0 4 fire', '0 2 fire', '0'], ['0 8 fire', '0 4 fire', '0'], ['0 16 fire', '0 8 fire', '0']]);
  assert.deepEqual(extra(red, ['while raging, with draconic rage instead']), [['0 4 fire', '0 2 fire', '0'], ['0 8 fire', '0 4 fire', '0'], ['0 16 fire', '0 8 fire', '0']], 'on alone, it is still Rage\'s damage once');
  assert.deepEqual(extra(red, ['while raging']), [['2', '1', '0'], ['2', '1', '0'], ['2', '1', '0']]);
});

test('Raging Thrower: thrown weapons get it too, of whatever type', () => {
  assert.deepEqual(extra('fury', ['while raging'], ['raging_thrower']).map((x) => x[2]), ['1', '3', '6']);
  assert.deepEqual(extra(['dragon', { dragon: 'omen' }], ['while raging', 'while raging, with draconic rage instead'], ['raging_thrower']).map((x) => x[2]), ['0 2 mental', '0 4 mental', '0 8 mental']);
  const r = barbarian({ feats: ['raging_thrower'], gear: [LONGBOW] });
  assert.equal(damage(r, 'while raging')['longbow (ranged)'], '1d8 piercing');
});

test('the animal instinct: each animal\'s attacks as the table prints them, a bigger die and more damage at 7th and 15th', () => {
  const attacks = (animal, level = 1) => { const r = barbarian({ level, instinct: ['animal', { animal }] }); return list(r, 'while raging').filter(([n, d]) => n !== 'fist' || animal === 'frog' || d.startsWith('1d10')).map(([n, d]) => `${n} ${d}`).sort(); };
  assert.deepEqual(Object.fromEntries(['ape', 'bear', 'bull', 'cat', 'deer', 'shark', 'snake', 'wolf'].map((a) => [a, attacks(a)])), {
    ape: ['fist 1d10+4 bludgeoning'], bear: ['claw 1d6+3 slashing', 'jaws 1d10+4 piercing'], bull: ['horn 1d10+4 piercing'], cat: ['claw 1d6+3 slashing', 'jaws 1d10+4 piercing'],
    deer: ['antler 1d10+4 piercing'], shark: ['jaws 1d10+4 piercing'], snake: ['fangs 1d10+4 piercing'], wolf: ['jaws 1d10+4 piercing'] });
  assert.deepEqual(attacks('frog'), ['fist 1d4+3 bludgeoning', 'jaws 1d10+4 bludgeoning', 'tongue 1d4+3 bludgeoning']);
  // Strength +2, weapon specialization 2 then 6 (master at 13th), and Rage's 5 and 12, or 2 and 6 if agile.
  assert.deepEqual([attacks('bear', 7), attacks('bear', 15)], [['claw 1d8+6 slashing', 'jaws 1d12+9 piercing'], ['claw 1d8+14 slashing', 'jaws 1d12+20 piercing']]);
  const r = barbarian({ instinct: ['animal', { animal: 'wolf' }] });
  assert.deepEqual(wrong(r), []);
  assert.match(autos(r)['Bestial Rage'], /unable to use weapons/);
});

test('Raging Resistance: 3 + Constitution, from 9th level, to the instinct\'s types', () => {
  const resists = (level, instinct) => { const r = barbarian({ level, instinct }); return r.graph.names().filter((n) => n.startsWith('resistances.') && r.n(n, 'while raging') > 0).map((n) => `${n.slice(12)} ${r.n(n)} ${r.n(n, 'while raging')}`).sort(); };
  assert.deepEqual(resists(8, ['animal', { animal: 'bear' }]), []);
  assert.deepEqual(resists(9, ['animal', { animal: 'bear' }]), ['piercing 0 4', 'slashing 0 4']);
  assert.deepEqual(resists(9, ['dragon', { dragon: 'empyreal' }]), ['piercing 0 4', 'spirit 0 4']);
  assert.deepEqual(resists(9, ['giant', { resistance: 'cold' }]), ['bludgeoning 0 4', 'cold 0 4']);
  assert.deepEqual([resists(9, 'spirit'), resists(9, 'fury')], [['void 0 4'], []]);
  const s = autos(barbarian({ level: 9, instinct: ['superstition', { traditions: 'divine_primal' }] }));
  assert.equal(s['Raging Resistance (traditions)'], 'The two you chose: divine and primal.');
});

test('the giant instinct\'s larger weapon makes you clumsy 1; the superstition instinct\'s saves; the fury instinct\'s feat', () => {
  const r = barbarian({ instinct: 'giant', gear: [LONGBOW, DAGGER], boosts: ['str', 'con', 'wis', 'cha'] });
  assert.deepEqual(change(r, ['wielding a larger weapon'], 'ac', 'saves.reflex', 'skills.stealth', 'skills.athletics', 'saves.fortitude'), [-1, -1, -1, 0, 0]);
  const attack = (name, ...s) => { const n = r.graph.names().find((x) => x.startsWith('strikes.') && x.endsWith('.attack') && r.graph.explain(x).data.weapon === name); return r.n(n, ...s); };
  assert.deepEqual(['longbow', 'dagger'].map((w) => attack(w, 'wielding a larger weapon') - attack(w)), [-1, 0], 'the dagger attacks with Strength');
  assert.deepEqual(change(barbarian({ instinct: 'superstition' }), ['against magic, while raging'], 'saves.will', 'ac'), [2, 0]);
  const fury = barbarian({ instinct: ['fury', { 'barbarian-feat': FEATS.acute_vision }] });
  assert.deepEqual([wrong(fury), !!autos(fury)['Acute Vision']], [[], true]);
});

test('an instinct with no overlay keeps its text and says its numbers aren\'t on the sheet', () => {
  const r = barbarian({ level: 7, instinct: 'bloodrager' });
  assert.match(autos(r)['Blood Rage'], /persistent bleed damage/);
  assert.deepEqual(r.not_encoded.flatMap((x) => x.rules).filter((l) => /^Bloodrager: only its text/.test(l)).length, 1);
  assert.deepEqual(Object.keys(autos(r)).filter((n) => /\(Bloodrager Instinct\)/.test(n)), ['Specialization Ability (Bloodrager Instinct)']);
});

test('feats: their switches', () => {
  const r = barbarian({ level: 4, feats: ['adrenaline_rush', 'acute_scent', 'raging_athlete'] });
  assert.deepEqual(change(r, ['to lift heavy objects, Escape, and Force Open, while raging'], 'skills.athletics'), [1]);
  assert.deepEqual([r.n('speed.climb'), r.n('speed.climb', 'while raging'), r.n('speed.swim', 'while raging')], [0, r.n('speed', 'while raging'), r.n('speed', 'while raging')]);
  assert.deepEqual(change(barbarian({ feats: ['draconic_arrogance'] }), ['against emotion effects, while raging'], 'saves.will'), [2]);
});

test('Oversized Throw: 1d10, 2d10 with weapon specialization, 3d10 with greater', () => {
  const at = (level) => damage(barbarian({ level, feats: ['acute_vision', 'acute_scent', 'oversized_throw'] }))['oversized throw (ranged)'];
  assert.deepEqual([4, 7, 15].map(at), ['1d10+2 bludgeoning', '2d10+4 bludgeoning', '3d10+8 bludgeoning']);
  const said = barbarian({ level: 4, feats: ['acute_vision', 'acute_scent', 'oversized_throw'] });
  assert.match(JSON.stringify(said.doc()), /one or more hands free.*one size smaller than you.*takes the same amount of damage/);
  assert.match(JSON.stringify(barbarian({ level: 4, feats: ['acute_vision', 'acute_scent', 'raging_athlete'] }).doc()), /successful Long Jump by 10 feet/);
});

test('Raging Intimidation gives each feat once its prerequisite is met', () => {
  const names = (level, n) => {
    const skill = n > 0 ? [[`${CLASS}/skills`, 'intimidation'], ...[3, 7, 15].slice(0, n - 1).map((l) => [`${CLASS}/skill-increase-${l}`, 'intimidation'])] : [];
    const r = barbarian({ level, feats: ['raging_intimidation'], more: skill });
    assert.deepEqual(wrong(r), []);
    return r.doc().character.feats.map((f) => f.feat.name).filter((x) => /Glare|Scare/.test(x)).sort();
  };
  assert.deepEqual([names(1, 0), names(1, 1), names(15, 4)], [[], ['Intimidating Glare'], ['Intimidating Glare', 'Scare to Death']]);
});

test('prerequisites: a feat of an instinct', () => {
  const lacks = (instinct) => withPrerequisites(barbarian({ level: 4, instinct, feats: ['draconic_arrogance'] })).marks.filter((m) => m.code === 'prerequisite').length;
  assert.deepEqual([lacks('fury'), lacks(['dragon', { dragon: 'omen' }])], [1, 0]);
});

// Levels 6 to 10 (fc82.99), given at 1st level so each is read alone.
test('Animal Skin: expert unarmored, and +2 to AC raging (+3 with greater juggernaut) with Dexterity capped at +3, not in armor', () => {
  const at = (level, rest = {}) => barbarian({ level, give: ['animal_skin'], ...rest });
  assert.deepEqual([at(6).n('rank.armor.unarmored'), barbarian({ level: 6 }).n('rank.armor.unarmored')], [2, 1]);
  assert.deepEqual([6, 12, 13].map((level) => change(at(level), ['while raging'], 'ac')[0]), [2, 2, 3]);
  assert.deepEqual(change(at(6, { gear: [CHAIN] }), ['while raging'], 'ac'), [0]);
  const dex = at(6).graph.copy();
  dex.addModifier({ source: 'x', target: 'attributes.dex', value: 5 - dex.resolve('attributes.dex') });
  assert.equal(dex.view(on('while raging')).resolve('ac') - dex.resolve('ac'), 0, 'Dexterity +5 loses 2 to the cap');
});

test('Animal Skin with Scaly Hide: two item bonuses, so the higher counts', () => {
  const ac = (level, ...give) => barbarian({ level, give }).n('ac', 'while raging');
  for (const level of [6, 13]) assert.equal(ac(level, 'animal_skin', 'scaly_hide'), ac(level, 'animal_skin'), `level ${level}`);
});

test('Giant\'s Stature and Come and Get Me: clumsy 1 and off-guard, as switches', () => {
  const r = barbarian({ level: 10, give: ['giants_stature', 'come_and_get_me'] });
  assert.deepEqual(change(r, ["with Giant's Stature"], 'ac', 'saves.reflex', 'skills.stealth', 'skills.athletics'), [-1, -1, -1, 0]);
  assert.deepEqual(change(r, ['after Come and Get Me, until your rage ends'], 'ac'), [-2]);
  const lines = r.not_encoded.flatMap((x) => x.rules);
  assert.ok(['become Large', 'damage rolls against you'].every((t) => lines.some((l) => l.includes(t))));
});

test('Follow-up Assault: +1 to hit, and a bonus for each weapon die, doubled from the third attack; melee only', () => {
  const r = barbarian({ level: 8, give: ['follow-up_assault'], gear: [LONGSWORD, LONGBOW] });
  const gain = (weapon, part, s) => { const n = r.graph.names().find((x) => x.startsWith('strikes.') && x.endsWith(`.${part}`) && r.graph.explain(x).data?.weapon === weapon); return r.n(n, s) - r.n(n); };
  const S = 'with Follow-up Assault';
  assert.deepEqual(['longsword', 'longbow'].map((w) => [gain(w, 'attack', S), gain(w, 'damage.0.flat', `${S}, your second attack this turn`), gain(w, 'damage.0.flat', `${S}, your third or later attack this turn`)]), [[1, 1, 2], [0, 0, 0]]);
});

test('Invulnerable Rager: trained in heavy armor, expert at 13th and master at 19th, with medium', () => {
  const ranks = (level) => { const r = barbarian({ level, give: ['invulnerable_rager'] }); return ['heavy', 'medium'].map((a) => r.n(`rank.armor.${a}`)); };
  assert.deepEqual([8, 12, 13, 18, 19].map(ranks), [[1, 1], [1, 1], [2, 2], [2, 2], [3, 3]]);
});

test('Furious Bully, Nocturnal Senses, and the feats with only a line', () => {
  const r = barbarian({ level: 10, give: ['furious_bully', 'nocturnal_senses', 'animalistic_brutality', 'renewed_vigor', 'cleave'] });
  assert.deepEqual(change(r, ['for attack actions, while raging'], 'skills.athletics'), [2]);
  assert.match(autos(r)['Nocturnal Senses'], /darkvision/);
  const lines = r.not_encoded.flatMap((x) => x.rules);
  assert.deepEqual(['Animalistic Brutality', 'Renewed Vigor', 'Cleave'].map((n) => lines.filter((l) => l.startsWith(n)).length), [1, 1, 0]);
});
