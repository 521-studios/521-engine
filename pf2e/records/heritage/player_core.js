// The heritages of the Dwarf, Gnome, Goblin, Halfling, Leshy and Orc, and the versatile Changeling, Nephilim and Dromaar
// (Player Core pp. 43-83, fc82.40). Each was read in full. The six ancestries' own numbers come from print. A rule that
// changes no number is an automatic ability named for its heritage, as print gives it no name (doc 14 §11, fc82.14).
import { HALF_LEVEL_MIN_1 } from '../../modules.js';
import { COMMON_LANGUAGES, innateCantrip, UNCOMMON_LANGUAGES } from '../../rules.js';

const SAVES = ['fortitude', 'reflex', 'will'];
const add = (target, id, name, extra = {}) => ({ target, op: 'add', entry: { id, name }, ...extra });
const ability = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const DARKVISION = add('senses', 'darkvision', 'Darkvision');
const LOW_LIGHT = add('senses', 'low_light_vision', 'Low-Light Vision');
// "low-light vision, or you gain darkvision if your ancestry already has low-light vision"
const LOW_LIGHT_OR_DARK = { ...LOW_LIGHT, instead: { has: 'low_light_vision', in: 'ancestry.senses', entry: { id: 'darkvision', name: 'Darkvision' } } };
const versatile = (traits) => traits.flatMap(([id, name]) => [add('traits', id, name), add('ancestry.feat_traits', id, name)]);
const resistance = (type) => ({ target: `resistances.${type}`, compute: HALF_LEVEL_MIN_1, bonus_type: 'resistance' });
const circumstance = (target, value, when) => ({ target, value, bonus_type: 'circumstance', ...when });
const saves = (value, when) => SAVES.map((s) => circumstance(`saves.${s}`, value, when));
const better = (save, id, text, more) => ({ target: `degrees.saves.${save}`, op: 'add', entry: { id, from: 'success', to: 'critical_success', ...more, text } });
// Trained before the class, with no "already trained" rule of its own (fc82.38).
const trained = (skill) => [{ target: `rank.skills.${skill}`, op: 'rank', value: 1 }, { target: `skills.before_class.${skill}`, op: 'rank', value: 1 }];
const feat = (id, name, entry_id, game_id, page, kind, more = {}) => ({ id, level: 1, feat_kind: kind, ref: { name, entry_id, game_id, version: '1.0', book: 'Player Core', page }, ...more });
const attack = (id) => ({ id, ref: { id: `pf2e:heritage-attack:${id}` } });
const WELLSPRING = 'heritage.wellspring_gnome.tradition';
const HEAT = 'You treat environmental heat effects as if they were one step less extreme (incredible heat becomes extreme, extreme heat becomes severe, and so on).';
const COLD = 'You treat environmental cold effects as if they were one step less extreme (incredible cold becomes extreme, extreme cold becomes severe, and so on).';
// Rock Dwarf and Root Leshy print the same +2 on two DCs and on saves; each DC is 10 + its save.
const FIRM = [...['fortitude', 'reflex'].map((s) => circumstance(`saves.${s}`, 2, { situation: 'for your DC against Reposition, Shove, or Trip' })),
  ...saves(2, { against: 'effects that would move you or knock you prone' })];

