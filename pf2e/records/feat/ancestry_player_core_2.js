// The ancestry feats of Player Core 2's ancestries, levels 1 to 10: the Catfolk, Hobgoblin, Kholo, Kobold, Lizardfolk, Ratfolk, Tengu and
// Tripkee, and the versatile Dhampir, Dragonblood and Duskwalker (pp. 10-49, fc82.114, fc82.99). Each was read in full, and
// compared with Archives of Nethys on 2027-01-01; those that need nothing on the sheet are in review/no_rules.js, and the Kobold's snare feats in snares.js.
import { ANCESTRY_RULES } from '../../ancestries.js';
import { ALCHEMICAL_CRAFTING, FORMULAS } from '../../alchemy.js';
import { DEX_LOST, PER_DIE, UNLESS_NODE } from '../../modules.js';
import { weaponId } from '../../strikes.js';
import { FAMILIAR, familiarity, innateCantrip } from '../../rules.js';

const { SAVES, afflictions, better, betterAfflictions, DARKVISION, DRAGONBLOOD, LOW_LIGHT_OR_DARK, SCENT, resistance, circumstance, innateSpell, instead, lore, replaced, says, trained, ADDITIONAL_LORE, COMBAT_CLIMBER, TERRAIN_STALKER, KHOLO, LIZARDFOLK, RATFOLK, IMPROVED, improves } = ANCESTRY_RULES;
const HOBNOBBER = { name: 'Hobnobber', entry_id: '1463f1a7-56f2-4ff0-bb67-4d16919bd477', game_id: 'cf6ef4e11e7cbf966a9a73bc6654ad63', version: '1.0', book: 'Player Core', page: 256 };
const ADOPTED_ANCESTRY = { name: 'Adopted Ancestry', entry_id: '8c341888-6206-455c-bd9e-bc1249e2388d', game_id: 'c3a3b9c3f73a60b0dc7cab4bc10a55f1', version: '1.0', book: 'Player Core', page: 252 };
const STEADY_BALANCE = { name: 'Steady Balance', entry_id: '74efa557-c617-4b86-b36c-fc2fb1d97122', game_id: '8c89b32e0d30bc63004fb74e2f95d521', version: '1.0', book: 'Player Core', page: 263 };
const PC = (name, entry_id, game_id, page) => ({ name, entry_id, game_id, version: '1.0', book: 'Player Core', page });
const ARMAMENTS = [['claws', 'Claws'], ['fangs', 'Fangs'], ['tail', 'Tail']];
const CLIFFSCALE = 'aab8cf5f-61a3-4aef-b9bb-3502803690ea';
const WETLANDER = '2eb21a6e-19d2-4ebc-84ee-2ebed38668a9';
const AT_FIRST = "\"You can select this feat only at 1st level, and you can't retrain into or out of this feat.\" The sheet doesn't check it";
const MOUNTAIN_STANCE = '21c7c4cc-d859-4336-a93e-6157d4d6e975';
const LINEAGE = '"You can have only one lineage feat. You can select a lineage feat only at 1st level, and you can’t retrain into or out of these feats." The sheet doesn\'t check it';
const ASPECTS = [['claw', 'Claw'], ['jaws', 'Jaws'], ['tail', 'Tail']];
// A Dragonblood's lineage: trained in its skill, and an exemplar of another tradition no longer fits.
const lineage = (tradition, skill, { effects = [], grants = [], lines = [] }) => ((r) => ({ entry_id: DRAGONBLOOD.LINEAGES[tradition], ...r, nodes: { ...r.nodes, ...DRAGONBLOOD.NODES }, grants, not_encoded: [`${tradition[0].toUpperCase()}${tradition.slice(1)} Dragonblood: ${LINEAGE}`, ...lines],
  effects: [...r.effects, ...Object.keys(DRAGONBLOOD.LINEAGES).filter((t) => t !== tradition).map((t) => ({ target: `dragonblood.fits.${t}`, value: -1 })), ...effects] }))(
  replaced([skill], { text: `If you would automatically become trained in ${skill[0].toUpperCase()}${skill.slice(1)} (from your background or class, for example), you instead become trained in a skill of your choice.` }));
