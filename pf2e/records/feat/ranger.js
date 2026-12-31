// Ranger feats, levels 1 to 4 (Player Core pp. 157-159, fc82.64), and the legacy ones with no remastered version. Each was read
// in full; those that need nothing on the sheet are in review/no_rules.js. Shared ones are in feat/druid.js (Animal Companion, Companion's Cry) and
// feat/fighter_human_elf.js (Twin Parry), and Snare Specialist's in feat/snares.js.
import { ALREADY_TRAINED, WHEN_RANKED } from '../../modules.js';
import { PICKED_WARDEN, WARDEN, wardenSpell } from '../../rules.js';

const SAVES = ['fortitude', 'reflex', 'will'];
// A benefit with no number, in print's words, among the sheet's abilities (fc82.72).
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const circumstance = (target, value, situation, more = {}) => ({ target, value, bonus_type: 'circumstance', situation, ...more });
const gives = (entry_id, name, aonid, ...not_encoded) => ({ entry_id, effects: [...WARDEN, wardenSpell(name, aonid)], ...(not_encoded.length ? { not_encoded } : {}) });

// The warden spells of a tier: our spells don't name it, and it goes by rank (initial 1st, advanced 2nd, master 3rd, peerless
// 5th; 521-Architect). A legacy spell is told by its school, a trait the remaster dropped; any other ranger spell is "another you have access to".
const SCHOOLS = ['abjuration', 'conjuration', 'divination', 'enchantment', 'evocation', 'necromancy', 'transmutation'];
const warden = (entry_id, tier, rank) => ({ entry_id, nodes: { [`ranger.${tier}_warden`]: { list: true } }, effects: WARDEN,
  choices: [{ id: 'spell', level: 1, distinct: `${tier}-warden`, adds: PICKED_WARDEN, text: `You gain your choice of one warden spell from the ${tier} warden spells (or another you have access to).`,
    from: { type: 'spell', traits: ['ranger', 'focus'], any: [{ not_traits: SCHOOLS, level: { min: rank, max: rank } }, { on_list: { list: `ranger.${tier}_warden`, off: `not one of the ${tier} warden spells` } }] } }] });

// Favored Terrain's second benefit, with Unimpeded Journey. Only Plains' number is on the sheet: for a Speed you may already have, print
// gives one thing or the other, which a line can't tell apart.
const speedToo = (s) => `you gain a ${s} Speed equal to your Speed, or a +10-foot status bonus to your ${s} Speed if you already had one`;
const weather = (what, over) => `you need to eat and drink only one-tenth as much as usual, you aren't affected by severe or extreme ${what}, and you can walk ${over} at full Speed without needing to Balance`;
const TERRAINS = { Aquatic: speedToo('swim'), Arctic: weather('cold', 'across ice and snow'), Desert: weather('heat', 'along sand'), Forest: speedToo('climb'), Mountain: speedToo('climb'),
  Plains: 'you gain a +10-foot status bonus to your land Speed', Sky: 'you gain a +10-foot status bonus to your fly Speed, if you have one',
  Swamp: 'you can move across bogs at full Speed, even if they are deep enough to be greater difficult terrain or to normally require you to Swim', Underground: speedToo('climb') };

const ACE = 'with Crossbow Ace, after you Hunt Prey or reload this crossbow';
const freeHunt = (id, name, one, it) => says(id, name, `When you roll initiative and can see ${one}, you can Hunt Prey as a free action, designating that enemy, even if you haven't identified the ${it} yet with Recall Knowledge. This doesn't apply against such an enemy disguised as another creature, and the GM determines whether it applies against a creature disguised as ${one}.`);

