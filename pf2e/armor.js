// Armor from print (fc82.15): a published armor's rules, as pf2e/strikes.js gives a weapon's Strikes. Its check penalty is
// text for now (fc82.16). Uses modules.js's exports only inside the function: goja bundles pf2e/*.js in name order.
import { ARMOR_SPEED, DEX_CAP, PROFICIENCY } from './modules.js';
import { SPEEDS } from './rules.js';

const CATEGORIES = ['unarmored', 'light', 'medium', 'heavy'];

// Its AC item bonus, Dex cap and proficiency in its category, its Speed penalty on every Speed, and 1 on armor.worn, so
// the root's unarmored numbers stop counting. Explorer's Clothing (category unarmored) uses unarmored defense and still
// has a Dex cap.
export function armorRules(published) {
  const sb = published?.stat_block;
  const d = sb?.defense ?? {};
  const category = String(sb?.statistics?.category ?? '').toLowerCase();
  const out = { nodes: {}, effects: [], choices: [], not_encoded: [] };
  if (!CATEGORIES.includes(category)) {
    out.not_encoded.push(`Armor category ${sb?.statistics?.category ?? 'not printed'}`);
    return out;
  }
  out.effects.push({ target: 'armor.worn', value: 1 });
  if (Number.isFinite(d.ac_bonus?.bonus_value) && d.ac_bonus.bonus_value !== 0) out.effects.push({ target: 'ac', value: d.ac_bonus.bonus_value, bonus_type: 'item' });
  const cap = d.dex_cap?.bonus_cap;
  out.effects.push(Number.isFinite(cap) ? { target: 'ac', compute: DEX_CAP, args: { cap }, bonus_type: 'ability' } : { target: 'ac', from: 'attributes.dex', bonus_type: 'ability' });
  out.effects.push({ target: 'ac', compute: PROFICIENCY, args: { rank: `rank.armor.${category}` } });
  const penalty = d.speed_penalty?.bonus_value;
  if (Number.isFinite(penalty) && penalty < 0) {
    const strength = sb.statistics?.strength_requirement?.remastered_value ?? Infinity;
    for (const s of ['speed', ...SPEEDS.map((t) => `speed.${t}`)]) out.effects.push({ target: s, compute: ARMOR_SPEED, args: { penalty, strength } });
  }
  const check = d.check_penalty?.bonus_value;
  if (Number.isFinite(check) && check < 0) out.not_encoded.push(`Check penalty ${check} to Strength- and Dexterity-based skill checks, unless you meet its Strength value`);
  return out;
}
