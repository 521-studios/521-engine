// Snares (fc82.65; 521-Architect's docs/architecture/companions-snares-archetypes.md): the feats that give snare formulas or
// prepare snares each day, levels 1 to 5, and the two later ones that double a day's snares. A formula is a snare on the list
// formulas; a day's snare is a daily pick from it (prepares: { snares: true }), which character.snares lists.
import { ALREADY_TRAINED, BY_RANK } from '../../modules.js';

const SNARE = { type: 'equipment', traits: ['snare'] };
const RARE = ['rare', 'unique'];
// In words among the sheet's abilities (fc82.72).
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const crafting = (target, by, args = {}) => ({ target, compute: BY_RANK, args: { rank: 'rank.skills.crafting', by, ...args } });
// "common" snares, and the ones a feat gives access to by a trait (Snare Setter's uncommon kobold snares).
const COMMON = [{ not_traits: ['uncommon', ...RARE] }, { not_traits: RARE, any_trait: { list: 'snares.access' } }];

// Snares prepared for the day: by the rank in Crafting, or in what stands for it, doubled while the node doubled is above 0.
const prepares = (by, { rank = 'rank.skills.crafting', doubled } = {}) => ({
  nodes: { 'feat.{app}.prepared': { base: 0 } },
  effects: [crafting('feat.{app}.prepared', by, { rank }), ...(doubled ? [crafting('feat.{app}.prepared', by, { rank, node: doubled, min: 1 })] : [])],
  // A snare above your level is offered and marked: Craft needs an item of your level or lower.
  choice: { id: 'prepared', level: 1, daily: true, count: { node: 'feat.{app}.prepared' }, prepares: { snares: true }, text: 'The snares you prepare today for quick deployment, from your formula book.',
    from: { list: 'formulas', traits: ['snare'], level: { max: { node: 'level' } } } },
});
// Three more formulas at expert, master and legendary.
const formulas = (from, text, rank = 'rank.skills.crafting') => ({
  effect: crafting('feat.{app}.formulas', [0, 0, 3, 6, 9], { rank }),
  choice: { id: 'formulas', level: 1, count: { node: 'feat.{app}.formulas' }, adds: 'formulas', text, from },
});

const snareCrafting = (entry_id, from, text) => ({ entry_id, effects: [{ target: 'snares.crafting', value: 1 }],
  choices: [{ id: 'formulas', level: 1, count: 4, adds: 'formulas', text, from: { ...SNARE, ...from, any: COMMON } },
    // Bought, found or invented: as Learn a Spell does for a spellbook.
    { id: 'learned', level: 1, count: null, optional: true, adds: 'formulas', text: 'Snare formulas you bought or found.', from: { ...SNARE, access: ['uncommon', ...RARE] } }] });
const SNARE_CRAFTING = { id: 'snare-crafting', level: 1, feat_kind: 'bonus', ref: { name: 'Snare Crafting', entry_id: '6f2100bd-42a5-4623-b0f9-e96d55699a88', game_id: '825ccacc39b60a633fd30fb01b66bd13', version: '1.0', book: 'Player Core 2', page: 234 } };
const LEGACY_SNARE_CRAFTING = { id: 'snare-crafting', level: 1, feat_kind: 'bonus', ref: { name: 'Snare Crafting', entry_id: '46cd894b-06e3-469c-9a45-59139f7f6018', game_id: 'a835e304827f7386e2143f2fe65f4b70', version: '1.0', book: 'Core Rulebook', page: 266 } };
// "the DC of any saving throw it requires uses the higher of your class DC or the snare's DC"
const CLASS_DC = { target: 'snares.dc_min', from: 'class_dc', bonus_type: 'snares' };

