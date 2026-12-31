// Familiar and master abilities: Player Core's (pp. 212-214), the Pet feat's (p. 259), which a familiar can have too, and those only
// other books have (fc82.60). Records of our own until pfsrd2-data has them (bd_521Studios-jylja). Each has its AoN Familiars
// id, so a published one can take its place. An older version of one here has no record: the newest stands for it. needs: what print
// says you or the familiar must have, checked beside the feats' prerequisites (pf2e/prerequisites.js); infused reagents and
// Quick Alchemy wait for the Alchemist, and are only in the text. The Pet feat is at the end, since its options are these.
import { BY_RANK, WHEN_NODE } from '../../modules.js';
import { asPet, PET, SKILL_ATTRIBUTES } from '../../rules.js';

const has = (ability) => ({ ability: `pf2e:familiar-ability:${ability}`, text: ability.replaceAll('_', ' ') });
const level = (min) => ({ node: 'level', min, text: `${min}th level` });
// Of that rank or higher: a Battle Harbinger loses its low ones, and "still qualif[ies]" (Divine Mysteries p. 272).
const slots = (rank) => ({ any: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((r) => r >= rank).map((r) => ({ node: `spellcasting.*.slots.${r}`, min: 1 })), text: `${rank}th-rank spell slots` });
const add = (list, id, name) => ({ target: `familiar.${list}`, op: 'add', entry: { id, name } });
const speed = (kind, value) => ({ effects: [{ target: `familiar.speed.${kind}`, value, bonus_type: 'speed' }] });
const sense = (id, name, rest) => ({ effects: [{ target: 'familiar.senses', op: 'add', entry: { id, name, ...rest } }] });
// "A familiar can have no more than one ability that changes its creature trait", p. 212.
const swap = (id, name, { effects = [], needs = [], ...rest } = {}) => ({
  effects: [{ target: 'familiar.traits', op: 'remove', entry: { id: 'animal' } }, add('traits', id, name), { target: 'familiar.trait_changes', value: 1 }, ...effects],
  needs: [...needs, { node: 'familiar.trait_changes', max: 1, text: 'no other ability that changes its creature trait' }], ...rest,
});
const immune = (names) => names.map((n) => add('immunities', n.replaceAll(' ', '_'), n));
const title = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const SKILLS = Object.keys(SKILL_ATTRIBUTES).filter((s) => !['acrobatics', 'stealth'].includes(s));
const SHADOW = { any: [{ list: 'familiar.traits', id: 'shadow' }, { feat: 'Shadowcaster Dedication' }], text: 'a shadow familiar, or to be a shadowcaster' };

