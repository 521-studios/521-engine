// Permanent items of 5th level or lower, with their better versions, that print an item bonus (fc82.101): Player Core pp. 287-292, GM Core
// pp. 229-296, Player Core 2 pp. 278-310. One row each, written from print: what has the bonus, when, and its size in each version. The rest of
// what it prints is quoted as lines; mergeOverlay (pf2e/records.js, itemVersion) picks the version and adds the activations' lines itself.
import { RECALL_KNOWLEDGE } from '../../rules.js';

const to = (target, situation) => (value) => [{ target, value, bonus_type: 'item', ...(situation ? { situation } : {}) }];
const recall = (situation) => (value) => RECALL_KNOWLEDGE.map((t) => ({ ...t, value, bonus_type: 'item', situation }));
const all = (...fs) => (value) => fs.flatMap((f) => f(value));
// versions: [printed name, bonus (0 none), lines of that version's own]. lines: what every version also prints. more: effects every version has.
const item = (entry_id, bonus, versions, lines = [], { more = [], ...rest } = {}) => ({ entry_id, ...rest,
  versions: Object.fromEntries(versions.map(([name, value, own = []]) => [name, { effects: [...(value ? bonus(value) : []), ...more], lines: [...lines, ...own] }])) });
const cantrip = (tradition, name, aonid, entry_id, game_id) => ({ target: 'spells.innate', op: 'add', entry: { id: `${tradition}:spell_${name.replaceAll(' ', '_')}`, name, tradition, cantrip: true, aonid, ref: { entry_id, game_id, version: '1.0' } } });
const SEE_THROUGH = 'Once per day, when you activate the thurible, you can increase its revelations. During that activation, you can hold the thurible up to your eyes with an Interact action to gain the effects of see the unseen for 1 round by peering through the smoke.';
// An item whose versions aren't bonuses this table can give: each is quoted whole, after why.
const quoted = (entry_id, why) => ({ entry_id, versions: {}, ...(why ? { not_encoded: [why] } : {}) });

const potency = (n, rune, dice) => [`This weapon has a +${n} weapon potency rune (+${n} item bonus to attack rolls with the weapon)${rune ? ` and a ${rune} rune (${dice})` : ''}.`];
const MAGIC_WEAPONS = [['+1', potency(1)], ['+1 Striking', potency(1, 'striking', 'one extra damage die')], ['+2 Striking', potency(2, 'striking', 'one additional damage die')], ['+2 Greater Striking', potency(2, 'greater striking', 'two extra damage dice')],
  ['+3 Greater Striking', potency(3, 'greater striking', 'two extra damage dice')], ['+3 Major Striking', potency(3, 'major striking', 'three extra damage dice')]].map(([n, lines]) => [`Magic Weapon (${n})`, 0, lines]);