const specialist = prepares([4, 4, 4, 6, 8], { doubled: 'snares.ubiquitous' });
const specialistFormulas = formulas({ ...SNARE, not_traits: RARE }, 'Three common or uncommon snares; six if you are a master in Crafting, nine if you are legendary.');
const crafter = prepares([4, 4, 4, 6, 8], { rank: 'feat.{app}.rank', doubled: 'snares.plentiful' });
const crafterFormulas = formulas({ ...SNARE, level: { max: { node: 'level' } }, any: COMMON }, 'Three snares of your level or lower each time you become an expert, a master and legendary in Crafting.', 'feat.{app}.rank');
const olderCrafter = prepares([4, 4, 4, 6, 8], { doubled: 'snares.plentiful' });
const genius = prepares([3, 3, 3, 4, 5]);

export default [
  // Snare Crafting, Player Core 2 p. 234, and Core Rulebook p. 266, which has no level limit.
  snareCrafting('6f2100bd-42a5-4623-b0f9-e96d55699a88', { level: { max: 1 } }, 'Four common 1st-level snares.'),
  snareCrafting('46cd894b-06e3-469c-9a45-59139f7f6018', {}, 'Four common snares.'),
  // Snare Specialist, Core Rulebook p. 172, and Ubiquitous Snares, p. 177: "Double the number of prepared snares from Snare Specialist."
  { entry_id: 'a41d4df3-73d7-4fcd-a160-f466f9245cd9', nodes: { ...specialist.nodes, 'feat.{app}.formulas': { base: 0 } },
    effects: [...specialist.effects, specialistFormulas.effect], choices: [specialistFormulas.choice, specialist.choice] },
  { entry_id: '43bd5dbf-45ab-4972-a921-10307cbeab8f', effects: [{ target: 'snares.ubiquitous', value: 1 }] },
  // Snarecrafter Dedication, Player Core 2 p. 216, and Plentiful Snares. "If you are a ranger, you can use Survival instead of
  // Crafting for all prerequisites and functions of feats from this archetype", so the better rank of the two counts. The
  // formulas go by rank, as Snare Specialist's do.
  { entry_id: '784d88c4-ab99-4b06-ad89-16f264c1ae48', grants: [SNARE_CRAFTING],
    nodes: { ...crafter.nodes, 'feat.{app}.formulas': { base: 0 }, 'feat.{app}.rank': { base: 0 } },
    effects: [{ target: 'feat.{app}.rank', from: 'rank.skills.crafting', bonus_type: 'snares' },
      { target: 'feat.{app}.rank', compute: BY_RANK, args: { node: 'class.ranger', min: 1, rank: 'rank.skills.survival', by: [0, 1, 2, 3, 4] }, bonus_type: 'snares' },
      { target: 'snares.survival', from: 'class.ranger', bonus_type: 'snares' }, ...crafter.effects, crafterFormulas.effect, CLASS_DC],
    choices: [crafterFormulas.choice, crafter.choice] },
  ...['c82978ff-3b90-40f8-983a-54105b704d3d', '619afc6d-b9ca-45cd-bca2-dcf7ed0caaf6'].map((entry_id) => ({ entry_id, effects: [{ target: 'snares.plentiful', value: 1 }] })),
  // The older Dedication, Advanced Player's Guide p. 194, prepares as many; it needs Snare Crafting, and gives no formulas or class DC.
  { entry_id: '7ee45326-c1ae-4b79-8055-55c4cec7ef3f', nodes: olderCrafter.nodes, effects: olderCrafter.effects, choices: [olderCrafter.choice] },
  // Snare Genius, Player Core 2 p. 22.
  { entry_id: '165c8d76-eb7e-46b6-8359-ea9256e49ae4', nodes: genius.nodes, effects: [...genius.effects, says('snare_genius', 'Snare Genius', 'When a creature critically fails its saving throw against and takes damage from the initial effect of a snare you Crafted and deployed, that creature is off-guard until the end of its next turn.')], choices: [genius.choice] },
  // The older one, Advanced Player's Guide: the same, for a snare that deals damage.
  { entry_id: '7989abec-8735-44ed-8392-ee9f0eb1c763', nodes: genius.nodes, effects: [...genius.effects, says('snare_genius_older', 'Snare Genius', "When you Craft and deploy a snare that deals damage, any creature that critically fails its saving throw against the snare's initial effect and takes damage becomes flat-footed until the end of its next turn.")], choices: [genius.choice] },
  // Snare Setter, Player Core 2 p. 22, and the older one, which gives the older Snare Crafting.
  ...[['376c1f66-5756-4e27-a3e9-f361f1e8c329', SNARE_CRAFTING], ['ef1970d2-4434-4b1e-8e8a-7e5e13848fad', LEGACY_SNARE_CRAFTING]].map(([entry_id, crafting]) => ({ entry_id, nodes: { 'feat.{app}.replaced': { base: 0 } }, grants: [crafting],
    effects: [{ target: 'rank.skills.crafting', op: 'rank', value: 1 }, { target: 'feat.{app}.replaced', compute: ALREADY_TRAINED, args: { skills: ['crafting'], picks: true } },
      { target: 'snares.access', op: 'add', entry: { id: 'kobold', name: 'Kobold' } }],
    choices: [{ id: 'skill', level: 1, count: { node: 'feat.{app}.replaced' }, distinct: true, from: { list: 'skills' }, new: 'skill',
      text: 'If you were already trained in Crafting, you instead become trained in a skill of your choice.', effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1 }] }] })),
  // Snare Expert, Battlecry! p. 60.
  { entry_id: 'cbaf3ae1-d340-45be-b253-4b40ba2f1a8b', grants: [SNARE_CRAFTING], effects: [CLASS_DC, says('snare_expert', 'Snare Expert', 'Snares you set within your favored location increase their Stealth DC by 2.')] },
  // Powerful Snares, Core Rulebook p. 174.
  { entry_id: '775dd8df-338a-457d-9ebf-4ad2e4a5f573', effects: [CLASS_DC] },
  // Vicious Snares, Player Core 2 p. 23, Ancestry Guide p. 39: "an additional 1d6 precision damage", 2d6 if legendary in Crafting.
  ...['5e94ce12-011f-4cc1-93e9-cb53fe5a0b64', 'c93615da-a4da-4aa7-a1eb-536b6b5614d0'].map((entry_id) => ({ entry_id, effects: [{ ...crafting('snares.vicious', [1, 1, 1, 1, 2]), bonus_type: 'snares' }], // both editions count once
   
    not_encoded: ["Vicious Snares: its precision damage is shown on snares that print damage of their own. Add it yourself to one that takes its damage from something else (Bomb Snare)"] })),
  // Trapsmith Dedication and Gear Gnash, Guns & Gears p. 54, and Big Game Trapper, Pathfinder #175 p. 81.
  { entry_id: 'b3e982cb-3215-4f14-8b41-d48daeb0f220', effects: [says('trapsmith_dedication', 'Trapsmith Dedication', 'If you choose to construct a snare using gears and a creature fails their saving throw against the snare, all creatures are concealed to that creature for 1 round, as a burst of steam obscures its vision.')] },
  { entry_id: '5b4e7845-09c0-4eab-b336-4a5f07c080f2', effects: [says('gear_gnash', 'Gear Gnash', "Creatures attempting to Disable your snares that use gears must succeed at an additional Thievery check in order to disable the snare. On a failed check, while the snare doesn't fully trigger, the grinding mechanisms deal bludgeoning damage to the creature equal to half your level. The snare still triggers on a critical failure, as normal.")] },
  { entry_id: 'd7c50fef-b6e9-4e4d-8233-b621700d1af5', effects: [says('big_game_trapper', 'Big Game Trapper', 'Each time you set a snare, you can choose Small, Medium, Large, or Huge. That snare can be triggered only by creatures of that size or larger.')] },
];
