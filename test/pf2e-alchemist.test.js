// The Alchemist: its features, research fields, formula book, daily items and versatile vials and its feats of levels 1 to 4 (Player Core 2 pp. 56-65, fc82.98.5), on the
// real root from copies of the published records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { characterDocument, play } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { validate } from './helpers/json-schema.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
const ALCHEMIST = read('classes/player_core_2/alchemist');
const FIELDS = Object.fromEntries(['bomber', 'chirurgeon', 'mutagenist', 'toxicologist'].map((n) => [n, read(`subclasses/player_core_2/${n}`)]));
const [FIRE, ELIXIR, MUTAGEN, ACID, ARSENIC, COATING, MILK] = ['gm_core/alchemists_fire', 'player_core_2/elixir_of_life', 'player_core_2/cognitive_mutagen', 'player_core_2/acid_flask', 'gm_core/arsenic', 'treasure_vault_remastered/colorful_coating', 'pathfinder_200_seven_dooms_for_sandpoint/midnight_milk'].map((p) => read(`equipment/${p}`));
const FEATS = Object.fromEntries('alchemical_familiar efficient_alchemy far_lobber healing_bomb smoke_bomb soothing_vials'.split(' ').map((n) => [n, read(`feats/player_core_2/${n}`)]));
const [IMPROVISE, BATTLE] = ['untrained_improvisation', 'battle_medicine'].map((n) => read(`feats/player_core/${n}`));
const BURN = read('feats/player_core/burn_it'); // a goblin's, picked here in an alchemist slot, which only marks it
const published = new Map([ALCHEMIST, IMPROVISE, BATTLE, BURN, ...Object.values(FEATS), read('weapons/player_core/fist'), read('feats/player_core/alchemical_crafting'), ...Object.values(FIELDS), FIRE, ELIXIR, MUTAGEN, ACID, ARSENIC, COATING, MILK].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p, variant) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page, ...(variant ? { variant } : {}) });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref), { variant: ref.variant }) : ownRecord(ref));
const id = (n) => `01JG4ZH000000000000000${String(n).padStart(4, '0')}`;
const at = (feature) => `${id(2)}/${feature}`;
const [BOOK, LATER, DAY] = ['formulas', 'later-formulas', 'prepared'].map((c) => at(`alchemy/${c}`));

// more: [slot, record or pick], from the fourth step on. book and day: items, or [item, grade].
function alchemist({ level = 1, field = 'bomber', book = [], day = [], more = [], steps = [] } = {}) {
  const items = (slot, xs) => xs.map((x) => [slot, refOf(...[x].flat())]);
  const picks = [['root/level', { number: level }], ['root/class', refOf(ALCHEMIST)], ...(field ? [[at('research-field/field'), refOf(FIELDS[field])]] : []), ...more, ...items(BOOK, book), ...items(DAY, day)];
  const r = withPrerequisites(build(ROOT, [...picks.map(([slot, pick], i) => ({ kind: 'choice', id: id(i + 1), v: 1, params: { slot, pick } })), ...steps], recordFor, { registry: REGISTRY, lists: LISTS }));
  return Object.assign(r, { n: (x, ...on) => r.graph.view(on.map((situation) => ({ situation }))).resolve(x), doc: () => characterDocument(r, { name: 'X' }) });
}
const wrong = (r) => r.marks.filter((m) => !['empty', 'unfilled', 'missing'].includes(m.code)).map((m) => `${m.code}: ${m.reason ?? ''}`);
const alchemy = (r) => r.doc().json.character?.alchemy ?? r.doc().character?.alchemy;
const strikes = (r) => r.doc().json.stat_block.offense.offensive_actions.filter((a) => a.attack && a.attack.weapon !== 'fist').map((a) => `${a.attack.weapon} ${a.attack.bonus.bonuses[0]} ${a.attack.damage.map((d) => `${d.formula} ${d.damage_type}`).join(', ')}`);

