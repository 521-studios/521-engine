// The heritages of Player Core 2's ancestries: Catfolk and Kobold (pp. 9, 21, fc82.114). Each was read in full, and compared with
// Archives of Nethys on 2027-01-01.
import { ANCESTRY_RULES } from '../../ancestries.js';
import { innateCantrip } from '../../rules.js';

const { circumstance, resistance, saves, says, COLD } = ANCESTRY_RULES;
const attack = (id) => ({ id, ref: { id: `pf2e:heritage-attack:${id}` } });
const DIEHARD = { name: 'Diehard', entry_id: '3885f116-af47-4f6b-b236-50ad6e8860f4', game_id: '7997399761c0c033bf148403c9380631', version: '1.0', book: 'Player Core', page: 254 };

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
    effects: [{ target: 'spells.innate', op: 'add', entry: { id: 'occult:detect_magic', name: 'detect magic', tradition: 'occult', cantrip: true, aonid: 1485,
      ref: { game_id: 'fffe93b42ee63fd14eb6c0a2741c77b4', entry_id: 'f99ef092-b18b-4ff5-b1d4-81971060e436', version: '1.0' } } },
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
];
