// A melee Strike from a weapon's printed mode (fc82.6): its die and damage type, agile's -4 and -8 and finesse's
// better of Strength and Dexterity (Player Core p. 282), and proficiency in its category or its group, whichever is
// better. Each application is its own Strike: {app} in every node (doc 14 §1). The character document places it.
import { CRITICAL_SPECIALIZATION, FINESSE, STRIKE_PROFICIENCY, WEAPON_SPECIALIZATION } from './modules.js';
import { RARITIES, strikeKind } from './apply.js';

const lower = (x) => String(x ?? '').toLowerCase();
const id = (x) => lower(x).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
// A trait's id from its name alone: 'Thrown 20 ft.' is thrown, 'Deadly d8' deadly (521-Architect, fc82.19).
const traitId = (name) => id(String(name ?? '').replace(/\s+(\d|d\d).*$/i, ''));

// The keys of a Strike's data (fc82.19), on its attack, map2 and map3 nodes and its damage components, for where:
// { target: 'strikes.*.*.attack', where: { group: 'sword' } }; a trait matches when traits includes it. The character
// document leaves them out of attack_damage.
export const STRIKE_DATA = ['group', 'weapon', 'category', 'traits', 'kind'];

export function strikeRules(json, strikes) {
  const sb = json?.stat_block;
  const out = { nodes: {}, damage: {}, effects: [], not_encoded: [] };
  for (const [name, s] of Object.entries(strikes ?? {})) {
    const mode = (sb?.offense?.weapon_modes ?? []).find((m) => m?.subtype === s?.mode);
    if (!mode || mode.subtype !== 'melee') throw new Error(`${json?.name}: Strike ${name} needs a printed melee mode; only melee Strikes are built from print`);
    const traits = [...(sb.traits ?? []), ...(mode.traits ?? [])].map((t) => lower(t?.name));
    const agile = traits.includes('agile');
    const category = lower(sb.statistics?.category);
    const n = `strikes.{app}.${name}`;
    // A group's rank covers its simple and martial weapons and unarmed attacks; its advanced weapons have their own
    // (fighter weapon mastery: "to expert with the advanced weapons in that group", Player Core p. 139).
    const ranks = [`rank.weapons.${category}`, `rank.${category === 'advanced' ? 'weapon_groups_advanced' : 'weapon_groups'}.${id(mode.weapon_group?.name)}`];
    // Critical specialization (fc82.17): above 0 while a grant covers it; data carries the group and its printed effect,
    // which the weapon's mode prints (pfsrd2-data: all 526 modes), for a host to show.
    const group = mode.weapon_group ?? {};
    const text = typeof group.text === 'string' && group.text ? group.text : undefined;
    if (!text) out.not_encoded.push(`Critical specialization (${lower(group.name) || 'no group'}): its effect isn't printed on this weapon`);
    out.nodes[`${n}.critical_specialization`] = { base: 0, data: { group: id(group.name), ...(text ? { text } : {}) } };
    // Rarity is about access, not the weapon (a printed Strike never lists it).
    const data = { group: id(group.name), weapon: id(json.name), category, traits: [...new Set(traits.filter((t) => !RARITIES.includes(t)).map(traitId))], kind: strikeKind(mode, s) };
    Object.assign(out.nodes, { [`${n}.attack`]: { base: 0, data }, [`${n}.map2`]: { base: agile ? -4 : -5, data }, [`${n}.map3`]: { base: agile ? -8 : -10, data } });
    out.damage[`${n}.damage`] = { components: (mode.damage ?? []).map((d) => ({ count: d.dice_count, die: d.die_size, flat: 0, type: d.damage_type, ...data })) };
    out.effects.push(
      traits.includes('finesse') ? { target: `${n}.attack`, compute: FINESSE, bonus_type: 'ability' } : { target: `${n}.attack`, from: 'attributes.str', bonus_type: 'ability' },
      { target: `${n}.attack`, compute: STRIKE_PROFICIENCY, args: { ranks } },
      { target: `${n}.map2`, from: `${n}.attack` },
      { target: `${n}.map3`, from: `${n}.attack` },
      { target: `${n}.damage.0.flat`, from: 'attributes.str', bonus_type: 'ability' },
      { target: `${n}.damage.0.flat`, compute: WEAPON_SPECIALIZATION, args: { ranks } },
      { target: `${n}.critical_specialization`, compute: CRITICAL_SPECIALIZATION, args: { ranks, min: 3, node: 'critical_specialization.master' } },
    );
  }
  return out;
}

// An Awakened Animal heritage's "one animal attack of your choice (typically …; see the sidebar)" (Howl of the Wild):
// any unarmed attack, the typical ones first in the Lab. The pick replaces the Fist the root grants (fc82.6): each
// animal attack record sets unarmed.fist to 0, so the character document leaves that Strike out and explain() names
// what replaced it; a picked Fist is the same record, so the document shows it once.
export const animalAttack = (typical) => ({
  id: 'attack', level: 1, from: { type: 'weapon', traits: ['unarmed'] }, typical,
  text: 'Work with your GM to determine which one you have, using the type of animal you are and suggestions in your heritage for guidance.',
});
