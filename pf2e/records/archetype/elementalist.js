// The elementalist (Rage of Elements p. 58, fc82.66), a class archetype for a caster with the arcane or primal list, as the Vindicator
// (vindicator.js). Its spell list is spellList in pf2e/rules.js; a wizard's schools are subclass/elemental_schools.js.
import { HALF_LEVEL_MIN_1 } from '../../modules.js';
import { ELEMENTS } from '../../rules.js';

const ref = (name, entry_id, game_id, page, book) => ({ name, entry_id, game_id, version: '1.0', book, page });
const STORM = ['fa8c1139-0cb2-41ca-9631-4d16748d861a', '9ef0a8c2-cfc2-4dc4-a820-4ed623d650d8']; // both editions
const EXPANDED = 'df3e9b56-479d-4231-94c4-52a879dc405a';
const title = (e) => e[0].toUpperCase() + e.slice(1);
const philosophy = (id, name, ours) => ({ id, name, effects: ELEMENTS.map((e) => ({ target: ours.includes(e) ? 'spells.elements' : 'spells.other_elements', op: 'add', entry: { id: e, name: title(e) }, shared: true })) }); // shared: Expanded Elemental Magic gives it too
const cycle = philosophy('elemental_cycle', 'Elemental Cycle', ['earth', 'fire', 'metal', 'water', 'wood']);
const inner = philosophy('inner_sea_elementalism', 'Inner Sea Elementalism', ['air', 'earth', 'fire', 'water']);

export default [
  // for_<class>: classes that always have one of those lists. Any other, a Witch by its patron, asks the GM.
  { entry_id: '24795e6e-1fdd-43e1-a52f-ad687e0210f8', ends_with_parent: true, traits: ['for_wizard', 'for_druid', 'its prerequisite'],
    fixes: ['druid', 'witch', 'wizard'].map((c) => ({ id: 'dedication', slot: `${c}-feat-2`, ref: ref('Elementalist Dedication', '69074af6-d679-4fba-9bf0-cefec90e0467', 'ca240ad1bb684c6efc64d3dbe36bf87e', 59, 'Rage of Elements') })),
    nodes: { 'spells.updraft': { base: 0 } },
    effects: [{ target: 'spells.elementalist', value: 1 }, ...STORM.map((id) => ({ target: 'spells.updraft', value: 1, if_on: [id] }))],
    choices: [
      { id: 'philosophy', level: 1, text: 'Choose an elemental philosophy, which determines which elements you can use.',
        options: [{ ...cycle, effects: [...cycle.effects, { target: 'spells.updraft', value: 1, if_on: [EXPANDED] }] }, { ...inner, effects: [...inner.effects, { target: 'spells.updraft', value: 1 }] }] },
      { id: 'order-spell', level: 1, optional: true, text: "If you're a druid of the storm order and air is in your elemental philosophy, you can choose to replace your starting order spell, tempest surge, with updraft.",
        options: [{ id: 'updraft', name: 'Updraft', when: { node: 'spells.updraft', min: 2, off: 'for a druid of the storm order with air in its philosophy' }, effects: [
          { target: 'spells.focus', op: 'remove', entry: { id: 'druid:tempest_surge' } },
          { target: 'spells.focus', op: 'add', entry: { id: 'druid:updraft', name: 'updraft', aonid: 1304, class: 'druid', block: 'Druid Order Spells' } }] }] },
    ] },
  // Elementalist Dedication, p. 59.
  { entry_id: '69074af6-d679-4fba-9bf0-cefec90e0467',
    choices: [{ id: 'attunement', level: 1, daily: true, from: { list: 'spells.elements' }, text: 'Each day when you make your daily preparations, you can attune yourself to one element of your choice from your elemental philosophy.',
      effects: [{ target: 'resistances.{pick}', compute: HALF_LEVEL_MIN_1, bonus_type: 'resistance' }] }],
    effects: [{ target: 'abilities.automatic', op: 'add', entry: { id: 'elemental_attunement', name: 'Elemental Attunement', text: 'You gain resistance equal to half your level (minimum 1 resistance) against damage dealt by effects with your attuned elemental trait. This attunement lasts until you next make your daily preparations.' } }] },
  // Its later feats (fc82.93); those not here are in review/no_rules.js. Expanded Elemental Magic, p. 59: every element is in your philosophy.
  { entry_id: EXPANDED, effects: ELEMENTS.flatMap((e) => [{ target: 'spells.elements', op: 'add', entry: { id: e, name: title(e) } }, { target: 'spells.other_elements', op: 'remove', entry: { id: e } }]) },
  // Current Spell, p. 59, and the Druid's own (Player Core p. 131, Advanced Player's Guide p. 124), in the same words.
  ...['3fa25b49-8363-4b6b-a56f-b6b2b5a77de3', 'da528ea4-3aaf-4e6e-824d-1e164439c384', 'e124ab91-b54e-477f-b59a-6af8066196c8'].map((entry_id) => ({ entry_id, effects: [
    ['ac', 1, ''], ['ac', 2, ', against ranged attacks'], ...['fortitude', 'reflex', 'will'].map((s) => [`saves.${s}`, 1, ', against effects with the air or water trait of the spell you cast']),
  ].map(([target, value, when]) => ({ target, value, bonus_type: 'circumstance', situation: `with Current Spell${when}` })) })),
  // Elemental Familiar, p. 59: one more a day, from its own six (familiar_ability/abilities.js), as Leshy Familiar Secrets (feat/druid.js).
  { entry_id: '1b8f9ea4-5c4f-476f-9532-dcd729d78d72', nodes: { 'familiar.abilities_per_day': { base: 0 } }, effects: [{ target: 'familiar.abilities_per_day', value: 1 }],
    choices: [{ id: 'ability', level: 1, daily: true, from: { type: 'familiar_ability', traits: ['elemental_familiar'], any_trait: { list: 'spells.elements' } },
      text: "Your familiar gains one additional familiar ability each day, which must be one of the following elemental familiar abilities. You can't select more than one elemental familiar ability at a time." }],
    not_encoded: ['Elemental Familiar: "Your familiar becomes an elemental spirit capable of taking on aspects of the elements", in "the form of an elemental instead of an animal". Its form isn\'t on the sheet'] },
];
