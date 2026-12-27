// A melee Strike from a weapon's printed mode (fc82.6): its die and damage type, agile's -4 and -8 and finesse's
// better of Strength and Dexterity (Player Core p. 282), and proficiency in its category or its group, whichever is
// better. Each application is its own Strike: {app} in every node (doc 14 §1). The character document places it.
import { FINESSE, STRIKE_PROFICIENCY } from './modules.js';

const lower = (x) => String(x ?? '').toLowerCase();
const id = (x) => lower(x).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

export function strikeRules(json, strikes) {
  const sb = json?.stat_block;
  const out = { nodes: {}, damage: {}, effects: [] };
  for (const [name, s] of Object.entries(strikes ?? {})) {
    const mode = (sb?.offense?.weapon_modes ?? []).find((m) => m?.subtype === s?.mode);
    if (!mode || mode.subtype !== 'melee') throw new Error(`${json?.name}: Strike ${name} needs a printed melee mode; only melee Strikes are built from print`);
    const traits = [...(sb.traits ?? []), ...(mode.traits ?? [])].map((t) => lower(t?.name));
    const agile = traits.includes('agile');
    const n = `strikes.{app}.${name}`;
    Object.assign(out.nodes, { [`${n}.attack`]: { base: 0 }, [`${n}.map2`]: { base: agile ? -4 : -5 }, [`${n}.map3`]: { base: agile ? -8 : -10 } });
    out.damage[`${n}.damage`] = { components: (mode.damage ?? []).map((d) => ({ count: d.dice_count, die: d.die_size, flat: 0, type: d.damage_type })) };
    out.effects.push(
      traits.includes('finesse') ? { target: `${n}.attack`, compute: FINESSE, bonus_type: 'ability' } : { target: `${n}.attack`, from: 'attributes.str', bonus_type: 'ability' },
      { target: `${n}.attack`, compute: STRIKE_PROFICIENCY, args: { ranks: [`rank.weapons.${lower(sb.statistics?.category)}`, `rank.weapon_groups.${id(mode.weapon_group?.name)}`] } },
      { target: `${n}.map2`, from: `${n}.attack` },
      { target: `${n}.map3`, from: `${n}.attack` },
      { target: `${n}.damage.0.flat`, from: 'attributes.str', bonus_type: 'ability' },
    );
  }
  return out;
}
