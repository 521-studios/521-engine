// The ancestry feats of the Dwarf, Gnome, Goblin, Halfling, Leshy, Orc, Aiuvarin, Changeling, Dromaar and Nephilim, levels 1 to 10 (Player Core
// pp. 43-83, fc82.97, fc82.99). The elf's and human's are in fighter_human_elf.js. Each was read in full; those that need nothing on the sheet are in review/no_rules.js.
import { ANCESTRY_RULES } from '../../ancestries.js';
import { ALREADY_TRAINED, PER_DIE } from '../../modules.js';
import { UNBURDENED_IRON } from '../../armor.js';
import { BURN_IT } from '../../strikes.js';
import { FAMILIAR, familiarity, innateCantrip, WELLSPRING_TRADITION, WELLSPRING_GNOME } from '../../rules.js';

const { SAVES, circumstance, says, trained, instead, better, ADDITIONAL_LORE, replaced, lore, innateSpell } = ANCESTRY_RULES;
// Trained with no rule of its own for a skill you have already: before the class, if it's the 1st-level feat, so the class's rule counts it.
const early = (skill) => [trained(skill), { target: `skills.before_class.${skill}`, op: 'rank', value: 1, taken_by: 1 }];
const bonusFeat = (id, r, more = {}) => ({ id, level: 1, feat_kind: 'bonus', ...more, ref: r });
const attack = (id, more = {}) => ({ id: id.replaceAll('_', '-'), level: 1, ...more, ref: { id: `pf2e:feat-attack:${id}` } });
const DARKVISION = { target: 'senses', op: 'add', entry: { id: 'darkvision', name: 'Darkvision' } };
const innate = (name, aonid, entry_id, game_id, tradition) => ({ target: 'spells.innate', op: 'add', entry: { id: `${tradition}:${name}`, name, tradition, rank: 1, aonid, ref: { game_id, entry_id, version: '1.0' } } });
// A spell from a gnome feat: primal, or a Wellspring Gnome's chosen tradition.
const PRIMAL_UNLESS_CHOSEN = { target: WELLSPRING_TRADITION, op: 'add', entry: { id: 'primal' }, if_off: [WELLSPRING_GNOME] };
const gnomeSpell = (name, aonid, entry_id, game_id) => ({ target: 'spells.innate', op: 'add', entry: { id: `gnome:${name.replaceAll(' ', '_')}`, name, tradition: { list: WELLSPRING_TRADITION }, rank: 2, aonid, ref: { game_id, entry_id, version: '1.0' } } });
const STONEMASONS_EYE = 'c971ce3e-ceb9-49b5-bd6e-417d82720e75';
const GUTSY = '23ee24be-b683-4c07-bdfb-d8088f867ac3';
const ROOT_LESHY = '75485a69-139c-4a8c-912f-867170f8acd9';
const ref = (name, entry_id, game_id, page) => ({ name, entry_id, game_id, version: '1.0', book: 'Player Core', page });
const ASSURANCE = ref('Assurance', 'a0d9e06f-9aa6-48e8-8c1e-304503884162', 'ef8c7da1f588b0d76d0816f299434f1a', 252);
const SHAMELESS_REQUEST = ref('Shameless Request', 'b2c59ed6-4980-4296-a912-9cc85ae9bb85', '0aa4dcaf3202da46037c5bb4834e35c4', 262);
const IMPRESSIVE_PERFORMANCE = ref('Impressive Performance', 'd35e8c02-93b8-4803-a3a5-b31531f16557', '9c05af03bc5749971c8b652c515e1e09', 256);
const CHARMING_LIAR = ref('Charming Liar', '906e0288-b225-47d4-a8d7-f0b23c57d08e', 'dc4949afaa233919c9a73a9e9b9353d4', 253);
const MULTILINGUAL = ref('Multilingual', 'c31c2ef7-4ef7-40f5-8683-cf1382457bb6', '065409066e98dc60242c057bba0cb9e7', 258);
const DIEHARD = ref('Diehard', '3885f116-af47-4f6b-b236-50ad6e8860f4', '7997399761c0c033bf148403c9380631', 254);
const LIE_TO_ME = ref('Lie to Me', '496ae2b7-edac-4ebf-bcad-521c6caee02b', 'ad18639fb92f1975fc700cd9c84b8bbd', 258);
const STEADY_BALANCE = ref('Steady Balance', '74efa557-c617-4b86-b36c-fc2fb1d97122', '8c89b32e0d30bc63004fb74e2f95d521', 263);
const ADOPTED_ANCESTRY = ref('Adopted Ancestry', '8c341888-6206-455c-bd9e-bc1249e2388d', 'c3a3b9c3f73a60b0dc7cab4bc10a55f1', 252);
const RIDE = ref('Ride', '86462661-9423-4541-aeda-34e37b8ce5b7', '0c411b2d906f9494c40d07506e767b63', 261);

const BESTIAL = [['claw', 'Claw'], ['hoof', 'Hoof'], ['jaws', 'Jaws'], ['tail', 'Tail']];

// When print lets you take or retrain a feat, which the sheet doesn't check: a line on each. The Lineage trait's goes on every lineage feat.
const LINEAGE = 'You can have only one lineage feat. You can select a lineage feat only at 1st level, and you can’t retrain into or out of these feats.';
const LIMITS = {
  '1e2ca468-5d59-484d-970b-4b45398b1038': ['Tusks', 'You can take this feat only at 1st level, and you can’t retrain into this feat. You can retrain out of this feat only through drastic measures, such as breaking, filing, or extracting your tusks.'],
  'e89f889f-bd9d-47e4-ad0f-736c5a2c5c69': ['Hag Claws', 'You can select this feat anytime you would gain an ancestry feat, but you can’t retrain out of it.'],
  '48c34bb3-61b6-487b-9f7c-867727d00a74': ['Orc Sight', 'You can take this feat only at 1st level, and you can’t retrain out of this feat or into this feat.'],
  '8c775aad-8a0a-41de-a833-a7f40916b376': ['Elf Atavism', 'You can take this feat only at 1st level, and you can’t retrain out of this feat or into this feat.'],
  'c76e4b21-c24d-49df-b56e-186526680584': ['Bestial Manifestation', 'You can select this feat only at 1st level, and you can’t retrain into or out of this feat, nor can you change the type of attack you gained.'],
  'ace327eb-b0d4-4745-8155-1da1ed639c21': ['Angelkin', LINEAGE],
  '98decaf0-3fb6-4117-8e8f-cbcd806a022d': ['Brine May', LINEAGE],
  '28d8e328-5778-4f9e-805e-839884fe93a6': ['Callow May', LINEAGE],
  '6542c2b8-76ab-4952-ad49-e21d13e09ad6': ['Dream May', LINEAGE],
  '19d418de-b70b-4afe-ba4f-61506ba81dda': ['Grimspawn', LINEAGE],
  '7db31b37-81b4-442f-a474-8354348cbd3a': ['Hellspawn', LINEAGE],
  'eae9b7ad-207d-4128-9f73-3aa223c9548a': ['Lawbringer', LINEAGE],
  'ea5b1578-ce74-4005-9307-96bbb0b2add7': ['Musetouched', LINEAGE],
  '152a3471-80b4-4551-9c23-9b46b6091649': ['Pitborn', LINEAGE],
  'babf6293-74ec-49ca-9874-df9f2acb5d94': ['Slag May', LINEAGE],
};
const limited = (r) => { const [name, text] = LIMITS[r.entry_id] ?? []; return name ? { ...r, not_encoded: [...(r.not_encoded ?? []), `${name}: "${text}" The sheet doesn't check it`] } : r; };

