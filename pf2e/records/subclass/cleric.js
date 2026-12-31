// The Cleric's doctrines (Player Core p. 112), each with all of its parts.
const rank = (n, value, level) => ({ target: `rank.${n}`, op: 'rank', value, ...(level > 1 ? { level } : {}) });
const spells = (value, level) => rank('spellcasting.cleric', value, level);
const each = (names, value, level) => names.map((n) => rank(n, value, level));
const ref = (name, entry_id, game_id, page, book = 'Player Core') => ({ name, entry_id, game_id, version: '1.0', book, page });
// "When you critically succeed at an attack roll using your deity's favored weapon, you apply the weapon's critical
// specialization effect"; the deity's own lines take it to its Strikes (pf2e/records.js, deityRules).
const critical = (level, text) => [{ target: 'favored.critical', value: 1, level },
  { target: 'abilities.automatic', op: 'add', level, entry: { id: 'favored_weapon_critical', name: 'Favored Weapon Critical Specialization', text } }];
const DEADLY_SIMPLICITY = { id: 'deadly-simplicity', level: 1, feat_kind: 'class', shown_while: 'favored.simple', ref: ref('Deadly Simplicity', '12ca419e-c57c-407a-865a-5de375d1bdb3', 'd1c4c7a82771fff9f2e1f7097bcf6998', 113) };
const fortitude = (id, level) => ({ target: 'degrees.saves.fortitude', op: 'add', level, entry: { id, from: 'success', to: 'critical_success', text: 'When you roll a success at a Fortitude save, you get a critical success instead.' } });

export default [
  // Cloistered Cleric
  { entry_id: 'de422437-9b37-4e9d-8bde-29293dbdff15',
    grants: [{ id: 'domain-initiate', level: 1, feat_kind: 'class', ref: ref('Domain Initiate', '9f7661f3-d2ef-4c98-acf6-b3060a6f6476', '1e04e444cf3b470843deebc62be406be', 113) }],
    effects: [rank('saves.fortitude', 2, 3), spells(2, 7), ...each(['weapons.favored', 'weapons.simple', 'weapons.unarmed'], 2, 11),
      ...critical(11, "When you critically succeed at an attack roll using your deity's favored weapon, you apply the weapon's critical specialization effect; use your spell DC in place of your class DC."),
      spells(3, 15), spells(4, 19)] },
  // Warpriest. Deadly Simplicity is granted only with a simple or unarmed favored weapon, so the sheet shows it only then; its own
  // rule reaches no other weapon.
  { entry_id: '2bdab655-dd14-44b0-a7dd-3c464e9b4086',
    grants: [
      { id: 'shield-block', level: 1, feat_kind: 'general', ref: ref('Shield Block', 'cbf01e14-deb2-4c12-8dd6-ed89c10e6f5c', '57a196f439c8ddbc5b0f51cca763b3c5', 262) },
      DEADLY_SIMPLICITY,
    ],
    effects: [...each(['armor.light', 'armor.medium'], 1), rank('saves.fortitude', 2), rank('weapons.martial', 1, 3), ...each(['weapons.favored', 'weapons.martial', 'weapons.simple', 'weapons.unarmed'], 2, 7),
      ...critical(7, "When you critically succeed at an attack roll using your deity's favored weapon, you apply the weapon's critical specialization effect; You can use your spell DC in place of your class DC."),
      spells(2, 11), ...each(['armor.light', 'armor.medium'], 2, 13), rank('saves.fortitude', 3, 15),
      fortitude('warpriest', 15),
      rank('weapons.favored', 3, 19), spells(3, 19)] },
  // Battle Creed (Divine Mysteries p. 272), for Battle Harbingers, whose archetype has its spell slots, font and dedication. The trait is
  // ours, for the choice's filter.
  { entry_id: 'a4800303-2771-4300-80a6-6f993fa2cd74', traits: ['battle_harbinger'],
    grants: [DEADLY_SIMPLICITY, { id: 'reactive-strike', level: 9, feat_kind: 'class', ref: ref('Reactive Strike', '542de492-2cb7-411f-a098-f63c79060577', '07931a24cc7cc34fac34580ff59a450e', 80, 'Player Core 2') }],
    effects: [...each(['armor.light', 'armor.medium', 'weapons.martial'], 1), rank('saves.fortitude', 2),
      ...each(['weapons.favored', 'weapons.martial', 'weapons.simple', 'weapons.unarmed'], 2, 5), rank('class_dc', 2, 5),
      ...critical(5, "When you critically succeed at an attack roll using your deity's favored weapon, you apply the weapon's critical specialization effect."),
      spells(2, 11), rank('weapons.favored', 3, 13), rank('saves.fortitude', 3, 13), fortitude('battle_creed', 13), ...each(['armor.light', 'armor.medium'], 2, 13),
      rank('class_dc', 3, 15), rank('saves.will', 3, 15), ...each(['armor.light', 'armor.medium', 'armor.unarmored'], 3, 19), rank('class_dc', 4, 19)] },
];