const RULES = {
  accompanist: { effects: [{ target: 'skills.performance', compute: BY_RANK, args: { rank: 'rank.skills.performance', by: [1, 1, 1, 2, 2] }, bonus_type: 'circumstance', situation: 'with your familiar nearby to accompany you' }] },
  construct: swap('construct', 'Construct', { needs: [has('tough')],
    effects: immune(['death effects', 'disease', 'doomed', 'drained', 'fatigued', 'healing', 'nonlethal attacks', 'paralyzed', 'poison', 'sickened', 'spirit', 'unconscious', 'vitality', 'void']) }),
  damage_avoidance: { choices: [{ id: 'save', level: 1, options: ['fortitude', 'reflex', 'will'] }] },
  dragon: swap('dragon', 'Dragon'),
  elemental: swap('elemental', 'Elemental', { needs: [has('resistance')], effects: immune(['bleed', 'paralyzed', 'poison', 'sleep']),
    choices: [{ id: 'element', level: 1, options: ['air', 'earth', 'fire', 'metal', 'water', 'wood'].map((e) => ({ id: e, name: title(e), effects: [add('traits', e, title(e)), ...immune([e])] })) }] }),
  fungus: swap('fungus', 'Fungus'),
  kinspeech: { needs: [level(6), has('speech'), { node: 'familiar.trait_changes', max: 0, text: 'an animal' }] },
  major_resistance: { needs: [level(8), has('resistance')], effects: [{ target: 'familiar.major_resistance', value: 1 }] },
  masters_form: { needs: [has('manual_dexterity'), has('speech')] },
  // The Spore order: "Your familiar must be a fungus leshy."
  plant: swap('plant', 'Plant', { needs: [{ node: 'druid.own_order.spore', max: 0, text: 'a fungus leshy, for the Spore order' }] }),
  plant_form: { needs: [{ list: 'familiar.traits', id: 'plant', text: 'the plant trait' }] },
  resistance: { choices: [{ id: 'types', level: 1, count: { node: 'familiar.resistance_types' }, distinct: true, options: ['acid', 'cold', 'electricity', 'fire', 'poison', 'sonic'].map((r) => ({ id: r, name: r, effects: [add('resistances', r, r)] })) }] },
  // A Lore too, if you have it.
  skilled: { repeatable: true, choices: [{ id: 'skill', level: 1, distinct: 'familiar-skilled', made: 'skill', options: SKILLS, effects: [{ target: 'familiar.skills', op: 'add', entry: { id: '{pick}' } }] }] },
  speech: { needs: [{ list: 'languages', pick: 'language', text: 'a language you know' }], choices: [{ id: 'language', level: 1, from: { list: 'languages' }, effects: [{ target: 'familiar.languages', op: 'add', entry: { id: '{pick}' } }] }] },
  spellcasting: { needs: [slots(6)], not_encoded: ['Spellcasting: "Choose a spell in your repertoire or that you prepared today at least 5 ranks lower than your highest-rank spell slot." The spell isn\'t on the sheet'] },
  toolbearer: { needs: [has('manual_dexterity')] },
  // One more to prepare, or one more in the repertoire, whose own choice then has room for it: not a pick of each day.
  // ponytail: with two casting classes it's on both, as Cantrip Expansion's (feat/wizard.js); Spell Battery's too.
  cantrip_connection: { needs: [{ node: 'spellcasting.*.cantrips', min: 1, text: 'cantrips you prepare or have in a repertoire' }], effects: [{ target: 'spellcasting.*.cantrips', value: 1 }] },
  familiar_focus: { needs: [{ node: 'focus_points', min: 1, text: 'a focus pool' }] },
  // "At least 3 ranks lower than your highest-rank spell slot": a full caster has rank r + 3 from level 2r + 5.
  // ponytail: by level, so right for the classes with all ten ranks; read the slots once one with fewer has rules.
  spell_battery: { needs: [slots(4)], choices: [{ id: 'rank', level: 1, options: [1, 2, 3, 4, 5, 6, 7].map((r) => ({ id: `rank_${r}`, name: `Rank ${r}`, when: { node: 'level', min: 2 * r + 5 }, effects: [{ target: `spellcasting.*.slots.${r}`, value: 1 }] })) }] },
  // Both Speeds are there, so Fast Movement can raise either; the other is then the same as the highest (pf2e/familiar.js).
  amphibious: { effects: [add('traits', 'amphibious', 'Amphibious'), { target: 'familiar.amphibious', value: 1 },
    { target: 'familiar.speed.swim', value: 25, bonus_type: 'speed' }, { target: 'familiar.speed.land', compute: WHEN_NODE, args: { node: 'familiar.aquatic', value: 25 } }] },
  burrower: speed('burrow', 5),
  climber: speed('climb', 25),
  darkvision: sense('darkvision', 'Darkvision'),
  echolocation: sense('echolocation', 'Echolocation', { acuity: 'precise', range: 20 }),
  // "From 25 feet to 40 feet", so only one that is 25.
  fast_movement: { choices: [{ id: 'speed', level: 1, options: ['land', 'swim', 'climb', 'fly'].map((k) => ({ id: k, name: title(k), when: { node: `familiar.speed.${k}`, min: 25 }, effects: [{ target: `familiar.speed.${k}`, value: 15 }] })) }] },
  flier: speed('fly', 25),
  scent: sense('scent', 'Scent', { acuity: 'imprecise', range: 30 }),
  tough: { effects: [{ target: 'familiar.hp_per_level', value: 2 }] },
  // Other books'. "This ability is for a shadow familiar. A shadowcaster, however, can select this ability for any kind of familiar."
  darkeater: { needs: [SHADOW] },
  shadow_step: { needs: [level(7), SHADOW] },
  greater_resistance: { needs: [has('resistance')], effects: [{ target: 'familiar.greater_resistance', value: 1 }] },
  item_delivery: { needs: [has('manual_dexterity')] },
  lab_assistant: { needs: [has('manual_dexterity')] },
  poison_reservoir: { needs: [{ list: 'familiar.specific', id: 'homunculus', text: 'a homunculus familiar' }] },
  tremorsense: sense('tremorsense', 'Tremorsense', { acuity: 'imprecise', range: 30 }),
  versatile_form: { needs: [{ list: 'familiar.traits', id: 'construct', text: 'the construct trait' }, { node: 'rank.skills.crafting', min: 1, text: 'trained in Crafting' }] },
  wavesense: sense('wavesense', 'Wavesense', { acuity: 'imprecise', range: 30 }),
  verdant_burst: { needs: [{ ...slots(2), text: '2nd-rank spell slots' }] },
};

