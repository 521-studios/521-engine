// The runelord, a Wizard's class archetype (Rival Academies p. 114, fc82.66), as the Vindicator (vindicator.js). Its sin is a choice of its school's,
// read from print (schoolRules in pf2e/records.js).
import { CURRICULUM_SLOTS } from '../../rules.js';

const ref = (name, entry_id, game_id, page, book) => ({ name, entry_id, game_id, version: '1.0', book, page });
const ability = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });

export default [{
  entry_id: '71407019-ed65-43e5-8615-f21e7dc8325f', ends_with_parent: true,
  drops: [{ name: 'Arcane Thesis', grant: 'arcane-thesis' }],
  // "You must select the School of Thassilonian Rune Magic", and "you must select Runelord Dedication as your 2nd-level class feat".
  fixes: [
    { id: 'school', slot: 'arcane-school/school', ref: ref('School of Thassilonian Rune Magic', '35bf8c37-27a1-4324-a25a-285e7493c859', '22b0c4b1a9325214244514c73b9045a1', 114, 'Rival Academies') },
    { id: 'dedication', slot: 'wizard-feat-2', ref: ref('Runelord Dedication', '82d069b2-7ca4-466d-8d3c-1e209931f7ab', '70861a2a6801585b6a7e8bff078f173c', 116, 'Rival Academies') },
  ],
  grants: [{ id: 'advanced-school-spell', level: 8, feat_kind: 'class', ref: ref('Advanced School Spell', 'aea0a596-dd95-4501-b077-ec7f62bbf92f', 'c9017683e8f242c94ff7c654229754d7', 203, 'Player Core') }],
  effects: [
    // "When your proficiency for simple weapons increases, your proficiencies in these weapons increases as well."
    ...['polearm', 'spear'].map((group) => ({ target: 'strikes.*.*.familiar', value: 1, where: { category: 'martial', group } })),
    { target: 'languages', op: 'add', entry: { id: 'thassilonian', name: 'Thassilonian' } },
    ability('runelord_weapons', 'Runelord Weapons', 'You are trained in martial polearms and spears. When your proficiency for simple weapons increases, your proficiencies in these weapons increases as well.'),
    ability('personal_rune', 'Personal Rune', "You must choose a polearm or spear as your arcane bond. Your personal rune appears on your bonded weapon. The weapon functions as a staff only you can prepare and contains the sin spells from your sin up to the highest rank of spell you can cast (including your cantrips). Your personal rune isn't a property rune and doesn't count against the weapon's limit of such runes. When you prepare your bonded weapon as a staff, you can physically merge one other staff in your possession into it, adding the staff's spells to your bonded weapon until your next daily preparations."),
    ability('rune_casting', 'Rune Casting', 'When you cast any curriculum spell or school spell from the School of Thassilonian Rune Magic, you do so simply by tracing runes of power in the air. This removes the need to speak incantations aloud. When you Refocus, you do so by contemplating or indulging in your sin.'),
    ability('sin_anathema', 'Sin Anathema', "If you violate your sin's anathema, you lose the benefits of your personal rune, and whenever you attempt to cast a curriculum spell or school spell, you must succeed at a DC 15 flat check or the spell is lost. This disruption lasts until you complete an atone ritual; unlike a normal atone ritual, Arcana can be used for both the primary and secondary checks. Your curriculum spells (including spells of your own sin) never violate this anathema."),
  ],
},
  // Its later feats (fc82.93); those not here are in review/no_rules.js. Rod of Rule, p. 116: "You gain the critical specialization effects of your arcane
  // bonded weapon", a polearm or spear; the sheet doesn't say which one is bonded, so it's a switch.
  { entry_id: 'd1591b57-b3ed-48c9-8f3d-937ced82a394', effects: ['polearm', 'spear'].map((group) => ({ target: 'strikes.*.*.critical_specialization', value: 1, bonus_type: 'critical_specialization', where: { group }, situation: 'with your arcane bonded weapon' })),
    not_encoded: ['Rod of Rule: "whenever you critically hit a creature with your arcane bonded weapon, they begin to feel the pull of your sin, imposing a –2 circumstance penalty to saves against any of your curriculum or sin spells until the end of your next turn." Not on the sheet'] },
  // Sin Reservoir, p. 117: "you gain one additional spell slot of any spell level up to two levels below the highest-level wizard spell you can cast. You can
  // prepare only one of your curriculum spells in this slot."
  { entry_id: '3e0d35fc-7863-4b39-b0e4-85c492590a0c', choices: [{ id: 'slot', level: 1, daily: true, optional: true, text: 'You gain one additional spell slot of any spell level up to two levels below the highest-level wizard spell you can cast.',
    options: [1, 2, 3, 4, 5, 6, 7, 8].map((r) => ({ id: `rank_${r}`, name: `Rank ${r}`, when: { node: 'level', min: 2 * r + 3, off: 'more than two ranks below your highest' }, effects: [{ target: CURRICULUM_SLOTS(r), value: 1 }] })) }],
    not_encoded: ['Sin Reservoir: "During your daily preparations, you can indulge in your associated sin or meditate on its values (and risks)." It requires: "You are holding a weapon in the polearm or spear group." Not on the sheet: pick the slot only on a day you do'] },
  // Orichalcum Bond, p. 117.
  { entry_id: '2fe86405-a8c5-47f8-bc51-3f7584a5464d', not_encoded: ['Orichalcum Bond: "When your personal rune is placed on a weapon during your daily preparations, choose a weapon property rune of up to your level that is common or you otherwise have access to. That rune is also added to the weapon until your next daily preparations. This rune counts against your weapon’s limit as normal." Not on the sheet: put the rune on the weapon yourself'] },
];