test('the class: every named feature at its printed level, and its ranks', () => {
  const own = overlayFor({ entry_id: ALCHEMIST['entry-id'] });
  const SHARED = ['ancestry and background', 'attribute boosts', 'initial proficiencies', 'skill feats', 'alchemist feats', 'general feats', 'skill increases', 'ancestry feats'];
  assert.deepEqual(own.grants.map((g) => `${ownRecord(g.ref).name} ${g.level}`.toLowerCase()).sort(), ALCHEMIST.class.features.filter((f) => !SHARED.includes(f.name.toLowerCase())).map((f) => `${f.name} ${f.level}`.toLowerCase()).sort());
  const ranks = (level) => { const r = alchemist({ level }); return ['saves.fortitude', 'saves.reflex', 'saves.will', 'perception', 'weapons.simple', 'weapon_groups.bomb', 'weapons.unarmed', 'weapons.martial', 'armor.light', 'armor.medium', 'armor.unarmored', 'class_dc'].map((n) => r.n(`rank.${n}`)).join(''); };
  assert.deepEqual([1, 7, 9, 11, 13, 15, 17, 19].map(ranks), ['221111101111', '222122201111', '222222201112', '322222202222'.replace('02222', '01112'), '322222202222', '332233302222', '332233302223', '332233303333']);
  const r = alchemist({ level: 20 });
  assert.deepEqual([wrong(r), r.not_encoded.flatMap((x) => x.rules)], [[], []]);
});

test('an empty book still has a working sheet: the day\'s items, the vials and the vial\'s Strike at its type', () => {
  const r = alchemist();
  assert.deepEqual([wrong(r), alchemy(r)], [[], { formulas: [], items_per_day: 5, vials: { max: 3, regained: 2 } }]);
  assert.deepEqual([1, 4, 12, 18].map((level) => strikes(alchemist({ level, field: 'mutagenist' }))), [['versatile vial 3 1d6 acid, 1 acid'], ['versatile vial 7 2d6 acid, 2 acid'], ['versatile vial 18 3d6 acid, 3 acid'], ['versatile vial 27 4d6+3 acid, 4 acid']]);
  assert.deepEqual([alchemy(alchemist({ level: 9 })).vials.regained, alchemy(alchemist({ level: 4 })).save_dc, alchemy(alchemist({ level: 5 })).save_dc], [3, undefined, 18]);
});

test("a day's item has its own save, its grade's where grades print it, with your class DC beside it", () => {
  const day = (level, ...items) => { const r = alchemist({ level, book: [ARSENIC, MILK, ELIXIR], day: items }); assert.deepEqual(validate(schema.$defs.pf2e_character_section, r.doc().json.character, schema), []); return alchemy(r); };
  const five = day(5, ARSENIC, ELIXIR);
  assert.deepEqual([five.prepared.map((p) => [p.name, p.save]).sort(), five.save_dc], [[['Arsenic', { dc: 18, type: 'Fort' }], ['Elixir of Life (Lesser)', undefined]], 18]);
  assert.deepEqual(MILK.stat_block.variants.map((v) => day(20, [MILK, v.name]).prepared[0].save), [19, 29, 43].map((dc) => ({ dc, type: 'Fort' })));
  const homemade = { ...ARSENIC, name: 'Odd', 'entry-id': '00000000-0000-4000-8000-000000000002', stat_block: { ...ARSENIC.stat_block, affliction: { saving_throw: { dc: 'high', save_type: 'Fort' } } } };
  published.set(homemade['entry-id'], homemade);
  const save = () => alchemy(alchemist({ book: [homemade], day: [homemade] })).prepared[0].save;
  assert.equal(save(), undefined);
  // Print marks three saves secret (False Hope): the GM rolls them.
  const affliction = { saving_throw: { dc: 37, save_type: 'Fort', modifiers: [{ name: 'secret' }] } };
  for (const variants of [[], {}, 'two', [null, 3]]) {
    homemade.stat_block = { ...ARSENIC.stat_block, affliction, variants };
    assert.deepEqual(save(), { dc: 37, type: 'Fort', secret: true }, JSON.stringify(variants));
  }
});

