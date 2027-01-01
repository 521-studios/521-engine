// Template rules that only pfsrd2-data-api's Go tests asserted (qn7m4), with their inputs and expected values. Each test
// names the Go test it stands in for, in service/internal/template unless it says jsengine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyTemplate, applyTemplateResult } from '../pf2e/templates.js';

const change = (effects, more = {}) => ({ change_category: 'test', effects: [effects].flat(), ...more });
const rules = (changes, more = {}) => ({ monster_template: { changes: [changes].flat(), ...more } });
const run = (sb, effects, more, top) => applyTemplate({ stat_block: sb }, rules(change(effects, more), top)).stat_block;
const names = (l) => (l ?? []).map((x) => x.name);
const bad = (re) => (e) => e.code === 'bad_selection' && re.test(e.message);

// ---- add_items ----
const base = () => ({ creature_type: { level: 3 }, senses: {}, defense: { hitpoints: [{ hp: 30 }] }, offense: { offensive_actions: [] } });
const ability = (name, ability_category) => ({ ability_category, ability_type: 'ability', name, type: 'stat_block_section' });
const POOL = '$.changes[*].abilities';
const named = (n) => `${POOL}[?(@.name=='${n}')]`;
const addItems = (target, source = POOL) => ({ operation: 'add_items', source, target });

test('add_items: a change and the template itself share one pool, and only what is asked for is added', () => {
  // TestAddItems_TopLevelAbilitiesPool: NPC Core keeps its abilities on the template.
  assert.deepEqual(names(run(base(), addItems('$.senses.special_senses'), {}, { abilities: [ability('Low-Light Vision', 'special_sense')] }).senses.special_senses), ['Low-Light Vision']);
  // TestAddItems_PoolUnionBothLevels
  const both = (...wanted) => run(base(), wanted.map((n) => addItems('$.defense.automatic_abilities', named(n))), { abilities: [ability('Change Ability', 'automatic')] }, { abilities: [ability('Top Ability', 'automatic')] });
  assert.deepEqual(names(both('Top Ability', 'Change Ability').defense.automatic_abilities), ['Top Ability', 'Change Ability']);
  assert.deepEqual(names(both('Change Ability').defense.automatic_abilities), ['Change Ability'], 'the template\'s own is not added unasked');
  assert.equal(both('Top Ability').interaction_abilities, undefined);
});

test('add_items: where a sense goes', () => {
  const pool = (...abilities) => ({ abilities });
  // TestAddItems_FilterOverridesSenseRouting: picked by name, it goes where the effect says.
  const picked = run(base(), addItems('$.defense.automatic_abilities', named('Darkvision')), pool(ability('Darkvision', 'special_sense')));
  assert.deepEqual([names(picked.defense.automatic_abilities), picked.senses.special_senses], [['Darkvision'], undefined]);
  // TestAddItems_NonSenseNotAddedToSenseTarget
  const whole = run(base(), addItems('$.senses.special_senses'), pool(ability('Darkvision', 'special_sense'), ability('Frightful Moan', 'offensive')));
  assert.deepEqual([names(whole.senses.special_senses), whole.offense.offensive_actions], [['Darkvision'], []]);
  // TestAddItems_CaseFoldDedupOnDivertedSense
  const had = { ...base(), senses: { special_senses: [{ name: 'darkvision', subtype: 'ability', type: 'stat_block_section' }] } };
  assert.deepEqual(names(run(had, addItems('$.defense.automatic_abilities'), {}, pool(ability('Darkvision', 'special_sense'))).senses.special_senses), ['darkvision']);
});