export default [
  // Dwarf, p. 43.
  // Ancient-Blooded: Call on Ancient Blood itself is read from print, with the reactions.
  { entry_id: 'a1fa9a7f-8955-4959-9fc6-9caa69d19396', effects: saves(1, { situation: 'after Call on Ancient Blood, until the end of the turn' }) },
  // Death Warden: "the void trait or was created by an undead creature", so two entries.
  { entry_id: 'b1842701-71f1-4c97-b51a-31aa31095bd6',
    effects: SAVES.flatMap((s) => [['void', { traits: ['void'] }], ['undead', { against: 'effects created by undead creatures' }]].map(([id, more]) => better(s, `death-warden-dwarf-${id}`,
      'If you roll a success on a saving throw against an effect that has the void trait or was created by an undead creature, you get a critical success instead.', more))) },
  // Forge.
  { entry_id: 'f06307a7-3ac5-4ba7-a307-05b93a6af7d6', effects: [resistance('fire')], not_encoded: [HEAT] },
  // Rock.
  { entry_id: 'dac5b08d-e28b-4da6-ba9a-f6d9f69a1daa',
    nodes: { 'heritage.rock_dwarf': { base: 0 } }, // Steadying Stone reads it (feat/druid.js)
    effects: [{ target: 'heritage.rock_dwarf', value: 1 }, ...FIRM, ability('rock_dwarf', 'Rock Dwarf', 'If any effect would force you to move 10 feet or more, you are moved only half the distance.')] },
  // Strong-Blooded.
  { entry_id: 'a11faa43-68bd-4665-8811-c92464e206ea',
    effects: [resistance('poison'), ability('strong_blooded_dwarf', 'Strong-Blooded Dwarf', 'Each of your successful saving throws against a poison affliction reduces its stage by 2, or by 1 for a virulent poison. Each critical success against an ongoing poison reduces its stage by 3, or by 2 for a virulent poison.')] },

  // Gnome, p. 51.
  // Chameleon.
  { entry_id: '80e8ab13-3762-4c31-9133-2630a7154adf', effects: [circumstance('skills.stealth', 2, { situation: 'after shifting your coloration to match your surroundings' })] },
  // Fey-touched. It keeps the gnome and humanoid traits.
  { entry_id: '17eca4ab-5c39-48d7-af15-2bfc3c79edc7', effects: [add('traits', 'fey', 'Fey')],
    choices: [innateCantrip('primal', 'Choose one cantrip from the primal spell list. You can cast this spell as a primal innate spell at will. You can change this cantrip to a different one from the same list once per day by meditating for 10 minutes.')] },
  // Sensate.
  { entry_id: '02cef1f5-0ee6-4ea1-83cd-95b7f1818ef3',
    effects: [{ target: 'senses', op: 'add', entry: { id: 'scent', name: 'Scent', acuity: 'imprecise', range: 30 } },
      circumstance('perception', 2, { situation: 'to locate an undetected creature within the range of your scent' })],
    not_encoded: ["Sensate Gnome: \"The GM will usually double the range if you're downwind from the creature or halve the range if you're upwind.\" The sheet shows 30 feet"] },
  // Umbral.
  { entry_id: '03ad7986-64c3-40ba-9067-ba7f456700f3', effects: [DARKVISION] },
  // Wellspring.
  { entry_id: '978d0095-81ab-4641-bec1-ea6ccbf470f8',
    nodes: { [WELLSPRING]: { list: true } },
    choices: [{ id: 'tradition', level: 1, options: ['arcane', 'divine', 'occult'], text: 'Choose arcane, divine, or occult.', effects: [{ target: WELLSPRING, op: 'add', entry: { id: '{pick}' } }] },
      innateCantrip({ list: WELLSPRING }, "You gain one cantrip from that magical tradition's spell list. You can cast this spell as an innate spell at will, as a spell of your chosen tradition.")],
    not_encoded: ['Wellspring Gnome: "Whenever you gain a primal innate spell from a gnome ancestry feat, change its tradition from primal to your chosen tradition." Not on the sheet'] },

  // Goblin, p. 55.
  // Charhide.
  { entry_id: '5ba57f0c-9dad-42be-a9ae-2f3c7fc1d951', effects: [resistance('fire'), ability('charhide_goblin', 'Charhide Goblin', 'Your flat check to remove persistent fire damage is DC 10 instead of DC 15, which is reduced to DC 5 if another creature uses a particularly appropriate action to help.')] },
  // Irongut. "When you roll a success on a Fortitude save affected by this bonus": the same limit, ingested.
  { entry_id: '7a03354e-0396-4df6-9c95-30b222cd0dbb',
    effects: [...saves(2, { against: 'afflictions and the sickened condition, from something you ingested' }),
      better('fortitude', 'irongut-goblin', 'When you roll a success on a Fortitude save affected by this bonus, you get a critical success instead.', { against: 'afflictions and the sickened condition, from something you ingested' }),
      ability('irongut_goblin', 'Irongut Goblin', 'You can keep yourself fed with poor meals in a settlement as long as garbage is readily available, without using the Subsist downtime activity. You can eat and drink things when you are sickened.')] },
  // Razortooth.
  { entry_id: 'ccfb5608-a5db-4057-a122-0b227cb3fae2', grants: [attack('jaws')] },
  // Snow.
  { entry_id: '9d58452e-4a36-4a07-b5dd-c0826682e697', effects: [resistance('cold')], not_encoded: [COLD] },
  // Unbreakable: "10 Hit Points from your ancestry instead of 6".
  { entry_id: '2f0cbd8f-a0bb-439f-a2db-dfbad427da5f',
    effects: [{ target: 'hp_max', value: 4 }, ability('unbreakable_goblin', 'Unbreakable Goblin', 'When you fall, reduce the falling damage you take as though you had fallen half the distance.')] },

  // Halfling, p. 59.
  // Gutsy.
  { entry_id: '23ee24be-b683-4c07-bdfb-d8088f867ac3',
    effects: SAVES.map((s) => better(s, 'gutsy-halfling', 'When you roll a success on a saving throw against an emotion effect, you get a critical success instead.', { traits: ['emotion'] })) },
  // Hillock.
  { entry_id: '58140768-aec4-4ae9-bece-873b313a90a4',
    effects: [ability('hillock_halfling', 'Hillock Halfling', 'When you regain Hit Points overnight, add your level to the Hit Points regained. When anyone uses the Medicine skill to Treat your Wounds, you can eat a snack to add your level to the Hit Points you regain from their treatment.')] },
  // Jinxed. Jinx's DC gets its own line from print (class DC or spell DC).
  { entry_id: '25cbb727-0d52-40b1-9a63-8adcc2cfe302',
    not_encoded: ['Jinxed Halfling: the Jinx action isn\'t on the sheet', 'Jinxed Halfling: "You can never take the Halfling Luck feat" isn\'t checked'] },
  // Nomadic. feats.multilingual is 1 for each Multilingual feat.
  { entry_id: '3098e09d-2a99-425a-9a3d-35b69ccc9dda',
    choices: [{ id: 'languages', level: 1, count: { node: 'feats.multilingual', plus: 2, min: 2 }, distinct: true, from: { list: 'languages' }, options: [...COMMON_LANGUAGES, ...UNCOMMON_LANGUAGES], access: true,
      text: 'You gain two additional languages of your choice, chosen from among the common and uncommon languages available to you, and every time you take the Multilingual feat, you gain another new language.',
      effects: [{ target: 'languages', op: 'add', entry: { id: '{pick}' } }] }] },
  // Twilight.
  { entry_id: '55f9760d-528d-4e50-b63a-a3a02c33448a', effects: [LOW_LIGHT] },
  // Wildwood.
  { entry_id: '19656359-a482-44ef-99b0-1df7e4ea7a8b',
    effects: [ability('wildwood_halfling', 'Wildwood Halfling', 'You ignore any difficult terrain caused by plants and fungi, such as bushes, vines, and undergrowth.')] },

  // Leshy, pp. 67-68.
  // Cactus.
  { entry_id: 'f78fa3a3-f794-464b-90d2-90f569447153', grants: [attack('spine')] },
  // Fruit.
  { entry_id: '14ae90d6-2dd5-44a6-aa1c-00e554e9a633',
    effects: [ability('fruit_leshy', 'Fruit Leshy', 'At dawn each day, a new fruit ripens. You or an ally can remove this fruit as an Interact action. If a living creature that can derive sustenance from fruit consumes it as an Interact action within the next hour, they regain 1d8 Hit Points, plus an additional 1d8 Hit Points for every 2 of your levels beyond 1st. This effect has the healing and vitality traits.')] },
  // Fungus: "You lose the plant trait and gain the fungus trait."
  { entry_id: 'c033ac0d-3ca1-4497-b6d8-323a759283b2', effects: [DARKVISION, { target: 'traits', op: 'remove', entry: { id: 'plant' } }, add('traits', 'fungus', 'Fungus')] },
  // Gourd.
  { entry_id: 'dc27f22b-b4b9-4a3e-bcab-c18298e1bf2e',
    effects: [ability('gourd_leshy', 'Gourd Leshy', 'You can store a collection of up to 1 Bulk of objects within your head. If you store only one object within your head, you can draw it effortlessly into your hand as part of another action to use the object. Drawing the item grants this other action the manipulate trait.')],
    not_encoded: ['Gourd Leshy: "The DC of checks to Steal objects from inside your head increases by 4." Not on the sheet'] },
  // Leaf.
  { entry_id: 'f23ed33e-b922-4874-a2f9-b0a4bb4df2c1', effects: [ability('leaf_leshy', 'Leaf Leshy', 'You take no damage from falling, regardless of the distance you fall.')] },
  // Lotus.
  { entry_id: 'fb072273-5fd5-4065-acd2-cbe967db5939',
    effects: [ability('lotus_leshy', 'Lotus Leshy', "You can walk on the surface of still water and other non-damaging liquids, moving at half your normal Speed. You can also attempt to Balance to move across the surface of flowing water, using the DC of a Swim check to move through the water. When you do this, you can't move faster than half your Speed, and if you fail or critically fail, you fall into the water rather than the normal effects.")] },
  // Root: "10 Hit Points from your ancestry instead of 8".
  { entry_id: '75485a69-139c-4a8c-912f-867170f8acd9',
    effects: [{ target: 'hp_max', value: 2 }, ...FIRM, ability('root_leshy', 'Root Leshy', 'You can go without sunlight for 2 weeks before you begin to starve.')] },
  // Seaweed.
  { entry_id: '04e8fef4-c41e-4125-9450-db077cdb78e4',
    effects: [{ target: 'speed.swim', value: 20, bonus_type: 'speed' }, { target: 'speed', value: -5 }, ability('seaweed_leshy', 'Seaweed Leshy', 'You can always breathe underwater.')] },
  // Vine.
  { entry_id: '7a497702-262c-4743-9fa7-0ecb4706f49c',
    effects: [ability('vine_leshy', 'Vine Leshy', 'You do not need to have any hands free to Climb. Additionally, if you roll a success on an Athletics check to Climb, you get a critical success instead.')] },

  // Orc, p. 71.
  // Badlands.
  { entry_id: 'af9811b1-8cb7-48e3-bf5f-13558766f014', effects: [ability('badlands_orc', 'Badlands Orc', 'You can Hustle twice as long while exploring before you have to stop.')], not_encoded: [HEAT] },
  // Battle-Ready.
  { entry_id: '5ad28649-88aa-44ae-9596-a664a7089324', effects: trained('intimidation'),
    grants: [feat('intimidating-glare', 'Intimidating Glare', '3263e0c1-1e76-4361-8f05-b89483815eec', 'ba2f7b988d36aeb75bd81756c9d66227', 257, 'skill')] },
  // Deep.
  { entry_id: 'c67a81d4-6e65-4898-a6a4-d0fa5a377216',
    grants: [feat('terrain-expertise', 'Terrain Expertise', '46960020-566e-4dab-892d-3d1d497442c2', 'b42f57f9ce95d3831291936f35a4dc0e', 263, 'skill', { answers: { terrain: { value: 'underground', name: 'Underground' } } }),
      feat('combat-climber', 'Combat Climber', '688af897-6419-462a-9f05-5ea5f5d7ca93', '4edd4477c372dc0091e2a47b7a62489d', 253, 'skill')] },
  // Grave.
  { entry_id: '98e89e2d-ae27-46e6-aa70-647bcff57098', effects: [resistance('void'), ...saves(1, { against: 'death or void effects' })] },
  // Hold-Scarred: "12 Hit Points from your ancestry instead of 10".
  { entry_id: 'ecc0828c-62fd-443f-bc2c-7a008e360406', effects: [{ target: 'hp_max', value: 2 }],
    grants: [feat('diehard', 'Diehard', '3885f116-af47-4f6b-b236-50ad6e8860f4', '7997399761c0c033bf148403c9380631', 254, 'general')] },
  // Rainfall.
  { entry_id: 'c5b2932e-e478-4e56-88cb-a063cdcab27c', effects: [circumstance('skills.athletics', 2, { situation: 'to Climb or Swim' }), ...saves(1, { against: 'diseases' })] },
  // Winter.
  { entry_id: 'e842f763-d1f8-4d70-9ca7-cef6b2631721', effects: trained('survival'), not_encoded: [COLD] },

  // Versatile: Changeling, p. 76; Nephilim, p. 79; Dromaar, p. 83.
  { entry_id: '314f0728-4d10-4cd8-83fe-30a67623e76c', effects: [...versatile([['changeling', 'Changeling']]), LOW_LIGHT_OR_DARK] },
  { entry_id: '375fca86-764c-4e1d-9e51-884bb4529bdf', effects: [...versatile([['nephilim', 'Nephilim']]), LOW_LIGHT_OR_DARK] },
  { entry_id: 'f86e9dd6-c37d-4f98-9d0f-b56ccc891a32', effects: [...versatile([['orc', 'Orc'], ['dromaar', 'Dromaar']]), LOW_LIGHT] },
];