test('the formula book: a formula is only the entry, one covers every grade, and the slots open by level', () => {
  const r = alchemist({ book: [ARSENIC, FIRE] });
  assert.deepEqual([wrong(r), alchemy(r).formulas.map((f) => [f.name, f.level])], [[], [["Alchemist's Fire", 1], ['Arsenic', 1]]]);
  assert.deepEqual(strikes(r).filter((s) => !s.startsWith('versatile')), [], 'knowing the bomb is not having it');
  assert.deepEqual(r.not_encoded.flatMap((x) => x.rules), []);
  assert.deepEqual(wrong(alchemist({ book: [FIRE, FIRE] })).map((m) => m.split(':')[0]), ['repeated']);
  const mild = { ...FIRE, name: 'Mild', 'entry-id': '00000000-0000-4000-8000-000000000001', stat_block: { ...FIRE.stat_block, level: 0, variants: [] } };
  published.set(mild['entry-id'], mild);
  assert.match(wrong(alchemist({ book: [mild] })).join(), /^off_list: level 0 is outside/);
  assert.deepEqual([2, 5, 20].map((level) => alchemist({ level }).n(`feat.${at('alchemy')}.formulas`)), [2, 8, 38]);
  assert.deepEqual(wrong(alchemist({ more: [[at('research-field/field/x'), refOf(FIRE)]] })), []);
  assert.deepEqual(wrong(alchemist({ more: [[`${id(3)}/formulas`, refOf(ARSENIC)]] })), ['off_list: lacks traits bomb'], "a Bomber's own two are bombs");
  assert.deepEqual(wrong(alchemist({ level: 3, more: [[LATER, refOf(COATING, 'Colorful Coating (Blue)')]], day: [[COATING, 'Colorful Coating (Blue)'], [COATING, 'Colorful Coating (Red)']] })), ['off_list: not in your formula book'], 'each color has its own formula');
});

test("the day's items: from the book, at the grade named or the highest you can make, two lesser and one moderate at once", () => {
  const [LESSER, MODERATE] = ["Alchemist's Fire (Lesser)", "Alchemist's Fire (Moderate)"];
  const r = alchemist({ level: 3, book: [FIRE, ELIXIR], day: [[FIRE, LESSER], [FIRE, LESSER], [FIRE, MODERATE], ELIXIR] });
  assert.deepEqual(wrong(r), []);
  assert.deepEqual(alchemy(r).prepared.map((p) => [p.name, p.level, p.count]), [[LESSER, 1, 2], ['Elixir of Life (Minor)', 1, 1], [MODERATE, 3, 1]]);
  assert.deepEqual(strikes(r).filter((s) => s.startsWith('alch')), ["alchemist's fire (lesser) 5 1d8 fire, 1 fire, 1 fire", "alchemist's fire (moderate) 6 2d8 fire, 2 fire, 2 fire"]);
  assert.deepEqual([1, 3, 11].map((level) => alchemy(alchemist({ level, book: [FIRE], day: [FIRE] })).prepared[0].name), [LESSER, MODERATE, "Alchemist's Fire (Greater)"]);
  assert.deepEqual(alchemy(alchemist({ level: 3, book: [FIRE], day: [FIRE] })).prepared[0].ref, refOf(FIRE, MODERATE), 'the grade it took');
  const bought = [1, 2].map((i) => ({ kind: 'equip', id: id(94 + i), v: 1, params: { item: refOf(FIRE, [LESSER, MODERATE][i - 1]) } }));
  const infused = (x) => x.doc().json.stat_block.offense.offensive_actions.filter((a) => a.attack?.traits.some((t) => t.name === 'Infused')).map((a) => a.attack.weapon);
  assert.deepEqual(infused(r).filter((s) => s.startsWith('alch')).sort(), ["alchemist's fire (lesser)", "alchemist's fire (moderate)"]);
  const shelf = alchemist({ level: 3, field: 'mutagenist', book: [FIRE], day: [[FIRE, LESSER]], steps: bought.slice(0, 1) });
  assert.deepEqual([wrong(shelf), strikes(shelf).filter((s) => s.startsWith('alch')).length, infused(shelf).filter((s) => s.startsWith('alch')).length], [[], 2, 1], 'a bought bomb is not infused');
  assert.deepEqual(wrong(alchemist({ day: [FIRE] })), ['off_list: not in your formula book']);
  assert.match(wrong(alchemist({ book: [FIRE], day: [[FIRE, MODERATE]] })).join(), /^off_list: level 3 is outside/);
  assert.deepEqual(wrong(alchemist({ book: [FIRE], day: Array(6).fill(FIRE) })), ['over_count: ']);
  for (const x of [r, alchemist(), alchemist({ level: 5, field: 'mutagenist', book: [MUTAGEN], day: [MUTAGEN] })]) assert.deepEqual(validate(schema.$defs.pf2e_character_section, x.doc().json.character, schema), []);
});

