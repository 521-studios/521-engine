// Barding (fc82.75), read by bardingRecord (pf2e/barding.js) when the item is merged with its grade. Magic barding says which
// barding it is ("This light barding ..."), and is invested; plain barding isn't.
import { WHEN_NODE } from '../../modules.js';

const NOBODY = 'Nobody wears this barding: name the companion that does';
const both = (ids, barding, not_encoded) => ids.map((entry_id) => ({ entry_id, barding, unworn: NOBODY, ...(not_encoded ? { not_encoded } : {}) }));
// "A +2 item bonus to its Fortitude DC and Reflex DC against attempts to Grapple, Reposition, Shove, or Trip it". specific: the
// item names the companion, so its own words beat the limit on a companion's item bonuses.
const spikes = (bonus, damage) => ({ weight: 'light', effects: [
  ...['fortitude', 'reflex'].map((s) => ({ target: `saves.${s}`, value: bonus, bonus_type: 'item', specific: true, situation: 'to its DC against attempts to Grapple, Reposition, Shove, or Trip it' })),
  { target: 'abilities.automatic', op: 'add', entry: { id: 'anti_dragon_barding', name: 'Anti-Dragon Barding', text: `A creature that successfully Grapples the animal companion takes ${damage} piercing damage.` } }] });
const RIDDEN = 'Even without the mount special ability, the companion can still use that Speed while being ridden. Not on the sheet';

export default [
  // Player Core and Core Rulebook, Table 6-18.
  ...both(['27d54a69-bbdd-4f88-8b27-c90af8158f63', '9b8bab2b-5749-4191-be82-b6d1986b8976'], { by_grade: 'printed' }),
  // Barding of the Zephyr, GM Core and Core Rulebook.
  ...both(['887da54f-1ded-4c8d-acc2-fa211c47f97c', 'd774b5d9-6a51-4875-91bf-dd9197f17e50'],
    { weight: 'light', invested: true, effects: [{ target: 'speed.fly', value: 30, bonus_type: 'speed', situation: 'with Barding of the Zephyr activated' }] },
    [RIDDEN, "When your companion falls, it gains the effects of gentle landing (feather fall before the remaster). Not on the sheet"]),
  // Waverider Barding, Grand Bazaar: a swim Speed of 30 feet, or "If your companion already had a swim Speed, ... a +10-foot item
  // bonus to its swim Speed ... instead".
  ...both(['94343d95-6f65-4b75-bf0c-1131fd9d53fb'], { weight: 'light', invested: true, effects: [
    { target: 'speed.swim', compute: WHEN_NODE, args: { node: 'companion.no_swim', value: 30 }, bonus_type: 'speed', situation: 'with Waverider Barding activated' },
    { target: 'speed.swim', compute: WHEN_NODE, args: { node: 'companion.swims', value: 10 }, bonus_type: 'item', situation: 'with Waverider Barding activated' }] }, [RIDDEN]),
  // Anti-Dragon Barding, Draconic Codex.
  ...both(['8f2c1ad0-4647-421d-ab52-55c31aae301a'], { invested: true, by_grade: { 'Anti-Dragon Barding': spikes(2, '1d4'), 'Greater Anti-Dragon Barding': spikes(4, '3d4') } }),
  // Barding Saddle, Battlecry! and Knights of Lastwall: heavy barding once unfolded, which "has no effect" over other barding.
  ...both(['0a9c27bf-81cb-4bb1-b36b-6d50a2169b9b', 'ad547a4c-833e-4e75-8238-86e066ae1a7c'], { weight: 'heavy', invested: true, folds: true })
    .map((o) => ({ ...o, choices: [{ id: 'form', level: 1, optional: true, options: ['saddle', 'barding'], text: 'Unfolded, it covers your mount in heavy barding.' }] })),
];
