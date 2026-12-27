// Armor from print (fc82.15): a published armor's rules, as pf2e/strikes.js gives a weapon's Strikes. Its check penalty is
// text for now (fc82.16). Uses modules.js's exports only inside the function: goja bundles pf2e/*.js in name order.
import { ARMOR_SPEED, DEX_CAP, PROFICIENCY } from './modules.js';
import { SPEEDS } from './rules.js';

const CATEGORIES = ['unarmored', 'light', 'medium', 'heavy'];
const SPEED_NODES = () => ['speed', ...SPEEDS.map((t) => `speed.${t}`)];
const RARITIES = ['common', 'uncommon', 'rare', 'unique'];
// Armor traits whose rules aren't built yet (Player Core and Treasure Vault), in a line each. Flexible, noisy and
// aquadynamic change the check penalty, so they go in its line instead (fc82.16).
const TRAIT_TEXT = {
  bulwark: 'Bulwark: +3 in place of your Dex modifier on Reflex saves against damaging effects',
  ponderous: 'Ponderous: -1 to initiative, worse if you lack its Strength value',
  laminar: 'Laminar: broken, its status penalty to AC is -1 for medium armor and -2 for heavy',
  entrench: 'Entrench: if trained in it, one action gives +1 circumstance to AC against a certain type of attack until your next turn',
  comfort: 'Comfort: you can rest normally while wearing it',
  inscribed: 'Inscribed: it can hold one scroll, activated with a free hand',
  adjusted: 'Adjusted: its adjustment is built in, as its entry describes',
};
const CHECK_TRAITS = ['flexible', 'noisy', 'aquadynamic'];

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
    // No printed Strength value is never met: left out, not Infinity, which JSON would turn into null.
    const strength = sb.statistics?.strength_requirement?.remastered_value;
    const args = Number.isFinite(strength) ? { penalty, strength } : { penalty };
    for (const s of SPEED_NODES()) out.effects.push({ target: s, compute: ARMOR_SPEED, args });
  }
  const traits = (sb.traits ?? []).map((t) => String(t?.name ?? '').toLowerCase()).filter((t) => t && !RARITIES.includes(t));
  // Hindering: "a -5 penalty to all your Speeds (to a minimum of a 5-foot Speed). This is separate from and in addition
  // to the armor's Speed penalty", and Strength doesn't reduce it.
  if (traits.includes('hindering')) for (const s of SPEED_NODES()) out.effects.push({ target: s, value: -5 });
  const check = d.check_penalty?.bonus_value;
  const changers = traits.filter((t) => CHECK_TRAITS.includes(t));
  if (Number.isFinite(check) && check < 0) {
    out.not_encoded.push(`Check penalty ${check} to Strength- and Dexterity-based skill checks, unless you meet its Strength value${changers.length ? `; changed by its ${changers.join(' and ')} trait${changers.length > 1 ? 's' : ''}` : ''}`);
  } else if (changers.length) out.not_encoded.push(`Its ${changers.join(' and ')} trait${changers.length > 1 ? 's' : ''}`);
  // Every other trait with a rule is listed, a trait this file doesn't know by name, so a new one can't go missing.
  for (const t of traits) if (t !== 'hindering' && !CHECK_TRAITS.includes(t)) out.not_encoded.push(TRAIT_TEXT[t] ?? `The ${t} trait`);
  return out;
}
