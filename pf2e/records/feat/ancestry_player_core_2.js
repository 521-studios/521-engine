// The ancestry feats of Player Core 2's ancestries, levels 1 to 5: Catfolk and Kobold (pp. 10, 22, fc82.114). Each was read in full, and
// compared with Archives of Nethys on 2027-01-01; those that need nothing on the sheet are in review/no_rules.js, and the Kobold's snare feats in snares.js.
import { ANCESTRY_RULES } from '../../ancestries.js';
import { familiarity } from '../../rules.js';

const { SAVES, better, circumstance, lore, replaced, says } = ANCESTRY_RULES;
const HOBNOBBER = { name: 'Hobnobber', entry_id: '1463f1a7-56f2-4ff0-bb67-4d16919bd477', game_id: 'cf6ef4e11e7cbf966a9a73bc6654ad63', version: '1.0', book: 'Player Core', page: 256 };

export default [
  // Catfolk, p. 10.
  lore('d6fad003-b853-4b39-8395-090197558e89', ['acrobatics', 'survival'], 'catfolk_lore', 'Catfolk Lore'),
  familiarity('7059767e-6d30-498b-a9a4-bc2bfad139ed', 'Catfolk Weapon Familiarity', 'catfolk', ['kama', 'kukri', 'scimitar', 'sickle']),
  // Saber Teeth.
  { entry_id: 'cd0e4b8f-f6a5-40dc-94a5-73bcefe248f7', grants: [{ id: 'saber-teeth', level: 1, ref: { id: 'pf2e:feat-attack:saber_teeth' } }] },
  // Well-Met Traveler.
  { entry_id: '87f67c8f-24a1-4b34-9d8f-7819418daf03', ...replaced(['diplomacy'], { text: 'If you would automatically become trained in Diplomacy (from your background or class, for example), you instead become trained in a skill of your choice.' }), grants: [{ id: 'hobnobber', level: 1, feat_kind: 'bonus', ref: HOBNOBBER }] },
  // Climbing Claws.
  { entry_id: '734776f0-e055-4513-a826-c2742372eaba', effects: [{ target: 'speed.climb', value: 10, bonus_type: 'speed' }] },
  // Graceful Guidance.
  { entry_id: 'd5704218-28f0-4736-baa9-b105459b63a7', effects: [says('graceful_guidance', 'Graceful Guidance', "You can use the Aid reaction to grant a bonus to an ally's Reflex save. As usual for Aid, you need to prepare by using an action on your turn to encourage the ally.")] },
  // Pride Hunter.
  { entry_id: '41f87345-a6e5-4636-b30f-a768a6c33797', effects: [says('pride_hunter', 'Pride Hunter', 'You can use lesser cover from your allies to Hide.')] },
  // Well-Groomed.
  { entry_id: 'dcbcb79f-324e-4f6d-ba6b-9912ab6d16ac', effects: [...SAVES.map((s) => circumstance(`saves.${s}`, 2, { against: 'diseases' })),
    ...better(SAVES, 'well-groomed', 'If you roll a success on a saving throw against a disease, you get a critical success instead.', { against: 'diseases' }),
    says('well_groomed', 'Well-Groomed', 'If you roll a success on a saving throw against a disease, you get a critical success instead. If you have a different ability that would improve the save in this way (such as the battle hardened fighter class feature), if you roll a critical failure on the save you get a failure instead.')],
    not_encoded: ['Well-Groomed: "if you roll a critical failure on the save you get a failure instead" isn\'t applied when you have another such ability'] },

  // Kobold, p. 22.
  // Dragon's Presence.
  { entry_id: 'd101830f-a224-48be-b256-a7481fd6f286', effects: [
    ...better(SAVES, 'dragons-presence', 'When you roll a success on a saving throw against a fear effect, you get a critical success instead.', { traits: ['fear'] }),
    ...SAVES.map((s) => ({ target: `degrees.saves.${s}`, op: 'add', entry: { id: 'dragons-presence-failure', from: 'failure', to: 'critical_failure', traits: ['fear'], text: 'When you roll a failure against a fear effect, you get a critical failure instead.' } })),
    circumstance('skills.intimidation', 1, { situation: 'to Demoralize a foe of your level or lower' })] },
  lore('c126c789-2314-4030-984b-04290160c46b', ['stealth', 'thievery'], 'kobold_lore', 'Kobold Lore'),
  familiarity('31ff2e16-4859-4294-8bca-875970832200', 'Kobold Weapon Familiarity', 'kobold', ['greatpick', 'light_pick', 'pick']),
  // Winglets.
  { entry_id: 'aa15bdb4-8faa-41f6-bd83-841a34358b57', effects: [says('winglets', 'Winglets', "When Leaping horizontally, you move an additional 5 feet. This additional distance isn't cumulative with the increased Leap distance from the Powerful Leap feat. In addition, when you attempt a Long Jump, you can jump a distance up to 10 feet farther than you normally would based on the result of your Athletics check, though you still can't jump farther than your Speed. You don't automatically fail your checks to High Jump or Long Jump if you don't Stride at least 10 feet first.")] },
];