test('the research fields', () => {
  const SPLASH = 'splash damage equal to your Intelligence modifier';
  const bomber = alchemist({ level: 5, book: [FIRE], day: [FIRE] });
  const fire = `strikes.${id(5)}.ranged.damage`;
  assert.deepEqual([bomber.n(`${fire}.2.flat`), bomber.n(`${fire}.2.flat`, SPLASH), bomber.n(`${fire}.1.flat`, SPLASH)], [2, 1, 2], 'instead of the normal amount, minimum 1, and only the splash');
  assert.equal(alchemist({ level: 4, book: [FIRE], day: [FIRE] }).n(`${fire}.2.flat`, SPLASH), 2, 'from 5th level');
  const dull = alchemist({ level: 5, book: [FIRE], day: [FIRE], steps: [{ kind: 'give', id: id(90), v: 1, params: { record: { json: { name: 'Dull', type: 'feat', effects: [{ target: 'attributes.int', value: -1, bonus_type: 'untyped' }] } } } }] });
  assert.deepEqual([dull.n('attributes.int'), dull.n(`${fire}.2.flat`, SPLASH)], [0, 1], 'minimum 1');
  const skill = (r, name) => r.doc().json.stat_block.statistics.skills.find((s) => s.name === name).value;
  const surgeon = alchemist({ field: 'chirurgeon' });
  assert.deepEqual([skill(surgeon, 'Medicine'), skill(alchemist(), 'Medicine')], [4, 0], 'Crafting in place of Medicine');
  // "any bonus that would affect either your Crafting modifier or Medicine modifier" (Paizo's clarification, fc82.113).
  const given = (...effects) => ({ kind: 'give', id: id(80), v: 1, params: { record: { json: { name: 'Given', type: 'feat', effects } } } });
  const medicine = (effects, rest = {}, ...on) => alchemist({ field: 'chirurgeon', steps: [given(...effects)], ...rest }).n('skills.medicine', ...on);
  const item = (target, value, more = {}) => ({ target, value, bonus_type: 'item', ...more });
  assert.deepEqual([medicine([item('skills.medicine', 1)]), medicine([item('skills.crafting', 1)]), medicine([item('skills.medicine', 1), item('skills.crafting', 2)])], [5, 5, 6], 'two item bonuses: the higher');
  assert.deepEqual([medicine([{ target: 'skills.crafting', value: -1, bonus_type: 'status' }]), medicine([{ target: 'skills.*', value: -1, bonus_type: 'untyped' }])], [3, 3], "a penalty to either counts, one to both once");
  assert.deepEqual([medicine([item('skills.medicine', 1, { situation: 'to treat wounds' })], {}, 'to treat wounds'), medicine([item('skills.crafting', 1, { situation: 'to repair' })], {}, 'to repair')], [5, 4]);
  // Better at Medicine itself: a check with your own modifier isn't one "that uses your Crafting modifier", so Crafting's bonuses aren't on it.
  assert.deepEqual([medicine([{ target: 'attributes.wis', value: 6 }]), medicine([{ target: 'attributes.wis', value: 6 }, item('skills.crafting', 1)])], [6, 6]);
  // Untrained Improvisation on Medicine goes with Medicine's own rank, so level counts once: 7 + 2 and Intelligence.
  const improviser = (...fields) => alchemist({ level: 7, field: 'chirurgeon', steps: [{ kind: 'give', id: id(81), v: 1, params: { record: refOf(IMPROVISE) } }, ...fields] });
  assert.deepEqual([improviser().n('skills.medicine'), improviser({ kind: 'cross', id: id(91), v: 1, params: { on: { app: id(3) } } }).n('skills.medicine')], [improviser().n('skills.crafting'), 7]);
  const scared = play(alchemist({ field: 'chirurgeon' }), { conditions: [{ name: 'frightened', value: 2 }] }).drawn.stat_block.statistics.skills.find((s) => s.name === 'Medicine').value;
  assert.equal(scared, 2, 'frightened 2, once');
  const healer = (field) => wrong(alchemist({ level: 2, field, more: [[at('skill-feat-2'), refOf(BATTLE)]] }));
  assert.deepEqual([healer('chirurgeon'), healer('bomber').length], [[], 1], "a prerequisite of trained in Medicine reads Crafting's rank");
  assert.equal(alchemist({ field: 'chirurgeon', steps: [{ kind: 'cross', id: id(91), v: 1, params: { on: { app: id(3) } } }] }).n('skills.medicine'), 0, 'the field crossed out');
  const healing = alchemist({ level: 4, field: 'chirurgeon', more: [[at('alchemist-feat-4'), refOf(FEATS.healing_bomb)]] }).doc().json.stat_block.defense.automatic_abilities.find((a) => a.name === 'Healing Bomb').text;
  assert.match(healing, /within 20 feet as an Interact action/);
  assert.equal(alchemy(alchemist({ level: 6, field: 'mutagenist', book: [MUTAGEN] })).mutagen_temp_hp, 4);
  const toxic = alchemist({ level: 5, field: 'toxicologist' });
  assert.deepEqual([strikes(toxic), toxic.n('resistances.poison')], [['versatile vial 8 2d6 poison, 2 poison'], 2]);
  assert.deepEqual(strikes(alchemist({ level: 5, field: 'toxicologist', steps: [{ kind: 'cross', id: id(91), v: 1, params: { on: { app: id(3) } } }] })), ['versatile vial 8 2d6 acid, 2 acid'], 'the field crossed out');
  for (const field of Object.keys(FIELDS)) {
    const r = alchemist({ level: 13, field });
    assert.deepEqual([wrong(r), r.not_encoded.flatMap((x) => x.rules)], [[], []], field);
    assert.equal(r.doc().json.stat_block.defense.automatic_abilities.filter((a) => a.name.endsWith(`(${FIELDS[field].name})`)).length, 5, field);
  }
});

