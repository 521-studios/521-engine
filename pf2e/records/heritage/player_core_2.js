// The heritages of Player Core 2's ancestries: the Catfolk, Hobgoblin, Kholo, Kobold, Lizardfolk, Ratfolk, Tengu and Tripkee, and the versatile Dragonblood and Duskwalker (pp. 9-48, fc82.114). Each was read in full, and compared with
// Archives of Nethys on 2027-01-01.
import { ANCESTRY_RULES } from '../../ancestries.js';
import { innateCantrip } from '../../rules.js';

const { SAVES, afflictions, better, betterAfflictions, circumstance, DARKVISION, DRAGONBLOOD, LOW_LIGHT_OR_DARK, SCENT, innateSpell, replaced, resistance, saves, says, COLD, COMBAT_CLIMBER, TERRAIN_STALKER } = ANCESTRY_RULES;
const attack = (id) => ({ id, ref: { id: `pf2e:heritage-attack:${id}` } });
const DIEHARD = { name: 'Diehard', entry_id: '3885f116-af47-4f6b-b236-50ad6e8860f4', game_id: '7997399761c0c033bf148403c9380631', version: '1.0', book: 'Player Core', page: 254 };
const GROUP_COERCION = { name: 'Group Coercion', entry_id: '1fb06cb4-0abd-4f3b-954f-98212d49969a', game_id: '2476b3636cba0229a9ea1ddbf74baa0d', version: '1.0', book: 'Player Core', page: 256 };
const RIDE = { name: 'Ride', entry_id: '86462661-9423-4541-aeda-34e37b8ce5b7', game_id: '0c411b2d906f9494c40d07506e767b63', version: '1.0', book: 'Player Core', page: 261 };

// Elementheart's benefactors: "cold for air, electricity for earth, fire for fire, sonic for metal, acid for water, or poison for wood".
const ELEMENTS = [['air', 'Air', 'cold'], ['earth', 'Earth', 'electricity'], ['fire', 'Fire', 'fire'], ['metal', 'Metal', 'sonic'], ['water', 'Water', 'acid'], ['wood', 'Wood', 'poison']];
const versatile = (id, name) => ['traits', 'ancestry.feat_traits'].map((target) => ({ target, op: 'add', entry: { id, name } }));

