// Armor from print (fc82.15): a published armor's rules, as pf2e/strikes.js gives a weapon's Strikes. Uses modules.js's exports only inside the function: goja bundles pf2e/*.js in name order.
import { ARMOR_CHECK, ARMOR_SPEED, DEX_CAP, PROFICIENCY, WHEN_NODE } from './modules.js';
import { ARMOR_RESISTANCE_RUNES, RESISTANCES, SKILL_ATTRIBUTES, SPEEDS } from './rules.js';
import { baseRune, itemRunes, propertyRuneEntries } from './apply.js';

// Unburdened Iron (Player Core p. 44): "Ignore the reduction to your Speed from any armor you wear."
export const UNBURDENED_IRON = '671f060c-db67-4c54-822f-06bcd0581302';

const CATEGORIES = ['unarmored', 'light', 'medium', 'heavy', 'barding']; // barding: a companion's (pf2e/barding.js)
const SPEED_NODES = () => ['speed', ...SPEEDS.map((t) => `speed.${t}`)];
const RARITIES = ['common', 'uncommon', 'rare', 'unique'];
// Armor traits whose rules aren't built yet (Player Core and Treasure Vault), in a line each. Flexible and noisy are
// numbers on the check penalty (fc82.16).
const TRAIT_TEXT = {
  bulwark: 'Bulwark: +3 in place of your Dex modifier on Reflex saves against damaging effects',
  ponderous: 'Ponderous: -1 to initiative, worse if you lack its Strength value',
  laminar: 'Laminar: broken, its status penalty to AC is -1 for medium armor and -2 for heavy',
  entrench: 'Entrench: if trained in it, one action gives +1 circumstance to AC against a certain type of attack until your next turn',
  comfort: 'Comfort: you can rest normally while wearing it',
  inscribed: 'Inscribed: it can hold one scroll, activated with a free hand',
  adjusted: 'Adjusted: its adjustment is built in, as its entry describes',
  aquadynamic: 'Aquadynamic: its check penalty doesn\'t apply to Acrobatics or Athletics checks in water or similar liquids; those numbers include it',
};
const CHECK_TRAITS = ['flexible', 'noisy'];
// The Strength- and Dexterity-based skills, which take the check penalty.
const CHECK_SKILLS = () => Object.keys(SKILL_ATTRIBUTES).filter((s) => ['str', 'dex'].includes(SKILL_ATTRIBUTES[s]));
// Armor specialization (Player Core p. 272; wood, Treasure Vault p. 9), for medium and heavy armor, plus the armor's potency
// rune: a flat resistance, or (chain, wood) a number for when you're critically hit, on its own node, which character.js
// shows as an ability and a consumer applies at roll time (fc82.18). Light armor has none.
const SPECIALIZATION = {
  plate: { node: 'resistances.slashing', medium: 1, heavy: 2 }, composite: { node: 'resistances.piercing', medium: 1, heavy: 2 },
  leather: { node: 'resistances.bludgeoning', medium: 1, heavy: 2 }, skeletal: { node: 'resistances.precision', medium: 3, heavy: 5 },
  chain: { node: 'armor_specialization.critical_reduction', medium: 4, heavy: 6, type: 'armor_specialization' },
  wood: { node: 'armor_specialization.critical_retaliation', medium: 3, heavy: 5, type: 'armor_specialization' },
};