test('add_items: a filter it cannot read fails, an error names the ability, and a target that is no list becomes one', () => {
  // TestAddItems_UnparseableFilterErrors
  assert.throws(() => run(base(), addItems('$.senses.special_senses', `${POOL}[?(@.name=="Darkvision")]`), { abilities: [ability('Darkvision', 'special_sense')] }));
  // TestAddItems_ItemCarryingErrorNamesAbility
  assert.throws(() => run(base(), { operation: 'add_items', item: ability('Slow', 'automatic'), target: '$.stat_block.interaction_abilities' }), /ability Slow/);
  // TestAppendItemsAt_NonArrayTargetCoerced
  const item = { operation: 'add_items', item: ability('Ferocity', 'automatic') };
  assert.deepEqual(names(run({ defense: { automatic_abilities: 'oops' } }, { ...item, target: '$.defense.automatic_abilities' }).defense.automatic_abilities), ['Ferocity']);
  assert.throws(() => run({ defense: {} }, { ...item, target: '' }));
});

test('add_items: an offensive action is wrapped once', () => {
  // TestAddItems_UnfilteredOffensiveRouteWraps
  const [burst] = run(base(), addItems('$.offense.offensive_actions'), { abilities: [ability('Sand Burst', 'offensive')] }).offense.offensive_actions;
  assert.deepEqual([burst.offensive_action_type, burst.ability.name], ['ability', 'Sand Burst']);
  // TestAddItems_AlreadyWrappedOffensiveEntryUntouched, TestWrapOffensiveAbility_PassthroughKeys
  for (const key of ['ability', 'attack', 'spells', 'mythic_ability']) {
    const item = { name: 'X', type: 'stat_block_section', [key]: { name: 'X' } };
    assert.deepEqual(run(base(), addItems('$.offense.offensive_actions', named('X')), { abilities: [item] }).offense.offensive_actions, [item], key);
  }
});

test('add_items: an ability that is a plain string is added as one', () => {
  // TestBareStringAbility (jsengine)
  const doc = { defense: {}, senses: {} };
  const want = { defense: { automatic_abilities: ['Darkvision'] }, senses: {} };
  assert.deepEqual(applyTemplate({ stat_block: doc }, { monster_template: { abilities: ['Darkvision'] } }).stat_block, want);
  assert.deepEqual(run(doc, addItems('$.defense.automatic_abilities', '$.abilities'), { abilities: ['Darkvision'] }), want);
});

// ---- Speeds ----
test('a Speed: its name, one with no value, an equal one, and a value that is no number', () => {
  const speed = (movement_type, value, name = `${movement_type} ${value} feet`) => ({ movement_type, name, value, subtype: 'speed', type: 'stat_block_section' });
  const doc = (...movement) => ({ offense: { speed: { movement } } });
  const add = (had, item, more = {}) => run(doc(...had), { operation: 'add_item', target: '$.offense.speed.movement', item, ...more }).offense.speed.movement;
  // TestValueFromWalkSpeedNameIsBare
  const walk = add([speed('swim', 60)], { movement_type: 'walk', name: 'walk', subtype: 'speed', type: 'stat_block_section' },
    { conditional: "$.offense.speed.movement[?(@.movement_type=='walk')] == null", value_from: "$.offense.speed.movement[?(@.movement_type=='swim')].value / 2", minimum: 15 }).at(-1);
  assert.deepEqual([walk.name, walk.value], ['30 feet', 30]);
  // TestAddSpeedExistingWithoutValueGetsBumped, TestAddSpeedEqualToExistingIsNoop
  assert.deepEqual(add([{ movement_type: 'swim', name: 'swim' }], speed('swim', 25)).map((m) => m.value), [25]);
  assert.deepEqual(add([speed('swim', 25)], speed('swim', 25)), [speed('swim', 25)]);
  // TestSetMovementName_NonNumericComputedNoOp: here through the path that computes one.
  assert.deepEqual(names(run({ ...doc(), word: 'fast' }, { operation: 'add_item', target: '$.offense.speed.movement', item: { movement_type: 'swim', name: 'swim' }, value_from: '$.word' }).offense.speed.movement), ['swim']);
  // TestReplaceTextSyncScopedToMatchedElement
  const replaced = run(doc(speed('walk', 25, '25 feet'), speed('swim', 25)), { operation: 'replace', target: "$.offense.speed.movement[?(@.movement_type=='walk')].value", value: 20 });
  assert.deepEqual(replaced.offense.speed.movement.map((m) => [m.name, m.value]), [['20 feet', 20], ['swim 25 feet', 25]]);
});