export default [
  // GM Core, worn items.
  // Arboreal Boots, p. 285.
  item('f400e57b-172b-48a7-ba5b-75d1cbdf18a5', to('skills.acrobatics'), [['Arboreal Boots', 1], ['Arboreal Boots (Greater)', 2, ["You also gain a 10-foot climb Speed while climbing plants or fungi and don't need to use your hands to Climb them."]]],
    ['The boots ... allow you to ignore difficult terrain from plants and fungi.']),
  // Bracelet of Dashing, p. 286. Jangling Dash is the switch.
  item('4e62f9fe-7eb9-4f5d-b1d7-5464993d4ad3', to('skills.acrobatics'), [['Bracelet of Dashing', 1]], [],
    { activations: { 'Jangling Dash': { switched: true } }, more: [{ target: 'speed', value: 10, bonus_type: 'status', situation: "for 1 minute after the Bracelet of Dashing's Jangling Dash, once per day" }] }),
  // Charlatan's Gloves, p. 286.
  item('57f606b5-8a12-4be3-aec3-27159bd2d878', to('skills.thievery'), [["Charlatan's Gloves", 1], ["Charlatan's Gloves (Greater)", 2, ["If you are also wearing a charlatan's cape, whenever you would move an object using telekinetic hand, you may instead have it disappear in a puff of smoke and reappear hovering in a space adjacent to yours. This is a teleportation effect. The item hovers until the end of your turn or until retrieved with an Interact action."]]],
    [], { more: [cantrip('occult', 'telekinetic hand', 1715, '1d3affb0-87af-4429-9db6-56c324b8917f', 'dc088490b65fad88dd78f0819eeda5f3')] }),
  // Coyote Cloak, p. 287.
  item('abe9fa50-bce4-44f5-b6b4-f935dbc0c13d', to('skills.survival'), [['Coyote Cloak', 1, ['If you critically succeed at your Survival check to Subsist, you can feed twice as many additional creatures.']],
    ['Coyote Cloak (Greater)', 2, ['if you critically succeed at a Survival check to Subsist, you can feed four times as many additional creatures.']]]),
  // Crafter's Eyepiece, p. 288.
  item('5dbc6486-5cf7-4f1e-aa20-0f8116cd5c07', to('skills.crafting'), [["Crafter's Eyepiece", 1], ["Crafter's Eyepiece (Greater)", 2]],
    ['When you Repair an item, increase the Hit Points restored to 10 + 10 per proficiency rank on a success or 15 + 15 per proficiency rank on a critical success.']),
  // Dancing Scarf, p. 288.
  item('033cf4b2-1111-4fc6-91e4-ce9720e9cdfb', to('skills.performance', 'to dance'), [['Dancing Scarf', 1], ['Dancing Scarf (Greater)', 2, ['When you activate the scarf, you can also Stride up to half your Speed or Step.']]]),
  // Demon Mask, p. 288.
  item('b50fcbad-ccef-4da8-be6a-b3ad9cf15e19', to('skills.intimidation'), [['Demon Mask', 1], ['Demon Mask (Greater)', 2, ['It casts 3rd-rank fear with a DC of 29.']]]),
  // Diplomat's Badge, p. 289. The day's +2 takes the place of the +1, since the higher item bonus counts.
  item('742b9698-9420-4d58-b65c-a27cb889fe05', to('skills.diplomacy'), [["Diplomat's Badge", 1]], [],
    { activations: { "Diplomat's Bearing": { switched: true } }, more: [{ target: 'skills.diplomacy', value: 2, bonus_type: 'item', situation: "with creatures of the group you succeeded at recalling with Diplomat's Bearing today" }] }),
  quoted('767bb805-01c8-4ca5-8dfd-37a6d36b162c', "Doubling Rings: the sheet doesn't copy one weapon's runes onto another. Etch them on the second weapon to see them"),
  // Handwraps of Mighty Blows, p. 290 (fc82.103): every unarmed attack gets the potency and the weapon dice, never more than one pair's. The main
  // damage only, so "two of that die size" follows each attack's own die.
  item('eff5f97b-def5-4e93-9a58-4912f7d8343d', ([potency, dice]) => [{ target: 'strikes.*.*.attack', value: potency, bonus_type: 'item', where: { category: 'unarmed' } },
    ...(dice ? [{ target: 'strikes.*.*.damage.0.count', value: dice, bonus_type: 'striking', where: { category: 'unarmed', main: true } }] : [])],
  [['+1', 1, 0], ['+1 striking', 1, 1], ['+2 striking', 2, 1], ['+2 greater striking', 2, 2], ['+3 greater striking', 3, 2], ['+3 major striking', 3, 3]].map(([n, ...runes]) => [`Handwraps of Mighty Blows (${n})`, runes]),
  ['You can upgrade, add, and transfer runes to and from the handwraps just as you would for a weapon, and you can attach talismans to the handwraps. Treat the handwraps as melee weapons of the brawling group with light Bulk for these purposes. Property runes apply only when they would be applicable to the unarmed attack you\'re using. For example, a property that must be applied to a slashing weapon wouldn\'t function when you attacked with a fist, but you would gain its benefits if you attacked with a claw or some other slashing unarmed attack.'],
  { not_encoded: ["Handwraps of Mighty Blows: property runes etched on them aren't given to your unarmed attacks. Only the version's potency and striking runes are"] }),
  // Healer's Gloves, p. 290.
  item('938c1499-bf53-4a86-8ed8-dc8c7dd2b047', to('skills.medicine'), [["Healer's Gloves", 1], ["Healer's Gloves (Greater)", 2, ['The gloves ... restore 4d6+15 Hit Points.']]]),
  // Lifting Belt, p. 292.
  item('84f3bc6d-b967-49dc-b634-15cb275763fd', to('skills.athletics'), [['Lifting Belt', 1]],
    ['You can carry Bulk equal to 6 + your Strength modifier before becoming encumbered, and you can hold and carry a total Bulk up to 11 + your Strength modifier.']),
  // Mage's Hat, p. 292.
  item('308b4b40-acd7-4ae3-8450-dfc14ce79ab2', to('skills.arcana'), [["Mage's Hat", 1], ["Mage's Hat (Greater)", 2, ["Each greater mage's hat has a specific 4th-rank summon spell from the arcane list woven into its fabric, typically summon animal or summon elemental. If you prepare arcane spells, you can change the spell to a different 4th-rank arcane summon spell you know when you invest it."]]],
    [], { more: [cantrip('arcane', 'prestidigitation', 1639, 'e9acb17d-1ffd-4009-b169-4e42005634a4', 'be5df2b65aadc2d61fedb88faa98d3fa')] }),
  // Obsidian Goggles, p. 293.
  item('228d2dcc-af21-4bfa-a3c4-94331090393a', to('perception', 'involving sight'), [['Obsidian Goggles', 1],
    ['Obsidian Goggles (Greater)', 2, ['the goggles can be activated any number of times per day, and the activation lasts until you deactivate it as an Interact action or the item is no longer invested by you, whichever comes first.']],
    ['Obsidian Goggles (Major)', 3, ['the goggles can be activated any number of times per day, the activation grants greater darkvision, and the activation lasts until you deactivate it as an Interact action or the item is no longer invested by you, whichever comes first.']]]),
  // Pendant of the Occult, p. 293.
  item('e4d1f77a-96ff-42cf-b9af-dd13190d3a43', to('skills.occultism'), [['Pendant of the Occult', 1], ['Pendant of the Occult (Greater)', 2]], [],
    { activations: { 'Dream Message': { activation_time: '10 minutes' } }, more: [cantrip('occult', 'guidance', 1549, '737ff8a7-ab8f-4263-9c2d-0a316d8a9962', 'f259b7cca862de098e4c55cb8869b6a3')] }),
  // Persona Mask, p. 293.
  item('eaec4039-9573-4854-890a-77584c1f1c1c', to('skills.performance', 'while acting, orating, performing comedy, or singing'), [['Persona Mask', 1], ['Persona Mask (Greater)', 2]]),
  // Shining Symbol, p. 295.
  item('4586830c-b345-4baf-a689-d16e0df1d200', to('skills.religion'), [['Shining Symbol', 1],
    ['Shining Symbol (Greater)', 2, ["Spiritual Light's penalty is –2, and while it's active your enemies in the light gain weakness 5 to spirit damage"]],
    ['Shining Symbol (Major)', 3, ["Spiritual Light's penalty is –3, and while it's active your enemies in the light gain weakness 10 to spirit damage."]]],
  ['The symbol casts dim light in a 20-foot emanation.']),
  // Symbol of Conflict, p. 296, uncommon.
  item('a3f44c4d-8459-4a87-b65e-2a3841d3f0c3', to('skills.religion'), [['Symbol of Conflict', 1],
    ['Symbol of Conflict (Greater)', 2, ['Change the list of spells to 4th-rank bane, bless, divine wrath, and cleanse affliction. The DC is 27 and the counteract modifier is +17.']],
    ['Symbol of Conflict (Major)', 3, ['Change the list of spells to 6th-rank bane, bless, divine wrath, and cleanse affliction. Add 6th-rank summon celestial to this list if you are holy and 6th-rank summon fiend if you are unholy. The DC is 38 and the counteract modifier is +28.']]],
  ['This tarnished necklace can be attuned only by someone who is holy or unholy.'],
  { more: ['fortitude', 'reflex', 'will'].map((s) => ({ target: `saves.${s}`, value: 1, bonus_type: 'circumstance', against: 'holy and unholy effects' })) }),
  // Ventriloquist's Ring, p. 296.
  item('cd8719ed-e9a5-4b09-b46d-91657ebc2a16', to('skills.deception'), [["Ventriloquist's Ring", 1], ["Ventriloquist's Ring (Greater)", 2, ['When you activate the ring, you gain the effects of 2nd-rank ventriloquism (DC 27). You can activate the ring any number of times per day.']]]),
  // Aeon Stone, p. 284, uncommon: only these two, from Pathfinder #213 pp. 81-82, print an item bonus. The others, to 16th level, are quoted whole.
  item('057e671c-8d1b-4ef8-9829-d67d9e47d14a', to('skills.crafting', 'to Craft'), [
    ['Aeon Stone (Formulating)', 1, ['The stone contains the knowledge of all formulas found in a basic crafter’s book. While you have the stone invested, you have the full knowledge of the stone’s formulas. This counts as having the formula for the purposes of Crafting checks. While you have this knowledge, you can write the formulas down for later use, such as if you lose access to the stone.', 'The resonant power allows you to cast phantasmal minion as an arcane innate spell once per day.']],
    ['Aeon Stone (Repairing)', 1, ['when Repairing an item, you restore an additional 5 Hit Points to the item (10 Hit Points on a critical success). The resonant power allows you to cast mending as an arcane innate spell once per day.']]],
  ['You can stow an aeon stone with an Interact action, and an orbiting stone can be snatched out of the air with a successful Disarm action against you. A stowed or removed stone remains invested, but its effects are suppressed until you return it to orbit your head again.',
    'Each aeon stone also gains a resonant power when slotted into a special magical item called a wayfinder']),

  // GM Core, held items and others.
  // Maestro's Instrument, p. 275.
  item('08e41eb7-6454-47fb-8663-26f298117813', to('skills.performance', 'while playing music with this instrument'), [["Maestro's Instrument (Lesser)", 1], ["Maestro's Instrument (Moderate)", 2, ['the charm spell is 4th rank (DC 27).']], ["Maestro's Instrument (Greater)", 3, ['the charm spell is 8th rank (DC 38).']]]),
  // Skeleton Key, p. 276.
  item('86633a8b-c15b-42f8-b8ba-37de3638fa93', to('skills.thievery', 'to Pick a Lock with the key'), [['Skeleton Key', 1], ['Skeleton Key (Greater)', 2, ['you can activate the key once per hour.']]],
    ["This key can be used in place of a thieves' toolkit when attempting to Pick a Lock", "If the skeleton key becomes broken due to a critical failure on the check, it works as a normal thieves' toolkit and loses its benefits until repaired."], { activations: { 'Loosen Lock': { trigger: "You attempt to Pick a Lock but haven't rolled yet" } } }),
  // Thurible of Revelation, p. 277. Burn Incense is the switch.
  item('b075ffc4-b85d-4197-89f0-2bbe96b7bc31', to('skills.religion', 'while you hold the thurible and its incense burns'), [['Thurible of Revelation (Lesser)', 1],
    ['Thurible of Revelation (Moderate)', 2, [SEE_THROUGH]],
    ['Thurible of Revelation (Greater)', 3, [SEE_THROUGH, 'The greater version shares the once-per-day enhanced revelations of the moderate version, except peering through the smoke also grants you the effects of truesight.']]],
  [], { activations: { 'Burn Incense': { cost: 'incense worth at least 5 gp', switched: true } } }),
  quoted('75adc39b-94e7-41fb-b3e2-e198a8b4e405'), // Staff of Healing, p. 280: its bonus is to Hit Points restored.
  quoted('9246fff1-685d-4773-bf1f-7e104105af2f', 'Magic Armor: put its runes on the armor you wear, and they count there'), // p. 229
  // Magic Weapon, pp. 240-241. The data has no text for its versions.
  item('7ca42eb5-a87c-4aa5-974b-03d24c0800a6', () => [], MAGIC_WEAPONS, ['A magic weapon is a weapon etched with only fundamental runes. A weapon potency rune gives an item bonus to attack rolls with the weapon, and a striking rune increases the weapon’s number of weapon damage dice.'],
    { not_encoded: ['Magic Weapon: put its runes on the weapon you use, and they count there'] }),

  // Player Core, adventuring gear.
  // Alchemist's Lab, p. 287.
  item('e9a67752-0a65-4a3b-ad07-4476469e1506', to('skills.crafting', "to create alchemical items with the expanded alchemist's lab"), [["Alchemist's Lab", 0], ["Alchemist's Lab (Expanded)", 1]], ["You need an alchemist's lab to Craft alchemical items during downtime."]),
  // Artisan's Toolkit, p. 287.
  item('a22101ed-6142-4bfb-a200-0f23d4dc71f4', to('skills.crafting', "to Craft with the sterling artisan's toolkit"), [["Artisan's Toolkit", 0], ["Artisan's Toolkit (Sterling)", 1]],
    ["You need this toolkit to create items from raw materials with the Craft skill. ... Different sets are needed for different work, as determined by the GM; for example, a blacksmith's toolkit differs from a woodworker's toolkit.", "If you wear your artisan's toolkit, you can draw and replace it as part of the action that uses it."]),
  // Climbing Kit, p. 287.
  item('c369c2be-1fd3-4583-9502-b9d8606d286a', to('skills.athletics', 'to Climb with the extreme climbing kit'), [['Climbing Kit', 0], ['Climbing Kit (Extreme)', 1]],
    ["Climbing kits allow you to attach yourself to the wall you're Climbing, moving half as quickly as usual (minimum 5 feet) but letting you attempt a DC 5 flat check whenever you critically fail to prevent a fall.", 'A single kit has only enough materials for one climber; each climber needs their own kit. If you wear your climbing kit, you can access it as part of a Climb action.']),
  // Compass, p. 288. Sense Direction is Survival's.
  item('cc25d8b1-e107-4339-8590-961a426c7984', to('skills.survival', 'to Sense Direction or navigate with the lensatic compass'), [['Compass', 0], ['Compass (Lensatic)', 1]],
    ["A compass helps you Sense Direction or navigate, provided you're in a location with uniform magnetic fields. Without a compass, you take a –2 item penalty to these checks (similar to using a shoddy item)."]),
  // Concealed Sheath, p. 288.
  item('11fe029e-8755-4f20-9bb0-f2c0693ddcb0', to('skills.stealth', 'to hide or conceal the item in the concealed sheath, and for the DC'), [['Concealed Sheath', 1]], ['This leather sheath is large enough to hold an item of up to light Bulk', 'You can affix it to the inside of a boot, under a bracer or sleeve, or in other inconspicuous locations to gain a +1 item bonus']),
  // Crowbar, p. 288.
  item('706bc299-016b-41ea-ac1f-f778ef302c12', to('skills.athletics', 'to Force Open anything that can be pried open, with the levered crowbar'), [['Crowbar', 0], ['Crowbar (Levered)', 1]],
    ['Without a crowbar, prying something open takes a –2 item penalty to the Athletics check to Force Open.']),
  // Detective's Kit, p. 288: "checks", of any kind.
  item('917f1ed2-24f6-4754-8141-b2f61fe8173b', all(to('perception', 'to investigate a crime scene, a clue, or similar details'), to('skills.*', 'to investigate a crime scene, a clue, or similar details')), [["Detective's Kit", 1]], ["a detective's kit uses one hand if wearing the kit and two hands otherwise."]),
  // Disguise Kit, p. 288: "relevant checks", which it says are Deception's.
  item('590fe8dd-a1d1-41e1-9e1d-794a4e9338b2', to('skills.deception', 'relevant to the elite disguise kit, such as to Impersonate'), [['Disguise Kit', 0], ['Disguise Kit (Replacement Cosmetics)', 0], ['Disguise Kit (Elite)', 1], ['Disguise Kit (Elite Cosmetics)', 0]],
    ['You usually need a disguise kit to set up a disguise in order to Impersonate someone using the Deception skill.', "If you've crafted a large number of disguises, you can replenish your cosmetics supply with replacement cosmetics suitable for the type of your disguise kit. You can draw and replace a worn disguise kit as part of the action that uses it."]),
  // Fishing Tackle, p. 288: print names no skill.
  item('672e02be-ae37-4365-9500-f1260305afdc', to('skills.*', 'to fish with the professional fishing tackle'), [['Fishing Tackle', 0], ['Fishing Tackle (Professional)', 1]], ['This kit include a collapsible fishing pole, fishhooks, line, lures, and a fishing net.']),
  // Healer's Toolkit, p. 288.
  item('150e3ec2-0cfe-48e3-9e6a-3729ddd41f2b', to('skills.medicine', "to Administer First Aid, Treat Disease, Treat Poison, or Treat Wounds with the expanded healer's toolkit"), [["Healer's Toolkit", 0], ["Healer's Toolkit (Expanded)", 1]],
    ['This kit of bandages, herbs, and suturing tools is necessary for Medicine checks to Administer First Aid, Treat Disease, Treat Poison, or Treat Wounds.', "If you wear your healer's toolkit, you can draw and replace its tools as part of the action that uses them."]),
  // Magnifying Glass, p. 288.
  item('90c0b802-e1a1-40a3-bec7-a37dbd3ff69e', to('perception', 'to notice minute details of documents, fabric, and the like'), [['Magnifying Glass', 1]]),
  // Musical Instrument, p. 290.
  item('0ec8bbd1-d3e2-42b8-a6ec-5e9cf250b4a4', to('skills.performance', 'using this virtuoso instrument'), [['Musical Instrument (Handheld)', 0], ['Musical Instrument (Heavy)', 0], ['Musical Instrument (Virtuoso Handheld)', 1], ['Musical Instrument (Virtuoso Heavy)', 1]],
    ['Heavy instruments such as large drums, a full set of chimes, and keyboard instruments are less portable and generally need to be stationary while being played.']),
  // Repair Toolkit, p. 290.
  item('c03768e5-bb5b-454d-b531-48656a7925a2', to('skills.crafting', 'to Repair with the superb repair toolkit'), [['Repair Toolkit', 0], ['Repair Toolkit (Superb)', 1]], ['You can use a repair toolkit to Repair items using the Crafting skill.', 'You can draw and replace a worn repair toolkit as part of the action that uses it.']),
  // Scholarly Journal, p. 290, uncommon. The Pathfinder Chronicle is from the Character Guide, p. 110.
  item('db1d7280-ba59-4448-bfac-032e850e308d', recall('to Recall Knowledge about the subject of your scholarly journal, after 1 minute referencing it'), [['Scholarly Journal', 1], ['Scholarly Journal (Compendium)', 1, ['requires both hands to use; each compendium contains several journals and grants its bonus on a broader topic, such as all undead or a whole city.']], ['Pathfinder Chronicle', 1]]),
  // Spyglass, p. 292.
  item('da36e3cd-f6cf-4c83-8840-1752b43dbaff', to('perception', 'to notice details at a distance with the fine spyglass'), [['Spyglass', 0], ['Spyglass (Fine)', 1]], ['A typical spyglass lets you see eight times farther than normal.']),
  // Survey Map, p. 292, uncommon.
  item('defbcd4b-4a34-4147-b302-cbd70c7f492a', all(to('skills.survival', 'related to the location on your survey map'), recall('to Recall Knowledge related to the location on your survey map')), [['Survey Map', 1], ['Survey Map (Atlas)', 1, ['An atlas ... requires both hands to use.']]]),
  // Thieves' Toolkit, p. 292.
  item('7f2dab34-8def-425f-8023-a6442131cafe', to('skills.thievery', "to Pick Locks and Disable Devices with the infiltrator thieves' toolkit"), [["Thieves' Toolkit", 0], ["Thieves' Toolkit (Replacement Picks)", 0], ["Thieves' Toolkit (Infiltrator)", 1], ["Thieves' Toolkit (Infiltrator Picks)", 0]],
    ["You need a thieves' toolkit to Pick Locks or Disable Devices (of some types) using the Thievery skill. ... If your thieves' toolkit is broken, you can repair it by replacing the lock picks with replacement picks appropriate to your toolkit; this doesn't require using the Repair action.", "If you wear your thieves' toolkit, you can draw and replace it as part of the action that uses it."]),

  // Player Core 2.
  // Alchemist Goggles, p. 310.
  item('64454269-678b-4cae-bec4-30d60ba8a06a', to('skills.crafting', 'to Craft alchemical items'), [
    ['Alchemist Goggles', 1, ["If your Strike with an alchemical bomb fails (but doesn't critically fail), you gain a +1 item bonus to the splash damage the target of the Strike takes."]],
    ['Alchemist Goggles (Greater)', 2, ['the item bonus to splash damage on a miss is +2.']], ['Alchemist Goggles (Major)', 3, ['the item bonus to splash damage on a miss is +3.']]],
  ['When making Strikes with alchemical bombs, you ignore lesser cover.']),
  // Glamorous Buckler, p. 279, and Mariner's Splint, p. 278, uncommon: a specific shield's and armor's own numbers aren't read.
  item('210bfbb1-7c17-462c-bc58-0eb03275a338', to('skills.deception', 'to Feint while you have the glamorous buckler raised'), [['Glamorous Buckler', 1]], [],
    { not_encoded: ["Glamorous Buckler: its Hardness 3, HP 6 and BT 3, and the AC it gives as a shield, aren't on the sheet"] }),
  item('01d2782a-081d-4a90-9085-472338996225', to('skills.athletics', 'to Climb or Swim'), [["Mariner's Splint", 1]], ['The armor ... increases the distance you move when you successfully Climb or Swim by 5 feet.'],
    { not_encoded: ["Mariner's Splint: its AC, penalties and +1 rune as armor aren't on the sheet"] }),
];