// Its AC item bonus, Dex cap and proficiency in its category, its Speed penalty on every Speed, and 1 on armor.worn, so
// the root's unarmored numbers stop counting. Explorer's Clothing (category unarmored) uses unarmored defense and still
// has a Dex cap.
export function armorRules(published) {
  const sb = published?.stat_block;
  const d = sb?.defense ?? {};
  const category = String(sb?.statistics?.category ?? '').toLowerCase();
  const out = { nodes: {}, effects: [], choices: [], not_encoded: [], breaks: [] };
  // Runes (a composed item, fc82.27, from the data API's item apply): potency raises the armor's own item bonus to AC
  // ("Increase the armor's item bonus to AC by 1", GM Core p. 226, Core Rulebook p. 581), resilient is an item bonus to
  // saves (same pages). Property runes aren't encoded yet (bd fc82.28): each is listed.
  const { potency, resilient } = itemRunes(published);
  // A resistance rune (fc82.28): the type the crafter chose, kept even off the book's list (a rule break, red on its own
  // resistance); the same type twice within one kind is a break too, and the higher counts. Unchosen: nothing added.
  const seen = new Map(); // `${kind}:${type}` -> times
  for (const { name: r, choices } of propertyRuneEntries(published)) {
    const kind = baseRune(r);
    const table = Object.hasOwn(ARMOR_RESISTANCE_RUNES, kind) ? ARMOR_RESISTANCE_RUNES[kind] : undefined;
    if (table) {
      const t = choices?.damage_type;
      const type = typeof t === 'string' && /^[a-z]+$/i.test(t.trim()) ? t.trim().toLowerCase() : undefined;
      if (table.text) out.not_encoded.push(`Property rune ${r}: ${table.text}`);
      if (type === undefined) { out.not_encoded.push(`Property rune ${r}: its damage type isn't chosen, so it adds no resistance`); continue; }
      const node = `resistances.${type}`;
      const value = r === kind ? table.value : table.greater;
      if (RESISTANCES.includes(type)) out.effects.push({ target: node, value, bonus_type: 'resistance' });
      else out.not_encoded.push(`Property rune ${r} (${type}): there's no ${type} resistance on the sheet`);
      if (!table.types.includes(type)) out.breaks.push({ id: `${kind}:${type}`, node, text: `${r}: ${type} isn't one of the types the rune lists (${table.types.join(', ')})` });
      const n = (seen.get(`${kind}:${type}`) ?? 0) + 1;
      seen.set(`${kind}:${type}`, n);
      if (n === 2) out.breaks.push({ id: `${kind}:${type}:twice`, node, text: `Two ${kind} runes give ${type}: each must give a different damage type` });
      continue;
    }
    out.not_encoded.push(kind === 'fortification'
      ? `Property rune ${r}: its flat check on a critical hit isn't encoded, and it raises the Strength the armor needs, so the check and Speed penalties shown may be too small`
      : `Property rune ${r}: not encoded`);
  }
  if (!CATEGORIES.includes(category)) {
    out.not_encoded.push(`Armor category ${sb?.statistics?.category ?? 'not printed'}`);
    if (potency > 0) out.not_encoded.push(`Armor potency +${potency}: not in AC`);
    if (resilient > 0) out.not_encoded.push(`Resilient rune (+${resilient} to saves): not in the saves`);
    return out;
  }
  for (const s of ['fortitude', 'reflex', 'will']) if (resilient > 0) out.effects.push({ target: `saves.${s}`, value: resilient, bonus_type: 'item' });
  // Explorer's Clothing isn't armor: "whenever you're not wearing armor" still holds in it.
  if (category !== 'unarmored') out.effects.push({ target: 'armor.suit', value: 1 });
  out.effects.push({ target: 'armor.worn', value: 1 }, { target: 'armor.rank', from: `rank.armor.${category}`, bonus_type: 'armor_rank' });
  const item = (Number.isFinite(d.ac_bonus?.bonus_value) ? d.ac_bonus.bonus_value : 0) + potency;
  if (item !== 0) out.effects.push({ target: 'ac', value: item, bonus_type: 'item' });
  const cap = d.dex_cap?.bonus_cap;
  out.effects.push({ target: 'armor.dex_cap', value: Number.isFinite(cap) ? cap : 99 });
  out.effects.push(Number.isFinite(cap) ? { target: 'ac', compute: DEX_CAP, args: { cap }, bonus_type: 'ability' } : { target: 'ac', from: 'attributes.dex', bonus_type: 'ability' });
  out.effects.push({ target: 'ac', compute: PROFICIENCY, args: { rank: `rank.armor.${category}` } });
  const penalty = d.speed_penalty?.bonus_value;
  if (Number.isFinite(penalty) && penalty < 0) {
    // No printed Strength value is never met: left out, not Infinity, which JSON would turn into null.
    const strength = sb.statistics?.strength_requirement?.remastered_value;
    const args = Number.isFinite(strength) ? { penalty, strength } : { penalty };
    for (const s of SPEED_NODES()) out.effects.push({ target: s, compute: ARMOR_SPEED, args, if_off: [UNBURDENED_IRON] });
  }
  const traits = (sb.traits ?? []).map((t) => String(t?.name ?? '').toLowerCase()).filter((t) => t && !RARITIES.includes(t));
  // Hindering: "a -5 penalty to all your Speeds (to a minimum of a 5-foot Speed). This is separate from and in addition
  // to the armor's Speed penalty, and affects you even if your Strength or an ability lets you reduce or ignore the armor's
  // Speed penalty" (Treasure Vault), so Unburdened Iron doesn't take it off.
  if (traits.includes('hindering')) for (const s of SPEED_NODES()) out.effects.push({ target: s, value: -5 });
  // Armor specialization, while its category's node (set by a class feature such as Armor Expertise) is above 0.
  const group = String(d.armor_group?.name ?? '').toLowerCase();
  let specText;
  if (category === 'medium' || category === 'heavy') {
    const spec = SPECIALIZATION[group];
    if (spec) {
      // Each group's resistance adds the armor's potency rune: plate's "equal to 1 + the value of the armor's potency rune
      // for medium armor, or 2 + the value of the armor's potency rune for heavy armor" (Player Core p. 272), skeletal's 3
      // and 5 (Treasure Vault p. 8).
      out.effects.push({ target: spec.node, compute: WHEN_NODE, args: { node: `armor_specialization.${category}`, value: spec[category] + potency }, bonus_type: spec.type ?? 'resistance' });
    } else if (group) specText = `Armor specialization (${group}), if you have it: its effect`;
  }
  // Check penalty (Player Core p. 274), untyped, on each Strength- and Dexterity-based skill unless you meet its Strength
  // value. Flexible: "You don't apply its check penalty to Acrobatics or Athletics checks." Noisy: it "applies to Stealth
  // checks even if you have the required Strength modifier."
  const check = d.check_penalty?.bonus_value;
  if (Number.isFinite(check) && check < 0) {
    const strength = sb.statistics?.strength_requirement?.remastered_value;
    const skills = CHECK_SKILLS().filter((s) => !(traits.includes('flexible') && ['acrobatics', 'athletics'].includes(s)));
    for (const s of skills) {
      const args = Number.isFinite(strength) ? { penalty: check, strength } : { penalty: check };
      if (s === 'stealth' && traits.includes('noisy')) args.always = true;
      if (s === 'stealth' && category !== 'barding') args.quiet = `rank.armor.${category}`;
      out.effects.push({ target: `skills.${s}`, compute: ARMOR_CHECK, args });
    }
    if (skills.includes('athletics')) out.not_encoded.push('The check penalty doesn\'t apply to Athletics checks with the attack trait, such as Grapple or Trip; the Athletics number includes it');
  }
  // Every other trait with a rule is listed, a trait this file doesn't know by name, so a new one can't go missing.
  for (const t of traits) if (t !== 'hindering' && !CHECK_TRAITS.includes(t)) out.not_encoded.push(TRAIT_TEXT[t] ?? `The ${t} trait`);
  if (specText) out.not_encoded.push(specText);
  return out;
}