test("a Bomber's vial deals cold, electricity or fire instead: a Strike for each, and Burn It! on the fire one by its level", () => {
  assert.deepEqual(strikes(alchemist({ level: 4 })), ['acid', 'cold', 'electricity', 'fire'].map((t) => `versatile vial${t === 'acid' ? '' : ` (${t})`} 7 2d6 ${t}, 2 ${t}`));
  assert.deepEqual(strikes(alchemist({ level: 4, steps: [{ kind: 'cross', id: id(91), v: 1, params: { on: { app: id(3) } } }] })), ['versatile vial 7 2d6 acid, 2 acid'], 'the field crossed out');
  assert.deepEqual([1, 4, 12, 18].map((level) => strikes(alchemist({ level, more: [[at('alchemist-feat-1'), refOf(BURN)]] })).map((s) => /\dd6(\+\d+)?/.exec(s)[1] ?? '')), [['', '', '', '+1'], ['', '', '', '+1'], ['', '', '', '+3'], ['+3', '+3', '+3', '+7']]);
});

test('the day\'s items show with no book and no vials', () => {
  const r = withPrerequisites(build(ROOT, [{ kind: 'choice', id: id(1), v: 1, params: { slot: 'root/level', pick: { number: 1 } } },
    { kind: 'give', id: id(2), v: 1, params: { record: { json: { name: 'Herbs', type: 'feat', effects: [{ target: 'alchemy.items', value: 4 }] } } } }], recordFor, { registry: REGISTRY, lists: LISTS }));
  assert.deepEqual(characterDocument(r, { name: 'X' }).json.character.alchemy, { formulas: [], items_per_day: 4 });
});