// ---- Strikes ----
const melee = (weapon, formula, damage_type, bonus, ...traits) => ({ name: 'Melee', offensive_action_type: 'attack', subtype: 'offensive_action', type: 'stat_block_section',
  attack: { attack_type: 'melee', name: 'Melee', weapon, subtype: 'attack', type: 'stat_block_section', bonus: { bonuses: [bonus, bonus - 5, bonus - 10] },
    traits: traits.map((name) => ({ name, type: 'stat_block_section' })), damage: [{ damage_type, formula, subtype: 'attack_damage', type: 'stat_block_section' }] } });
const strikes = (...offensive_actions) => ({ offense: { offensive_actions } });

test('add_strike: what the new Strike takes from its source, and what it leaves alone', () => {
  const add = (had, item) => run(strikes(...had), { operation: 'add_strike', target: '$.offense.offensive_actions', ...(item ? { item } : {}) }).offense.offensive_actions;
  const last = (had, item) => add(had, item).at(-1).attack;
  const club = melee('club', '1d4+2', 'bludgeoning', 10, 'Magical');
  // TestAddStrike_NoTraitsGivenMeansNone, _DamageTypeOmittedKeepsSource
  assert.deepEqual(last([club], { weapon: 'jaws', damage_type: 'piercing' }).traits, []);
  assert.equal(last([club], { weapon: 'tail' }).damage[0].damage_type, 'bludgeoning');
  // TestAddStrike_UnparseableFormulaNeverWins
  assert.equal(last([melee('tongue', 'special', 'bludgeoning', 8), club], { weapon: 'jaws', damage_type: 'piercing' }).damage[0].formula, '1d4+2');
  // TestAddStrike_SourceStrikeUntouched
  assert.deepEqual(add([club], { weapon: 'jaws', damage_type: 'piercing', traits: ['Agile'] })[0], club);
  // TestAddStrike_NilConfigErrors
  assert.throws(() => add([club]));
});

test('set_reach: the trait\'s own text stays, a target that is no object does nothing, and each Strike gets its own trait', () => {
  const baseline = { baseline: 0, notable: 5 };
  const item = { name: 'Reach', 'game-id': '1d6143e399ba5d4085ca236a97cf860c', type: 'trait' };
  const jaws = (...traits) => ({ name: 'Melee', attack: { attack_type: 'melee', name: 'jaws', traits } });
  const reach = (had, more, target = '$.offense.offensive_actions[*].attack') => run(strikes(...had), { operation: 'set_reach', target, ...more }).offense.offensive_actions;
  // TestSetReach_TextUntouched
  assert.deepEqual(reach([jaws({ name: 'Reach', value: '15 feet', text: 'Reach 15 feet' })], { value: 5 })[0].attack.traits, [{ name: 'Reach', value: '5 feet', text: 'Reach 15 feet' }]);
  // TestSetReach_NonMapTargetNoOp, TestSetReach_BaselineFormNonMapTargetNoOp
  const odd = [{ name: 'Melee', attack: 'none' }];
  assert.deepEqual([reach(odd, { value: 5 }), reach(odd, { value: baseline, item })], [odd, odd]);
  // TestSetReach_BaselineFormSynthesizedCopiesAreIndependent
  const [a, b] = reach([jaws(), jaws()], { value: baseline, item }).map((s) => s.attack.traits[0]);
  assert.deepEqual([a.value, b.value, a === b], ['0 feet', '0 feet', false]);
  // TestSetReach_BaselineFormRejectsStringItem
  assert.throws(() => reach([jaws()], { value: baseline, item: 'Reach' }), /item/);
});

