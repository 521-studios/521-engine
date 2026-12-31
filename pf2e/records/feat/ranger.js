// Ranger feats, levels 1 to 4 (Player Core pp. 157-159, fc82.64), and the legacy ones with no remastered version. Each was read
// in full; those that need nothing on the sheet are in review/no_rules.js. Shared ones are in feat/druid.js (Animal Companion) and
// feat/fighter_human_elf.js (Twin Parry).
import { WHEN_RANKED } from '../../modules.js';
import { PICKED_WARDEN, WARDEN, wardenSpell } from '../../rules.js';

const SAVES = ['fortitude', 'reflex', 'will'];
const line = (entry_id, ...not_encoded) => ({ entry_id, not_encoded });
const circumstance = (target, value, situation, more = {}) => ({ target, value, bonus_type: 'circumstance', situation, ...more });
const COMPANION = "the companion isn't on the sheet";
const gives = (entry_id, name, aonid, ...not_encoded) => ({ entry_id, effects: [...WARDEN, wardenSpell(name, aonid)], ...(not_encoded.length ? { not_encoded } : {}) });

// The warden spells of a tier: our spells don't name it, and it goes by rank (initial 1st, advanced 2nd, master 3rd, peerless
// 5th; 521-Architect). A legacy spell is told by its school, a trait the remaster dropped; any other ranger spell is "another you have access to".
const SCHOOLS = ['abjuration', 'conjuration', 'divination', 'enchantment', 'evocation', 'necromancy', 'transmutation'];
const warden = (entry_id, tier, rank) => ({ entry_id, nodes: { [`ranger.${tier}_warden`]: { list: true } }, effects: WARDEN,
  choices: [{ id: 'spell', level: 1, distinct: `${tier}-warden`, adds: PICKED_WARDEN, text: `You gain your choice of one warden spell from the ${tier} warden spells (or another you have access to).`,
    from: { type: 'spell', traits: ['ranger', 'focus'], any: [{ not_traits: SCHOOLS, level: { min: rank, max: rank } }, { on_list: { list: `ranger.${tier}_warden`, off: `not one of the ${tier} warden spells` } }] } }] });

const TERRAINS = ['Aquatic', 'Arctic', 'Desert', 'Forest', 'Mountain', 'Plains', 'Sky', 'Swamp', 'Underground'];