const STICKYTOE = '82678dab-baf1-4a90-b395-8b93e868383e';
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
    ...better(SAVES, 'well-groomed', 'If you roll a success on a saving throw against a disease, you get a critical success instead.', { traits: ['disease'] }),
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
  { entry_id: '95c0688e-abbb-494a-a2b9-079ef748f4b2', effects: [...betterAfflictions('cantorian-reinforcement'),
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

  // Kholo, pp. 18-19.
  // Left-hand Blood.
  { entry_id: 'a756d3f9-cfbc-48fa-9877-3fb2a364f149', not_encoded: ["Left-hand Blood: its 1d4 persistent poison damage isn't on your Strikes"] },
  // Crunch.
  { entry_id: '24076ffa-c134-4856-a416-9467eccba3ca', nodes: { 'ancestry.jaws': { base: 1 }, [IMPROVED]: { base: 0 } }, effects: [improves(KHOLO)],
    grants: [{ id: 'crunch', level: 1, ref: { id: 'pf2e:feat-attack:crunch' }, shown_while: IMPROVED }] },
  { entry_id: 'bb96f135-99fe-4f76-9b55-01d7566e44f3', grants: [{ id: 'familiar', level: 1, ref: FAMILIAR }] },
  lore('23da1a05-ff6e-4cc7-a100-82b80de440a6', ['stealth', 'survival'], 'kholo_lore', 'Kholo Lore'),
  familiarity('c7fd759e-719b-4196-aeaa-c990eaa0fee8', 'Kholo Weapon Familiarity', 'kholo', ['flail', 'khopesh', 'mambele', 'war_flail']),
  // Pack Hunter.
  { entry_id: 'f73fc21b-9d8f-4660-ad27-5fb61b362636', effects: [...['perception', 'skills.*', 'strikes.*.*.attack'].map((n) => circumstance(n, 2, { situation: 'to Aid' })),
    says('pack_hunter', 'Pack Hunter', 'Your allies gain a +2 circumstance bonus to checks to Aid you.')] },
  // Sensitive Nose.
  { entry_id: '14d0841f-0ad8-4d06-8c03-dec0fcb31d11', effects: [SCENT],
    not_encoded: ['Sensitive Nose: "You can take this feat only at 1st level, and you can\'t retrain out of this feat or into this feat." The sheet doesn\'t check it'] },
  // Affliction Resistance.
  { entry_id: '5f81b5a1-9597-4c1f-951b-4b220cf988ca', effects: [...afflictions(), ...betterAfflictions('affliction-resistance'),
    says('affliction_resistance', 'Affliction Resistance', 'If you roll a success on a saving throw against a disease or poison, you get a critical success instead. If you have a different ability that would improve the save in this way (such as the battle hardened fighter class feature), if you roll a critical failure on the save you get a failure instead.')],
    not_encoded: ['Affliction Resistance: "if you roll a critical failure on the save you get a failure instead" isn\'t applied when you have another such ability'] },
  // Distant Cackle.
  { entry_id: 'b5eba8aa-8a2e-4d02-b694-2460d6889f46', effects: [innateSpell('ventriloquism', 'occult', 1740, '0b96c3f7-1cfd-4917-b730-01b4ab2eb6e1', '797b73907c9aaa5942f24fdd9050c0e4', { rank: 1 })] },
  // Pack Stalker.
  { entry_id: 'd92ad389-9367-429f-a8ba-22661dfe3c69', grants: [TERRAIN_STALKER],
    effects: [says('pack_stalker', 'Pack Stalker', 'You gain the Terrain Stalker feat and can extend its effects to a single ally so long as they remain within 10 feet of you. If you have master proficiency in Stealth, you can extend the effect to two allies. If you have legendary proficiency in Stealth, you can extend it to four allies.')] },
  // Right-hand Blood.
  { entry_id: 'd6c4f720-261a-4666-afca-255bb8a490da', effects: [{ target: 'skills.medicine', value: 1, bonus_type: 'item', situation: 'to Administer First Aid, Treat Disease, or Treat Wounds with blood from your right side' },
    says('right_hand_blood', 'Right-hand Blood', "You can deal 1 slashing damage to yourself to feed someone blood from your right side and Administer First Aid or take 2d8 damage to Treat Disease or Treat Wounds; in either case, you don't need a healer's toolkit, and you gain a +1 item bonus to your check. Blood from your left side causes the check to critically fail automatically.")] },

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

  // Lizardfolk, pp. 26-27.
  // Bone Magic: the cantrip comes from either list, and is cast as the tradition chosen.
  { entry_id: '0c5015d3-6f1d-4be8-b32c-e069e95fbda2', nodes: { 'bone_magic.lists': { list: true }, 'bone_magic.tradition': { list: true } },
    effects: ['occult', 'primal'].map((id) => ({ target: 'bone_magic.lists', op: 'add', entry: { id } })),
    choices: [{ id: 'tradition', level: 1, options: ['occult', 'primal'], text: 'Choose when you gain this feat whether your innate spells are primal or occult; this choice applies to all innate spells you gain from lizardfolk ancestry feats that have Bone Magic as a prerequisite.',
      effects: [{ target: 'bone_magic.tradition', op: 'add', entry: { id: '{pick}' } }] },
    innateCantrip({ list: 'bone_magic.lists' }, 'Choose one cantrip from either the occult spell list or the primal spell list. You can cast this cantrip as an innate spell at will.', { list: 'bone_magic.tradition' })] },
  // Iruxi Armaments: its claws improve the Lizardfolk's own.
  { entry_id: '2859ffaf-213a-405f-86fc-212fd4cb2d44', repeatable: true, nodes: { 'ancestry.claws': { base: 1 }, [IMPROVED]: { base: 0 }, ...Object.fromEntries(ARMAMENTS.slice(1).map(([id]) => [`feat.{app}.${id}`, { base: 0 }])) },
    choices: [{ id: 'armament', level: 1, distinct: 'iruxi-armaments', text: 'Choose one of the following options.', options: ARMAMENTS.map(([id, name]) => ({ id, name,
      effects: id === 'claws' ? [improves(LIZARDFOLK)] : [{ target: `feat.{app}.${id}`, value: 1 }] })) }],
    grants: ARMAMENTS.map(([id]) => ({ id, level: 1, shown_while: id === 'claws' ? IMPROVED : `feat.{app}.${id}`, ref: { id: `pf2e:feat-attack:iruxi_${id}` } })) },
  // Envenom Fangs.
  { entry_id: '0eb6be87-2dea-4574-adfc-c3a8f911a93a', not_encoded: ["Envenom Fangs: its 1d6 persistent poison damage isn't on your fangs Strike"] },
  // Shed Tail.
  { entry_id: 'd62b35f6-4639-42d3-a069-35252acb4195', effects: [circumstance('skills.acrobatics', -2, { situation: 'to Balance, until your shed tail grows back' }),
    says('shed_tail', 'Shed Tail', "It takes 1 day for your tail to fully grow back. Until it does, you can't use your tail unarmed attack, and you take a –2 circumstance penalty on checks to Balance.")] },
  // Lizardfolk Lore: Survival, and the one of the two you choose.
  { entry_id: '0ed89f26-1827-4d59-986e-72989826ee37', ...((r) => ({ ...r, choices: [{ id: 'trained', level: 1, text: 'You gain the trained proficiency rank in Survival and either Nature or Occultism.',
    options: ['nature', 'occultism'].map((s) => ({ id: s, effects: [trained(s), instead([s])] })) },
  { id: 'lore', level: 1, new: 'skill', text: 'You also gain the Additional Lore general feat for either Astrology Lore or Lizardfolk Lore.', options: [{ id: 'astrology_lore', name: 'Astrology Lore' }, { id: 'lizardfolk_lore', name: 'Lizardfolk Lore' }], effects: [] }, ...r.choices] }))(
    replaced(['survival'], { text: 'If you would automatically become trained in one of those skills (from your background or class, for example), you instead become trained in a skill of your choice.' })),
    grants: [{ id: 'additional-lore', level: 1, feat_kind: 'bonus', answers: { lore: { pick: '{app}/lore' } }, ref: ADDITIONAL_LORE }] },
  // Marsh Runner, Reptile Speaker, Flexible Tail.
  { entry_id: '5a3f3560-fb15-4eb6-a644-93efc2bbd162', effects: [says('marsh_runner', 'Marsh Runner', "When you use the Step action, you can ignore difficult terrain caused by flooding, swamps, or quicksand. In addition, when you use the Acrobatics skill to Balance on narrow surfaces or uneven marshy ground, you aren't off-guard, and if you roll a success on the Acrobatics check, you get a critical success instead.")] },
  { entry_id: 'bef23abd-36ae-4472-9ef5-25baf4c026c7', effects: [says('reptile_speaker', 'Reptile Speaker', 'You can ask questions of, receive answers from, and use the Diplomacy skill with animals that are reptiles (the GM determines which animals count as reptiles).')] },
  { entry_id: 'b2b52ddb-3419-4b12-89c5-ddc9672636e5', effects: [says('flexible_tail', 'Flexible Tail', "You can perform simple Interact actions with your tail, such as opening an unlocked door. Your tail can't perform actions that require fingers or significant manual dexterity, including any action that would require a check to accomplish, and you can't use it to hold items.")] },
  // Parthenogenic Hatchling.
  { entry_id: 'b3a645c2-82d9-41ad-8969-78b82fc831ea', effects: [...SAVES.map((s) => circumstance(`saves.${s}`, 1, { against: 'diseases' })),
    ...better(SAVES, 'parthenogenic-hatchling', 'If you roll a success on a saving throw against a disease, you get a critical success instead.', { traits: ['disease'] }),
    says('parthenogenic_hatchling', 'Parthenogenic Hatchling', 'If you roll a success on a saving throw against a disease, you get a critical success instead. If you have a different ability that would improve the save in this way (such as the battle hardened fighter class feature), if you roll a critical failure on the save you get a failure instead. You take damage only every 2 hours from thirst and every 2 days from starvation, rather than every hour and every day.')],
    not_encoded: ['Parthenogenic Hatchling: "if you roll a critical failure on the save you get a failure instead" isn\'t applied when you have another such ability', 'Parthenogenic Hatchling: "You can select this feat only at 1st level." The sheet doesn\'t check it'] },
  // Gecko's Grip: a climb Speed in place of both for a Cliffscale, who has them already.
  { entry_id: '3d42ef91-a2e7-4dc4-831f-75dadead880f', nodes: { 'feat.{app}.climber': { base: 1 } }, grants: [{ ...COMBAT_CLIMBER, shown_while: 'feat.{app}.climber' }],
    effects: [{ target: 'feat.{app}.climber', value: -1, if_on: [CLIFFSCALE] }, { target: 'speed.climb', value: 15, bonus_type: 'speed', if_on: [CLIFFSCALE] },
      { ...says('geckos_grip', "Gecko's Grip", 'If you roll a success on an Athletics check to climb, you get a critical success instead.'), if_off: [CLIFFSCALE] }] },
  // Swift Swimmer: "If you have the wetlander lizardfolk heritage, your swim Speed instead increases to 25".
  { entry_id: 'bb9dafbc-e26b-4bc4-83c4-2674ff34a20a', effects: [[15, 'if_off'], [25, 'if_on']].map(([value, when]) => ({ target: 'speed.swim', value, bonus_type: 'speed', [when]: [WETLANDER] })) },

  // Ratfolk, pp. 30-31.
  // Cheek Pouches, Cornered Fury, Pack Rat, Ratspeak.
  { entry_id: 'e6c11cbf-6e6f-4a1a-87f7-99e4443f87cd', effects: [says('cheek_pouches', 'Cheek Pouches', 'You can store up to four items of light Bulk or less in these cheek pouches. None of these items can have a dimension longer than 1 foot. As long as you have at least one item in your cheek pouches, your speech is noticeably difficult to understand. Placing an item in your cheek pouch or retrieving one is an Interact action. You can empty your mouth with a single action, causing everything you had stored in your cheek pouches to fall to the ground in your square.')] },
  { entry_id: '7b00b849-d1a5-4836-82c4-14db25fb5a26', effects: [says('cornered_fury', 'Cornered Fury', 'If a foe of a larger size than you critically hits and damages you, that foe is off-guard to you for 1 round.')] },
  { entry_id: 'c11110b5-8116-4c35-897b-3ccb0b030e3f', effects: [says('pack_rat', 'Pack Rat', "You can fit an additional 50% of the listed Bulk capacity into mundane storage containers or vehicles. For example, you can fit 6 Bulk in a backpack, or 12 Bulk in a chest. This doesn't alter the items' Bulk, nor does it change how much you can store in a magical or extradimensional storage space, such as a spacious pouch.")] },
  { entry_id: '7fa6eca6-50be-4944-a6aa-99d5a939c345', effects: [says('ratspeak', 'Ratspeak', 'You can ask questions of, receive answers from, and use the Diplomacy skill with rodents, including beavers, mice, porcupines, rats, and squirrels, but not with other mammals, such as dogs or bats. The GM determines which animals count as rodents.')] },
  // Lab Rat.
  { entry_id: '1a217ea2-1cd5-4610-adcc-a68f23f0b1ed', effects: [...afflictions(), ...betterAfflictions('lab-rat', 'If you roll a success on your saving throw against a poison or disease, you get a critical success instead.')] },
  { entry_id: '18b4dcfe-e1b7-477d-a502-fa0d331e6f55', grants: [{ id: 'familiar', level: 1, ref: FAMILIAR }], effects: [says('rat_familiar', 'Rat Familiar', 'This familiar must be a rat. It still gets the benefits of familiar abilities, but its base form remains a rat.')] },
  // Rat Magic.
  { entry_id: 'ff946ba2-b5a3-4f48-b0cd-06f5b7c1faaf', effects: [innateSpell('animal messenger', 'primal', 1441, '30f00c00-2226-4b9f-a9e9-a10fcee5ca4e', '8a0fe41fd5a3315a839bb9d39af04394', { rank: 2 }),
    says('rat_magic', 'Rat Magic', 'You can cast animal messenger once per day as a primal innate spell. When you do, the animal that responds is always a rat. If there are no rats within range, the spell is lost.')] },
  lore('b6b21d2e-b2dd-45af-b484-a68efd9828b1', ['acrobatics', 'stealth'], 'ratfolk_lore', 'Ratfolk Lore'),
  // Tinkering Fingers.
  ((r) => ({ entry_id: '32899a6f-de4e-41f3-9ccc-ad4840576df9', ...r, effects: [...r.effects, circumstance('skills.crafting', 1, { situation: 'to Repair an item when you have a repair toolkit' }),
    says('tinkering_fingers', 'Tinkering Fingers', 'You can Repair an item without using a repair toolkit without taking the –2 circumstance penalty, improvising tools from whatever you have at hand.')] }))(
    replaced(['crafting'], { already: true, text: 'If you are trained in Crafting from another source (from your background or class, for example), you instead become trained in a skill of your choice.' })),
  // Vicious Incisors.
  { entry_id: 'e77310ce-e7fd-4b2a-baf4-51cdbf322c23', nodes: { 'ancestry.jaws': { base: 1 }, [IMPROVED]: { base: 0 } }, effects: [improves(RATFOLK)],
    grants: [{ id: 'vicious-incisors', level: 1, ref: { id: 'pf2e:feat-attack:vicious_incisors' }, shown_while: IMPROVED }] },
  // Warren Navigator.
  ((r) => ({ entry_id: 'fc4f5e77-919e-4c3e-9635-576f2806793c', ...r, effects: [...r.effects, says('warren_navigator', 'Warren Navigator', "When you Sense Direction or attempt a roll against a quandary spell, you get a result one degree of success better than you rolled. You don't take a penalty to Sense Direction when you lack a compass.")] }))(
    replaced(['survival'], { text: 'If you would automatically become trained in Survival (from your background or class, for example), you become trained in another skill of your choice.' })),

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

  // Tripkee, p. 38.
  // Croak Talker, Fantastic Leaps, Jungle Strider, Long Tongue, Tenacious Net.
  { entry_id: 'c47377ff-7490-494b-a2cd-aede9f529256', effects: [says('croak_talker', 'Croak Talker', 'You can ask questions of, receive answers from, and use the Diplomacy skill with animals that are amphibians (most amphibians have the amphibious trait).')] },
  { entry_id: 'a2bc1924-9a4e-438d-8a97-74f4d1924e48', effects: [says('fantastic_leaps', 'Fantastic Leaps', 'When Leaping, increase the maximum distance you can Leap horizontally by 10 feet, and the maximum distance you can Leap vertically by 5 feet.')] },
  { entry_id: '8f552a40-8373-41d7-aa44-ddc08b946345', effects: [says('jungle_strider', 'Jungle Strider', "You ignore difficult terrain in forests and jungles. In addition, when you use the Acrobatics skill to Balance on narrow surfaces or uneven ground made of plant material, you aren't off-guard, and when you roll a success at one of these Acrobatics checks, you get a critical success instead.")] },
  { entry_id: '7e94226e-f01d-4f71-93cd-dab0d5ff8ea4', effects: [says('long_tongue', 'Long Tongue', 'When you use your tongue to deliver touch-range spells or perform very simple Interact actions, you can do so at a distance that is 5 feet beyond your usual reach.')] },
  { entry_id: 'a1dcb274-bf6d-4593-81e0-0fe61ef2aa1d', effects: [says('tenacious_net', 'Tenacious Net', 'The Athletics DC to Force Open or Escape your nets increases from 16 to 18. After a creature you grabbed with a net Escapes or Forces Open the net, stray strands of the net cling to the creature, causing them to remain off-guard until the beginning of their next turn.')] },
  // Nocturnal Tripkee.
  { entry_id: '2a003a67-77a3-43c2-9c88-79c9006d57e9', effects: [DARKVISION],
    not_encoded: ['Nocturnal Tripkee: "You can take this feat only at 1st level, and you can\'t retrain out of this feat or into this feat." The sheet doesn\'t check it'] },
  // Prodigious Climber: "If you have the stickytoe tripkee heritage, you instead gain a climb Speed of 20 feet."
  { entry_id: '0de60ce1-4525-4c0a-a652-4ed773264a0a', effects: [[10, 'if_off'], [20, 'if_on']].map(([value, when]) => ({ target: 'speed.climb', value, bonus_type: 'speed', [when]: [STICKYTOE] })) },
  lore('e9c54601-3eef-44e4-b64b-233e94c56c8f', ['nature', 'stealth'], 'tripkee_lore', 'Tripkee Lore', 'If you would automatically become trained in one of those skills, you instead become trained in a skill of your choice.'),
  familiarity('5df7e171-c884-4ebc-a5ef-2b2b792e9ed4', 'Tripkee Weapon Familiarity', 'tripkee', ['blowgun', 'dart', 'hatchet', 'scythe', 'shortbow']),

  // Dhampir, p. 43.
  // Enthralling Allure: "Its spell rank is equal to half your level rounded up", 1 more at every odd level.
  { entry_id: '0df5100a-2ad7-4b39-9616-4d5d7e396941', nodes: { 'innate.enthralling_allure': { base: 0 } },
    effects: [...[1, 3, 5, 7, 9, 11, 13, 15, 17, 19].map((level) => ({ target: 'innate.enthralling_allure', value: 1, level })),
      innateSpell('charm', 'divine', 1463, '28f057b5-aebf-48b6-b989-6a2be9029be9', 'da154951c0bfc5a4a5b3f289980026dd', { rank: 'innate.enthralling_allure' }),
      says('enthralling_allure', 'Enthralling Allure', "Its spell rank is equal to half your level rounded up, but it doesn't increase its duration or number of targets at 4th and 8th rank.")] },
  // Eyes of Night; the Duskwalker's Gravesight, p. 49.
  ...[['0d881ec9-3400-43d6-a879-66e7ab6349ed', 'Eyes of Night'], ['d189c1ce-dda3-44c5-b044-e2f889dd6219', 'Gravesight']].map(([entry_id, name]) => ({ entry_id, effects: [DARKVISION], not_encoded: [`${name}: ${AT_FIRST}`] })),
  { entry_id: 'e4269d0c-79aa-425b-bd51-20dba5e19599', grants: [{ id: 'fangs', level: 1, ref: { id: 'pf2e:feat-attack:dhampir_fangs' } }] },
  // Necromantic Physiology.
  { entry_id: '23e66f4e-47d8-46b1-a409-381c56a8d2d6', effects: [...SAVES.map((s) => circumstance(`saves.${s}`, 2, { against: 'diseases' })),
    ...better(SAVES, 'necromantic-physiology', 'If you roll a success on a saving throw against a disease, you get a critical success instead.', { traits: ['disease'] })],
    not_encoded: ["Necromantic Physiology: \"if you roll a critical failure on the save you get a failure instead\" isn't applied when you have another such ability"] },
  // Straveika.
  { entry_id: '68bdc810-165a-4ed9-87a9-f580e5576065', effects: [circumstance('perception', 1, { situation: 'to Sense Motive, and for your DC against attempts to Lie to you' })], not_encoded: [`Straveika: ${LINEAGE}`] },
  // Svetocher.
  ((r) => ({ entry_id: '25b5c184-2512-43ac-b99e-82f739c6ad12', ...r, not_encoded: ['Svetocher: "When you have the drained condition, calculate the penalty to your Fortitude saves and your Hit Point reduction as though the condition value were 1 lower." Drained takes its whole value on the sheet', `Svetocher: ${LINEAGE}`] }))(
    replaced(['diplomacy'], { text: 'If you would automatically be trained in it, you instead become trained in a skill of your choice.' })),
  // Undead Slayer: "equal to the number of weapon damage dice for the Strike", double against a vampire. Both are circumstance bonuses, so the higher counts.
  { entry_id: '64e8c871-1fdf-4336-b92c-d6201a7ef6f0', effects: [[1, 'undead creatures'], [2, 'undead creatures with the vampire trait']].map(([by, against]) => ({ target: 'strikes.*.*.damage.0.flat', where: { main: true }, compute: PER_DIE, args: { by }, bonus_type: 'circumstance', against })) },
  lore('1d9db11f-6e17-43d5-958d-8a47547c2b66', ['religion', 'society'], 'vampire_lore', 'Vampire Lore'),
  // Voice of the Night.
  { entry_id: 'f916aa53-1823-49bc-9e57-1d4534a9c1c1', effects: [circumstance('skills.diplomacy', 1, { situation: 'to Make an Impression on bats, rats, and wolves' }),
    says('voice_of_the_night', 'Voice of the Night', 'You can ask questions of, receive answers from, and use the Diplomacy skill with bats, rats, and wolves.')] },

  // Dragonblood, pp. 45-47. The exemplar is the heritage's choice; what it gives a feat is there.
  // Breath of the Dragon.
  { entry_id: DRAGONBLOOD.BREATH, not_encoded: ["Breath of the Dragon: it needs a draconic exemplar, which you choose on your heritage. The sheet doesn't ask for it, and doesn't work out the damage by level or the DC, the higher of your class DC and spell DC"] },
  // Draconic Aspect, and Deadly Aspect, which gives its attack deadly d8: each attack has a version with it.
  { entry_id: 'a6c64551-5239-42ce-9497-21b786c6db15', nodes: Object.fromEntries(ASPECTS.flatMap(([id]) => ['draconic', 'deadly'].map((v) => [`feat.{app}.${v}_${id}`, { base: 0 }]))),
    choices: [{ id: 'attack', level: 1, text: 'You gain your choice of one of the following unarmed attacks.', options: ASPECTS.map(([id, name]) => ({ id, name,
      effects: [['draconic', 'if_off'], ['deadly', 'if_on']].map(([v, when]) => ({ target: `feat.{app}.${v}_${id}`, value: 1, [when]: [DRAGONBLOOD.DEADLY] })) })) }],
    grants: ASPECTS.flatMap(([id]) => ['draconic', 'deadly'].map((v) => ({ id: `${v}-${id}`, level: 1, shown_while: `feat.{app}.${v}_${id}`, ref: { id: `pf2e:feat-attack:${v}_${id}` } }))),
    not_encoded: ["Draconic Aspect: \"You can select this feat only at 1st level, and you can't retrain into or out of this feat, nor can you change the type of attack you gained.\" The sheet doesn't check it"] },
  { entry_id: DRAGONBLOOD.DEADLY, effects: [says('deadly_aspect', 'Deadly Aspect', 'The unarmed attack you gained from Draconic Aspect gains the deadly d8 trait.')] },
  // Draconic Resistance.
  { entry_id: DRAGONBLOOD.RESISTANCE, nodes: DRAGONBLOOD.NODES, effects: [says('draconic_resistance', 'Draconic Resistance', 'Double this resistance against damage of that type dealt to you by dragons.')],
    choices: [{ id: 'damage', level: 1, count: { node: 'dragonblood.other_resistance' }, options: ['bludgeoning', 'acid', 'cold', 'fire', 'electricity', 'sonic'], effects: [resistance('{pick}')], // "can": its own type may be kept
      text: 'If your draconic exemplar is associated with bludgeoning, piercing, or slashing damage, instead of gaining resistance to that type you can choose acid, cold, fire, electricity, or sonic.' }],
    not_encoded: ["Draconic Resistance: it needs a draconic exemplar, which you choose on your heritage. The sheet doesn't ask for it"] },
  { entry_id: '4f7be117-3efe-4e25-a763-2cb42a57f9f1', effects: [SCENT],
    not_encoded: ["Draconic Scent: \"At their discretion, the GM might double this range if you're downwind from the creature or halve this range if you're upwind.\" The sheet shows 30 feet"] },
  { entry_id: 'bb64ca9c-5eeb-4703-a01c-867ab018c177', effects: [LOW_LIGHT_OR_DARK] },
  lore('38928cce-69d2-4c21-bfae-3431207479a0', ['diplomacy', 'intimidation'], 'dragon_lore', 'Dragon Lore'),
  // The four lineages.
  lineage('arcane', 'arcana', { grants: [{ id: 'arcane-sense', level: 1, feat_kind: 'skill', ref: { name: 'Arcane Sense', entry_id: '373aef72-ada1-4d49-9d9f-1f1b2b497e35', game_id: 'eec99f2d8b4c118a788b6387061e7144', version: '1.0', book: 'Player Core', page: 252 } }] }),
  lineage('divine', 'religion', { effects: [circumstance('perception', 1, { situation: 'for initiative' })],
    lines: ["Divine Dragonblood: its +1 also counts when you roll a skill for initiative, such as Stealth; it's shown on Perception only"] }),
  lineage('occult', 'occultism', { grants: [{ id: 'oddity-identification', level: 1, feat_kind: 'skill', ref: { name: 'Oddity Identification', entry_id: '64c5a043-0839-4b53-9d32-9af5af07ccc2', game_id: '716b99aecb69307498ed085ffd195bff', version: '1.0', book: 'Player Core', page: 259 } }] }),
  lineage('primal', 'nature', { effects: [says('primal_dragonblood', 'Primal Dragonblood', 'You can use Nature to Sense Direction and Subsist in the wilds.')] }),
  // Scaly Hide: "The item bonus to AC from these scales is cumulative with" the item bonuses you can have in no armor, so it has no type here.
  { entry_id: '556ac79e-cd5f-446f-91d1-02ad83c1468e', effects: [...[1, 5].map((level) => ({ target: 'ac', compute: UNLESS_NODE, args: { node: 'armor.suit', value: 1 }, level })), { target: 'ac', compute: DEX_LOST, args: { cap: 3, suit: false }, bonus_type: 'dex_cap' },
    ...[1, 5].map((level, i) => ({ target: 'armor.cumulative', compute: UNLESS_NODE, args: { node: 'armor.suit', value: i + 1 }, bonus_type: 'item', level })),
    // Mountain Stance's +4 is an item bonus too, and the higher counts: in it, the scales' comes off.
    ...[1, 5].map((level) => ({ compute: UNLESS_NODE, args: { node: 'armor.suit', value: -1 }, level, target: 'ac', situation: 'in Mountain Stance', if_on: [MOUNTAIN_STANCE] })),
    says('scaly_hide', 'Scaly Hide', "The item bonus to AC from these scales is cumulative with armor potency runes on your explorer's clothing, the mystic armor spell, or bands of force.")],
    not_encoded: [`Scaly Hide: ${AT_FIRST}`] },
  // Traditional Resistances.
  { entry_id: '1578024c-dcdb-4114-ba91-ef7b414aae63', effects: Object.entries(DRAGONBLOOD.LINEAGES).flatMap(([tradition, feat]) => [[1, `${tradition} spells and other ${tradition} magical effects`], [2, `${tradition} sleep and paralysis effects`]]
    .flatMap(([value, against]) => ['ac', ...SAVES.map((s) => `saves.${s}`)].map((target) => ({ target, value, bonus_type: 'status', against, if_on: [feat] })))) },

  // Duskwalker, pp. 48-49.
  // Chance Death and Deliberate Death: reactions, read from print.
  ...[['be0dcd40-595b-4fef-9712-0cc47fc0c660', 'Chance Death'], ['dd9f067f-cd89-407a-b5aa-1bd5b37f98f5', 'Deliberate Death']].map(([entry_id, name]) => ({ entry_id, not_encoded: [`${name}: ${AT_FIRST}`] })),
  lore('0550e5e2-6546-4701-af02-b373b30d1480', ['medicine', 'religion'], 'boneyard_lore', 'Boneyard Lore'),
  familiarity('29fcd3e3-d7a4-47d8-898b-be5cb5ff40a7', 'Duskwalker Weapon Familiarity', undefined, ['bo_staff', 'longbow', 'composite_longbow', 'scythe', 'staff']),
  // Ghost Hunter.
  { entry_id: '78dfac19-3f6a-4ad0-b231-e867186ecfd1', effects: [says('ghost_hunter', 'Ghost Hunter', 'Your weapon and unarmed Strikes against incorporeal creatures become magical. If they are already magical, they instead gain the effects of a ghost touch property rune.')] },
  // Lifesense.
  { entry_id: 'bb4bdb52-3b75-414d-8b54-c3cf6bc5d9df', effects: [{ target: 'senses', op: 'add', entry: { id: 'lifesense', name: 'Lifesense', acuity: 'imprecise', range: 10 } }] },
  // Spirit Soother.
  { entry_id: '8ddf92df-963f-49df-b1d8-0990d6d5a7a7', effects: [circumstance('skills.*', 1, { situation: 'to disable haunts' }),
    says('spirit_soother', 'Spirit Soother', "Even if you aren't Searching, you can attempt a check to find haunts that normally require you to be Searching. You still need to meet any other requirements to find the haunt.")] },
  // Ward Against Corruption.
  { entry_id: '872670e4-13a8-4c60-833c-f09ffbaf82d2', effects: [[1, 'death effects'], [1, 'diseases'], [1, 'effects from undead or sahkils'], [2, "an undead or sahkil's death effect or disease"]].flatMap(([value, against]) => SAVES.map((s) => circumstance(`saves.${s}`, value, { against }))) },

  // Level 9 (fc82.99). Catfolk, p. 11, and the Dhampir's Bloodletting Fangs and Night Magic, p. 43.
  { entry_id: '39c7d743-af81-4839-8476-18f338ae8620', effects: [says('aggravating_scratch', "Aggravating Scratch", "Your claw Strikes deal an additional 1d4 persistent poison damage on a critical hit.")] },
  { entry_id: '0b1666d8-6e9c-410b-9b12-6d7df086798a', effects: [says('evade_doom', "Evade Doom", "When you would gain the doomed condition, you can attempt a DC 17 flat check. On a success, you don't gain the doomed condition.")] },
  { entry_id: '6e63bae6-8108-4efe-85b6-039f110329d3', effects: [says('bloodletting_fangs', "Bloodletting Fangs", "Your fangs Strikes deal an additional 1d4 persistent bleed damage on a critical hit.")] },
  { entry_id: '3f09cbe7-77b4-41e3-9230-2ddca69710b4', effects: [innateSpell('animal form', 'divine', 1440, '4f3a406e-2861-4f5a-9108-325b1a9a01e0', '50751aecf7833c6f7a93b7e8ce51fde3', { rank: 2 }), innateSpell('mist', 'divine', 1606, '8952a542-12b2-47d0-b84c-2b2de6dec976', '66de72999b2f8e9f2e7ed4f62a197685', { rank: 2 }), says('night_magic', 'Night Magic', 'Your animal form is wolf only, using the statistics for a canine.')] },
  // Hobgoblin, p. 15. Fell Rider's training has a level, so a mature companion's increase ("if it was already trained ... from its type") isn't on top of it.
  { entry_id: '461a33f2-9565-4b48-a399-bd0aaaae01fd', companion: { effects: [{ target: 'rank.skills.intimidation', op: 'rank', value: 1, level: 9 }] }, effects: [says('fell_rider', "Fell Rider", "If your animal companion uses Support while serving as your mount, it grants you the effects of the Aid reaction on your first Intimidation check to Demoralize on the same turn, even though it can't take reactions.")] },
  { entry_id: '39fbc20a-3a17-440d-a660-89e6f61dffe0', effects: [says('squad_tactics', "Squad Tactics", "If an enemy is within reach of you and at least two of your allies, that enemy is off-guard to you.")] },
  // Kholo, p. 19. Breath Like Honey's bonus takes the place of Sweetbreath Kholo's.
  { entry_id: 'd9162365-e7b6-4d9d-ab94-0727c63e0ceb', effects: [circumstance('skills.diplomacy', 2, { situation: 'to Make an Impression if the target can smell your breath' }), innateSpell('enthrall', 'occult', 1516, '6d382a39-588a-4ace-9006-bd290154eed2', '7e6f47caabd13cf8245b8775e57b6365', { rank: 3 }),
    says('breath_like_honey', 'Breath Like Honey', "Your enthrall has a range of 30 feet and the olfactory trait instead of the auditory trait. Targets don't gain any circumstance bonus for disagreeing with you.")] },
  { entry_id: '71153d93-a430-4152-8626-1bc4d51ccf86', effects: [innateSpell('augury', 'occult', 1445, '2d7cb3da-ace3-40c9-80c6-da631c2db3ef', '4797eb73fc3547246643790d631448a2', { rank: 2, uses: 2 })] },
  { entry_id: '39c83a6e-a535-4bcb-bf7c-e1d09049a540', grants: [{ id: 'battle-cry', level: 1, feat_kind: 'bonus', ref: PC('Battle Cry', '9317fea5-432a-433f-a1d4-a63d417779c3', 'ea9a8b57705db3b8d60460c19260913c', 252) }], effects: [says('laughing_kholo', "Laughing Kholo", "You don't take a penalty when you attempt to Demoralize a creature that doesn't understand your language.")] },
  // Kobold, p. 23. Close Quarters. Between the Scales: the backstabber trait's damage (p. 282). Evolved Spellhorn: one spell of each rank.
  { entry_id: '1c3e823d-0e18-4635-b155-75cbcaa37648', effects: [says('close_quarters', "Close Quarters", "If you're Small or smaller, you can end your movement in the same square as a Small or smaller ally. No more than two creatures can share the same space when using this ability or a similar one.")] },
  { entry_id: '99c7bee0-7fe8-4a9a-89e7-e22dccf4c330', effects: [says('between_the_scales', "Between the Scales", "When you Strike an off-guard creature using a melee weapon or unarmed attack that has the agile and finesse traits, it gains the backstabber trait.")] },
  { entry_id: '2c04b104-246e-46c6-abae-8d3c2b84f168', choices: [1, 2].map((rank) => ({ id: `spell-${rank}`, level: 1, adds: { list: 'spells.innate', entry: { id: 'spellhorn:{id}', tradition: 'arcane', rank } },
    from: { type: 'spell', traits: ['arcane'], not_traits: ['focus', 'cantrip', 'uncommon', 'rare', 'unique'], level: { min: rank, max: rank } }, text: `Choose one common ${rank === 1 ? '1st' : '2nd'}-rank arcane spell. You can cast it once per day as an arcane innate spell.` })) },
  // Lizardfolk, p. 27.
  { entry_id: '15898105-7974-4b9e-a5b5-87d012d3308c', effects: [says('dangle', "Dangle", "You can hang by your tail from any suitable anchor point, such as a tree branch, balcony, or rocky outcropping (subject to the GM's discretion), typically while climbing. While hanging, you have free use of all your other limbs, so you can perform tasks that require both hands, such as firing a bow or swinging a greatsword.")] },
  { entry_id: '6027de5a-d5c3-48ec-a8d0-d2058d215cd1', effects: [{ target: 'strikes.*.*.damage', op: 'append', value: { count: 1, die: 6, type: 'bleed' }, where: { weapon: 'claw' }, situation: 'with Hone Claws, the next claws Strike that hits' }] },
  { entry_id: '7dcf3878-f891-4ff3-9f79-a7e16221bce6', effects: [says('terrain_advantage', "Terrain Advantage", "Non-lizardfolk creatures in difficult terrain are off-guard to you. If you have a swim Speed, non-lizardfolk creatures that are in water and lack a swim Speed are also off-guard to you.")] },
  // Ratfolk, p. 31.
  { entry_id: 'c116cb53-d5c3-4bb5-a781-ec891b48e7b9', effects: [says('overcrowd', "Overcrowd", "As long as you are Small, you can end your movement in the same square as a Small ally. Only two creatures total can share the same space when using this ability or a similar one.")] },
  { entry_id: '83c9ecef-48cd-4d70-b8f8-83b9488eb82c', effects: [says('big_mouth', "Big Mouth", "Instead of storing up to four items of Light Bulk in your cheek pouches, you can store up to 1 Bulk worth of items. The maximum size of a given item is unchanged.")] },
  { entry_id: '1f98375a-2bcf-4b8d-a094-55199941bdd9', grants: [['prescient-consumable', PC('Prescient Consumable', 'bfe652fa-9e90-48ef-afc0-0309261473bb', '113c1985985446813e466e18d234ee16', 260)], ['prescient-planner', PC('Prescient Planner', '6d12c44c-cec8-4b42-964c-9a9e23422527', '7addaabc49d0b68b6a4573139f28f3af', 260)]].map(([id, ref]) => ({ id, level: 1, feat_kind: 'bonus', ref })),
    effects: [says('uncanny_cheeks', 'Uncanny Cheeks', "You always withdraw the objects from your cheek pouches. This means the object you retrieve must fit in your cheek pouches; this is generally an item of negligible Bulk unless you also have the Cheek Pouches feat.")] },
  // Tengu, p. 35.
  { entry_id: 'a259b9d0-c8fb-474a-b672-0161e4843229', effects: [{ target: 'speed.fly', value: 20, bonus_type: 'speed' }] },
  { entry_id: '3aef1617-5d8a-44b8-b9c7-cec4601389a8', effects: [says('wind_gods_fan', "Wind God's Fan", "You can use the Wave Fan activation one additional time per day. Add a 3rd-rank wall of wind spell to the spells contained within your fan.")] },
  // Tripkee, p. 39. Moisture Bath's resistances are a switch.
  { entry_id: '17fd4d80-380e-46a8-b074-14686e544467', effects: ['fire', 'cold'].map((type) => ({ ...resistance(type), situation: 'for 1 minute after Moisture Bath' })) },
  { entry_id: '58ca7c33-0f64-4861-aa10-fb4b2fa90993', effects: [says('tongue_tether', "Tongue Tether", "Your tongue can momentarily latch on as readily as your hands. So long as you can freely open your mouth, you do not need free hands in order to Disarm, Grab an Edge, Reposition, or Trip. If you have the Long Tongue feat, you can Disarm, Grab an Edge, Reposition, and Trip with your tongue at a distance that is 5 feet beyond your normal reach.")] },
  // Dragonblood, p. 47. Formidable Breath changes the shape the exemplar's line gives (heritage/player_core_2.js).
  { entry_id: DRAGONBLOOD.FORMIDABLE, effects: [says('formidable_breath', 'Formidable Breath', 'The area of your Breath of the Dragon increases to 30 feet for a cone or 60 feet for a line, and the damage dice are d6s instead of d4s.')] },
  { entry_id: 'b18e0f0b-164a-47b4-94db-5ceccb9f3e7b', effects: [{ target: 'speed.fly', value: 20, bonus_type: 'speed' }] },
  // Duskwalker, p. 49.
  { entry_id: 'cc59db0b-3711-41ff-ad30-846aa3dfe913', effects: [innateSpell('augury', 'divine', 1445, '2d7cb3da-ace3-40c9-80c6-da631c2db3ef', '4797eb73fc3547246643790d631448a2', { rank: 2 }), innateSpell('peaceful rest', 'divine', 1625, '52ef6218-7245-4e5d-bc9f-13191e36ed7c', '371349b31233ad3bf519606c983973f9', { rank: 2 })] },
  { entry_id: '7411b461-d3ce-4177-92df-0734def977b4', effects: [...[['void', 'living creatures'], ['vitality', 'undead']].map(([type, against]) => ({ target: 'strikes.*.*.damage', op: 'append', id: `quietus_${type}`, value: { count: 0, die: 0, flat: 1, type }, against })),
    says('quietus_strikes', 'Quietus Strikes', 'All your weapon and unarmed Strikes are magical.')],
    not_encoded: ['Quietus Strikes: "The extra damage increases to 2 if the Strike has a +3 potency rune." The sheet shows 1'] },
];