test('replace_one_die: which die it takes', () => {
  const fire = (...damage) => run(strikes({ name: 'Melee', attack: { damage } }), { operation: 'replace_one_die', target: '$.offense.offensive_actions[*].attack.damage', value: 'fire' }).offense.offensive_actions[0].attack.damage;
  const of = (...pairs) => fire(...pairs.map(([formula, damage_type]) => ({ formula, damage_type }))).map((d) => [d.formula, d.damage_type]);
  // TestReplaceOneDie_SplitsAtNonZeroIndexOverConvert, _MixedExistingFireConvertsOtherDie, _SingleFireDieGetsFlatOne
  assert.deepEqual(of(['1d4', 'cold'], ['3d8+5', 'piercing']), [['1d4', 'cold'], ['2d8+5', 'piercing'], ['1d8', 'fire']]);
  assert.deepEqual(of(['1d8', 'piercing'], ['1d6', 'fire']), [['1d8', 'fire'], ['1d6', 'fire']]);
  assert.deepEqual(of(['1d6', 'fire']), [['1d6', 'fire'], ['1', 'fire']]);
  // TestReplaceOneDie_GuardBranches
  assert.deepEqual(fire('weird string entry'), ['weird string entry']);
  const none = strikes({ name: 'Melee', attack: { damage: 'none' } });
  assert.deepEqual(run(none, { operation: 'replace_one_die', target: '$.offense.offensive_actions[*].attack.damage', value: 'fire' }), none);
});

// ---- numbers and their text ----
test('a maximum caps an adjustment, in its text and in each number of a list (reinforcing runes)', () => {
  // TestAdjustmentMaximumClampsAndSyncsText
  const hardness = (value, more) => run({ defense: { hitpoints: { hardness: { type: 'stat_block_section', subtype: 'hardness', value, text: `Hardness ${value}` } } } },
    { operation: 'adjustment', target: '$.defense.hitpoints.hardness.value', value: 3, ...more }).defense.hitpoints.hardness;
  for (const [start, more, want] of [[6, { maximum: 8 }, 8], [3, { maximum: 8 }, 6], [6, {}, 9]]) {
    const h = hardness(start, more);
    assert.deepEqual([h.value, h.text], [want, `Hardness ${want}`]);
  }
  // TestAdjustmentMaximumClampsArrayElements
  assert.deepEqual(run({ offense: { attacks: { bonuses: [7, 4, 1] } } }, { operation: 'adjustment', target: '$.offense.attacks.bonuses', value: 3, maximum: 8 }).offense.attacks.bonuses, [8, 7, 4]);
});

test('Striking moves the formula, not the hands beside it', () => {
  // TestSiblingTextSync_SkipsValueFields
  for (const hands of ['1', '1 or 2']) {
    const mode = { weapon_type: 'Melee', hands, damage: [{ damage_type: 'piercing', dice_count: 1, die_size: 6, formula: '1d6' }] };
    assert.deepEqual(run({ offense: { weapon_modes: [mode] } }, { operation: 'replace', target: '$.offense.weapon_modes[*].damage[*].dice_count', value: 2 }).offense.weapon_modes,
      [{ ...mode, damage: [{ damage_type: 'piercing', dice_count: 2, die_size: 6, formula: '2d6' }] }]);
  }
});

test('a condition of two parts, and level 0', () => {
  // TestEvaluateConditional_AndOperator, _LevelZero
  const holds = (level, conditional) => run({ creature_type: { level } }, { operation: 'add_item', target: '$.hit', item: 'yes', conditional }).hit?.length === 1;
  const between = (a, b) => `$.creature_type.level >= ${a} && $.creature_type.level <= ${b}`;
  assert.deepEqual([holds(3, between(2, 4)), holds(3, between(5, 19)), holds(0, '$.creature_type.level <= 0'), holds(0, between(2, 4))], [true, false, true, false]);
});

test('a resistance named only by its effect takes out what it covers', () => {
  // TestANamelessResistanceDropsWhatItCovers
  const silver = (value) => ({ name: 'all', subtype: 'resistance', value, modifiers: [{ name: 'except silver' }] });
  for (const item of [{ subtype: 'resistance', value: 9 }, { subtype: 'resistance', level_value: { times: 1 } }]) {
    const out = run({ creature_type: { level: 9 }, r: [silver(3), silver(4)] }, { operation: 'add_item', target: '$.r', name: 'all', item }).r;
    assert.deepEqual(out.map((r) => [r.value, r.modifiers]), [[9, undefined]]);
  }
});