export default [
  // Catfolk, p. 9.
  // Clawed.
  { entry_id: 'c106dbf2-5c6c-4d6d-b683-63826bf78f0b', grants: [attack('catfolk_claw')] },
  // Hunting.
  { entry_id: 'd55ccf0c-7da5-4dfe-b24b-f0eb2977f5c2',
    effects: [SCENT,
      circumstance('skills.survival', 2, { situation: "to Track a creature or object you've smelled before" })],
    not_encoded: ["Hunting Catfolk: \"The GM will usually double the range if you're downwind from the creature or halve the range if you're upwind.\" The sheet shows 30 feet"] },
  // Jungle.
  { entry_id: 'f9ea6bad-c5b0-4f95-9fe1-8717ce43df54', effects: [says('jungle_catfolk', 'Jungle Catfolk', 'You ignore difficult terrain from undergrowth, and greater difficult terrain from undergrowth is only difficult terrain for you.')] },
  // Liminal: detect magic (Player Core p. 323), as Seer Elf's, but occult.
  { entry_id: 'df085821-fc77-400e-8722-25c2c3f7e684',
    effects: [innateSpell('detect magic', 'occult', 1485, 'f99ef092-b18b-4ff5-b1d4-81971060e436', 'fffe93b42ee63fd14eb6c0a2741c77b4'),
    circumstance('skills.occultism', 1, { situation: 'to Recall Knowledge about creatures that originated on planes other than the Universe' })] },
  // Nine Lives.
  { entry_id: '2bb3322f-803c-4bc2-9b15-89c91aa66b11',
    effects: [says('nine_lives_catfolk', 'Nine Lives Catfolk', "While you're dying, you don't add your dying value to the DC of your recovery checks (this means the DC is typically 10).")],
    grants: [{ id: 'diehard', level: 1, feat_kind: 'general', ref: DIEHARD }] },
  // Sharp-Eared.
  { entry_id: '9c4d16e7-6c47-4ac9-9293-cb031241f697',
    effects: [circumstance('perception', 2, { situation: 'to locate undetected creatures that you could hear within 30 feet with a Seek action' }),
      says('sharp_eared_catfolk', 'Sharp-Eared Catfolk', "As long as you're aware of a creature via sound, once per round, your ears can help you Point Out the creature to all allies as a free action.")] },
  // Winter.
  { entry_id: '44c8bb97-b7b3-40c3-b89a-43c6858606b6', effects: [resistance('cold')], not_encoded: [COLD] },

  // Hobgoblin, p. 13.
  // Elfbane: the reaction itself is read from print.
  { entry_id: '5036d4ab-f653-4f31-8c0d-a064a69dc5f5', effects: [...saves(1, { situation: 'with Resist Elf Magic, against a magical effect' }), ...saves(2, { situation: 'with Resist Elf Magic, against an arcane effect' })] },
  // Runtboss.
  { entry_id: 'f753e1b1-1088-4419-9f64-cc1347cd708e', grants: [{ id: 'group-coercion', level: 1, feat_kind: 'skill', ref: GROUP_COERCION }],
    effects: [says('runtboss_hobgoblin', 'Runtboss Hobgoblin', 'If you roll a success on an Intimidation check to Coerce a goblin, you get a critical success instead; if you roll a critical failure, you get a failure instead.')] },
  // Shortshanks.
  { entry_id: 'fcb48b48-df2c-46ed-bbc1-2ae9ab525c4d', grants: [{ id: 'ride', level: 1, feat_kind: 'general', ref: RIDE }], effects: [says('shortshanks_hobgoblin', 'Shortshanks Hobgoblin', 'You are not off-guard while you Climb.')] },
  // Smokeworker.
  { entry_id: '60e50df4-1a22-4c79-8112-728ce46535d8', effects: [resistance('fire'), says('smokeworker_hobgoblin', 'Smokeworker Hobgoblin', 'You automatically succeed at the DC 5 flat check to target a concealed creature if that creature is concealed only by smoke.')] },
  // Warmarch.
  { entry_id: '767275cb-1c4a-454a-9ccc-5f670db1eb2c', effects: [says('warmarch_hobgoblin', 'Warmarch Hobgoblin', "If you fail, but don't critically fail, to Subsist in the wilderness, you can still keep yourself fed with poor meals. When exploring, you can Hustle twice as long before you have to stop.")] },
  // Warrenbred.
  { entry_id: 'eaeea86d-d9d6-4bbf-8f56-744f47eb8512', effects: [says('warrenbred_hobgoblin', 'Warrenbred Hobgoblin', "While you're underground, when you target an opponent that is concealed from you or hidden from you, reduce the DC of the flat check to 3 for a concealed target or 9 for a hidden one. In addition, if you roll a success on an Acrobatics check to Squeeze, you get a critical success instead.")] },

  // Kholo, p. 17.
  // Ant.
  ((r) => ({ entry_id: '82604abe-3a63-4f8c-a328-0ed0c83bdcf2', ...r, nodes: { ...r.nodes, 'size.small': { base: 0 } },
    effects: [...r.effects, { target: 'size.small', value: 1 },
      circumstance('skills.deception', 1, { situation: 'to Lie when specifically claiming innocence, and for your DC against Sense Motive checks to uncover such lies' }),
      circumstance('skills.deception', 1, { situation: 'for initiative' })] }))(replaced(['deception'], { already: true, text: 'You are trained in Deception (or another skill if you were already trained in Deception).' })),
  // Cave.
  { entry_id: 'e9d927b0-64af-45af-8072-c7f37642349a', effects: [DARKVISION] },
  // Dog: "you can increase your Speed to 30 feet", from the Kholo's 25.
  { entry_id: '25e86c44-c5c4-47c6-9d76-6304b7c73ae3', effects: [{ target: 'speed', value: 5, situation: 'with both hands free, running on all fours' }],
    not_encoded: ['Dog Kholo: "you can increase your Speed to 30 feet" is +5 feet here, so with another increase, such as Fleet\'s, the sheet goes past 30'] },
  // Great: "10 Hit Points from your ancestry instead of 8".
  { entry_id: 'd18dcc79-b5bf-4d59-b85a-db61a5c1341f', effects: [{ target: 'hp_max', value: 2 }, circumstance('skills.athletics', 1, { situation: 'to Reposition, Shove, or Trip' })] },
  // Sweetbreath.
  ((r) => ({ entry_id: 'c15f986f-7085-4156-80db-13246534607b', ...r, effects: [...r.effects, circumstance('skills.diplomacy', 1, { situation: 'to Make an Impression if the target can smell your breath' })] }))(
    replaced(['diplomacy'], { already: true, text: 'You are trained in Diplomacy (or another skill if you were already trained in Diplomacy).' })),
  // Winter.
  { entry_id: '10977d6e-f7f1-418f-bc73-6c3ef44d095e', effects: [resistance('cold')], not_encoded: [COLD] },
  // Witch.
  { entry_id: '4ce7f098-d256-4106-b375-97465d5d78a9', effects: [innateSpell('figment', 'occult', 1528, '6fe45909-7ba4-477a-b91e-7e6633b0f502', '1722a348037ea3f27f8d37bcf46ca3c0'),
    circumstance('skills.deception', 1, { situation: 'to Create a Diversion and Impersonate when using only your voice' })] },

  // Kobold, p. 21.
  // Cavernstalker.
  { entry_id: '39c11854-380e-4064-bc49-a8b890c8966a',
    effects: [says('cavernstalker_kobold', 'Cavernstalker Kobold', "When Climbing rock walls, stalactites, and other natural stone features, you move at half your Speed on a success and at full Speed on a critical success (and you move at full Speed on a success if you have Quick Climb). This doesn't affect you if you're using a climb Speed. If you roll a success on an Acrobatics check to Squeeze, you get a critical success instead.")] },
  // Dragonscaled: "10 Hit Points from your ancestry instead of 6".
  { entry_id: 'dbd90eeb-9eed-4f78-b5e7-1327a018cad8',
    effects: [{ target: 'hp_max', value: 4 }, ...saves(1, { against: 'dragon breath, effects with the sleep trait, and effects that would make you paralyzed' })] },
  // Elementheart.
  { entry_id: 'a4e9f3fc-b2e3-4435-b9ca-f2d452639d28',
    choices: [{ id: 'element', level: 1, text: 'Choose air, earth, fire, metal, water, or wood for your elemental benefactor.', options: ELEMENTS.map(([id, name, type]) => ({ id, name, effects: [resistance(type)] })) }] },
  // Spellhorn. Being trained, and Charisma, is what any innate spell gives.
  { entry_id: 'afef7dd4-8993-4eb6-a2dd-332e8df455fc',
    choices: [innateCantrip('arcane', 'Choose one common cantrip from the arcane spell list. You can Cast this Spell as an arcane innate spell at will.')] },
  // Strongjaw.
  { entry_id: '2f3f3ca5-ffe5-4db9-b78e-d5494aa00e0a', grants: [attack('kobold_jaws')] },
  // Tunnelflood.
  { entry_id: 'da2f085d-5d7f-4527-a319-e9b3683517fd', effects: [{ target: 'speed.swim', value: 15, bonus_type: 'speed' }] },
  // Venomtail: its action, in full.
  { entry_id: 'f18c3a42-6d5e-43b4-99b1-b5a7e4886d6e',
    effects: [says('tail_toxin', 'Tail Toxin', "One action (manipulate), once per day. Requirements: You are wielding a piercing or slashing weapon. You apply your tail's venom to a piercing or slashing weapon. If your next Strike with that weapon before the end of your next turn hits and deals damage, you deal persistent poison damage equal to your level to the target.")],
    not_encoded: ["Venomtail Kobold: Tail Toxin's persistent poison damage isn't on your Strikes"] },

  // Lizardfolk, p. 25.
  // Cliffscale.
  { entry_id: 'aab8cf5f-61a3-4aef-b9bb-3502803690ea', grants: [COMBAT_CLIMBER],
    effects: [says('cliffscale_lizardfolk', 'Cliffscale Lizardfolk', "As long as you aren't wearing footwear, you can use the sticky pads on your feet to climb, leaving your hands free. Additionally, if you roll a success on an Athletics check to climb, you get a critical success instead.")] },
  // Cloudleaper.
  { entry_id: 'bfd4e8b5-eae1-4b68-acac-01c856050dc7', effects: [says('cloudleaper_lizardfolk', 'Cloudleaper Lizardfolk', "As long as you can act and have enough room, you can open the flaps to slow any fall just enough to avoid taking damage (whether you have the room to do so depends on the GM's discretion).")] },
  // Frilled: its action too, in full.
  { entry_id: 'dc9fff82-8263-423a-925e-7254b6c441c3',
    effects: [says('frilled_lizardfolk', 'Frilled Lizardfolk', "You can flare your neck frill and flex your dorsal spines, Demoralizing your foes. When you do, Demoralize loses the auditory trait and gains the visual trait, and you don't take a penalty when you attempt to Demoralize a creature that doesn't understand your language."),
      says('threatening_approach', 'Threatening Approach', 'Two actions. You Stride to be adjacent to a foe and Demoralize that foe. If you succeed, the foe is frightened 2 instead of frightened 1.')] },
  // Sandstrider.
  { entry_id: '4b09e7b8-efe6-4c7a-a7ce-8771cce8ead8', effects: [resistance('fire'), says('sandstrider_lizardfolk', 'Sandstrider Lizardfolk', 'You can go 10 times as long as normal before you are affected by starvation or thirst.')],
    not_encoded: ['Sandstrider Lizardfolk: "Environmental heat effects are one step less extreme for you"', 'Sandstrider Lizardfolk: "unless you wear protective gear or take shelter, environmental cold effects are one step more extreme for you"'] },
  // Unseen.
  { entry_id: '4d3c4c58-db9a-440b-be83-51768c15b75b', effects: [circumstance('skills.stealth', 2, { situation: 'after changing your skin color to blend into your surroundings' }),
    says('unseen_lizardfolk', 'Unseen Lizardfolk', "You can change your skin color to blend in with your surroundings, making minor shifts with a single action and dramatic changes over the course of an hour. When you're in an area where your coloration is roughly similar to the environment (for instance, forest green in a forest), you can use the minor, single-action application of this ability to make localized changes that help you blend into your surroundings, gaining a +2 circumstance bonus to Stealth checks until your surroundings change in coloration or pattern.")] },
  // Wetlander. Swift Swimmer raises it.
  { entry_id: '2eb21a6e-19d2-4ebc-84ee-2ebed38668a9', effects: [{ target: 'speed.swim', value: 15, bonus_type: 'speed' }] },
  // Woodstalker.
  { entry_id: '33582d50-78b3-4b79-9ad5-f2b51b7d4dab', grants: [{ ...TERRAIN_STALKER, answers: { terrain: { value: 'underbrush', name: 'Underbrush' } } }],
    effects: [says('woodstalker_lizardfolk', 'Woodstalker Lizardfolk', "You can always use the Take Cover action when in forest or jungle terrain to gain cover, even if you're not next to an obstacle you would normally be able to Take Cover behind.")] },

  // Ratfolk, p. 29.
  // Deep.
  { entry_id: 'dcb19601-2e22-4787-98b6-a882dee4216c', effects: [DARKVISION] },
  // Desert: "you can increase your Speed to 30 feet", from the Ratfolk's 25.
  { entry_id: '92db2620-dc65-4932-b4ee-d6be7d640ced', effects: [{ target: 'speed', value: 5, situation: 'with both hands free, running on all fours' }, says('desert_rat', 'Desert Rat', 'You can go 10 times longer than normal before you are affected by starvation or thirst.')],
    not_encoded: ['Desert Rat: "you can increase your Speed to 30 feet" is +5 feet here, so with another increase, such as Fleet\'s, the sheet goes past 30', 'Desert Rat: "environmental heat effects are one step less extreme for you"', 'Desert Rat: "unless you wear protective gear or take shelter, environmental cold effects are one step more extreme for you"'] },
  // Longsnout.
  { entry_id: '4c5f52e5-5eca-4a89-9553-c3761218aeab', effects: [SCENT, circumstance('perception', 2, { situation: 'to Seek a creature or object within the range of your scent' })],
    not_encoded: ["Longsnout Rat: \"The GM will usually double the range if you're downwind from the creature or halve the range if you're upwind.\" The sheet shows 30 feet"] },
  // Sewer.
  { entry_id: 'e893e7e6-f98d-42c2-addf-12ac6f755e5f', effects: [...afflictions(), ...betterAfflictions('sewer-rat'), says('sewer_rat', 'Sewer Rat', 'You are immune to the disease putrid plague. If you roll a success on a saving throw against a disease or poison, you get a critical success instead. If you have a different ability that would improve the save in this way (such as the battle hardened fighter class feature), if you roll a critical failure on the save you get a failure instead.')],
    not_encoded: ['Sewer Rat: "if you roll a critical failure on the save you get a failure instead" isn\'t applied when you have another such ability'] },
  // Shadow.
  ((r) => ({ entry_id: '8346585f-a043-446c-bb8e-391bf0a80608', ...r, effects: [...r.effects, says('shadow_rat', 'Shadow Rat', "You can use Intimidation to Coerce animals. When you Demoralize an animal, you don't take a penalty for not sharing a language with it. Animals' attitudes toward you begin one degree worse than normal, usually starting at unfriendly instead of indifferent for domesticated animals, and hostile instead of unfriendly for wild animals.")] }))(
    replaced(['intimidation'], { text: 'If you would automatically become trained in Intimidation (from your background or class, for example), you become trained in another skill of your choice.' })),
  // Snow.
  { entry_id: '16e94510-d0ad-4358-ae0c-7cda92ee9d8f', effects: [resistance('cold')], not_encoded: [COLD] },
  // Tunnel.
  { entry_id: 'be961b26-3adb-40e8-ae99-ec88fe22797e', grants: [{ id: 'quick-squeeze', level: 1, feat_kind: 'bonus', ref: { name: 'Quick Squeeze', entry_id: '2764ef2d-5f14-4191-a2f1-633a977b581e', game_id: '0b7af9dc12263aaff43d46812417999e', version: '1.0', book: 'Player Core', page: 260 } }],
    effects: [says('tunnel_rat', 'Tunnel Rat', "Tight spaces not tight enough to require the Squeeze action aren't difficult terrain for you.")] },

  // Tengu, p. 33.
  // Dogtooth: "Your beak unarmed attack gains the deadly d8 trait."
  { entry_id: '0c75d5c6-606b-4c40-86a2-e7068a6482f2', nodes: { 'ancestry.beak': { base: 1 } }, grants: [attack('dogtooth_beak')] },
  // Jinxed.
  { entry_id: '2ab4c73a-f074-4991-a59d-19c7dba3a0fb',
    effects: [...['curse', 'misfortune'].flatMap((trait) => better(SAVES, `jinxed-tengu-${trait}`, 'If you succeed at a saving throw against a curse or misfortune effect, you get a critical success instead.', { traits: [trait] })),
      says('jinxed_tengu', 'Jinxed Tengu', 'When you would gain the doomed condition, attempt a DC 17 flat check. On a success, reduce the value of the doomed condition you would gain by 1.')] },
  // Mountainkeeper.
  { entry_id: '31e33ddf-d590-4202-b3b3-519dc54a6d10',
    effects: [innateSpell('vitality lash', 'primal', 1744, '12953836-9790-47a7-812a-4e207b3c5b15', '5140538c24ecd4e8f6a55d214cdc1236'),
      says('mountainkeeper_tengu', 'Mountainkeeper Tengu', "Each time you cast a spell from a tengu heritage or ancestry feat, you can decide whether it's a divine or primal spell.")] },
  // Skyborn.
  { entry_id: '934926b0-830e-4c51-8b22-7f3f48eca524', effects: [says('skyborn_tengu', 'Skyborn Tengu', 'You take no damage from falling, regardless of the distance you fall.')] },
  // Stormtossed.
  { entry_id: 'c1d83dcf-812a-4a16-842e-92a112619f96', effects: [resistance('electricity'), says('stormtossed_tengu', 'Stormtossed Tengu', 'You automatically succeed at the flat check to target a concealed creature if that creature is concealed only by rain or fog.')] },
  // Taloned.
  { entry_id: '7b945b8f-df40-4345-a95c-95a76e78237b', grants: [attack('talons')] },
  // Wavediver.
  { entry_id: '9600121f-4e71-4af7-9561-46c8412ef908', effects: [{ target: 'speed.swim', value: 15, bonus_type: 'speed' }] },

  // Tripkee, p. 37. Poisonhide's reaction is read from print (review/no_rules.js).
  // Riverside.
  { entry_id: '9c486eb1-33c4-4483-a2e4-ec7e8395d160', effects: [{ target: 'speed.swim', value: 15, bonus_type: 'speed' }] },
  // Snaptongue.
  { entry_id: 'da1412ba-1f55-4ba5-88cc-29d41bbc34af', effects: [says('snaptongue_tripkee', 'Snaptongue Tripkee', "You can use your tongue to deliver spells with a range of touch and perform extremely simple Interact actions, such as opening some types of unlocked doors. Your tongue can't perform actions that require fingers or significant manual dexterity, including any action that would require a check to accomplish, and you can't use it to hold items.")] },
  // Stickytoe.
  { entry_id: '82678dab-baf1-4a90-b395-8b93e868383e', effects: [...['fortitude', 'reflex'].map((s) => circumstance(`saves.${s}`, 2, { situation: 'for your DC against Disarm, Shove, Reposition, or Trip' })),
    says('stickytoe_tripkee', 'Stickytoe Tripkee', 'When ascending trees, vines, and other foliage, if you roll a success on the Athletics check to Climb, you get a critical success instead.')] },
  // Thickskin: "8 Hit Points from your ancestry instead of 6".
  { entry_id: '65aabcb3-39a9-461c-a23a-68ddb1dab270', effects: [{ target: 'hp_max', value: 2 }, ...afflictions()] },
  // Windweb.
  { entry_id: 'cfeac6b2-5023-46f5-9dff-7f4cb1aadd9d', effects: [says('windweb_tripkee', 'Windweb Tripkee', 'As long as you have one hand free, you take no falling damage, regardless of the distance you fall.')] },

  // Versatile: Dragonblood, p. 44, and Duskwalker, p. 48 (Dhampir is in dhampir.js). Draconic, which print adds to the additional languages, is a common
  // language, so every ancestry's choice has it.
  { entry_id: 'c25cfa1e-5f99-4507-a4f2-24c45c5962d1', nodes: DRAGONBLOOD.NODES, effects: [...versatile('dragonblood', 'Dragonblood'),
    ...better(SAVES, 'dragonblood', 'When you roll a success on a saving throw against a fear effect, you get a critical success instead.', { traits: ['fear'] })],
    choices: [{ id: 'exemplar', level: 1, optional: true, text: 'You can choose your exemplar when you create your character, but are only required to choose one when you select a feat or other option that requires you to have one (such as Breath of the Dragon).',
      options: DRAGONBLOOD.DRAGONS.map(([name, tradition, type, save]) => ({ id: name.toLowerCase(), name, when: { node: `dragonblood.fits.${tradition}`, min: 1, off: `your lineage isn't ${tradition}` }, effects: [
        says('draconic_exemplar', `Draconic Exemplar (${name})`, `Its tradition is ${tradition}, and its dragon breath is a cone of ${type} damage with a ${save} save.`),
        ...[['15-foot cone', { if_on: [DRAGONBLOOD.BREATH], if_off: [DRAGONBLOOD.FORMIDABLE] }], ['30-foot cone', { if_on: [DRAGONBLOOD.BREATH, DRAGONBLOOD.FORMIDABLE] }]].map(([cone, when]) => ({ ...says('breath_of_the_dragon', 'Breath of the Dragon', `Yours is a ${cone} of ${type} damage with a basic ${save} save, and has the ${type} trait if there is one.`), ...when })),
        { ...(type === 'bludgeoning' ? { target: 'dragonblood.other_resistance', value: 1 } : resistance(type)), if_on: [DRAGONBLOOD.RESISTANCE] }] })) }],
    not_encoded: ['Dragonblood: "If you choose a dragon from a different source, work with your GM to determine if you have access to it." Only the eight in Player Core 2\'s table are offered'] },
  { entry_id: '827e72ed-4bac-4fb5-bf4d-22280f7fdd97', effects: [...versatile('duskwalker', 'Duskwalker'), LOW_LIGHT_OR_DARK, says('duskwalker', 'Duskwalker', 'Neither your body nor your spirit can ever become undead.')] },
];