export default [
  warden('b470e958-d333-420d-a59b-aafc448e13ef', 'initial', 1),
  warden('de2d877e-0b5e-42e5-a473-a8cd04f7b4b2', 'advanced', 2),
  // Advanced Player's Guide p. 132: a named warden spell each, the remastered one where there is one.
  gives('b267e5c8-895a-4d80-9734-d82d5529a39c', 'gravity weapon', 1863),
  gives('bd4c4815-c20a-4926-b2ed-49040e18a1fc', 'heal companion', 1864, `Heal Companion: ${COMPANION}`),
  gives('896a4ccb-b1e3-4534-b5a2-417d017d53ce', 'magic hide', 1865, `Magic Hide: ${COMPANION}`),
  gives('dc420a05-722d-4f13-8099-40ead0e6eb2f', 'snare hopping', 776),
  gives('ca167877-d2e1-46a3-8db9-63e56bac8e44', 'animal feature', 1866),
  gives('2b41656a-3fb1-4504-b390-4249ec87e633', "hunter's luck", 1868),
  gives('244f428e-62cb-473a-a8c3-391458ca3026', 'soothing mist', 1869),
  // Monster Hunter, p. 157, and Monster Warden, p. 159.
  { entry_id: '9047a506-96b6-493b-8189-98ef3c916cdd',
    effects: ['strikes.*.*.attack', 'spellcasting.*.attack', 'spells.innate_attack'].map((n) => circumstance(n, 1, 'for your next attack roll against your hunted prey, after Monster Hunter')) },
  { entry_id: '2face83e-d788-4614-9764-6ec184551a69',
    effects: ['ac', ...SAVES.map((s) => `saves.${s}`)].map((n) => circumstance(n, 2, "against your hunted prey's next attack or effect, after Monster Hunter")) },
  // Animal Empathy, p. 158.
  line('1bbd728b-a2ba-432f-bf81-d3b58cc016cb', 'Animal Empathy: "You can use Diplomacy to Make an Impression on animals and to make very simple Requests of them." Not on the sheet'),
  // Favored Terrain, p. 158. Unimpeded Journey comes at 11th level.
  { entry_id: '0eb15731-7d01-4dca-9135-f2dd5eb4a4c1', nodes: { 'ranger.unimpeded_journey': { base: 0 } },
    choices: [{ id: 'terrain', level: 1, text: 'Choose your favored terrain.', options: TERRAINS.map((name) => ({ id: name.toLowerCase(), name, ...(name !== 'Plains' ? {} : {
      effects: [{ target: 'speed', compute: WHEN_RANKED, args: { rank: 'level', min: 1, node: 'ranger.unimpeded_journey', value: 10 }, bonus_type: 'status', situation: 'in your favored terrain' }] }) })) }],
    not_encoded: ['Favored Terrain: "When in that terrain, you can ignore the effects of non-magical difficult terrain." Not on the sheet',
      'Favored Terrain: of the second benefits Unimpeded Journey gives at 11th level, only the +10 feet in plains is on the sheet'] },
  // Hunter's Aim, p. 158: a ranged weapon Strike, so no unarmed attack.
  { entry_id: '0a602308-0645-4ba0-b75d-764fb25a80a1',
    effects: ['simple', 'martial', 'advanced'].map((category) => circumstance('strikes.*.*.attack', 2, "with Hunter's Aim, against your hunted prey", { where: { kind: 'ranged', category } })),
    not_encoded: ['Hunter\'s Aim: "ignore your prey\'s concealed condition and any lesser cover". Not on the sheet'] },
  // United Assault, Knights of Lastwall p. 82.
  line('c6c87c70-1dcf-4b08-9173-a8d0c7f15339', 'United Assault: "a circumstance bonus to damage rolls equal to the number of other different creatures that damaged the target since the end of the target\'s last turn, to a maximum of a +4 circumstance bonus". Not on the sheet'),
  // Companion's Cry, p. 159.
  line('1bc92c6a-079d-4716-9e9e-3760a19a7a5f', `Companion's Cry: ${COMPANION}`),
  // Far Shot, p. 159.
  { entry_id: '76b0ee40-22bc-4c3a-b2c9-f748c5340386', effects: [{ target: 'weapons.far_shot', value: 1 }] },
  // Farabellus Flip, Pathfinder Society Guide p. 119.
  { entry_id: '32d42713-d6e3-4551-a399-11228df94bb2', effects: [circumstance('ac', 2, 'against the attack that triggers Farabellus Flip')] },
  // Favored Prey, p. 159, and Giant Hunter, Kingmaker Companion Guide p. 23.
  { entry_id: '73cb121b-6df7-40c4-bcfe-f0235dcdbc9a',
    choices: [{ id: 'prey', level: 1, text: 'Choose your favored prey.', options: [['animals', 'Animals'], ['beasts', 'Beasts'], ['dragons', 'Dragons'], ['fungi_and_plants', 'Fungi and plants']].map(([id, name]) => ({ id, name })) }],
    not_encoded: ['Favored Prey: "When you roll initiative and can see an enemy that belongs to the chosen category, you can Hunt Prey as a free action, designating that enemy." Not on the sheet'] },
  line('f74d001f-cfd8-4d79-9a9a-e5fc2c891c9b', 'Giant Hunter: "When you roll initiative and can see a giant, you can Hunt Prey as a free action, designating that enemy as your prey." Not on the sheet'),
  // Greenwatch Initiate, Impossible Lands p. 129.
  { entry_id: 'a55c3688-6e27-4e82-8b1a-da4fb54bcf88', effects: [{ target: 'rank.skills.survival', op: 'rank', value: 2 }],
    grants: [{ id: 'experienced-tracker', level: 1, feat_kind: 'bonus', ref: { name: 'Experienced Tracker', entry_id: 'c6e34d83-018e-45ad-a1b0-b5cc90065898', game_id: '921b11e399689e90abfbeda962aa4633', version: '1.0', book: 'Player Core', page: 255 } },
      { id: 'survey-wildlife', level: 1, feat_kind: 'bonus', ref: { name: 'Survey Wildlife', entry_id: '9a5ed3f7-9c46-44d3-a7d3-4ccc2339a91c', game_id: '9d4aae483437e791c08f40e189a2abd3', version: '1.0', book: 'Player Core', page: 263 } }] },
  // Haft Striker Stance, War of Immortals p. 59: the haft is a mode of the weapon's own (withHaft, pf2e/records.js).
  { entry_id: 'f49bf896-b326-4a9b-9a94-dbcadec1cdec', effects: [{ target: 'stance.haft_striker', value: 1 }],
    not_encoded: ['Haft Striker Stance: "you can use feats and abilities that normally require you to be wielding two melee weapons each in a different hand, treating the haft as the second weapon, but you can\'t use abilities that require you to be wielding a two-handed weapon." The sheet doesn\'t check it'] },
  // Snare Specialist, Core Rulebook p. 172 (bd_521Studios-fc82.65).
  line('a41d4df3-73d7-4fcd-a160-f466f9245cd9', "Snare Specialist: the snares' formulas and the ones you prepare each day aren't on the sheet"),
  // Vindicator Dedication, War of Immortals p. 64: with it, the Vindication edge needs no GM's say.
  { entry_id: '6ad801c4-a1d4-4e48-883b-6725b4708f3f', nodes: { 'ranger.vindicator': { list: true } },
    effects: [{ target: 'ranger.vindicator', op: 'add', entry: { id: 'vindication', name: 'Vindication' } }],
    not_encoded: ['Vindicator Dedication: "You can use Religion to Coerce, Gather Information, Make an Impression, or make a Request as long as you are in a town or city with a church dedicated to your deity." Not on the sheet, nor its +2 circumstance bonus'] },
];
