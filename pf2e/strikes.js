// A Strike from a weapon's printed mode (fc82.6, ranged fc82.32): its die and damage type, agile's -4 and -8, its
// attack attribute (Player Core p. 282: Dexterity for a ranged Strike, a thrown one included; finesse's better of
// Strength and Dexterity in melee), Strength to damage in melee, for thrown, and half for propulsive (p. 283), volley's
// -2 as a switch, and proficiency in its category or its group, whichever is better. Each application is its own Strike: {app} in every node (doc 14 §1). The character document places it.
import { FINESSE, FINESSE_DAMAGE, PROPULSIVE, SLY_STRIKER, SMALL_DIE, SNEAK_ATTACK, SPLASH_INSTEAD, STRIKE_PROFICIENCY, STRIKE_RANK, WEAPON_SPECIALIZATION, WHEN_RANKED } from './modules.js';
import { RARITIES, baseRune, itemRunes, ownDamage, propertyRuneEntries, runeEntries, strikeKind } from './apply.js';
import { CHARACTER_RUNE_DAMAGE } from './rules.js';

// Burn It! (Player Core p. 56): a status bonus to a bomb's fire damage of a quarter of its level, at least 1, and 1 to any persistent fire damage.
export const BURN_IT = '5cfaff08-2757-4d16-ba46-787c130dfe99';

const lower = (x) => String(x ?? '').toLowerCase();
const id = (x) => lower(x).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
// The switch sneak attack and the critical specializations that need it share.
export const OFF_GUARD = 'off-guard creatures';
export const NOT_OFF_GUARD = "creatures that aren't off-guard";
// The switch for everything the Ranger's Hunt Prey turns on (fc82.64).
export const HUNTED_PREY = 'your hunted prey';
// A weapon's id: a Strike's data.weapon, and an id in the host's uncommon_weapons list (fc82.39).
export const weaponId = (name) => id(name);
// A trait's id from its name alone: 'Thrown 20 ft.' is thrown, 'Deadly d8' deadly (521-Architect, fc82.19).
const traitId = (name) => id(String(name ?? '').replace(/\s+(\d|d\d).*$/i, ''));

// The keys of a Strike's data (fc82.19), on its attack, map2 and map3 nodes and its damage components, for where:
// { target: 'strikes.*.*.attack', where: { group: 'sword' } }; a trait matches when traits includes it, and agile is true or false, since where can't say "not agile". main: true is on the main damage component only (never persistent or splash), and printed_die its die before any rule changes it; rage is on Rage's own damage of another type (subclass/barbarian.js). The character
// document leaves them out of attack_damage.
export const STRIKE_DATA = ['group', 'weapon', 'category', 'traits', 'agile', 'kind', 'attribute', 'main', 'printed_die', 'rage', 'stratagem', 'strategic', 'ongoing', 'precise', 'precise_strike'];

// A printed damage entry as a component's dice: '1d6' is { count: 1, die: 6 }; a flat '1' (Blowgun, Dart Umbrella) is
// { count: 0, die: 0, flat: 1 }. One with no formula or type ('varies', the Alchemical Bomb) is none.
const dice = (d) => (typeof d?.damage_type !== 'string' || typeof d?.formula !== 'string' ? undefined
  : Number.isInteger(d.dice_count) && Number.isInteger(d.die_size) ? { count: d.dice_count, die: d.die_size, flat: 0 }
    : /^\d+$/.test(d.formula.trim()) ? { count: 0, die: 0, flat: Number(d.formula) } : undefined);

// A rune's grades, lowest first; '' prints none.
const GRADE_ORDER = ['lesser', 'moderate', '', 'greater', 'major', 'true'];