test('the feats', () => {
  const take = (feat, rest = {}, slot = 'alchemist-feat-1') => alchemist({ ...rest, more: [[at(slot), refOf(FEATS[feat])], ...(rest.more ?? [])] });
  const abilities = (r) => r.doc().json.stat_block.defense.automatic_abilities.map((a) => a.name);
  // Efficient Alchemy: "6 + your Intelligence modifier".
  const efficient = take('efficient_alchemy', { level: 4 }, 'alchemist-feat-4');
  assert.deepEqual([wrong(efficient), alchemy(efficient).items_per_day, efficient.n('attributes.int')], [[], 7, 1]);
  // Far Lobber: 30 feet for any bomb, a vial too, and only a bomb.
  const range = (r) => r.doc().json.stat_block.offense.offensive_actions.filter((a) => a.attack).map((a) => a.attack.traits.find((t) => t.name === 'Range')?.value);
  const far = { level: 1, field: 'mutagenist', book: [FIRE], day: [FIRE] };
  assert.deepEqual([range(alchemist(far)).sort(), range(take('far_lobber', far)).sort()], [[20, 20], [30, 30]].map((xs) => [...xs.map((x) => `increment ${x} feet`), undefined]));
  // Alchemical Familiar: a construct without tough, which takes none of the day's abilities, and Intelligence for three modifiers.
  const r = take('alchemical_familiar', { level: 1, steps: [{ kind: 'give', id: id(93), v: 1, params: { record: { json: { name: 'Bright', type: 'feat', effects: [{ target: 'attributes.int', value: 4, bonus_type: 'untyped' }] } } } }] });
  const { familiar } = r.doc().json.character;
  assert.deepEqual([wrong(r).filter((m) => m !== 'homemade: '), familiar.abilities_per_day, familiar.traits.map((t) => t.name), familiar.abilities.find((a) => a.name === 'Construct')?.kind], [[], 2, ['Construct', 'Minion'], 'fixed']);
  assert.deepEqual([familiar.senses.perception.value, ...familiar.skills.map((s) => s.value)], [6, 6, 6]);
  assert.equal(take('alchemical_familiar').doc().json.character.familiar.senses.perception.value, 4, 'never less than 3 + your level');
  // The rule additives share comes once.
  const two = take('smoke_bomb', { level: 4, more: [[at('alchemist-feat-4'), refOf(FEATS.healing_bomb)]] }, 'alchemist-feat-2');
  assert.deepEqual([wrong(two), ['Additive', 'Smoke Bomb', 'Healing Bomb'].map((n) => abilities(two).filter((x) => x === n).length)], [[], [1, 1, 1]]);
  assert.deepEqual(['chirurgeon', 'bomber'].map((field) => wrong(take('soothing_vials', { field })).length), [0, 1], 'needs the chirurgeon research field');
});

test("a crossed-out prepared bomb's Strike stays, crossed, unless another copy is live (fc82.110)", () => {
  const [A, B, BOUGHT] = [5, 6, 93].map(id); // the day's two picks, and a bought one
  const cross = (apps, more = []) => alchemist({ book: [FIRE], day: [FIRE, FIRE], steps: [...more, ...apps.map((app, i) => ({ kind: 'cross', id: id(91 + i), v: 1, params: { on: { app } } }))] });
  // Each bomb's Strike: its application, and the step that crosses it out, in paths and, the same, in the file.
  const fire = (r) => {
    const { json, paths } = r.doc();
    assert.deepEqual(validate(schema.$defs.pf2e_character_section, json.character, schema), []);
    return json.stat_block.offense.offensive_actions.flatMap((a, i) => {
      const at = `/stat_block/offense/offensive_actions/${i}`;
      assert.equal((json.character.crossed ?? []).find((c) => c.strikes?.includes(at))?.step, paths[at].crossed, at);
      return a.attack?.weapon.startsWith('alch') ? [[paths[at].app, paths[at].crossed]] : [];
    });
  };
  assert.deepEqual([fire(cross([])), fire(cross([A])), fire(cross([A, B]))], [[[A, undefined]], [[B, undefined]], [[A, id(91)]]]);
  assert.deepEqual([[], [A], [A, B]].map((apps) => alchemy(cross(apps)).prepared?.[0].count), [2, 1, undefined]);
  assert.deepEqual(cross([A, B]).doc().json.character.crossed.map((c) => c.strikes?.length), [1, undefined], 'only the step that paths names');
  const equip = { kind: 'equip', id: BOUGHT, v: 1, params: { item: refOf(FIRE, "Alchemist's Fire (Lesser)") } };
  assert.deepEqual(fire(cross([A, B], [equip])), [[A, id(91)], [BOUGHT, undefined]], 'a bought one of the same name is live');
});

