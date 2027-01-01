// The ancestry feats of Player Core 2's ancestries, levels 1 to 5: Catfolk, Hobgoblin, Kobold and Tengu (pp. 10, 14, 22, 34-35, fc82.114). Each was read in full, and
// compared with Archives of Nethys on 2027-01-01; those that need nothing on the sheet are in review/no_rules.js, and the Kobold's snare feats in snares.js.
import { ANCESTRY_RULES } from '../../ancestries.js';
import { ALCHEMICAL_CRAFTING, FORMULAS } from '../../alchemy.js';
import { weaponId } from '../../strikes.js';
import { familiarity } from '../../rules.js';

const { SAVES, better, circumstance, innateSpell, lore, replaced, says } = ANCESTRY_RULES;
const HOBNOBBER = { name: 'Hobnobber', entry_id: '1463f1a7-56f2-4ff0-bb67-4d16919bd477', game_id: 'cf6ef4e11e7cbf966a9a73bc6654ad63', version: '1.0', book: 'Player Core', page: 256 };
const ADOPTED_ANCESTRY = { name: 'Adopted Ancestry', entry_id: '8c341888-6206-455c-bd9e-bc1249e2388d', game_id: 'c3a3b9c3f73a60b0dc7cab4bc10a55f1', version: '1.0', book: 'Player Core', page: 252 };
const STEADY_BALANCE = { name: 'Steady Balance', entry_id: '74efa557-c617-4b86-b36c-fc2fb1d97122', game_id: '8c89b32e0d30bc63004fb74e2f95d521', version: '1.0', book: 'Player Core', page: 263 };
// The sword group's martial and advanced weapons in pfsrd2-data on 2027-01-01: a simple one needs no familiarity.
const SWORDS = ('Aldori Dueling Sword|Asp Coil|Bastard Sword|Bladesweeper|Butterfly Sword|Buugeng|Chain Sword|Dandpatta|Dogslicer|Elven Curve Blade|Explosive Dogslicer|Exquisite Sword Cane|Falcata|Falchion|Gladius|Greatsword|Gun Sword|Hook Sword|Jiu Huan Dao|Kalis|Katana|Khopesh|Liuyedao|Longsword|Machete|Nodachi|Piercing Wind|Polytool|Rapier|Rapier Pistol|Rhoka Sword|Sawtooth Saber|Scimitar|Shortsword|Sickle-Saber|Spiral Rapier|Sword Cane|Talwar|Temple Sword|Tengu Gale Blade|Triggerbrand|Umbrella Injector|Wakizashi|Wish Blade|Zulfikar').split('|');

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

  // Hobgoblin, p. 14.
  // Alchemical Scholar: a formula of each level, in a choice of its own.
  { entry_id: 'ae65e398-2666-4b47-8217-d813645f77fc', grants: [{ ...ALCHEMICAL_CRAFTING, instead: 'crafting-feat' }],
    choices: [{ id: 'crafting-feat', level: 1, feat_kind: 'skill', from: { type: 'feat', names: ["Crafter's Appraisal", 'Improvise Tool', 'Prepare Elemental Medicine', 'Quick Repair', 'Seasoned', 'Snare Crafting', 'Specialty Crafting', 'Vicious Critique'], level: { max: 1 } },
      text: 'If you would automatically gain that feat (from your background or the alchemist class, for example), you instead gain a different 1st-level Crafting skill feat.' },
    FORMULAS('formula', 1, 'Add an additional common 1st-level alchemical formula to your formula book when you take this feat.'),
    ...Array.from({ length: 19 }, (_, i) => ({ ...FORMULAS(`formula-${i + 2}`, 1, 'Each time you gain a level beyond 1st, add one common alchemical formula of that level to your formula book.'), level: i + 2 }))
      .map((c) => ({ ...c, from: { ...c.from, level: { min: c.level, max: c.level } } }))] },
  // Cantorian Reinforcement.
  { entry_id: '95c0688e-abbb-494a-a2b9-079ef748f4b2', effects: [...['disease', 'poison'].flatMap((trait) => better(SAVES, `cantorian-reinforcement-${trait}`, 'If you roll a success on a saving throw against a disease or poison, you get a critical success instead.', { traits: [trait] })),
    says('cantorian_reinforcement', 'Cantorian Reinforcement', 'If you roll a success on a saving throw against a disease or poison, you get a critical success instead. If you have a different ability that would improve the save in this way (such as the battle hardened fighter class feature), if you roll a critical failure on the save you get a failure instead.')],
    not_encoded: ['Cantorian Reinforcement: "if you roll a critical failure on the save you get a failure instead" isn\'t applied when you have another such ability'] },
  lore('c3917812-1099-4011-adfe-7613c94f637d', ['athletics', 'crafting'], 'hobgoblin_lore', 'Hobgoblin Lore'),
  familiarity('a735acba-c19f-4dc9-9af4-c0aec8285858', 'Hobgoblin Weapon Familiarity', 'hobgoblin', ['composite_longbow', 'composite_shortbow', 'glaive', 'longbow', 'longsword', 'shortbow']),
  // Remorseless Lash, Sneaky, Vigorous Health.
  { entry_id: '2971b737-c4f8-43dd-80ed-602d20687c03', effects: [says('remorseless_lash', 'Remorseless Lash', "When you succeed at a melee weapon Strike against a frightened enemy, that enemy can't reduce their frightened condition below 1 until the beginning of your next turn.")] },
  { entry_id: '21048913-e3c6-4ca2-98b4-985d5d0b4aec', effects: [says('sneaky', 'Sneaky', "You can move 5 feet farther when you take the Sneak action, up to your Speed. In addition, as long as you continue to use Sneak actions and succeed at your Stealth check, you don't become observed if you don't have cover or greater cover and aren't concealed at the end of the Sneak action, as long as you have cover or greater cover or are concealed at the end of your turn.")] },
  { entry_id: '33a69f34-fe5a-4252-8a27-69f39b38f128', effects: [says('vigorous_health', 'Vigorous Health', "Whenever you would gain the drained condition, you can attempt a DC 17 flat check. On a success, you don't gain the drained condition.")] },
  // Stone Face.
  { entry_id: '3acc99f5-fd3a-4cf9-b1cd-9069db133547', effects: [...SAVES.map((s) => circumstance(`saves.${s}`, 1, { against: 'effects with the fear trait' })), circumstance('saves.will', 2, { situation: 'for your DC against Intimidation skill actions, such as Demoralize' })] },
  // Agonizing Rebuke, Expert Drill Sergeant.
  { entry_id: 'acf673a9-319b-4b74-b66b-857e0fa553c6', effects: [says('agonizing_rebuke', 'Agonizing Rebuke', 'When you successfully Demoralize an enemy, that enemy takes 1d4 mental damage at the start of each of its turns. This effect ends if the creature loses the frightened condition, if it is more than 30 feet away from you, or if 1 minute passes, whichever comes first. If you have master proficiency in Intimidation, the damage increases to 2d4, and if you have legendary proficiency, the damage increases to 3d4.')] },
  { entry_id: '73c8e60b-6110-4937-901c-978c2d2b93cd', effects: [says('expert_drill_sergeant', 'Expert Drill Sergeant', "While exploring, when you are leading and allies are Following the Expert, instead of granting a +2 circumstance bonus in the applicable skill, you grant a +3 circumstance bonus if you're an expert and a +4 circumstance bonus if you're a master.")] },
  // Runtsage.
  { entry_id: '08322d86-1524-43d9-aea8-9be7b6e24590', grants: [{ id: 'adopted-ancestry', level: 1, feat_kind: 'bonus', answers: { ancestry: { value: 'goblin', name: 'Goblin' } }, ref: ADOPTED_ANCESTRY }],
    choices: [{ id: 'ancestry-feat', level: 1, feat_kind: 'ancestry', from: { type: 'feat', traits: ['goblin'], level: { max: 1 } }, text: 'You also gain one 1st-level goblin ancestry feat.' }] },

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

  // Tengu, pp. 34-35.
  // Mariner's Fire, Storm's Lash.
  { entry_id: 'e63f7f57-209f-4420-8b6e-6d2eaa740c14', effects: [innateSpell('ignition', 'primal', 1565, 'fafb5092-a436-4579-b0c4-73c3bc8dcf37', 'd62c7d90b6cd0e973ceb7508db9582a1'),
    says('mariners_fire', "Mariner's Fire", 'Your ignition spell takes the form of orbs of fire, and you can cast it underwater.')] },
  { entry_id: 'a0c13218-dd0e-4db3-9025-53e31bc67be3', effects: [innateSpell('electric arc', 'primal', 1509, '270eff07-28e6-4c69-99d9-be59ffc3b6c6', 'e2058edab84ffcb13637a2a4e3557c27')] },
  // Scavenger's Search.
  { entry_id: 'ab5dd646-8a58-4e5a-b9fa-2f5035829c5f', effects: [circumstance('perception', 2, { situation: 'to locate objects (including secret doors and hazards) you search for within 30 feet with a Seek action' })] },
  lore('10d19384-3428-4388-9ec3-fad647ee9d1a', ['society', 'survival'], 'tengu_lore', 'Tengu Lore'),
  // Tengu Weapon Familiarity: the named weapons' access is in print's words, and the sword you practice with today is a daily pick.
  ((r) => ({ ...r, effects: [...r.effects.filter((x) => x.op !== 'add'), says('tengu_weapon_access', 'Tengu Weapon Familiarity', 'You gain access to all uncommon weapons with the tengu trait plus the katana, khakkara, temple sword, and wakizashi.')],
    choices: [{ id: 'sword', level: 1, daily: true, optional: true, options: SWORDS.map((name) => ({ id: weaponId(name), name })),
      text: "During your daily preparations, you can practice with a weapon from the sword group that's in your possession. You gain familiarity with that weapon as well. This lasts until you practice with a different sword in the same way.",
      effects: [{ target: 'strikes.*.*.familiar', value: 1, where: { weapon: '{pick}' } }, { target: 'strikes.*.*.critical_specialization', value: 1, level: 5, where: { weapon: '{pick}' } }] }] }))(
    familiarity('f12027d8-5645-4abb-a61d-4c61f7fcd86b', 'Tengu Weapon Familiarity', 'tengu', ['katana', 'khakkara', 'temple_sword', 'wakizashi'])),
  // Uncanny Agility.
  { entry_id: '2f890780-90d9-40b5-8151-7cd74b2ac097', grants: [{ id: 'steady-balance', level: 1, feat_kind: 'bonus', ref: STEADY_BALANCE }],
    effects: [says('uncanny_agility', 'Uncanny Agility', 'You can Step into difficult terrain caused by uneven ground, such as a rocky field, hilly incline, or rocking ship.')] },
  // Tengu Feather Fan: in print's words, with its activation.
  { entry_id: 'a8188819-2cae-4e62-b144-101e9aa2c15f', effects: [says('tengu_feather_fan', 'Tengu Feather Fan', "You gain a tengu feather fan: a magic item of light Bulk with a level equal to your level and the primal trait. You (and only you) can cast tengu magic with the Wave Fan activation. If your fan is lost or destroyed, you can create a replacement during your daily preparations; if you do so, your previous fan falls apart into mundane feathers. Your tengu feather fan contains a 1st-rank gust of wind spell. Activate—Wave Fan: one action (manipulate), once per day. You cast your choice of one spell contained in your tengu feather fan. You can instead cast a cantrip you've gained from a heritage or an ancestry feat; this doesn't use up one of the fan's daily activations. This activation takes the spell's normal number of actions. The spell's DC is your class DC or spell DC, whichever is higher.")],
    not_encoded: ["Tengu Feather Fan: the fan isn't in your gear, and its gust of wind isn't among your spells"] },
];