// A published weapon's Strikes when its overlay lists none (fc82.33, 521-Architect): one per printed mode, by its
// subtype, and a thrown one from a melee mode with Thrown (on the mode or the weapon); a ranged mode with Thrown (a
// Javelin) already is the thrown Strike. The ids are the ones overlays use (melee, ranged, thrown), so a weapon that
// later gains an overlay with the same ids keeps its node names. Ammunition is fired, not Struck with: none.
export function defaultStrikes(json) {
  const sb = json?.stat_block;
  if (lower(sb?.statistics?.category) === 'ammunition') return {};
  const out = {};
  for (const m of sb?.offense?.weapon_modes ?? []) {
    if (!['melee', 'ranged'].includes(m?.subtype)) continue;
    out[m.subtype] = { mode: m.subtype };
    if (m.subtype === 'melee' && [...(sb.traits ?? []), ...(m.traits ?? [])].some((t) => traitId(t?.name) === 'thrown')) out.thrown = { mode: 'melee', kind: 'ranged' };
  }
  return out;
}

// A Strike's mode: by its id when the mode has one (a shield's, fc82.36: the Razor Disc has two ranged modes), else by subtype.
export const strikeMode = (json, s) => (json?.stat_block?.offense?.weapon_modes ?? []).find((m) => (m?.id ?? m?.subtype) === s?.mode);