// Levels 6 to 10 (Player Core 2 pp. 65-67, fc82.99).
const UPPER = Object.fromEntries('combine_elixirs debilitating_bomb directional_bombs fortified_elixirs sticky_poison alter_admixture improved_invigorating_elixir mutant_physique pinpoint_poisoner sticky_bomb advanced_efficient_alchemy expanded_splash greater_debilitating_bomb unstable_concoction'.split(' ').map((n) => [n, read(`feats/player_core_2/${n}`)]));
const MUTAGENS = Object.fromEntries(['bestial', 'juggernaut', 'quicksilver'].map((n) => [n, read(`equipment/player_core_2/${n}_mutagen`)]));
for (const p of [...Object.values(UPPER), ...Object.values(MUTAGENS)]) published.set(p['entry-id'], p);
const upper = (n, { level = 10, more = [], ...rest } = {}) => alchemist({ level, ...rest, more: [[at(`alchemist-feat-${UPPER[n].feat.level}`), refOf(UPPER[n])], ...more] });

test('levels 6 to 10: each is read and in its slot, and its text is print\'s', () => {
  const plain = (x) => x.replace(/[*\u2019]/g, (c) => (c === '*' ? '' : "'")).replace(/\s+/g, ' ');
  const silent = [];
  for (const [k, f] of Object.entries(UPPER)) {
    const r = upper(k);
    assert.deepEqual([wrong(r).filter((m) => !m.startsWith('prerequisite')), r.not_encoded.flatMap((x) => x.rules)], [[], []], k);
    const said = r.doc().json.stat_block.defense.automatic_abilities.find((a) => a.name === f.name)?.text;
    if (!said) silent.push(k);
    for (const s of said ? plain(said).split(/(?<=\.) /) : []) assert.ok(plain(`${f.feat.text} ${f.feat.special}`).includes(s), `${k}: ${s}`);
  }
  assert.deepEqual(silent, ['alter_admixture', 'improved_invigorating_elixir', 'mutant_physique', 'advanced_efficient_alchemy', 'expanded_splash']);
});

test('Improved Invigorating Elixir: the conditions of the type picked, print\'s, and the other the second time', () => {
  const two = (second) => upper('improved_invigorating_elixir', { more: [[`${id(4)}/invigoration`, { value: 'physical' }], [at('alchemist-feat-10'), refOf(UPPER.improved_invigorating_elixir)], [`${id(6)}/invigoration`, { value: second }]] });
  const r = two('mental');
  const said = r.doc().json.stat_block.defense.automatic_abilities.filter((a) => a.name.endsWith(' Invigoration')).map((a) => `**${a.name}** ${a.text.split(': ')[1].replace(/\.$/, '')}`);
  assert.equal(said.length, 2);
  for (const s of said) assert.ok(UPPER.improved_invigorating_elixir.feat.text.includes(s), s);
  assert.ok(wrong(two('physical')).some((m) => m.startsWith('not_distinct')));
});