// [id, name, AoN Familiars id, page, kind, printed text]
const ABILITIES = [
  ["accompanist", "Accompanist", 108, 212, "familiar", "Your familiar helps you perform. Whenever you attempt a Performance check, if your familiar is nearby and can act, it accompanies you with chirps, claps, or its own miniature instrument. This grants you a +1 circumstance bonus, or +2 if you're a master in Performance."],
  ["construct", "Construct", 109, 212, "familiar", "Your familiar has the construct trait instead of the animal trait. The familiar is immune to death effects, disease, doomed, drained, fatigued, healing, nonlethal attacks, paralyzed, poison, sickened, spirit, unconscious, vitality, and void. Your familiar must have the tough pet ability to select this."],
  ["damage_avoidance", "Damage Avoidance", 110, 212, "familiar", "Choose one type of save. Your familiar takes no damage when it rolls a success on that type of save; this doesn't prevent effects other than damage."],
  ["dragon", "Dragon", 111, 212, "familiar", "Your familiar has the dragon trait instead of the animal trait."],
  ["elemental", "Elemental", 112, 212, "familiar", "Your familiar has the elemental trait instead of the animal trait. Choose air, earth, fire, metal, water, or wood. Your familiar gains that trait. The familiar is immune to bleed, paralyzed, poison, sleep, and the element matching its trait. Your familiar must have the resistance familiar ability to select this."],
  ["focused_rejuvenation", "Focused Rejuvenation", 113, 212, "familiar", "When you Refocus, you generate magical energy that heals your familiar. Your familiar regains 1 Hit Point per level whenever you Refocus."],
  ["fungus", "Fungus", 114, 212, "familiar", "Your familiar has the fungus trait instead of the animal trait."],
  ["independent", "Independent", 115, 212, "familiar", "In an encounter, if you don't Command your familiar, it still gains 1 action each round. Typically, you still decide how it spends that action, but, the GM might determine that your familiar chooses its own tactics rather than performing your preferred action. This doesn't work with valet or similar abilities that require a command, if you're capable of riding your familiar, or similar situations."],
  ["kinspeech", "Kinspeech", 116, 212, "familiar", "Your familiar can understand and speak with animals of the same species. To select this, your familiar must be an animal, it must have the speech ability, and you must be at least 6th level."],
  ["major_resistance", "Major Resistance", 117, 213, "familiar", "Your familiar increases the resistance it gains from its resistance familiar ability to a value equal to your level. To select this you must be at least 8th level."],
  ["masters_form", "Master's Form", 118, 213, "familiar", "Your familiar can change shape as a single action, transforming into a humanoid of your ancestry with the same age, gender, and build of its true form, though it always maintains a clearly unnatural remnant of its nature, such as a cat's eyes or a serpent's tongue. This form is always the same each time it uses this ability. This otherwise uses the effects of humanoid form, except the change is purely cosmetic. It only appears humanoid and gains no new capabilities. Your familiar must have the manual dexterity and speech abilities to select this."],
  ["partner_in_crime", "Partner in Crime", 119, 213, "familiar", "Your familiar is your criminal associate. Despite being a minion, your familiar gains 1 reaction at the start of its turns, which it can use only to Aid you on a Deception or Thievery skill check (it still has to prepare to help you as normal for the Aid reaction). It automatically succeeds at its check to Aid you with those skills or automatically critically succeeds if you're a master of the skill in question."],
  ["plant", "Plant", 120, 213, "familiar", "Your familiar has the plant trait instead of the animal trait."],
  ["plant_form", "Plant Form", 121, 213, "familiar", "Your plant familiar can change shape as a single action, transforming into a Tiny plant of a type roughly similar to the familiar's nature. This otherwise uses the effects of one with plants. You must have a familiar with the plant trait to select this ability."],
  ["resistance", "Resistance", 122, 213, "familiar", "Choose two of the following: acid, cold, electricity, fire, poison, or sonic. Your familiar gains resistance equal to half your level (minimum resistance 1) against the chosen damage types."],
  ["skilled", "Skilled", 123, 213, "familiar", "Choose a skill other than Acrobatics or Stealth. Your familiar's modifier for that skill is equal to your level plus your spellcasting attribute modifier, rather than just your level. You can select this ability repeatedly, choosing a different skill each time."],
  ["speech", "Speech", 124, 213, "familiar", "Your familiar understands and speaks a language you know."],
  ["spellcasting", "Spellcasting", 125, 213, "familiar", "Choose a spell in your repertoire or that you prepared today at least 5 ranks lower than your highest-rank spell slot. Your familiar can Cast that Spell once per day using your magical tradition, spell attack modifier, and spell DC. If the spell has a drawback that affects the caster, both you and your familiar are affected. You must be able to cast 6th-rank spells using spell slots to select this."],
  ["toolbearer", "Toolbearer", 126, 213, "familiar", "Your familiar can carry a toolkit of up to light Bulk. So long as your familiar is adjacent to you, you can draw and replace the tools as part of the action that uses them as if you were wearing them. Your familiar must have the manual dexterity ability to select this."],
  ["touch_telepathy", "Touch Telepathy", 127, 213, "familiar", "Your familiar can telepathically communicate with you via touch. If it also has the speech ability, it can telepathically communicate via touch with any creature if they share a language."],
  ["valet", "Valet", 128, 213, "familiar", "You can command your familiar to deliver you items more efficiently. Your familiar doesn't use its 2 actions immediately upon your command. Instead, up to twice before the end of your turn, you can have your familiar Interact to retrieve an item of light or negligible Bulk you are wearing and place it into one of your free hands. The familiar can't use this ability to retrieve stowed items. If the familiar has a different number of actions, it can retrieve one item for each action it has when commanded this way."],
  ["absorb_familiar", "Absorb Familiar", 129, 214, "master", "Your familiar can transform into a mark you carry on your flesh, typically seeming like a birthmark, tattoo, or gem that vaguely resembles its normal form. When transformed, the familiar can't act except to turn back into a familiar. It isn't affected by area effects and must be targeted separately to affect it, which requires knowledge that it's a creature. This means you and your allies can heal or assist the familiar while most enemies stay unaware of its true nature. Creatures must attempt a DC 20 Perception check to Seek to realize a it is actually a familiar. Your familiar can still communicate its feelings empathically. Transforming the familiar between forms is a 1-minute activity that has the concentrate trait."],
  ["cantrip_connection", "Cantrip Connection", 130, 214, "master", "You can prepare an additional cantrip or, if you have a repertoire, designate a cantrip to add to your repertoire every time you select this ability; you can retrain it but can't otherwise change it. You must be able to prepare cantrips or add them to your repertoire to select this."],
  ["familiar_focus", "Familiar Focus", 131, 214, "master", "Once per day, your familiar can use 2 actions with the concentrate trait to restore 1 Focus Point to your focus pool, up to your usual maximum. You must have a focus pool to select this."],
  ["innate_surge", "Innate Surge", 132, 214, "master", "Once per day, you can draw upon your familiar's innate magic to replenish your own. You can cast one innate spell gained from an ancestry feat that you have already cast today. You must still Cast the Spell and meet the spell's other requirements."],
  ["lifelink", "Lifelink", 133, 214, "master", "If your familiar would be reduced to 0 HP by damage, as a reaction with the concentrate trait, you can take all the damage, and your familiar takes none. However, special effects that would occur due to that damage (such as snake venom) still apply."],
  ["recall_familiar", "Recall Familiar", 134, 214, "master", "Once per day, you can use a 3-action activity, which has the concentrate trait, to teleport your familiar to your space. Your familiar must be within 1 mile or the attempt to summon it fails. This is a teleportation effect."],
  ["restorative_familiar", "Restorative Familiar", 135, 214, "master", "Once per day, your familiar can use 2 actions with the concentrate trait to give up some of its energy and heal you. It must be in your space to do so. You restore a number of Hit Points equal to 1d8 times half your level (minimum 1d8)."],
  ["share_senses", "Share Senses", 136, 214, "master", "Once every 10 minutes, you can use a single action with the concentrate trait to project your senses into your familiar. When you do, you lose all sensory information from your own body, but can sense through your familiar's body for up to 1 minute. You can Dismiss this effect."],
  ["spell_battery", "Spell Battery", 137, 214, "master", "You gain one additional spell slot at least 3 ranks lower than your highest-rank spell slot; you must be able to cast 4th-rank spells using spell slots to select this master ability."],
  ["spell_delivery", "Spell Delivery", 138, 214, "master", "If your familiar is in your space, you can cast a spell with a range of touch, transfer its power to your familiar, and command the familiar to deliver the spell. If you do, the familiar uses its 2 actions for the round to move to a target of your choice and touch that target. If it doesn't reach the target to touch it this turn, the spell has no effect."],
  ["amphibious", "Amphibious", 139, 259, "familiar", "Your familiar gains the amphibious trait, allowing it to breathe in both air and water, and has both a land Speed and a swim Speed, each equal to its highest land Speed or swim Speed."],
  ["burrower", "Burrower", 140, 259, "familiar", "Your familiar gains a burrow Speed of 5 feet, allowing it to dig Tiny holes."],
  ["climber", "Climber", 141, 259, "familiar", "Your familiar gains a climb Speed of 25 feet."],
  ["darkvision", "Darkvision", 142, 259, "familiar", "Your familiar gains darkvision."],
  ["echolocation", "Echolocation", 143, 259, "familiar", "Your familiar can use hearing as a precise sense within 20 feet."],
  ["fast_movement", "Fast Movement", 144, 259, "familiar", "Increase one of your familiar's Speeds from 25 feet to 40 feet."],
  ["flier", "Flier", 145, 259, "familiar", "Your familiar gains a fly Speed of 25 feet."],
  ["manual_dexterity", "Manual Dexterity", 146, 259, "familiar", "Your familiar can use up to two of its limbs as if they were hands to perform manipulate actions."],
  ["scent", "Scent", 147, 259, "familiar", "Your familiar can use scent as an imprecise sense within 30 feet"],
  ["tough", "Tough", 148, 259, "familiar", "Your familiar's max HP increase by 2 per level."],
];