test('a filter or an index at the end names an element, not a list to make', () => {
  // TestFilteredTargetRulesThatStay (jsengine)
  const skill = { name: 'Arcana', subtype: 'skill', type: 'stat_block_section', value: 9 };
  for (const [operation, target, x, want] of [
    ['add_item', "$.x[?(@.name == 'a')]", [{ name: 'a' }, { name: 'b' }], [['new'], { name: 'b' }]],
    ['add_item', "$.x[?(@.k == 1)].l[?(@ == 'a')]", [{ k: 1, l: ['a', 'b'] }, { k: 2, l: ['c'] }], [{ k: 1, l: [['new'], 'b'] }, { k: 2, l: ['c'] }]],
    ['add_item', "$.x[?(@.k == 1)].l[?(@ == 'a')]", [{ k: 1, l: ['a', 'b'] }, { k: 1, l: { z: 1 } }], [{ k: 1, l: [['new'], 'b'] }, { k: 1, l: { z: 1 } }]],
    ['add_item', "$.x[?(@.k == 2)].l[?(@ == 'zzz')]", [{ k: 2, l: ['c'] }], [{ k: 2, l: ['c'] }]],
    ['add_item', '$.x[?(@.k == 1)].l[0]', [{ k: 1, l: ['a', 'b'] }, { k: 2, l: ['c'] }], [{ k: 1, l: [['new'], 'b'] }, { k: 2, l: ['c'] }]],
    ['add_item', '$.x[?(@.k == 1)].l[2]', [{ k: 1, l: ['a', 'b'] }], [{ k: 1, l: ['a', 'b'] }]],
    ['add_item', '$.x[1].l', [{ l: ['a'] }, { l: ['c'] }], [{ l: ['a'] }, { l: ['c', 'new'] }]],
    ['set_tradition_skill', "$.x[?(@.name != 'b')].skills", [{ name: 'a' }, { name: 'b' }], [{ name: 'a', skills: [skill] }, { name: 'b' }]],
    ['set_tradition_skill', "$.x[?(@.name != 'b')].skills", [{ name: 'a' }, { name: 'c', skills: [] }], [{ name: 'a' }, { name: 'c', skills: [skill] }]],
  ]) assert.deepEqual(run({ offense: { offensive_actions: [{ spells: { spell_tradition: 'Arcane' } }] }, x }, { operation, target, item: 'new', value: 9 }).x, want, `${operation} ${target}`);
});

// ---- Recall Knowledge DCs ----
test('a level change moves each Recall Knowledge DC and keeps its rarity adjustment', () => {
  // TestLevelChangeMovesKnowledgeDCs, TestShiftKnowledgeDCs_NonNumericLevel
  const dcs = (level, value, had, operation = 'adjustment') => run({ creature_type: { level, knowledge: had.map((dc) => ({ dc })) } }, { operation, target: '$.creature_type.level', value }).creature_type.knowledge.map((k) => k.dc);
  for (const [level, step, had, want] of [[2, 1, [16], [18]], [3, -1, [18], [16]], [5, 1, [25, 30], [27, 32]], [-1, 2, [13], [15]], [24, 2, [53], [53]], [26, -1, [60], [60]], [-1, -1, [13], [13]],
    [13, 1, [33], [34]], [5, 0, [20], [20]], [2, 1, [null], [null]]]) assert.deepEqual(dcs(level, step, had), want, `level ${level} by ${step}`);
  assert.deepEqual([dcs(null, 5, [20], 'replace'), dcs(5, null, [20], 'replace')], [[20], [20]]);
});