export default [
  warden('b470e958-d333-420d-a59b-aafc448e13ef', 'initial', 1),
  warden('de2d877e-0b5e-42e5-a473-a8cd04f7b4b2', 'advanced', 2),
  // Advanced Player's Guide p. 132: a named warden spell each, the remastered one where there is one.
  gives('b267e5c8-895a-4d80-9734-d82d5529a39c', 'gravity weapon', 1863),
  gives('bd4c4815-c20a-4926-b2ed-49040e18a1fc', 'heal companion', 1864),
  gives('896a4ccb-b1e3-4534-b5a2-417d017d53ce', 'magic hide', 1865),
  gives('dc420a05-722d-4f13-8099-40ead0e6eb2f', 'snare hopping', 776),
  gives('ca167877-d2e1-46a3-8db9-63e56bac8e44', 'animal feature', 1866),
  gives('2b41656a-3fb1-4504-b390-4249ec87e633', "hunter's luck", 1868),
  gives('244f428e-62cb-473a-a8c3-391458ca3026', 'soothing mist', 1869),
  // Monster Hunter, p. 157, and Monster Warden, p. 159.
  ...['9047a506-96b6-493b-8189-98ef3c916cdd', 'b0c63a36-ba60-45fa-a578-240908f3156c'].map((entry_id) => ({ entry_id,
    effects: ['strikes.*.*.attack', 'spellcasting.*.attack', 'spells.innate_attack'].map((n) => circumstance(n, 1, 'for your next attack roll against your hunted prey, after Monster Hunter')) })),
  { entry_id: '2face83e-d788-4614-9764-6ec184551a69',
    effects: ['ac', ...SAVES.map((s) => `saves.${s}`)].map((n) => circumstance(n, 2, "against your hunted prey's next attack or effect, after Monster Hunter")) },
  // The older one, Core Rulebook p. 170: +1 to both, each for its own next time.
  { entry_id: '98d4e1f5-880b-481e-acef-4637ea424446', effects: [circumstance('ac', 1, "against your hunted prey's next attack, after Monster Hunter"),
    ...SAVES.map((s) => circumstance(`saves.${s}`, 1, "for your next save against your hunted prey, after Monster Hunter"))] },
  // Crossbow Ace, Core Rulebook p. 170; the remastered one is another feat. Older crossbows are in the bow group.
  { entry_id: 'f64b3765-56da-4788-82a7-23bb55c61219', effects: [{ group: 'crossbow' }, ...['crossbow', 'hand_crossbow', 'heavy_crossbow', 'alchemical_crossbow'].map((weapon) => ({ group: 'bow', weapon }))].flatMap((where) => [
    circumstance('strikes.*.*.damage.0.flat', 2, ACE, { where: { kind: 'ranged', ...where } }),
    { target: 'strikes.*.*.damage.0.die', value: 2, bonus_type: 'die_step', situation: ACE, where: { kind: 'ranged', category: 'simple', ...where } }]) },
  // Animal Empathy, p. 158.
  ...[['1bbd728b-a2ba-432f-bf81-d3b58cc016cb', 'Animal Empathy'], ['09d92e36-45bc-4777-ad9e-a530bacb1b30', 'Wild Empathy']].map(([entry_id, name]) => ({ entry_id, effects: [says(name.toLowerCase().replace(' ', '_'), name, 'You can use Diplomacy to Make an Impression on animals and to make very simple Requests of them. In most cases, wild animals will give you time to make your case.')] })),
  // Favored Terrain, p. 158. Unimpeded Journey comes at 11th level.
  ...[['0eb15731-7d01-4dca-9135-f2dd5eb4a4c1', 'Unimpeded Journey'], ['819131b6-e376-4c36-a909-8f90b1eaa670', 'Wild Stride']].map(([entry_id, feature]) => ({ entry_id, nodes: { 'ranger.unimpeded_journey': { base: 0 } },
    choices: [{ id: 'terrain', level: 1, text: 'Choose your favored terrain.', options: Object.entries(TERRAINS).map(([name, more]) => ({ id: name.toLowerCase(), name, effects: [
      says(`favored_terrain_${name.toLowerCase()}${feature === 'Wild Stride' ? '_older' : ''}`, `Favored Terrain (${name})`, `When in your favored terrain (${name.toLowerCase()}), you can ignore the effects of non-magical difficult terrain. If you have ${feature}, while there ${more}.`),
      ...(name === 'Plains' ? [{ target: 'speed', compute: WHEN_RANKED, args: { rank: 'level', min: 1, node: 'ranger.unimpeded_journey', value: 10 }, bonus_type: 'status', situation: 'in your favored terrain' }] : [])] })) }] })),
  // Hunter's Aim, p. 158: a ranged weapon Strike, so no unarmed attack.
  ...[['0a602308-0645-4ba0-b75d-764fb25a80a1', ' and any lesser cover'], ['aea42e67-f31b-49e7-ad91-d4b163dde1a7', '']].map(([entry_id, cover]) => ({ entry_id,
    effects: [...['simple', 'martial', 'advanced'].map((category) => circumstance('strikes.*.*.attack', 2, "with Hunter's Aim, against your hunted prey", { where: { kind: 'ranged', category } })),
      says(cover ? 'hunters_aim' : 'hunters_aim_older', "Hunter's Aim", `On Hunter's Aim's ranged weapon Strike against your hunted prey, you ignore its concealed condition${cover}.`)] })),
  // United Assault, Knights of Lastwall p. 82.
  { entry_id: 'c6c87c70-1dcf-4b08-9173-a8d0c7f15339', effects: ['1 other creature', '2 other creatures', '3 other creatures', '4 or more other creatures']
    .map((who, i) => circumstance('strikes.*.*.damage.0.flat', i + 1, `with United Assault, ${who} damaged the target since the end of its last turn`)) },
  // Far Shot, p. 159.
  ...['76b0ee40-22bc-4c3a-b2c9-f748c5340386', 'c07de527-fcc5-462b-ab1f-8000225b0d57'].map((entry_id) => ({ entry_id, effects: [{ target: 'weapons.far_shot', value: 1 }] })),
  // Farabellus Flip, Pathfinder Society Guide p. 119.
  { entry_id: '32d42713-d6e3-4551-a399-11228df94bb2', effects: [circumstance('ac', 2, 'against the attack that triggers Farabellus Flip')] },
  // Favored Prey, p. 159, and Giant Hunter, Kingmaker Companion Guide p. 23.
  ...[['73cb121b-6df7-40c4-bcfe-f0235dcdbc9a', 'Favored Prey'], ['eee0aad1-6feb-4980-92e0-eb1e378d40fe', 'Favored Enemy']].map(([entry_id, feat]) => ({ entry_id,
    choices: [{ id: feat.split(' ')[1].toLowerCase(), level: 1, text: `Choose your ${feat.toLowerCase()}.`, options: [['animals', 'Animals', 'an animal'], ['beasts', 'Beasts', 'a beast'], ['dragons', 'Dragons', 'a dragon'], ['fungi_and_plants', 'Fungi and plants', 'a fungus or plant']].map(([id, name, one]) => ({ id, name,
      effects: [freeHunt(`${feat.toLowerCase().replace(' ', '_')}_${id}`, `${feat} (${name})`, one, 'creature')] })) }] })),
  { entry_id: 'f74d001f-cfd8-4d79-9a9a-e5fc2c891c9b', effects: [freeHunt('giant_hunter', 'Giant Hunter', 'a giant', 'giant')] },
  // Greenwatch Initiate, Impossible Lands p. 129.
  { entry_id: 'a55c3688-6e27-4e82-8b1a-da4fb54bcf88', effects: [{ target: 'rank.skills.survival', op: 'rank', value: 2 }],
    grants: [{ id: 'experienced-tracker', level: 1, feat_kind: 'bonus', ref: { name: 'Experienced Tracker', entry_id: 'c6e34d83-018e-45ad-a1b0-b5cc90065898', game_id: '921b11e399689e90abfbeda962aa4633', version: '1.0', book: 'Player Core', page: 255 } },
      { id: 'survey-wildlife', level: 1, feat_kind: 'bonus', ref: { name: 'Survey Wildlife', entry_id: '9a5ed3f7-9c46-44d3-a7d3-4ccc2339a91c', game_id: '9d4aae483437e791c08f40e189a2abd3', version: '1.0', book: 'Player Core', page: 263 } }] },
  // Haft Striker Stance, War of Immortals p. 59: the haft is a mode of the weapon's own (withHaft, pf2e/records.js).
  { entry_id: 'f49bf896-b326-4a9b-9a94-dbcadec1cdec', effects: [{ target: 'stance.haft_striker', value: 1 },
    says('haft_striker_stance', 'Haft Striker Stance', "While in this stance, you can use feats and abilities that normally require you to be wielding two melee weapons each in a different hand, treating the haft as the second weapon, but you can't use abilities that require you to be wielding a two-handed weapon.")] },
  // Ranger Dedication, Player Core p. 217 and Core Rulebook p. 228.
  ...[['e00a44c4-b323-4da6-adac-3f3a4de3bc8f', ['Ranger Dedication: "If you gain a warden spell through this archetype, you become trained in spell attacks and spell DCs." Not on the sheet']], ['46fb9a45-4140-4718-b1aa-46d201bd7abf', []]].map(([entry_id, more]) => ({ entry_id,
    nodes: { 'feat.{app}.replaced': { base: 0 } }, grants: [{ id: 'hunt-prey', level: 1, ref: { id: 'pf2e:class-feature:ranger:hunt-prey' } }],
    effects: [{ target: 'rank.skills.survival', op: 'rank', value: 1 }, { target: 'feat.{app}.replaced', compute: ALREADY_TRAINED, args: { skills: ['survival'], picks: true } }],
    choices: [{ id: 'skill', level: 1, count: { node: 'feat.{app}.replaced' }, distinct: true, from: { list: 'skills' }, new: 'skill',
      text: 'If you were already trained in Survival, you instead become trained in another skill of your choice.', effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1 }] }],
    not_encoded: ['Ranger Dedication: "You become trained in ranger class DC." The sheet has only your own class\'s DC', ...more] })),
  // Vindicator Dedication, War of Immortals p. 64: with it, the Vindication edge needs no GM's say.
  { entry_id: '6ad801c4-a1d4-4e48-883b-6725b4708f3f', nodes: { 'ranger.vindicator': { list: true } },
    effects: [{ target: 'ranger.vindicator', op: 'add', entry: { id: 'vindication', name: 'Vindication' } }],
    not_encoded: ['Vindicator Dedication: "You can use Religion to Coerce, Gather Information, Make an Impression, or make a Request as long as you are in a town or city with a church dedicated to your deity." Not on the sheet, nor its +2 circumstance bonus'] },
];