// Only in other books: the same, then the book.
const OTHERS = [
  ["alchemical_gut", "Alchemical Gut", 90, 51, "familiar", "Your familiar can act as a bomb coagulant alembic by swallowing the bomb to be affected, which takes two Interact actions from it and one from you. Your familiar regurgitates the concentrated item 1 minute later. If your familiar tries to distill a bomb that's level is higher than your own –1, it instead takes damage as though it were successfully struck with the bomb.", "Treasure Vault"],
  ["ambassador", "Ambassador", 61, 34, "familiar", "Your familiar knows how to act cute or focused on cue, helping you make a good impression. Despite being a minion, your familiar gains 1 reaction at the start of its turns, which it can use only to Aid you on a Diplomacy check to Make an Impression (it still has to prepare to help you as normal for the Aid reaction, which requires it to participate throughout the activity). It automatically succeeds at its check to Aid you with those skills or automatically critically succeeds if you're a master of the skill in question.", "Grand Bazaar"],
  ["darkeater", "Darkeater", 51, 229, "familiar", "Your familiar naturally recovers in the shadows. After spending 10 consecutive minutes in an area of dim light or darkness, your familiar recovers a number of Hit Points equal to half your level. This ability is for a shadow familiar. A shadowcaster, however, can select this ability for any kind of familiar.", "Secrets of Magic"],
  ["extra_alchemy", "Extra Alchemy", 152, 170, "master", "Your familiar helps you brew items at the start of the day. You can create one additional item with advanced alchemy during your daily preparations.", "Player Core 2"],
  ["extra_reagents", "Extra Reagents", 14, 218, "master", "Your familiar grows extra infused reagents on or in its body. You gain an additional batch of infused reagents. You must have the infused reagents ability to select this ability.", "Core Rulebook"],
  ["extra_vial", "Extra Vial", 153, 170, "master", "Your familiar accretes alchemical liquids in its body. Once per day, you can Interact when your familiar is adjacent to you to gain a versatile vial.", "Player Core 2"],
  ["gills", "Gills", 62, 34, "familiar", "Your familiar grows a set of gills, allowing it to breathe water in addition to air.", "Grand Bazaar"],
  ["greater_resistance", "Greater Resistance", 63, 34, "familiar", "Your familiar increases the resistance it gains from its resistance familiar ability to 3 + half your level. Your familiar must have the resistance ability to select this.", "Grand Bazaar"],
  ["item_delivery", "Item Delivery", 149, 170, "familiar", "If your familiar is adjacent to you, you can Command it to deliver an item. Instead of its normal 2 actions, your familiar Interacts to take an item you're holding of light Bulk or less, then takes one move action, then finally Interacts to pass off the item to another willing creature. It can instead administer the item to the creature if it can do so with 1 action and has an appropriate type of item (such as alchemical elixir). If your familiar doesn't reach the target this turn, it holds the item until commanded otherwise. Your familiar must have the manual dexterity ability to select this.", "Player Core 2"],
  ["jet", "Jet", 94, 42, "familiar", "Your familiar can use bursts of elemental energy or magic to Leap up to 30 feet in any direction, even if that would exceed its normal maximum distance for leaping. The Leap must begin and end on a solid surface capable of supporting the familiar.", "Rage of Elements"],
  ["kindling", "Kindling", 169, 124, "master", "You can immolate your familiar's body for a surge of power. Once per day as a free action, when you Cast a Spell that has the fire trait, deals damage, and doesn't have a duration, you can sacrifice your familiar to empower the spell. Your familiar is immediately slain, and you gain a status bonus to that spell's damage equal to twice the spell level.", "Tian Xia Character Guide"],
  ["lab_assistant", "Lab Assistant", 9, 218, "familiar", "It can use your Quick Alchemy action. You must have Quick Alchemy, and your familiar must be in your space. This has the same cost and requirement as if you used it. It must have the manual dexterity ability to select this.", "Core Rulebook"],
  ["levitator", "Levitator", 95, 42, "familiar", "Using magnetism, magic, or other forces, your familiar can float up to 3 feet above solid and liquid surfaces while moving at a Speed of 25 feet. This allows it to ignore difficult terrain and damaging effects related to coming into direct contact with the surface. It typically allows the familiar to also avoid triggering the reactions of hazards that require you to step on them or an attached pressure plate.", "Rage of Elements"],
  ["play_dead", "Play Dead", 167, 124, "familiar", "Your familiar pretends to be inanimate, hiding its supernatural capabilities. It can Hide without any cover or concealment from creatures that don't realize it's alive, so long as it's in a location where it wouldn't seem out of place. If the familiar succeeds, onlookers still see it, but they mistake it for an inanimate object. After being fooled once, they realize your familiar is alive, and it can't Hide from them in that way again.", "Tian Xia Character Guide"],
  ["poison_reservoir", "Poison Reservoir", 150, 170, "familiar", "Your familiar has a reservoir for poison, allowing it to apply an injury poison to an adjacent ally's exposed weapon with a single Interact action. You must supply the poison and instill it into this reservoir using two consecutive Interact actions. You must have a homunculus familiar to select this ability.", "Player Core 2"],
  ["second_opinion", "Second Opinion", 151, 170, "familiar", "Your familiar is your academic confidant. Despite being a minion, your familiar gains 1 reaction at the start of its turns, which it can use only to Aid you on a Recall Knowledge skill check for a skill in which it has the skilled familiar ability (it still has to prepare to help you as normal for the Aid reaction). It automatically succeeds at its check to Aid you with those skills or automatically critically succeeds if you're a master of the skill in question.", "Player Core 2"],
  ["shadow_step", "Shadow Step", 52, 229, "familiar", "This ability is for a shadow familiar. A shadowcaster, however, can select this ability for any kind of familiar. Your familiar gains the Shadow Step action. You must be at least 7th level to select this familiar ability for your familiar. Shadow Step [one-action] (conjuration, shadow, teleportation) Requirements The familiar is in dim light or darkness. Effect The familiar teleports itself up to 30 feet. The destination must be in dim light or darkness and must be within your familiar's line of sight and line of effect. This action has the trait matching your tradition of magic, or occult if you aren't a spellcaster.", "Secrets of Magic"],
  ["snoop", "Snoop", 66, 34, "familiar", "Your familiar keeps its eyes and ears open, ready to relay every snippet of gossip it catches, helping you gather information. Despite being a minion, your familiar gains 1 reaction at the start of its turns, which it can use only to Aid you on a Diplomacy check to Gather Information (it still has to prepare to help you as normal for the Aid reaction, which requires it to participate throughout the activity). It automatically succeeds at its check to Aid you with those skills or automatically critically succeeds if you're a master of the skill in question.", "Grand Bazaar"],
  ["tattoo_transformation", "Tattoo Transformation", 72, 34, "master", "Your familiar can transform into a tattoo you carry on your flesh. When transformed into a tattoo, the familiar looks like a colorful and stylized version of itself and can't act except to turn back into a familiar. It isn't affected by area effects and must be targeted separately to affect it, which requires knowledge that it's a creature. This means you and your allies can heal or assist the familiar while most enemies stay unaware of its true nature. Creatures must attempt a DC 20 Perception check to Seek to realize a tattoo is actually a familiar (which few foes will try). Your familiar can still communicate its feelings empathically. Transforming into a tattoo or back to familiar form is a 1-minute activity that has the concentrate trait.", "Grand Bazaar"],
  ["threat_display", "Threat Display", 67, 34, "familiar", "Your familiar helps you convey wordless threats through body language. Whenever you attempt an Intimidation check to Demoralize a creature, if your familiar is within 30 feet of your target and can act, it accompanies you with snarls, hisses, or raising its hackles. If it can do so, you don't take the normal –4 penalty on the Intimidation check if your target doesn't understand the language you're speaking.", "Grand Bazaar"],
  ["tremorsense", "Tremorsense", 68, 34, "familiar", "Your familiar is keenly aware of any vibrations traveling through a surface. It gains imprecise tremorsense with a range of 30 feet.", "Grand Bazaar"],
  ["versatile_form", "Versatile Form", 168, 124, "familiar", "The crafted body of your familiar allows you to make adjustments to it when required. Once per day, you can spend 10 minutes to change one familiar or master ability your familiar possesses. To select this ability, your familiar must be a construct, and you must be at least trained in Crafting.", "Tian Xia Character Guide"],
  ["wavesense", "Wavesense", 69, 34, "familiar", "Your familiar can sense vibrations in the water. It gains imprecise wavesense with a range of 30 feet.", "Grand Bazaar"],
];