test('a DC in the words: what ends the reach of "DC" and of "flat check"', () => {
  // TestIsDCAt, through a save whose DC goes up by 2; the text's other number is the same one
  const text = (t) => run({ creature_type: { level: 5 }, a: [{ name: 'Test', text: t, saving_throw: [{ dc: 20 }] }] }, { operation: 'adjustment', target: '$.a[*].saving_throw[*].dc', value: 2 }).a[0].text;
  for (const t of ['ADC 20', 'DCs 20', 'Escape DC. It pulls the target 20 feet', 'Escape DC, up to 20 feet', 'Escape DC; it pulls the target 20 feet', 'Escape DC | 20 feet', 'Escape DC\n20 feet',
    'Flat check DC 20', 'Flat DC 20 check', 'DC 20 Flat Check', 'DC 20 secret flat check']) assert.equal(text(t), t);
  for (const t of ['Escape DC 20', 'A flat check. Then DC 20 Will', 'a flat check; DC 20 Will', 'a flat check | DC 20 Will', 'a flat check\nDC 20 Will', 'a DC 15 secret flat check or DC 20 Will', 'a DC 15 Flat Check or DC 20 Will']) assert.equal(text(t), t.replace('20', '22'));
});

test('two new values for one number in the words: the first wins', () => {
  // TestFirstNewValueForANumberWins
  const up = (save, value) => ({ operation: 'adjustment', target: `$.a[*].saving_throw[?(@.save_type=='${save}')].dc`, value });
  const a = (...effects) => run({ creature_type: { level: 5 }, a: [{ name: 'Test', text: 'DC 22', saving_throw: [{ dc: 22, save_type: 'Will' }, { dc: 22, save_type: 'Reflex' }] }] }, effects).a[0];
  assert.deepEqual([a(up('Will', 2), up('Reflex', 8)).text, a(up('Reflex', 8), up('Will', 2)).text], ['DC 24', 'DC 30']);
});

test('a level_value mark is checked in the pool and in a section too', () => {
  // TestBadLevelValueInAPoolOrSectionFailsTheApply
  for (const source of ['$.monster_template.abilities', "$.monster_template.abilities[?(@.name=='x')]", "$.sections[?(@.name=='S')].abilities"]) {
    const add = (x) => applyTemplate({ stat_block: { creature_type: { level: 7 }, defense: { automatic_abilities: [] } } },
      { ...rules(change(addItems('$.defense.automatic_abilities', source)), { abilities: [x] }), sections: [{ name: 'S', abilities: [x] }] });
    assert.deepEqual(names(add({ name: 'x', value: 7, level_value: { times: 1 } }).stat_block.defense.automatic_abilities), ['x']);
    assert.throws(() => add({ name: 'x', value: 7, level_value: { times: 3 } }), /times/);
    assert.throws(() => add({ name: 'x', level_value: { times: 1 } }), /no value/);
  }
});

// ---- selections ----
const select = (target, selection) => rules(change({ operation: 'select', target, selection }));
const answer = (more) => [{ id: 'c0/e0', ...more }];

test('a choice: unanswered it keeps an empty list, and an empty answer applied nothing', () => {
  // TestUnansweredSelect_KeepsEmptyList
  const doc = { stat_block: { offense: { offensive_actions: [{ attack: { name: 'fist', traits: [] } }] } } };
  const versatile = select('$.offense.offensive_actions[*].attack.traits', { min: 1, max: 1, options: [{ name: 'versatile P' }, { name: 'versatile S' }] });
  const traits = (s) => { const r = applyTemplateResult(doc, versatile, s); assert.equal(r.patch_doc.selections.length, 1); return names(r.creature.stat_block.offense.offensive_actions[0].attack.traits); };
  assert.deepEqual(applyTemplate(doc, versatile), doc);
  assert.deepEqual([traits([]), traits(answer({ option_indices: [1] }))], [[], ['versatile S']]);
  // TestSelectionsMaxAndBareOptions, its last part
  const ids = (s) => applyTemplateResult(doc, versatile, s).patch_doc.applied_selections ?? [];
  assert.deepEqual([ids(answer({})), ids(answer({ option_indices: [0] }))], [[], ['c0/e0']]);
});

