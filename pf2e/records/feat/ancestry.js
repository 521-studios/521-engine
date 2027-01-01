// The ancestry feats of the Dwarf, Gnome and Goblin, levels 1 to 5 (Player Core pp. 43-57, fc82.97). The elf's and human's are in
// fighter_human_elf.js. Each was read in full; those that need nothing on the sheet are in review/no_rules.js.
import { ALREADY_TRAINED, PER_DIE } from '../../modules.js';
import { FAMILIAR, familiarity, innateCantrip, WELLSPRING_TRADITION, WELLSPRING_GNOME } from '../../rules.js';

const SAVES = ['fortitude', 'reflex', 'will'];
const circumstance = (target, value, when) => ({ target, value, bonus_type: 'circumstance', ...when });
// A benefit with no number, in print's words, among the sheet's abilities.
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const trained = (skill) => ({ target: `rank.skills.${skill}`, op: 'rank', value: 1 });
const ref = (name, entry_id, game_id, page) => ({ name, entry_id, game_id, version: '1.0', book: 'Player Core', page });
const ADDITIONAL_LORE = ref('Additional Lore', '63c799b2-0e41-44e5-b6e1-59fcb03c5e6f', '6af843f7788d851183d91f86ac158532', 252);
const ASSURANCE = ref('Assurance', 'a0d9e06f-9aa6-48e8-8c1e-304503884162', 'ef8c7da1f588b0d76d0816f299434f1a', 252);
const RIDE = ref('Ride', '86462661-9423-4541-aeda-34e37b8ce5b7', '0c411b2d906f9494c40d07506e767b63', 261);

// "You gain the trained proficiency rank in … If you would automatically become trained in one of those skills …, you instead
// become trained in a skill of your choice": Elven Lore's rule, which takes the place of the class's (Player Core p. 92).
const replaced = (skills) => ({
  nodes: { 'feat.{app}.replaced': { base: 0 } },
  effects: [...skills.map(trained), { target: 'feat.{app}.replaced', compute: ALREADY_TRAINED, args: { skills } }],
  choices: [{ id: 'skill', level: 1, count: { node: 'feat.{app}.replaced' }, distinct: true, from: { list: 'skills' }, new: 'skill',
    text: `If you would automatically become trained in ${skills.length > 1 ? 'one of those skills' : 'that skill'} (from your background or class, for example), you instead become trained in a skill of your choice.`,
    effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1 }] }],
});
const lore = (entry_id, skills, value, name) => ({ entry_id, ...replaced(skills),
  grants: [{ id: 'additional-lore', level: 1, feat_kind: 'bonus', answers: { lore: { value, name } }, ref: ADDITIONAL_LORE }] });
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
  { entry_id: '671f060c-db67-4c54-822f-06bcd0581302', effects: [],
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
    effects: [{ target: WELLSPRING_TRADITION, op: 'add', entry: { id: 'primal' }, if_off: [WELLSPRING_GNOME] }],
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
  // Burn It!
  { entry_id: '5cfaff08-2757-4d16-ba46-787c130dfe99', not_encoded: ['Burn It!: "Your spells and alchemical items that deal fire damage gain a status bonus to damage equal to half the spell\'s rank or one-quarter the item\'s level (minimum bonus +1). You also gain a +1 status bonus to any persistent fire damage you deal." Not on the sheet'] },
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
];