// The leshy familiar abilities of the druid feat Leshy Familiar Secrets (p. 130), which only its own choice offers: the trait, ours,
// keeps them out of the day's others. Their AoN ids aren't known.
const LESHY = [
  ["grasping_tendrils", "Grasping Tendrils", "Your familiar can extend vines or similar tendrils, increasing its reach to 15 feet."],
  ["purify_air", "Purify Air", "Your familiar recycles air, providing enough oxygen for a Medium creature in areas with stale air, such as a sealed chamber or extradimensional space. Creatures within a 15-foot emanation of the leshy gain a +2 circumstance bonus to their saving throws against inhaled poison effects, olfactory effects, or other effects that rely on breathing (such as toxic cloud), at the GM’s discretion."],
  ["verdant_burst", "Verdant Burst", "When your familiar dies, it releases its primal energy to cast the 3-action version of heal, heightened to a rank 1 lower than your highest-rank spell slot. The heal spell gains a status bonus equal to twice the spell’s rank to the Hit Points it restores to plants. You must be able to cast 2nd-rank spells using spell slots to select this familiar ability."],
];
// The Advanced Player's Guide's (p. 124), for its own Leshy Familiar Secrets; Grasping Tendrils is in the same words.
const OLDER_LESHY = [
  ["purify_air_older", "Purify Air", "Your familiar recycles air, providing enough oxygen for a Medium creature in areas with stale air, such as a sealed chamber or extradimensional space. If the leshy is within the area of an inhaled poison effect or an effect that relies on smell, creatures within a 15-foot emanation from the leshy gain a +2 circumstance bonus to their saving throws against the effect."],
  ["verdant_burst_older", "Verdant Burst", "When your familiar dies, it releases its primal energy to cast the 3-action version of heal, heightened to a level 1 lower than your highest-level spell slot. The heal spell gains a status bonus equal to twice the spell's level to the Hit Points it restores to plants. You must be able to cast 2nd-level spells using spell slots to select this familiar ability.", RULES.verdant_burst.needs],
];