test('a chosen skill: with its option named too, and never written into the template', () => {
  const bully = { monster_template: { changes: select('$.interaction_abilities', { action: 'choose_skill', min: 1, max: 1, options: [{ name: 'Official Bully', effects: [addItems('$.interaction_abilities', "$.abilities[?(@.name=='Official Bully')]")] }] }).monster_template.changes,
    abilities: [{ name: 'Official Bully', subtype: 'ability', type: 'stat_block_section', ability_category: 'interaction', text: 'The creature can use the chosen skill to Coerce or Demoralize in place of Intimidation.' }] } };
  const before = JSON.stringify(bully);
  const made = (more) => applyTemplate({ stat_block: { interaction_abilities: [] } }, bully, answer(more)).stat_block.interaction_abilities;
  // TestSkillChoiceWithExplicitOptionIndex, TestSkillChoicePoolUntouchedForOthers
  assert.deepEqual(names(made({ skill: 'Legal Lore', option_indices: [0] })), ['Official Bully (Legal Lore)']);
  assert.deepEqual(made({ skill: 'Legal Lore', option_indices: [0] }), made({ skill: 'Legal Lore' }));
  assert.equal(JSON.stringify(bully), before);
});

test('spell swaps: a cantrip for a cantrip, a constant spell by its rank, an apostrophe, and what is refused', () => {
  const spell = (name, rank, ...traits) => ({ name, aonid: 1, spell: { rank, traits: traits.map((t) => ({ name: t })) } });
  const DOCS = { gust: spell('Gust of Wind', 1, 'Air', 'Evocation'), wall: spell('Wall of Wind', 3, 'Air'), blast: spell('Gale Blast', 1, 'Air', 'Cantrip'), feat: { name: 'Some Feat', feat: {} } };
  const list = (level, spells, more = {}) => ({ level, ...more, spells: spells.map((name) => ({ name, subtype: 'spell' })) });
  const LISTS = [list(1, ['bane', 'fear']), list(8, ['daze'], { level_text: '(8th)', cantrips: true }), list(3, ['truespeech'], { level_text: '(3rd)', constant: true })];
  const AIR = { action: 'replace', constraint: 'air', type: 'select' };
  const swap = (from, to, { lists = LISTS, selection = AIR } = {}) => applyTemplate({ stat_block: { offense: { offensive_actions: [{ name: 'Occult Spontaneous Spells', spells: { spell_list: lists } }] } } },
    select('$.offense.offensive_actions[*].spells.spell_list[*].spells', selection), answer({ spell_swaps: [{ from, replacement_game_id: to }] }), { resolveSpell: (id) => DOCS[id] })
    .stat_block.offense.offensive_actions[0].spells.spell_list.map((l) => names(l.spells));
  // TestSpellSwapCantripToCantrip, _ConstantGroupIsRanked, _ApostropheName
  assert.deepEqual(swap('daze', 'blast'), [['bane', 'fear'], ['gale blast'], ['truespeech']]);
  assert.deepEqual(swap('truespeech', 'wall'), [['bane', 'fear'], ['daze'], ['wall of wind']]);
  assert.throws(() => swap('truespeech', 'blast'), bad(/is a cantrip/));
  assert.deepEqual(swap("heroes' feast", 'gust', { lists: [list(1, ["heroes' feast", 'fear'])] }), [['gust of wind', 'fear']]);
  // _AmbiguousMultiRankName, _NoConstraint, _NotASpellEntry, _WrongSelectionAction
  assert.throws(() => swap('bane', 'gust', { lists: [LISTS[0], list(3, ['bane'])] }), bad(/multiple ranks/));
  assert.throws(() => swap('bane', 'gust', { selection: { action: 'replace' } }), bad(/no trait constraint/));
  assert.throws(() => swap('bane', 'feat'), bad(/not a spell/));
  assert.throws(() => swap('bane', 'gust', { selection: { ...AIR, action: 'add' } }), bad(/does not accept spell swaps/));
});
