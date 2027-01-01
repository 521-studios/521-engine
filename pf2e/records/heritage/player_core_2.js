// The heritages of Player Core 2's ancestries: Catfolk, Hobgoblin, Kobold and Tengu (pp. 9, 13, 21, 33, fc82.114). Each was read in full, and compared with
// Archives of Nethys on 2027-01-01.
import { ANCESTRY_RULES } from '../../ancestries.js';
import { innateCantrip } from '../../rules.js';

const { SAVES, better, circumstance, innateSpell, resistance, saves, says, COLD } = ANCESTRY_RULES;
const attack = (id) => ({ id, ref: { id: `pf2e:heritage-attack:${id}` } });
const DIEHARD = { name: 'Diehard', entry_id: '3885f116-af47-4f6b-b236-50ad6e8860f4', game_id: '7997399761c0c033bf148403c9380631', version: '1.0', book: 'Player Core', page: 254 };
const GROUP_COERCION = { name: 'Group Coercion', entry_id: '1fb06cb4-0abd-4f3b-954f-98212d49969a', game_id: '2476b3636cba0229a9ea1ddbf74baa0d', version: '1.0', book: 'Player Core', page: 256 };
const RIDE = { name: 'Ride', entry_id: '86462661-9423-4541-aeda-34e37b8ce5b7', game_id: '0c411b2d906f9494c40d07506e767b63', version: '1.0', book: 'Player Core', page: 261 };

// Elementheart's benefactors: "cold for air, electricity for earth, fire for fire, sonic for metal, acid for water, or poison for wood".
const ELEMENTS = [['air', 'Air', 'cold'], ['earth', 'Earth', 'electricity'], ['fire', 'Fire', 'fire'], ['metal', 'Metal', 'sonic'], ['water', 'Water', 'acid'], ['wood', 'Wood', 'poison']];

export default [
  // Catfolk, p. 9.
  // Clawed.
  { entry_id: 'c106dbf2-5c6c-4d6d-b683-63826bf78f0b', grants: [attack('catfolk_claw')] },
  // Hunting.
  { entry_id: 'd55ccf0c-7da5-4dfe-b24b-f0eb2977f5c2',
    effects: [{ target: 'senses', op: 'add', entry: { id: 'scent', name: 'Scent', acuity: 'imprecise', range: 30 } },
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
];