const INT_SPLASH = 'splash damage equal to your Intelligence modifier';
// strikes: the Strikes built, those whose mode prints usable damage; a host lists only these.
export function strikeRules(json, strikes) {
  const sb = json?.stat_block;
  const out = { nodes: {}, damage: {}, effects: [], not_encoded: [], strikes: {} };
  for (const [name, s] of Object.entries(strikes ?? {})) {
    const mode = strikeMode(json, s);
    if (!mode) throw new Error(`${json?.name}: Strike ${name} needs a printed ${s?.mode} mode`);
    const printedDamage = ownDamage(mode).map(dice).filter(Boolean);
    // A bomb's mode (pf2e/bombs.js) is attack_only: thrown with an attack roll whatever its damage (Glue Bomb has none).
    if (!printedDamage.length && !mode.attack_only) { out.not_encoded.push(`${json?.name} (${mode.subtype}): no printed damage, so no Strike`); continue; }
    out.strikes[name] = s;
    // A shield's mode has only its own traits and its own category (fc82.36).
    const printed = [...(mode.own_traits ? [] : sb.traits ?? []), ...(mode.traits ?? [])];
    const traits = printed.map((t) => lower(t?.name));
    const agile = traits.includes('agile');
    const category = lower(mode.category ?? sb.statistics?.category);
    const n = `strikes.{app}.${name}`;
    // A group's rank covers its simple and martial weapons and unarmed attacks; its advanced weapons have their own
    // (fighter weapon mastery: "to expert with the advanced weapons in that group", Player Core p. 139).
    // One with no group (a leshy's seedpod) has its category's alone.
    const ranksAs = (c) => [`rank.weapons.${c}`, ...(mode.weapon_group?.name ? [`rank.${c === 'advanced' ? 'weapon_groups_advanced' : 'weapon_groups'}.${id(mode.weapon_group.name)}`] : [])];
    // .rank is the Strike's rank; .familiar, above 0, makes it count as the next simpler category (fc82.39).
    const simpler = { martial: 'simple', advanced: 'martial' }[category];
    const rank = `${n}.rank`;
    // Critical specialization (fc82.17): above 0 while a grant covers it; data carries the group and its printed effect,
    // which the weapon's mode prints (pfsrd2-data: all 526 modes), for a host to show.
    const group = mode.weapon_group ?? {};
    const text = typeof group.text === 'string' && group.text ? group.text : undefined;
    if (!text) out.not_encoded.push(`Critical specialization (${lower(group.name) || 'no group'}): its effect isn't printed on this weapon`);
    // Rarity is about access, not the weapon (a printed Strike never lists it).
    const data = { group: id(group.name), weapon: id(mode.weapon ?? json.name), category, traits: [...new Set([...traits.filter((t) => !RARITIES.includes(t)).map(traitId), ...(mode.data_traits ?? [])])], agile, kind: strikeKind(mode, s) };
    // An attack stratagem (fc82.98.6, Player Core 2 p. 103): "an agile or finesse melee weapon, an agile or finesse unarmed attack, a ranged weapon (which must be
    // agile or finesse if it's a melee weapon with the thrown trait), or a sap"; 'club', more with Takedown Expert: "a weapon of the club group in one hand", thrown too.
    const stratagem = agile || traits.includes('finesse') || (data.kind === 'ranged' && mode.subtype === 'ranged' && category !== 'unarmed') || data.weapon === 'sap' ? 'usual'
      : data.group === 'club' && category !== 'unarmed' && /^1/.test(String(mode.hands ?? sb.statistics?.hands ?? '')) ? 'club' : undefined;
    if (stratagem) data.stratagem = stratagem;
    // Precise strike (fc82.98.8, Player Core 2 p. 160): "an agile or finesse melee weapon or agile or finesse unarmed attack"; 'thrown', more with Flying Blade: a thrown weapon that's one.
    const reached = data.kind === 'melee' ? 'melee' : data.traits.includes('thrown') && category !== 'unarmed' ? 'thrown' : undefined;
    if (reached && (agile || traits.includes('finesse'))) data.precise = reached;
    Object.assign(out.nodes, { [`${n}.familiar`]: { base: 0, data }, [rank]: { base: 0, data }, [`${n}.critical_specialization`]: { base: 0, data: { ...data, ...(text ? { text } : {}) } } });
    // data.attribute (fc82.29): the attack's, Dexterity if ranged (kind before finesse: a thrown finesse dagger is Dex),
    // else Strength, unless finesse picks the better (conditions.js's own lines then); the main damage component's,
    // Strength when Strength goes to damage, or 'finesse' on a finesse melee Strike (Thief). Never map2 or map3, which read the attack.
    const ranged = data.kind === 'ranged';
    const finesse = !ranged && traits.includes('finesse');
    const attackAttr = ranged ? 'dex' : 'str';
    const typed = ownDamage(mode).filter(dice);
    // The main damage is the first component unless that's persistent or splash (an Acid Flask's); Strength and weapon
    // specialization go on it. Splash takes Strength off (the Splash trait, GM Core p. 244), trait or printed splash damage.
    const main = typed.length > 0 && !typed[0].persistent && !typed[0].splash;
    if (typed.length && !main) out.not_encoded.push(`Weapon specialization: ${json?.name} prints no main damage, so it isn't on the sheet`);
    const splash = data.traits.includes('splash') || typed.some((d) => d.splash);
    const strDamage = !main || splash || mode.no_strength ? undefined : !ranged || data.traits.includes('thrown') ? 'full' : data.traits.includes('propulsive') ? 'propulsive' : undefined;
    Object.assign(out.nodes, { [`${n}.attack`]: { base: 0, data: finesse ? data : { ...data, attribute: attackAttr } }, [`${n}.map2`]: { base: agile ? -4 : -5, data }, [`${n}.map3`]: { base: agile ? -8 : -10, data } });
    // A component keeps persistent and splash (its words), a limited target as its switch ("to nindorus"), and nonlethal
    // as a note (pfsrd2's attack_damage has no field for it).
    const component = (d) => ({ ...dice(d), type: d.damage_type, ...(d.persistent ? { persistent: true } : {}), ...(d.splash ? { splash: true } : {}),
      ...(d.against ? { against: d.against } : {}), ...(d.nonlethal ? { notes: 'nonlethal' } : {}), ...data });
    const components = typed.map((d, i) => ({ ...component(d), ...(i === 0 && main ? { main: true, printed_die: dice(d).die } : {}), ...(i === 0 && strDamage ? { attribute: finesse ? 'finesse' : 'str' } : {}) }));
    // The Ruffian's limit on a weapon's die (Player Core p. 166); an unarmed attack isn't a weapon.
    const max = category === 'unarmed' ? undefined : category === 'simple' ? 8 : 6;
    // Volley (Player Core p. 284): -2 to attacks against a target within its distance, a switch read from the trait's value.
    const volley = printed.find((t) => traitId(t?.name) === 'volley');
    const feet = volley && /(\d+)\s*(?:ft\.?|feet)/i.exec(`${volley.name} ${volley.value ?? ''}`)?.[1];
    if (volley && !feet) out.not_encoded.push(`Volley: its distance isn't printed on this weapon, so its -2 isn't on the sheet`);
    // Runes (fc82.23), from a composed item (the data API's item apply): striking is already the mode's dice_count,
    // potency an item bonus to attack, and each property rune its own component, declared here with its switch.
    // The Strike's own mode's potency (a two-mode weapon prints it on each).
    // A bomb's item bonus is its grade's (pf2e/bombs.js item_bonus): it takes no runes.
    const potency = itemRunes({ stat_block: { offense: { weapon_modes: [mode] } } }).potency || (Number.isInteger(mode.item_bonus) ? mode.item_bonus : 0);
    const runeLines = [];
    // A rune recorded twice counts once, at its highest grade.
    const etched = new Map();
    for (const { name, edition } of mode.own_traits ? [] : propertyRuneEntries(json)) {
      const base = baseRune(name);
      const grade = name.slice(0, name.length - base.length).trim();
      if (!etched.has(base) || GRADE_ORDER.indexOf(grade) > GRADE_ORDER.indexOf(etched.get(base).grade)) etched.set(base, { name, grade, edition });
    }
    // What its published effect added to the mode (fc82.81) counts only for a rune the table doesn't have: the table also has
    // its switch and its grades.
    const added = new Map();
    for (const d of mode.own_traits ? [] : runeEntries(mode).filter(dice)) added.set(d.rune, [...(added.get(d.rune) ?? []), { ...component(d), rune: d.rune }]);
    for (const [base, { name, grade, edition }] of etched) {
      // The rune's own edition, or the weapon's on an item composed before the item apply recorded it, then the other.
      const editions = (edition ?? json.edition) === 'legacy' ? ['legacy', 'remastered'] : ['remastered', 'legacy'];
      const r = editions.map((e) => CHARACTER_RUNE_DAMAGE[e]).find((t) => Object.hasOwn(t, base))?.[base];
      if (r) added.delete(base);
      else if (added.has(base)) { out.not_encoded.push(`Property rune ${name}: only its extra damage is on the sheet`); continue; }
      if (!r) { out.not_encoded.push(`Property rune ${name}: not encoded, so it adds nothing to the sheet`); continue; }
      const { count, die, type, more, grades, whole, ...rest } = { ...r, ...(r.grades?.[grade] ?? {}) };
      const i = components.length;
      components.push({ count, die, flat: 0, type, ...rest, ...data, rune: base });
      if (more) runeLines.push({ target: `${n}.damage.${i}.count`, value: more.count, against: more.against });
      if (!whole) out.not_encoded.push(`Property rune ${name}: only its extra damage is on the sheet`);
    }
    components.push(...[...added.values()].flat());
    // Sneak attack (fc82.41): the Strike's own node has its dice, 0 unless a class gives them and the Strike qualifies, and
    // one more component, the last declared, is there while it's above 0. "an agile or finesse melee weapon, an agile or finesse unarmed attack, a ranged
    // weapon attack ... For a ranged attack with a thrown melee weapon, that weapon must also be agile or finesse."
    if (typed.length) {
      const qualifies = agile || traits.includes('finesse') || (ranged && mode.subtype === 'ranged');
      out.nodes[`${n}.sneak_attack`] = { base: 0, data: { ...data, sneaks: qualifies } };
      out.effects.push({ target: `${n}.damage.${components.length}.count`, from: `${n}.sneak_attack` }, { target: `${n}.sneak_attack`, compute: SNEAK_ATTACK, args: { qualifies, die: `${n}.damage.0.die`, ...(max ? { max } : {}) } });
      components.push({ count: 0, die: 6, flat: 0, type: 'precision', against: OFF_GUARD, needs: `${n}.sneak_attack`, ...data });
      // Sly Striker's (fc82.99), on the same Strikes: "against a creature that isn't off-guard".
      out.nodes[`${n}.sly_striker`] = { base: 0, data };
      out.effects.push({ target: `${n}.damage.${components.length}.count`, from: `${n}.sly_striker` }, { target: `${n}.sly_striker`, compute: SLY_STRIKER, args: { sneak: `${n}.sneak_attack` } });
      components.push({ count: 0, die: 6, flat: 0, type: 'precision', against: NOT_OFF_GUARD, needs: `${n}.sly_striker`, ...data });
    }
    // The bomb's bonus is to its damage once: its fire damage (Bottled Sunlight's is additional), persistent if that's all it has (a Tallow Bomb),
    // never the splash. Both bonuses are status, so on one component the higher counts.
    const burn = (i, value) => out.effects.push({ target: `${n}.damage.${i}.flat`, value, bonus_type: 'status', if_on: [BURN_IT] });
    const fire = [...components.entries()].filter(([, c]) => c.type === 'fire' && !c.splash);
    for (const [i, c] of fire) if (c.persistent) burn(i, 1);
    if (mode.attack_only && fire.length) burn((fire.find(([, c]) => !c.persistent) ?? fire[0])[0], Math.max(1, Math.floor((mode.item_level ?? 0) / 4)));
    // A Bomber's Intelligence in place of a bomb's splash (fc82.98.5): .splash is the normal amount.
    const splashed = mode.attack_only ? components.findIndex((c) => c.splash && !c.count) : -1;
    if (splashed >= 0) {
      out.nodes[`${n}.splash`] = { base: components[splashed].flat, data };
      out.effects.push({ target: `${n}.damage.${splashed}.flat`, compute: SPLASH_INSTEAD, args: { normal: `${n}.splash` }, situation: INT_SPLASH });
    }
    out.damage[`${n}.damage`] = { components };
    out.effects.push(
      finesse ? { target: `${n}.attack`, compute: FINESSE, bonus_type: 'ability' } : { target: `${n}.attack`, from: `attributes.${attackAttr}`, bonus_type: 'ability' },
      { target: `${n}.attack`, compute: STRIKE_PROFICIENCY, args: { rank, ...(category === 'unarmed' ? {} : { untrained: 'weapons.untrained_level' }) } },
      { target: rank, compute: STRIKE_RANK, bonus_type: 'strike_rank', args: { ranks: ranksAs(category), ...(simpler ? { familiar: { node: `${n}.familiar`, ranks: ranksAs(simpler) } } : {}) } },
      { target: `${n}.map2`, from: `${n}.attack` },
      { target: `${n}.map3`, from: `${n}.attack` },
      // Flurry at 17th (fc82.64): -2 and -4 (agile -1 and -2) with a weapon you're a master in.
      ...[['map2', 3], ['map3', 6]].map(([m, value]) => ({ target: `${n}.${m}`, compute: WHEN_RANKED, args: { rank, min: 3, node: 'flurry.master', value }, bonus_type: 'multiple_attack', against: HUNTED_PREY })),
      ...(strDamage === 'full' ? [{ target: `${n}.damage.0.flat`, ...(finesse ? { compute: FINESSE_DAMAGE } : { from: 'attributes.str' }), bonus_type: 'ability' }] : []),
      ...(strDamage === 'propulsive' ? [{ target: `${n}.damage.0.flat`, compute: PROPULSIVE, bonus_type: 'ability' }] : []),
      ...(main ? [{ target: `${n}.damage.0.flat`, compute: WEAPON_SPECIALIZATION, args: { rank } }] : []),
      { target: `${n}.critical_specialization`, compute: WHEN_RANKED, args: { rank, min: 3, node: 'critical_specialization.master' } },
      // The Swashbuckler's Weapon Expertise: "all weapons for which you have expert proficiency".
      ...(category !== 'unarmed' ? [{ target: `${n}.critical_specialization`, compute: WHEN_RANKED, args: { rank, min: 2, node: 'critical_specialization.expert_weapons' } }] : []),
      ...(max && typed.length ? [{ target: `${n}.critical_specialization`, compute: SMALL_DIE, args: { node: 'critical_specialization.small_die', die: `${n}.damage.0.die`, max }, bonus_type: 'critical_specialization', against: OFF_GUARD }] : []),
      ...(potency > 0 ? [{ target: `${n}.attack`, value: potency, bonus_type: 'item' }] : []),
      ...(feet ? [{ target: `${n}.attack`, value: -2, situation: `target within ${feet} feet` }] : []),
      ...runeLines,
    );
  }
  // melee and thrown share a mode, so a rune or critical specialization line comes once (fc82.33).
  out.not_encoded = [...new Set(out.not_encoded)];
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
