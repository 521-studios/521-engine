// The War Mage, a Wizard's class archetype (Battlecry! p. 68, fc82.66), as the Vindicator (vindicator.js).
import { BY_RANK } from '../../modules.js';

const ref = (name, entry_id, game_id, page, book) => ({ name, entry_id, game_id, version: '1.0', book, page });
const each = (names, value, level) => names.map((n) => ({ target: `rank.${n}`, op: 'rank', value, ...(level ? { level } : {}) }));
const ability = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });

export default [
  { entry_id: '48393ad7-6c55-4892-a4bb-2fdd5dfecaf3', ends_with_parent: true,
    drops: [['Arcane Bond', 'arcane-bond'], ['Arcane Thesis', 'arcane-thesis'], ['Defensive Robes', 'defensive-robes']].map(([name, grant]) => ({ name, grant })),
    // "You must choose the school of battle magic", and "you must select War Mage Dedication as your 2nd-level class feat".
    fixes: [
      { id: 'school', slot: 'arcane-school/school', ref: ref('School of Battle Magic', '874d9f0d-7b89-492a-90cd-969558b5fc8f', '645e08cbdedd0a5c6a73221b3ce710e1', 199, 'Player Core') },
      { id: 'dedication', slot: 'wizard-feat-2', ref: ref('War Mage Dedication', '8af3f819-1af8-4f59-ab65-1dfccc67476a', '28f293c1d94cc009fc8f0e44bf191bd1', 68, 'Battlecry!') },
    ],
    grants: [{ id: 'shield-block', level: 1, feat_kind: 'general', ref: ref('Shield Block', 'cbf01e14-deb2-4c12-8dd6-ed89c10e6f5c', '57a196f439c8ddbc5b0f51cca763b3c5', 262, 'Player Core') }],
    effects: [...each(['armor.light', 'armor.medium'], 1), ...each(['armor.light', 'armor.medium', 'armor.unarmored'], 2, 11),
      { target: 'strikes.*.*.familiar', value: 1, where: { category: 'martial' } },
      ability('martial_familiarity', 'Martial Weapon Familiarity', 'You have familiarity with martial weapons, treating them as simple weapons for the purposes of proficiency.'),
      ability('war_magic', 'War Magic', 'As a free action that can be taken once per round at the start of your turn, you can exchange any spell you currently have memorized for sure strike, heightened to the same level as the replaced spell. As normal, you can cast most spells while wielding a weapon in your hands. You can Refocus by studying plans of war, maps of troop movement, and reports from the field for an active conflict in lieu of studying your spellbook.')] },
  // War Mage Dedication, p. 68.
  // Already trained: by a background, the class's picks or an Additional Lore from 1st level (fc82.95), each noted in skills.class_picks.
  { entry_id: '8af3f819-1af8-4f59-ab65-1dfccc67476a', nodes: { 'feat.{app}.replaced': { base: 0 } },
    grants: [{ id: 'additional-lore', level: 1, once: true, feat_kind: 'general', answers: { lore: { value: 'warfare_lore', name: 'Warfare Lore' } }, ref: ref('Additional Lore', '63c799b2-0e41-44e5-b6e1-59fcb03c5e6f', '6af843f7788d851183d91f86ac158532', 252, 'Player Core') }],
    effects: [{ target: 'feat.{app}.replaced', compute: BY_RANK, args: { rank: 'skills.class_picks.warfare_lore', by: [0, 1, 1, 1] } }],
    not_encoded: ['War Mage Dedication: "When you cast a non-cantrip spell that deals damage in an area, choose a number of targets equal to your Intelligence modifier who failed their saving throw against the effect. Move each one up to 10 feet from their original position after they take damage and any other effects from the spell." Not on the sheet'],
    choices: [{ id: 'lore', level: 1, count: { node: 'feat.{app}.replaced' }, new: 'skill', text: 'If you were already trained in Warfare Lore, you become trained in a Lore skill of your choice.', effects: each(['skills.{pick}'], 1) }] },
  // Siege Ritualist, p. 68. No rituals on the sheet.
  { entry_id: 'e0907b55-743e-46ac-a389-beb4abdc9087', not_encoded: [
    'Siege Ritualist: "When you attempt a Warfare Lore check as one of the casters of a ritual, you gain a +2 circumstance bonus to the check." Not on the sheet',
    'Siege Ritualist: "You learn a siege ritual of 2nd rank or lower. You must meet all prerequisites to be the primary caster of a ritual to select it." Not on the sheet',
    'Siege Ritualist: "At 8th level and every 4 levels thereafter, you learn another siege ritual with the same restriction and with a maximum rank of half that level." Not on the sheet'] },
];
