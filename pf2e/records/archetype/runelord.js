// The runelord, a Wizard's class archetype (Rival Academies p. 114, fc82.66), as the Vindicator (vindicator.js). Its sin is a choice of its school's,
// read from print (schoolRules in pf2e/records.js).
const ref = (name, entry_id, game_id, page, book) => ({ name, entry_id, game_id, version: '1.0', book, page });
const ability = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });

export default {
  entry_id: '71407019-ed65-43e5-8615-f21e7dc8325f', ends_with_parent: true,
  drops: [{ name: 'Arcane Thesis', grant: 'arcane-thesis' }],
  // "You must select the School of Thassilonian Rune Magic", and "you must select Runelord Dedication as your 2nd-level class feat".
  fixes: [
    { id: 'school', slot: 'arcane-school/school', ref: ref('School of Thassilonian Rune Magic', '35bf8c37-27a1-4324-a25a-285e7493c859', '22b0c4b1a9325214244514c73b9045a1', 114, 'Rival Academies') },
    { id: 'dedication', slot: 'wizard-feat-2', ref: ref('Runelord Dedication', '82d069b2-7ca4-466d-8d3c-1e209931f7ab', '70861a2a6801585b6a7e8bff078f173c', 116, 'Rival Academies') },
  ],
  grants: [{ id: 'advanced-school-spell', level: 8, feat_kind: 'class', ref: ref('Advanced School Spell', 'aea0a596-dd95-4501-b077-ec7f62bbf92f', 'c9017683e8f242c94ff7c654229754d7', 203, 'Player Core') }],
  nodes: { 'wizard.runelord': { list: true } },
  effects: [
    { target: 'wizard.runelord', op: 'add', entry: { id: 'school_of_thassilonian_rune_magic', name: 'School of Thassilonian Rune Magic' } },
    // "When your proficiency for simple weapons increases, your proficiencies in these weapons increases as well."
    ...['polearm', 'spear'].map((group) => ({ target: 'strikes.*.*.familiar', value: 1, where: { category: 'martial', group } })),
    { target: 'languages', op: 'add', entry: { id: 'thassilonian', name: 'Thassilonian' } },
    ability('runelord_weapons', 'Runelord Weapons', 'You are trained in martial polearms and spears. When your proficiency for simple weapons increases, your proficiencies in these weapons increases as well.'),
    ability('personal_rune', 'Personal Rune', "You must choose a polearm or spear as your arcane bond. Your personal rune appears on your bonded weapon. The weapon functions as a staff only you can prepare and contains the sin spells from your sin up to the highest rank of spell you can cast (including your cantrips). Your personal rune isn't a property rune and doesn't count against the weapon's limit of such runes. When you prepare your bonded weapon as a staff, you can physically merge one other staff in your possession into it, adding the staff's spells to your bonded weapon until your next daily preparations."),
    ability('rune_casting', 'Rune Casting', 'When you cast any curriculum spell or school spell from the School of Thassilonian Rune Magic, you do so simply by tracing runes of power in the air. This removes the need to speak incantations aloud. When you Refocus, you do so by contemplating or indulging in your sin.'),
    ability('sin_anathema', 'Sin Anathema', "If you violate your sin's anathema, you lose the benefits of your personal rune, and whenever you attempt to cast a curriculum spell or school spell, you must succeed at a DC 15 flat check or the spell is lost. This disruption lasts until you complete an atone ritual; unlike a normal atone ritual, Arcana can be used for both the primary and secondary checks. Your curriculum spells (including spells of your own sin) never violate this anathema."),
  ],
};