// The elementalist's (Elemental Familiar, Rage of Elements p. 59, fc82.66), which only that feat's choice offers.
const ELEMENTAL = [
  ["Air", "If your familiar stays completely still for 1 round, it becomes invisible until it next takes an action. Any motion, even being moved or carried by another creature, ends this effect."],
  ["Earth", "Your familiar gains resistance to physical damage (except adamantine) equal to half your level."],
  ["Fire", "Your familiar sheds bright light in a 20-foot radius (and dim light for the next 20 feet) and emits warmth. Creatures who remain within a 15-foot emanation don't take damage from severe environmental cold."],
  ["Metal", "Your familiar gains resistance to physical damage from metal weapons equal to half your level."],
  ["Water", "Your familiar can move through a gap at least 2 inches wide without Squeezing and can Squeeze through a gap at least 1 inch wide."],
  ["Wood", "If your familiar remains in bright light for 1 round, it gains fast healing equal to half your level. Once it is out of bright light, this effect ends."],
];

const record = (id, name, page, kind, text, rest, book = 'Player Core') => ({ id: `pf2e:familiar-ability:${id}`, name, type: 'familiar_ability', ends_with_parent: true, kind, text, source: { book, page }, ...rest, ...RULES[id] });

// Pet, p. 259: its own creature, beside a familiar (rules/familiar.js), with two of page 259's abilities for good.
const pets = asPet({ options: ABILITIES.filter(([, , , page]) => page === 259).map(([id, name, , , , text]) => ({ id, name,
  effects: [...(RULES[id]?.effects ?? (id === 'fast_movement' ? [{ target: 'familiar.fast_movement', value: 1 }] : [])), { target: 'familiar.fixed', op: 'add', entry: { id, name, text: text.replaceAll('Your familiar', 'Your pet').replaceAll("your familiar's", "your pet's") } }] })),
fast: RULES.fast_movement.choices[0].options });
const PET_FEAT = { entry_id: '8afff8a9-82f0-4379-87d7-2a23fdaf3f61', nodes: { 'pet.fast_movement': { base: 0 } }, grants: [{ id: 'pet', level: 1, ref: PET }],
  choices: [{ id: 'pet-abilities', level: 1, count: 2, distinct: true, access: true, text: 'When you gain your pet, choose two of the following abilities. If your pet is an animal that naturally has one of these abilities, you must select that ability. The GM might add some familiar abilities.', options: pets.options },
    { id: 'fast-movement', level: 1, count: { node: 'pet.fast_movement' }, text: "Increase one of the pet's Speeds from 25 feet to 40 feet.", options: pets.fast }] };

export default [
  ...ABILITIES.map(([id, name, aonid, page, kind, text]) => record(id, name, page, kind, text, { aonid })),
  ...OTHERS.map(([id, name, aonid, page, kind, text, book]) => record(id, name, page, kind, text, { aonid }, book)),
  ...LESHY.map(([id, name, text]) => record(id, name, 130, 'familiar', text, { traits: ['leshy_familiar', ...(id === 'grasping_tendrils' ? ['leshy_familiar_older'] : [])] })),
  ...OLDER_LESHY.map(([id, name, text, needs]) => record(id, name, 124, 'familiar', text, { traits: ['leshy_familiar_older'], ...(needs ? { needs } : {}) }, "Advanced Player's Guide")),
  ...ELEMENTAL.map(([name, text]) => record(`elemental_${name.toLowerCase()}`, name, 59, 'familiar', text, { traits: ['elemental_familiar', name.toLowerCase()], effects: [add('traits', name.toLowerCase(), name)] }, 'Rage of Elements')),
  PET_FEAT,
];