test('Advanced Efficient Alchemy: 8 and Intelligence, 10 from 16th; Expanded Splash: Intelligence more on a bomb\'s splash, twice it for a Bomber', () => {
  const items = (level) => { const r = upper('advanced_efficient_alchemy', { level, more: [[at('alchemist-feat-4'), refOf(FEATS.efficient_alchemy)]] }); return alchemy(r).items_per_day - r.n('attributes.int'); };
  assert.deepEqual([10, 15, 16].map(items), [8, 8, 10]);
  const wide = 'with Expanded Splash, to all creatures within 10 feet of the target';
  const own = 'splash damage equal to your Intelligence modifier';
  const bright = (value) => [{ kind: 'give', id: id(90), v: 1, params: { record: { json: { name: 'Bright', type: 'feat', effects: [{ target: 'attributes.int', value, bonus_type: 'untyped' }] } } } }];
  for (const [field, both] of [['bomber', 8], ['mutagenist', undefined]]) {
    const r = upper('expanded_splash', { field, book: [FIRE], day: [FIRE], steps: bright(3) });
    const fire = r.graph.names().find((n) => n.startsWith(`strikes.${id(6)}.`) && n.endsWith('.damage.2.flat'));
    assert.equal(r.n('attributes.int'), 4);
    assert.deepEqual([r.n(fire, wide) - r.n(fire), r.n(fire.replace('.2.', '.0.'), wide) - r.n(fire.replace('.2.', '.0.')), r.n(fire.replace('.2.', '.1.'), wide) - r.n(fire.replace('.2.', '.1.'))], [4, 0, 0], field);
    if (both) assert.equal(r.n(fire, own, wide), both, 'double your Intelligence modifier');
  }
  const dull = upper('expanded_splash', { book: [FIRE], day: [FIRE], steps: bright(-3) });
  const fire = dull.graph.names().find((n) => n.startsWith(`strikes.${id(6)}.`) && n.endsWith('.damage.2.flat'));
  assert.equal(dull.n(fire, wide) - dull.n(fire), 0, 'a negative modifier is no bonus');
});

test('Mutant Physique: more from three mutagens, only while you\'re affected by one', () => {
  const GRADES = ['Lesser', 'Moderate', 'Greater', 'Major'];
  const drinks = (r, name, grade = 'Lesser', more = {}) => play(r, { recordFor, active: [{ id: name, ref: refOf(MUTAGENS[name]), variant: `${MUTAGENS[name].name} (${grade})`, ...more }] });
  const [has, lacks] = [upper('mutant_physique', { level: 9 }), alchemist({ level: 9 })];
  const skill = (s, name) => s.drawn.stat_block.statistics.skills.find((x) => x.name === name).value;
  const attacks = (s) => s.drawn.stat_block.offense.offensive_actions.filter((a) => ['claw', 'jaws'].includes(a.attack?.weapon)).map(({ attack: a }) => [a.weapon, a.damage[0].formula.split('+')[0], a.traits.filter((t) => t.name === 'Deadly').map((t) => t.value).join()]);
  const rest = skill(play(has, {}), 'Intimidation');
  assert.deepEqual(GRADES.map((g) => skill(drinks(has, 'bestial', g), 'Intimidation') - rest), [1, 2, 3, 4]);
  assert.equal(skill(drinks(lacks, 'bestial'), 'Intimidation'), rest);
  assert.deepEqual(GRADES.map((g) => attacks(drinks(has, 'bestial', g))), [['1d6', '1d8'], ['2d8', '2d10'], ['3d10', '3d12'], ['4d10', '4d12']].map(([c, j]) => [['claw', c, 'd10'], ['jaws', j, 'd10']]));
  assert.deepEqual(attacks(drinks(lacks, 'bestial')), [['claw', '1d4', ''], ['jaws', '1d6', '']]);
  const resists = (s) => s.drawn.stat_block.defense.hitpoints[0].resistances?.map((x) => [x.name, x.value]);
  assert.deepEqual([resists(drinks(has, 'juggernaut')), resists(drinks(lacks, 'juggernaut')), resists(play(has, {}))], [[['physical', 4]], undefined, undefined]);
  const text = (r) => drinks(r, 'quicksilver').switches.active[0].text.filter((x) => UPPER.mutant_physique.feat.text.includes(x)).length;
  assert.deepEqual([text(has), text(lacks)], [1, 0]);
  const lost = drinks(has, 'bestial', 'Lesser', { benefit: false });
  assert.deepEqual([skill(lost, 'Intimidation') - rest, attacks(lost)], [0, []], 'a benefit lost takes this with it');
});