export default [
  // Dwarf, pp. 43-44.
  // Dwarven Doughtiness.
  { entry_id: '6c2de867-1a24-431c-b410-3917b0bb5d96', effects: [says('dwarven_doughtiness', 'Dwarven Doughtiness', 'At the end of your turn, reduce your frightened condition by 2 instead of 1.')] },
  lore('59c2614c-f5a1-4089-a06c-dcb2c029c19d', ['crafting', 'religion'], 'dwarf_lore', 'Dwarf Lore'),
  familiarity('4e9577af-9ec4-4f68-b7b8-c5b16b6ce74d', 'Dwarven Weapon Familiarity', 'dwarf', ['battle_axe', 'pick', 'warhammer']),
  // Mountain Strategy: +1, or "equal to the number of weapon dice" if more. Both are circumstance bonuses, so the higher counts; a blowgun has no die.
  { entry_id: 'f46e9d63-db71-461f-9baf-45b4d8298694',
    effects: [{ against: 'creatures with the giant, goblin, hryngar, or orc trait' }, { situation: 'against a creature that critically hit and damaged you in the last minute' }]
      .flatMap((when) => [{ value: 1 }, { compute: PER_DIE, args: { by: 1 } }].map((by) => ({ target: 'strikes.*.*.damage.0.flat', where: { main: true }, ...by, bonus_type: 'circumstance', ...when }))),
    not_encoded: ['Mountain Strategy: "Your GM can add appropriate creature traits to the ancestral foes list if your character is from a community that commonly fights other types of enemies." The switch names the printed ones'] },
  // Rock Runner.
  { entry_id: '1b06d434-7ad3-465e-a89c-e069e3021493', effects: [says('rock_runner', 'Rock Runner', "You can ignore difficult terrain caused by stone (such as rubble or gravel) and uneven ground made of stone and earth. In addition, when you use the Acrobatics skill to Balance on narrow surfaces or uneven ground made of stone or earth, you aren't off-guard, and when you roll a success at one of these Acrobatics checks, you get a critical success instead.")] },
  // Stonemason's Eye: the feat it gives instead is a pick, so the sheet lists it; its specialty is the player's to set.
  { entry_id: 'c971ce3e-ceb9-49b5-bd6e-417d82720e75',
    nodes: { 'feat.{app}.replaced': { base: 0 } },
    effects: [trained('crafting'), { target: 'feat.{app}.replaced', compute: ALREADY_TRAINED, args: { skills: ['crafting'] } },
      circumstance('perception', 2, { situation: 'to notice unusual stonework' }),
      says('stonemasons_eye', "Stonemason's Eye", "Your +2 circumstance bonus to notice unusual stonework applies to checks to discover mechanical traps made of stone or hidden within stone. If you aren't using the Seek action or searching, the GM automatically rolls a secret check for you to notice unusual stonework anyway. This check doesn't gain your normal circumstance bonus.")],
    choices: [{ id: 'specialty', level: 1, feat_kind: 'bonus', count: { node: 'feat.{app}.replaced' }, from: { type: 'feat', names: ['Specialty Crafting'] },
      text: "If you're already trained in Crafting, you instead gain the Specialty Crafting skill feat for stonemasonry." }] },
  // Unburdened Iron: armor's Speed penalty reads it (pf2e/armor.js).
  { entry_id: UNBURDENED_IRON, effects: [],
    not_encoded: ['Unburdened Iron: "any time you\'re taking a penalty to your Speed for some other reason (such as from the encumbered condition or from a spell), deduct 5 feet from the penalty". Only armor\'s own Speed penalty is taken off on the sheet. Hindering armor\'s –5 is separate and stays; whether this takes 5 feet off it is your GM\'s call'] },
  // Defy the Darkness.
  { entry_id: '350b80c3-e6b3-45f0-a2b7-ce004e52366a', effects: [{ target: 'senses', op: 'add', entry: { id: 'greater_darkvision', name: 'Greater Darkvision' } },
    says('defy_the_darkness', 'Defy the Darkness', "You can't cast spells with the darkness trait, use item activations with the darkness trait, or use any other ability with the darkness trait.")] },

  // Gnome, p. 52.
  // Animal Accomplice.
  { entry_id: '4a4f10ee-d425-44a9-b042-8ca873ff2434', grants: [{ id: 'familiar', level: 1, ref: FAMILIAR }] },
  // Animal Elocutionist.
  { entry_id: '5ae505b1-9682-4da3-98b3-b43a5b003b60', effects: [circumstance('skills.diplomacy', 1, { situation: 'to Make an Impression on animals' }),
    says('animal_elocutionist', 'Animal Elocutionist', 'You can ask questions of, receive answers from, and use the Diplomacy skill with animals. In most cases, wild animals will give you time to make your case.')] },
  // Fey Fellowship.
  { entry_id: 'e4e66d7d-3f75-4c4d-9b99-a1f45eebc7cd', effects: [...['perception', ...SAVES.map((s) => `saves.${s}`)].map((n) => circumstance(n, 2, { against: 'fey' })),
    { target: 'skills.diplomacy', value: -5, situation: 'to Make an Impression on a fey immediately' },
    says('fey_fellowship', 'Fey Fellowship', 'Whenever you meet a fey creature in a social situation, you can immediately attempt a Diplomacy check to Make an Impression on that creature rather than needing to converse for 1 minute. You take a –5 penalty to the check. If you fail, you can engage in 1 minute of conversation and attempt a new check at the end of that time rather than accepting the failure or critical failure result.')] },
  // First World Magic: primal, or a Wellspring Gnome's chosen tradition.
  { entry_id: '28c2187d-dbe7-4d2a-8447-e386d19050af', nodes: { [WELLSPRING_TRADITION]: { list: true } },
    effects: [PRIMAL_UNLESS_CHOSEN],
    choices: [innateCantrip('primal', 'Choose one cantrip from the primal spell list. You can cast this spell as a primal innate spell at will.', { list: WELLSPRING_TRADITION })] },
  // Gnome Obsession.
  { entry_id: 'a8f350c1-c35e-4973-98a6-a4a62b5c6bfc', choices: [{ id: 'lore', level: 1, new: 'skill', text: 'Choose the Lore of your obsession. You can retrain Gnome Obsession to a different Lore subcategory in 1 day of downtime.', effects: [] }],
    grants: [{ id: 'additional-lore', level: 1, feat_kind: 'bonus', answers: { lore: { pick: '{app}/lore' } }, ref: ADDITIONAL_LORE },
      { id: 'assurance', level: 1, feat_kind: 'bonus', answers: { skill: { pick: '{app}/lore' } }, ref: ASSURANCE }] },
  familiarity('678984c8-9759-4727-9b05-b10fa5f5070f', 'Gnome Weapon Familiarity', 'gnome', ['glaive', 'kukri'], 'kukris and '),
  // Illusion Sense.
  { entry_id: 'b46eabf5-2b43-472b-99ab-5b309e63c696', effects: [...['perception', 'saves.will'].map((n) => circumstance(n, 1, { against: 'illusions' })),
    says('illusion_sense', 'Illusion Sense', "When you come within 10 feet of an illusion that can be disbelieved, the GM rolls a secret check for you to disbelieve it, even if you didn't spend an action to Interact with the illusion.")] },

  // Goblin, pp. 56-57.
  // Burn It!: a bomb's Strike, and any Strike's persistent fire damage, reads it (pf2e/strikes.js).
  { entry_id: BURN_IT, effects: [], not_encoded: ['Burn It!: "Your spells and alchemical items that deal fire damage gain a status bonus to damage equal to half the spell\'s rank or one-quarter the item\'s level (minimum bonus +1). You also gain a +1 status bonus to any persistent fire damage you deal." Only Strikes, bombs among them, have it on the sheet, and not their splash damage'] },
  // Junk Tinker and Very Sneaky.
  { entry_id: '73fcec9c-c591-46d6-be13-720a7934e671', effects: [says('junk_tinker', 'Junk Tinker', "When using the Crafting skill to Craft, you can make level 0 items, including weapons and armor, out of junk. This reduces the Price to one-quarter the usual amount but always results in a shoddy item. Shoddy items normally give a penalty, but you don't take this penalty when using shoddy items you made (nor does the worse check penalty of shoddy armor you made apply to you). You can also incorporate junk to save money while you Craft any item. This grants you a discount on the item as if you had spent 1 additional day working to reduce the cost, but the item is obviously made of junk. At the GM's discretion, this might affect the item's resale value depending on the buyer's tastes.")] },
  { entry_id: '15312e57-be83-4dc4-b4ec-9f08a4cc163d', effects: [says('very_sneaky', 'Very Sneaky', "You can move 5 feet farther when you take the Sneak action, up to your Speed. In addition, as long as you continue to use Sneak actions and succeed at your Stealth check, you don't become observed if you don't have cover or greater cover and aren't concealed at the end of the Sneak action, as long as you have cover or greater cover or are concealed at the end of your turn.")] },
  // City Scavenger: +2 with the Irongut heritage.
  { entry_id: 'cdcf6cb6-3e3e-45fc-8516-fa55b154ae1f', effects: [...['society', 'survival'].flatMap((s) => [[1, 'if_off'], [2, 'if_on']]
    .map(([value, when]) => circumstance(`skills.${s}`, value, { situation: 'to Subsist, and to Earn Income while you Subsist in a city', [when]: ['7a03354e-0396-4df6-9c95-30b222cd0dbb'] }))),
    says('city_scavenger', 'City Scavenger', 'You can use Society or Survival when you Subsist in a settlement. When you Subsist in a city, you can Earn Income using Society or Survival at the same time, without spending any additional days of downtime.')] },
  lore('394a76fb-900a-4861-b8fc-fbe89747cad8', ['nature', 'stealth'], 'goblin_lore', 'Goblin Lore'),
  familiarity('19bd98f9-0b34-42ba-8594-3e6eac8ced4b', 'Goblin Weapon Familiarity', 'goblin'),
  // Rough Rider.
  { entry_id: 'a49ccf14-88dc-462a-bb21-10d4d7f022dc', effects: [circumstance('skills.nature', 1, { situation: 'to Command an Animal, a goblin dog or wolf mount' })],
    grants: [{ id: 'ride', level: 1, feat_kind: 'bonus', ref: RIDE }],
    not_encoded: ['Rough Rider: "If you gain a wolf as an animal companion, it gains the mount special ability (and if you gain an ability that grants you an animal companion with the mount special ability, you can choose a wolf)." Not on the sheet'] },
  // Vandal.
  { entry_id: '8b0e1e12-8e94-4d0b-96ac-17e58220e41c', ...((r) => ({ ...r, effects: [...r.effects,
    says('vandal', 'Vandal', "Whenever you hit with a Strike against a trap or an unattended object, you ignore the first 5 points of the object's Hardness.")] }))(replaced(['thievery'])) },

  // Halfling, pp. 60-61.
  // Distracting Shadows.
  { entry_id: '4b3611fc-a441-42bf-bce2-db615d8eebba', effects: [says('distracting_shadows', 'Distracting Shadows', "You can use creatures that are at least one size larger than you (usually Medium or larger) as cover for the Hide and Sneak actions, though you still can't use such creatures as cover for other uses, such as the Take Cover action.")] },
  // Folksy Patter.
  { entry_id: 'dbda13e5-6bdc-4069-a3df-1e04f2af20aa', effects: [says('folksy_patter', 'Folksy Patter', 'Using slang, jokes, halfling loanwords, and the like, you convey a simple message consisting of three basic words (such as "Danger assassin flee" or "Meet me moonrise"). Your intended listener can attempt a DC 20 Perception check to discern the message. This DC is reduced by 5 if the listener is a halfling or has Folksy Patter, or by 10 if both apply. Eavesdroppers can also attempt a Perception check against your Deception DC to discern your meaning. Any bonuses or penalties to Perception checks to Sense Motive apply to checks to understand Folksy Patter.')] },
  lore('511f01db-c741-484f-b30b-5f7affd3d04b', ['acrobatics', 'stealth'], 'halfling_lore', 'Halfling Lore'),
  familiarity('2043404e-4c30-4c7b-bfd5-f47ef9e33664', 'Halfling Weapon Familiarity', 'halfling', ['sling', 'shortsword']),
  // Prairie Rider.
  { entry_id: '2e577a81-47ae-40f9-9cf1-708f7132f5ae', ...((r) => ({ ...r, effects: [...r.effects, circumstance('skills.nature', 1, { situation: 'to Command an Animal, a traditional halfling mount such as a pony or riding dog' })] }))(replaced(['nature'])) },
  // Sure Feet.
  { entry_id: '7b7f564e-7025-425f-8f57-2cd1110215e1', effects: [says('sure_feet', 'Sure Feet', "If you roll a success on an Acrobatics check to Balance or an Athletics check to Climb, you get a critical success instead. You're not off-guard when you attempt to Balance or Climb.")] },
  // Titan Slinger: a die size is 2 more.
  { entry_id: '59a69b1e-83f2-48d3-a965-63dc409f9b88', effects: [{ target: 'strikes.*.*.damage.0.die', value: 2, bonus_type: 'die_step', where: { group: 'sling', main: true }, against: 'Large or larger creatures' }] },
  // Unfettered Halfling.
  { entry_id: '6f7580e4-2d28-448b-a16b-a4eda6fdc817', effects: [
    ...better(SAVES, 'unfettered-halfling', 'Whenever you roll a success on a saving throw against an effect that would impose the grabbed, immobilized, or restrained condition on you, you get a critical success instead.', { against: 'effects that would make you grabbed, immobilized, or restrained' }),
    says('unfettered_halfling', 'Unfettered Halfling', 'Whenever you roll a success on a check to Escape, you get a critical success instead. Whenever a creature rolls a failure on a check to Grapple you, it gets a critical failure instead.')] },
  // Watchful Halfling.
  { entry_id: '1e138379-a2d8-40bd-8d8f-c281afd91349', effects: [circumstance('perception', 2, { situation: 'to Sense Motive, to notice enchanted or possessed characters' }),
    says('watchful_halfling', 'Watchful Halfling', "If you aren't actively using Sense Motive on an enchanted or possessed character, the GM rolls a secret check, without your usual circumstance bonus, for you to potentially notice the enchantment or possession anyway. In addition to using it for skill checks, you can use the Aid basic action to grant a bonus to another creature's saving throw or other check to overcome enchantment or possession. As usual for Aid, you need to prepare by using an action on your turn to encourage the creature to fight against the effect.")] },
  // Cultural Adaptability.
  { entry_id: '9fb4e1b7-1501-4f46-a748-bac97b544a5b', nodes: { 'ancestry.adopted': { list: true } }, grants: [bonusFeat('adopted-ancestry', ADOPTED_ANCESTRY)],
    choices: [{ id: 'ancestry-feat', level: 1, feat_kind: 'ancestry', from: { type: 'feat', any_trait: { list: 'ancestry.adopted', empty: 'choose the ancestry for Adopted Ancestry first' }, level: { max: 1 } },
      text: 'You also gain one 1st-level ancestry feat from the ancestry you chose for the Adopted Ancestry feat.' }] },

  // Leshy, pp. 68-69.
  // Grasping Reach: a die size is 2 less.
  { entry_id: '430fc7b8-7827-4a78-b04e-6623a79d8ce8', effects: [...['simple', 'martial', 'advanced'].map((category) => ({ target: 'strikes.*.*.damage.0.die', value: -2, where: { kind: 'melee', category, main: true },
    situation: 'in an extended two-handed grasp, a two-handed weapon without reach that deals at least 1d6' })),
    says('grasping_reach', 'Grasping Reach', "When you wield a melee weapon that requires two hands, doesn't have reach, and deals at least 1d6 damage, you can change between a typical two-handed grip and an extended two-handed grasp using an Interact action. Weapons wielded in your extended grasp gain reach of 10 feet. This grasp is less stable and powerful than a typical grip, reducing the weapon's damage die by 1 step.")] },
  // Harmlessly Cute.
  { entry_id: '71a6f0b3-2060-4fef-993d-6792b931af7d', effects: [circumstance('skills.deception', 1, { situation: 'for initiative' })], grants: [bonusFeat('shameless-request', SHAMELESS_REQUEST)] },
  lore('f9882f29-dc36-49b7-9fe9-35684fe9ca79', ['nature', 'stealth'], 'leshy_lore', 'Leshy Lore'),
  // Leshy Superstition, and Orc Superstition, p. 72.
  ...[['f0bb3dee-1cf2-47e0-ad3d-bb74cc27c8fd', 'Leshy'], ['db74c584-8248-4e47-808d-49a5dcdde810', 'Orc']].map(([entry_id, name]) => ({ entry_id,
    effects: SAVES.map((s) => circumstance(`saves.${s}`, 1, { situation: `with ${name} Superstition, against a spell or magical effect` })) })),
  // Seedpod.
  { entry_id: '3c17cff3-9d82-4d95-8ccf-0000a26a54f4', grants: [attack('seedpod')],
    effects: [says('seedpod', 'Seedpod', "On a critical hit, a seedpod bursts, issuing forth a tangle of vegetation that imposes a –10-foot circumstance penalty on the target's Speed until the start of your next turn. Seedpods do not add critical specialization effects.")] },
  // Shadow of the Wilds.
  { entry_id: 'ec0703b7-e4c7-42ff-9ced-5851ceaa2038', effects: [says('shadow_of_the_wilds', 'Shadow of the Wilds', "As long as you're not in an urban environment, you're always considered to be Covering Tracks, even if you chose a different activity in exploration mode.")] },
  // Undaunted, and the Nephilim's Lawbringer, p. 79.
  ...[['5d522e91-a2e8-4201-842c-914994750871', 'undaunted'], ['eae9b7ad-207d-4128-9f73-3aa223c9548a', 'lawbringer']].map(([entry_id, id]) => ({ entry_id,
    effects: [...SAVES.map((s) => circumstance(`saves.${s}`, 1, { against: 'emotion effects' })), ...better(SAVES, id, 'If you roll a success on a saving throw against an emotion effect, you get a critical success instead.', { traits: ['emotion'] })] })),
  // Anchoring Roots: +4 for a root leshy.
  { entry_id: 'd6ed5834-05de-4c3f-ab34-7aed243b0818', grants: [bonusFeat('steady-balance', STEADY_BALANCE)],
    effects: [[2, 'if_off'], [4, 'if_on']].flatMap(([value, when]) => [
      ...['fortitude', 'reflex'].map((s) => circumstance(`saves.${s}`, value, { situation: 'while anchored, for your DC against Reposition, Shove, or Trip', [when]: [ROOT_LESHY] })),
      ...SAVES.map((s) => circumstance(`saves.${s}`, value, { situation: 'while anchored, against effects that would move you or knock you prone', [when]: [ROOT_LESHY] }))]).concat(
      says('anchoring_roots', 'Anchoring Roots', 'You can use the Anchor action, a single action, if you’re on a solid surface: you send your roots into or across the ground, making it harder for you to stumble, until you move. If an effect forces you to move, you move only half the normal distance, as some of the effort goes to tearing loose the roots.')) },
  // Speak with Kindred.
  { entry_id: 'dfde9409-dfe9-4979-ba7d-b5f42d8bbf8f', effects: [circumstance('skills.diplomacy', 2, { situation: 'with plants or fungi of your kind' }),
    says('speak_with_kindred', 'Speak with Kindred', 'You can ask questions of, receive answers from, and use the Diplomacy skill with plants and fungi. Generally, fungus leshies get the bonus with mushrooms and fungi; gourd leshies with gourds, melons, and similar fruiting plants; leaf leshies with deciduous trees; and vine leshies with vines and climbing plants.')] },

  // Orc, pp. 72-73.
  // Beast Trainer.
  { entry_id: '0289c432-8bd8-4940-abf6-24b0234658ef', effects: early('nature'),
    choices: [{ id: 'feat', level: 1, feat_kind: 'bonus', from: { type: 'feat', names: ['Pet', 'Train Animal'] }, text: 'You gain your choice of the Pet general feat or the Train Animal skill feat.' }] },
  // Hold Mark: its table is in the published record's sections, not its text.
  { entry_id: '611b24ea-1c3b-4a20-9825-0a44239ab0b5',
    choices: [{ id: 'emblem', level: 1, text: 'Choose one of the options. You are trained in the listed skill and gain a +1 status bonus to saves against spells from the listed tradition.',
      options: [['burning_sun', 'Burning Sun', 'diplomacy', 'arcane'], ['deaths_head', "Death's Head", 'survival', 'primal'], ['defiled_corpse', 'Defiled Corpse', 'religion', 'divine'], ['empty_hand', 'Empty Hand', 'intimidation', 'occult']]
        .map(([id, name, skill, tradition]) => ({ id, name, effects: [...early(skill), ...SAVES.map((s) => ({ target: `saves.${s}`, value: 1, bonus_type: 'status', against: `${tradition} spells` }))] })) }] },
  // Iron Fists.
  { entry_id: '2f42934b-7b10-4b1b-a372-c4227a6206ff', grants: [attack('iron_fists')] },
  lore('73e08874-5fcd-4dd3-8e13-16aebb92724f', ['athletics', 'survival'], 'orc_lore', 'Orc Lore'),
  familiarity('c51d3a05-4eed-4088-8258-52d6d9dad93d', 'Orc Weapon Familiarity', 'orc', ['falchion', 'greataxe']),
  // Tusks.
  { entry_id: '1e2ca468-5d59-484d-970b-4b45398b1038', grants: [attack('tusks')] },
  // Athletic Might.
  { entry_id: 'a110f8cd-abf1-4227-9b95-1562b23e23a2', effects: [says('athletic_might', 'Athletic Might', 'Whenever you roll a success on an Athletics check to Climb or Swim, you get a critical success instead.')] },
  // Bloody Blows.
  { entry_id: '64716342-02f0-4191-b934-81939689422c', effects: [says('bloody_blows', 'Bloody Blows', "When you critically hit with a Strike using an unarmed attack that isn't nonlethal, the target takes 1d4 persistent bleed damage. This can be because you're taking the penalty to use a fist for a lethal attack or because you have an unarmed attack without the nonlethal trait due to Tusks or a similar ability.")] },
  // Defy Death.
  { entry_id: '34bdd114-3506-4004-9a43-3334b57dbd89', effects: [says('defy_death', 'Defy Death', "The DC of your recovery checks is equal to 9 + your dying value, or 8 + your dying value if you have the Toughness general feat. In addition, whenever someone returns you to life using magic that would normally leave you debilitated for a week (such as raise dead or the resurrect ritual), you don't suffer that condition.")] },
  // Scar-Thick Skin.
  { entry_id: 'bd436fa2-0b46-4acb-977b-84af8b9140a9', effects: [says('scar_thick_skin', 'Scar-Thick Skin', 'Your DC on flat checks to end persistent bleed damage is reduced from 15 to 10, or from 10 to 5 after receiving especially appropriate assistance.')] },

  // Changeling, p. 77.
  lore('d5658a81-f503-498a-893c-e2d19b570fe3', ['deception', 'occultism'], 'hag_lore', 'Hag Lore'),
  // Hag Claws.
  { entry_id: 'e89f889f-bd9d-47e4-ad0f-736c5a2c5c69', grants: [attack('hag_claws')] },
  // Hag's Sight; the Dromaar's Orc Sight, p. 83; the Nephilim's Nephilim Eyes, p. 80.
  ...['47430d3a-aae1-4112-a30a-bc25a20230ed', '27c118ca-f16f-42ce-9f7e-00e9526f498a'].map((entry_id) => ({ entry_id, effects: [DARKVISION] })),
  { entry_id: '48c34bb3-61b6-487b-9f7c-867727d00a74', effects: [DARKVISION, says('orc_sight', 'Orc Sight', 'In darkness, you see in black and white only.')] },
  // Called.
  { entry_id: 'dd2c04fc-7af3-45db-8b79-f6238a220b09', effects: [circumstance('saves.will', 1, { against: 'mental effects' }),
    ...better(['will'], 'called', 'If you roll a success on your saving throw against a mental effect that would make you controlled, you get a critical success instead.', { traits: ['mental'], against: 'effects that would control you' })] },
  // Mist Child.
  { entry_id: '55de8c3a-8654-41c0-b64a-84dd7c06e1ad', effects: [says('mist_child', 'Mist Child', "When you are concealed or hidden, increase the DC of the flat check to target you to 6 if you're concealed or 12 if you're hidden.")] },
  // Brine May.
  { entry_id: '98decaf0-3fb6-4117-8e8f-cbcd806a022d', effects: [says('brine_may', 'Brine May', "Whenever you roll a success on an Athletics check to Swim, you get a critical success instead. If you end your turn in water without having succeeded at a Swim action that round, you don't sink (but you might still be moved by the current).")] },
  // Callow May.
  { entry_id: '28d8e328-5778-4f9e-805e-839884fe93a6', grants: [bonusFeat('charming-liar', CHARMING_LIAR)],
    effects: [says('callow_may', 'Callow May', "If you roll Deception for initiative, foes in that combat encounter that haven't acted yet are off-guard against you.")] },
  // Dream May.
  { entry_id: '6542c2b8-76ab-4952-ad49-e21d13e09ad6', effects: [...SAVES.map((s) => circumstance(`saves.${s}`, 2, { against: 'sleep effects, and effects that cause or alter dreams' })),
    says('dream_may', 'Dream May', 'Sleep is more restorative for you. You regain HP equal to your Constitution modifier × double your level (instead of just × your level), and you reduce any drained and doomed conditions you have by 2 instead of by 1.')] },
  // Slag May.
  { entry_id: 'babf6293-74ec-49ca-9874-df9f2acb5d94', grants: [attack('slag_may')], effects: [says('slag_may', 'Slag May', 'Your claws are cold iron.')] },

  // Nephilim, pp. 79-80.
  // Angelkin.
  { entry_id: 'ace327eb-b0d4-4745-8155-1da1ed639c21', ...((r) => ({ ...r, effects: [...r.effects, { target: 'languages', op: 'add', entry: { id: 'empyrean', name: 'Empyrean' } }] }))(replaced(['society'])),
    grants: [bonusFeat('multilingual', MULTILINGUAL)] },
  // Grimspawn.
  { entry_id: '19d418de-b70b-4afe-ba4f-61506ba81dda', grants: [bonusFeat('diehard', DIEHARD)] },
  // Hellspawn.
  { entry_id: '7db31b37-81b4-442f-a474-8354348cbd3a', ...((r) => ({ ...r, effects: [...r.effects, { ...trained('legal_lore'), new: 'skill' }] }))(replaced(['deception'], { already: true })), grants: [bonusFeat('lie-to-me', LIE_TO_ME)] },
  // Musetouched. To Escape you roll an unarmed attack, Acrobatics or Athletics (Player Core p. 416).
  { entry_id: 'ea5b1578-ce74-4005-9307-96bbb0b2add7', effects: [...['skills.acrobatics', 'skills.athletics'].map((n) => circumstance(n, 1, { situation: 'to Escape' })), circumstance('strikes.*.*.attack', 1, { where: { category: 'unarmed' }, situation: 'to Escape' }),
    says('musetouched', 'Musetouched', 'When you roll a critical failure on a check to Escape, you get a failure instead, and when you roll a success, you get a critical success instead.')] },
  // Pitborn: the common 1st-level skill feats that need training in Athletics, in every book pfsrd2-data has.
  { entry_id: '152a3471-80b4-4551-9c23-9b46b6091649', ...((r) => ({ ...r, choices: [...r.choices, { id: 'feat', level: 1, feat_kind: 'bonus',
    from: { type: 'feat', names: ['Armor Assist', 'Combat Climber', 'Hefty Hauler', 'Quick Jump', 'Titan Wrestler', 'Underwater Marauder'] },
    text: 'You gain any one common 1st-level skill feat with a prerequisite of trained in Athletics, as reflects the manifestation of your fiendish blood.' }] }))(replaced(['athletics'], { already: true })) },
  // Bestial Manifestation.
  { entry_id: 'c76e4b21-c24d-49df-b56e-186526680584', nodes: Object.fromEntries(BESTIAL.map(([id]) => [`feat.{app}.${id}`, { base: 0 }])),
    choices: [{ id: 'attack', level: 1, text: 'You gain your choice of one of the following unarmed attacks.', options: BESTIAL.map(([id, name]) => ({ id, name, effects: [{ target: `feat.{app}.${id}`, value: 1 }] })) }],
    grants: BESTIAL.map(([id]) => attack(`bestial_${id}`, { shown_while: `feat.{app}.${id}` })) },
  // Halo.
  { entry_id: '9d08edae-f1e3-45b5-b181-db84accddd4f', effects: [says('halo', 'Halo', 'You have a halo of light and goodness that sheds light with the effects of a divine light cantrip. A cantrip is heightened to a spell rank equal to half your level rounded up. You can Sustain to suppress or reestablish the halo.')] },
  // Nephilim Lore: Religion, and the one of the two you choose.
  { entry_id: 'c7580c52-90ba-4dfa-a5fc-db9bf92ded04', ...((r) => ({ ...r, choices: [{ id: 'trained', level: 1, text: 'You gain the trained proficiency rank in either Diplomacy or Intimidation, and Religion.',
    options: ['diplomacy', 'intimidation'].map((s) => ({ id: s, effects: [trained(s), instead([s])] })) }, ...r.choices] }))(replaced(['religion'], { text: 'If you would automatically become trained in one of those skills (from your background or class, for example), you instead become trained in a skill of your choice.' })),
    grants: [bonusFeat('additional-lore', ADDITIONAL_LORE)] },
  // Nimble Hooves: "isn't cumulative with any Speed increase from other ancestry feats", Nimble Elf's.
  { entry_id: '01218679-75cd-40c6-98b7-21ffb6d787cd', effects: [{ target: 'speed', value: 5, bonus_type: 'ancestry_speed' }] },
  // Blessed Blood.
  { entry_id: '7e000065-2d5c-433d-8147-47700e0f1595', effects: [circumstance('skills.crafting', 4, { situation: 'to Craft holy water using your blood as one of the ingredients' }),
    says('blessed_blood', 'Blessed Blood', 'Whenever a fiend, undead, or creature with a weakness to holy drinks your blood or deals piercing or slashing damage to you with jaws, fangs, or a similar attack, that creature takes 1d6 spirit damage with the holy trait.')] },
  // Extraplanar Supplication.
  { entry_id: '16ffeda7-b7d3-4f5c-80df-623226531b9d', choices: [{ id: 'spell', level: 1, text: 'Choose either bless or bane. You can cast the chosen spell once per day as a 1st-rank divine innate spell.', options: [
    { id: 'bless', effects: [innate('bless', 1451, 'ee6585a8-a030-4238-80b4-93975920f763', 'd358733d6db02fc7c9c0c65e19f45721', 'divine')] },
    { id: 'bane', effects: [innate('bane', 1447, 'd7071ca3-93cf-4775-a301-a0ccd7eeccc2', 'afb513a5b23ed884fb68423067b0dc0b', 'divine')] }] }] },
  // Nephilim Resistance.
  { entry_id: '7439f084-d98e-4b60-8849-28b2ba176232', choices: [{ id: 'damage', level: 1, options: ['acid', 'cold', 'electricity', 'fire', 'sonic'],
    text: 'Choose one of the following energy damage types: acid, cold, electricity, fire, or sonic. You gain resistance 5 to that damage type.', effects: [{ target: 'resistances.{pick}', value: 5, bonus_type: 'resistance' }] }] },
  // Scion of Many Planes.
  { entry_id: 'ac303484-a995-44af-8eee-80f54cc5bcdd', choices: [{ id: 'lineage-feat', level: 1, feat_kind: 'bonus', from: { type: 'feat', traits: ['nephilim', 'lineage'] },
    text: 'Choose one nephilim lineage feat that you do not already possess; you gain that feat and all of its benefits, even if you already took a lineage feat at 1st level.' }] },
  // Skillful Tail.
  { entry_id: 'bacfe20b-e32b-477a-a201-efce6806b607', effects: [says('skillful_tail', 'Skillful Tail', "You can perform simple Interact actions with your tail, such as opening an unlocked door. Your tail can't perform actions that require fingers or significant manual dexterity, including any action that would require a check to accomplish, and you can't use it to hold items.")] },

  // Aiuvarin, pp. 82-83.
  // Earned Glory.
  { entry_id: '1bf1fe1c-333f-458b-99a5-c0d12ae8b848', ...((r) => ({ ...r, effects: [...r.effects, says('earned_glory', 'Earned Glory', 'When you attempt a Performance check to Make an Impression on an elf, if you roll a critical failure, you get a failure instead.')] }))(replaced(['performance'])),
    grants: [bonusFeat('impressive-performance', IMPRESSIVE_PERFORMANCE)] },
  // Elf Atavism: every elf heritage pfsrd2-data has.
  { entry_id: '8c775aad-8a0a-41de-a833-a7f40916b376', choices: [{ id: 'elf-heritage', level: 1, from: { type: 'heritage', names: ['Ancient Elf', 'Arctic Elf', 'Cavern Elf', 'Desert Elf', 'Seer Elf', 'Whisper Elf', 'Woodland Elf'] },
    text: 'You gain the benefits of the elf heritage of your elven parent or ancestors.' }],
    not_encoded: ['Elf Atavism: "You typically can\'t select a heritage that depends on or improves an elven feature you don\'t have." It isn\'t checked; the GM decides'] },
  // Inspire Imitation.
  { entry_id: '1ae463cd-0ed9-4e5d-a562-67e30e901b34', effects: [says('inspire_imitation', 'Inspire Imitation', 'Whenever you critically succeed at a skill check, you automatically qualify to use the Aid reaction when attempting to help an ally using the same skill, even without spending an action to prepare to do so.')] },
  // Supernatural Charm.
  { entry_id: '22ffd03e-1351-4533-aa22-de69e2a1045f', effects: [innate('charm', 1463, '28f057b5-aebf-48b6-b989-6a2be9029be9', 'da154951c0bfc5a4a5b3f289980026dd', 'arcane')] },

  // Dromaar, p. 83.
  // Monstrous Peacemaker.
  { entry_id: 'caa18179-3b10-4006-a086-949ca5175c90', effects: [['skills.diplomacy', ''], ['perception', 'to Sense the Motives of ']]
    .map(([n, to]) => circumstance(n, 1, { situation: `${to}${to ? '' : 'with '}a non-humanoid intelligent creature, or a humanoid marginalized in human society` })),
    not_encoded: ['Monstrous Peacemaker: which humanoids count is "at the GM\'s discretion, but typically at least including giants, goblins, kobolds, and orcs"'] },

  // Level 9 (fc82.99). Dwarf, p. 45: Mountain's Stoutness, whose recovery DC takes in Toughness; Stonewalker.
  { entry_id: '5ba38573-5138-4b4a-a0df-2d049b408ba9', effects: [{ target: 'hp_max', from: 'level' }, says('mountains_stoutness', "Mountain's Stoutness", "When you have the dying condition, the DC of your recovery checks is equal to 9 + your dying value (instead of 10 + your dying value). If you also have the Toughness feat, the Hit Points gained from it and this feat are cumulative, and the DC of your recovery checks is equal to 6 + your dying value.")] },
  { entry_id: '81db32ee-f149-404a-b0b1-ed11239e0fe3', effects: [innateSpell('one with stone', 'divine', 1619, '76b1fb16-9398-4163-90a0-31386930efd5', '4e15a1244601e3dc405992252be4d5f2', { rank: 3 }),
    { ...says('stonewalker', "Stonewalker", "If you have the Stonemason's Eye feat, you can attempt to find unusual stonework and stonework traps that require legendary proficiency in Perception. If you have both Stonemason's Eye and legendary proficiency in Perception, when the GM rolls a secret check for you to notice unusual stonework, you keep your bonus from Stonemason's Eye."), if_on: [STONEMASONS_EYE] }] },
  // Gnome, p. 53. Each spell has the tradition of First World Magic's: primal, or a Wellspring Gnome's. Vivacious Conduit's Hit Points are in its words.
  { entry_id: '7f2308ce-a6f1-4c89-b280-d499ff180d96', nodes: { [WELLSPRING_TRADITION]: { list: true } }, effects: [PRIMAL_UNLESS_CHOSEN, gnomeSpell('disguise magic', 1491, '034f4bed-a5dc-403c-81e8-31af96c5d456', '5de81cba6a867d1bc85e7cff0fe2e53a'), gnomeSpell('silence', 1674, 'c6dda576-17e8-4831-a2fa-fad040d2e643', '5b40af466465b8ad4bd220ef3acbda3c'),
    says('cautious_curiosity', 'Cautious Curiosity', "You can cast disguise magic and silence once per day each, and can target only yourself.")] },
  { entry_id: 'efed3be9-fe6e-4bab-aea3-5edc8ffff6b0', nodes: { [WELLSPRING_TRADITION]: { list: true } }, effects: [PRIMAL_UNLESS_CHOSEN, gnomeSpell('invisibility', 1577, 'aecd4210-e528-4e92-b450-d8fba2fcc66f', 'ce5a0658014845c9c1167b725f8de2dd'), gnomeSpell('revealing light', 1653, 'dd38f346-89d1-4a34-9e3c-3271e3700347', 'f86466e86510e93c40bfd253b536b286')] },
  { entry_id: 'ad92fae5-2dba-4a3a-938a-22cd13ee7631', effects: [says('vivacious_conduit', "Vivacious Conduit", "If you rest for 10 minutes, you regain Hit Points equal to your Constitution modifier × half your level. This is a healing vitality effect and is cumulative with any healing you receive from Treat Wounds.")] },
  // Goblin, p. 57: Cave Climber.
  { entry_id: 'ec1541ee-b1ed-461a-ab71-7ff51982c74f', effects: [{ target: 'speed.climb', value: 10, bonus_type: 'speed' }] },
  // Halfling, p. 61: Irrepressible, with a second line for a Gutsy Halfling; Unhampered Passage.
  { entry_id: '0387c40d-06ff-4046-a57f-cf904097a360', effects: [...better(SAVES, 'irrepressible', 'When you roll a success on a saving throw against an emotion effect, you get a critical success instead.', { traits: ['emotion'] }),
    ...SAVES.map((s) => ({ target: `degrees.saves.${s}`, op: 'add', if_on: [GUTSY], entry: { id: 'irrepressible-gutsy', from: 'critical_failure', to: 'failure', traits: ['emotion'], text: 'When you roll a critical failure on a saving throw against an emotion effect, you get a failure instead.' } }))] },
  { entry_id: 'bf299201-8cf8-46d9-a372-6f8b78788639', effects: [innateSpell('unfettered movement', 'primal', 1732, 'c3b0a4d5-f003-4cbc-8040-ec49e07f99d9', 'ea9a065723821177dc8d3833ded9c4d1', { rank: 4 }), says('unhampered_passage', 'Unhampered Passage', 'You can cast unfettered movement on yourself once per day.')] },
  // Leshy, p. 69.
  { entry_id: '0afec943-9995-43c7-994b-b463ef520e1b', effects: [innateSpell('entangling flora', 'primal', 1515, 'f0162729-40ff-48ab-857f-1ca6c0b43df5', 'db8186e57041efcc49cdde5edd1d146c', { rank: 2 }), innateSpell('oaken resilience', 'primal', 1617, 'a2f306e4-1897-47b4-8233-0a53ddd6d841', '501a1203bbf02d08da50fbab84cf5a80', { rank: 2 })] },
  { entry_id: '401a52b6-107f-4751-b798-53eb7b4da0df', effects: [...SAVES.map((s) => circumstance(`saves.${s}`, 1, { against: 'spells and magical effects' })), says('lucky_keepsake', "Lucky Keepsake", "If you lose the keepsake, you lose the bonus until you designate a new keepsake, typically over the course of a week.")] },
  { entry_id: 'f47eeb20-793e-4748-a3f2-66769decb18f', effects: [says('solar_rejuvenation', "Solar Rejuvenation", "If you rest outdoors for 10 minutes during the day, you regain Hit Points equal to your Constitution modifier × half your level. You gain this benefit in addition to any healing from Treat Wounds. Leshies whose plant nourishment does not rely on photosynthesis require a similarly suitable environment. For example, fungus leshies need dark, damp environments and a pile of decaying plant matter.")] },
  { entry_id: '139aa358-d16b-452b-b47e-84d57a239940', effects: [says('thorned_seedpod', "Thorned Seedpod", "When you critically succeed at a seedpod Strike, vines twist and stab your foe, dealing 1d4 persistent piercing damage.")] },
  // Orc, p. 73.
  { entry_id: '409cb531-e172-4bf3-9368-080ef1783e5d', effects: SAVES.map((s) => circumstance(`saves.${s}`, 1, { against: 'spells and magical effects' })) },
  { entry_id: '60829613-bcd6-4ce5-9ea6-fc8f21e48665', effects: [], not_encoded: ["Undying Ferocity: \"When you use Orc Ferocity, you gain temporary Hit Points equal to your level.\" Not on the sheet"] },
  // Changeling, p. 77: Accursed Claws; Occult Resistance.
  { entry_id: '3388cb1b-8195-4188-bc6e-d9c9b1dd93c0', effects: [says('accursed_claws', "Accursed Claws", "When you critically hit with a claw Strike, the target takes an additional 1d4 persistent mental damage.")] },
  { entry_id: 'caad157f-5376-40c9-af7b-f4c3719afa1f', effects: SAVES.map((s) => circumstance(`saves.${s}`, 1, { against: 'occult effects' })) },
  // Nephilim, pp. 80-81. Celestial Magic and Fiendish Magic: two of six.
  { entry_id: 'd8ef1ba2-1d79-4d0f-918f-7cfd6b955e9f', choices: [{ id: 'spell', level: 1, count: 2, distinct: true, text: "Choose two of the following spells: clear mind, everlight, humanoid form, revealing light, share life, or sure footing. You can use each of the chosen spells once per day as 2nd-rank divine innate spells. Angelkin typically take clear mind and humanoid form, lawbringers typically have everlight and share life, and musetouched typically have revealing light and sure footing.", options: [
    { id: 'clear_mind', name: 'Clear Mind', effects: [innateSpell('clear mind', 'divine', 1469, '03ee9172-ced2-4fb9-b6f6-78acca3dd90c', '94fdb5fb1e94dfe0008f2a51e7796876', { rank: 2 })] },
    { id: 'everlight', name: 'Everlight', effects: [innateSpell('everlight', 'divine', 1518, '4670cc27-1d4b-46f2-8c57-169b3f38f51c', 'ec578734ee77a0491ff5b5ab9bb3602d', { rank: 2 })] },
    { id: 'humanoid_form', name: 'Humanoid Form', effects: [innateSpell('humanoid form', 'divine', 1560, '34945f89-9076-49ee-9427-749ea86a7d9f', '32bd58aaaa420154bf4f072d3b79087d', { rank: 2 })] },
    { id: 'revealing_light', name: 'Revealing Light', effects: [innateSpell('revealing light', 'divine', 1653, 'dd38f346-89d1-4a34-9e3c-3271e3700347', 'f86466e86510e93c40bfd253b536b286', { rank: 2 })] },
    { id: 'share_life', name: 'Share Life', effects: [innateSpell('share life', 'divine', 1669, '0b74f589-aaf0-408e-ac40-f3583821abee', '4deecbc832b7a35744f2156bb8d07206', { rank: 2 })] },
    { id: 'sure_footing', name: 'Sure Footing', effects: [innateSpell('sure footing', 'divine', 1708, 'ed54f3b2-9ff6-44f8-a318-856236c87c2c', '534c26d40bae37bab6eb1247e4006e15', { rank: 2 })] },
  ] }] },
  { entry_id: '544db49c-f509-4648-b82a-6ff0041db51a', choices: [{ id: 'spell', level: 1, count: 2, distinct: true, text: "Choose two of the following spells: disguise magic, false vitality, invisibility, see the unseen, shatter, or paranoia. You can use each of the chosen spells once per day as 2nd-rank divine innate spells. Grimspawn typically take false vitality and see the unseen, pitborn typically take paranoia and shatter, and hellspawn typically take invisibility and disguise.", options: [
    { id: 'disguise_magic', name: 'Disguise Magic', effects: [innateSpell('disguise magic', 'divine', 1491, '034f4bed-a5dc-403c-81e8-31af96c5d456', '5de81cba6a867d1bc85e7cff0fe2e53a', { rank: 2 })] },
    { id: 'false_vitality', name: 'False Vitality', effects: [innateSpell('false vitality', 'divine', 1523, 'e079f97d-02da-4dbc-835e-58bc90c44ef3', '10c923579dc42776ccf9703d694d765b', { rank: 2 })] },
    { id: 'invisibility', name: 'Invisibility', effects: [innateSpell('invisibility', 'divine', 1577, 'aecd4210-e528-4e92-b450-d8fba2fcc66f', 'ce5a0658014845c9c1167b725f8de2dd', { rank: 2 })] },
    { id: 'see_the_unseen', name: 'See the Unseen', effects: [innateSpell('see the unseen', 'divine', 1663, '8ad9a156-9305-4041-9089-3dac6ecf85c0', '1337ece7e99683e8c19200cdc580026a', { rank: 2 })] },
    { id: 'shatter', name: 'Shatter', effects: [innateSpell('shatter', 'divine', 1670, '28f85ab8-c111-402d-b9e0-ca7405afb02b', 'a2fc0da5e368c21f13f019ecefefa049', { rank: 2 })] },
    { id: 'paranoia', name: 'Paranoia', effects: [innateSpell('paranoia', 'divine', 1623, '9242f343-2791-463f-abab-413ace79d01e', 'd770e0eb938cd73c317c6365c76569d6', { rank: 2 })] },
  ] }] },
  { entry_id: 'd403406a-e966-4a86-aed4-5597979f0f3a', effects: SAVES.map((s) => circumstance(`saves.${s}`, 1, { against: 'divine effects' })) },
  { entry_id: 'de710b7c-eb6e-445d-ba9d-b5fcdd9a1276', effects: [{ target: 'speed.fly', from: 'speed', includes: 'speed', bonus_type: 'speed', situation: 'with Divine Wings' }] },
].map(limited);
