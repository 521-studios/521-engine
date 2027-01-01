// Alchemical bombs (fc82.34, 521-Architect's design on the bead): "Bombs are martial thrown weapons with a range
// increment of 20 feet" (GM Core p. 244; Core Rulebook p. 544). A bomb prints each grade's numbers only in its variant's
// text ("You gain a +1 item bonus to attack rolls. The bomb deals 2d8 fire damage, 2 persistent fire damage, and 2 fire
// splash damage."), so bombMode reads that text into the weapon_modes shape and strikeRules does the rest. If pfsrd2
// prints structured damage on variants one day (bd_521Studios-e2z93), only this file goes.

const TYPES = ['acid', 'bludgeoning', 'cold', 'electricity', 'fire', 'force', 'mental', 'piercing', 'poison', 'slashing', 'sonic', 'spirit', 'vitality',
  'void', 'bleed', 'good', 'evil', 'lawful', 'chaotic', 'positive', 'negative', 'precision'];
// A damage clause: an amount, then any of persistent, nonlethal, additional, a type and splash, then "damage", and a
// target it's limited to ("to nindorus", "to applicable targets"), which is a switch.
const CLAUSE = new RegExp(String.raw`\b(\d+d\d+|\d+)(?: points of)? (persistent )?(nonlethal )?(?:additional )?(${TYPES.join('|')}) (persistent )?(splash )?damage(?: to (nindorus|applicable targets))?`, 'gi');
// Anything that looks like an amount of damage: a number shortly before "damage" in one clause. Each must be a CLAUSE.
const LOOSE = /\b\d+(?:d\d+)?\b[^.,;]{0,40}?\bdamage\b/gi;
// "+2 bonus to attack rolls" (Necrotic Bomb) is read as the item bonus every other grade prints.
const BONUS = /\+(\d+) (?:item )?bonus to attack rolls|item bonus is \+(\d+)/i;

const lower = (x) => String(x ?? '').toLowerCase();
export const isBomb = (json) => (json?.stat_block?.traits ?? []).some((t) => lower(t?.name) === 'bomb');

// The grade a bomb is used at: the one named, else the only one. { variant } or { error } (a step waits) or { choose }
// (several and none named: no Strike, a not_encoded line).
export function bombVariant(json, name) {
  const vs = (json?.stat_block?.variants ?? []).filter((v) => typeof v?.name === 'string');
  if (name !== undefined) {
    const v = vs.find((x) => x.name === name);
    return v ? { variant: v } : { error: `${json?.name} has no grade ${JSON.stringify(name)}` };
  }
  if (vs.length > 1) return { choose: vs.map((v) => v.name) };
  return { variant: vs[0] ?? { name: json?.name, text: json?.stat_block?.text } };
}

// Damage only the bomb's main text states, the same for every grade (fc82.109): "deals 1 acid damage, the listed persistent acid damage", which comes
// first as the main damage, and Crystal Shards' "On a hit, the target takes 1 persistent bleed damage". Each listed kind is in its grade's own text.
const FIXED = /\bdeals (\d+(?:d\d+)? \w+ damage), the listed\b/i;
const ON_HIT = /\bOn a hit, the target takes (\d+(?:d\d+)? persistent \w+ damage)\b/i;

// The text's damage: { damage, unread }, every clause read or none (521-Architect: half a formula looks right and isn't).
export function bombDamage(text) {
  const t = String(text ?? '');
  const read = [...t.matchAll(CLAUSE)];
  const covered = (m) => read.some((r) => m.index >= r.index && m.index < r.index + r[0].length);
  // "deals the listed force damage" with no list (Aether Marbles prints no grades) is a clause it can't read.
  const unread = [...t.matchAll(LOOSE)].filter((m) => !covered(m)).map((m) => m[0]).concat(t.match(/\bthe listed [^.,;]{0,40}?\bdamage\b/gi) ?? []);
  if (unread.length) return { damage: [], unread };
  const damage = read.map(([, amount, p1, nonlethal, type, p2, splash, to]) => {
    const dice = /^(\d+)d(\d+)$/.exec(amount);
    return {
      damage_type: type.toLowerCase(), formula: amount, ...(dice ? { dice_count: Number(dice[1]), die_size: Number(dice[2]) } : {}),
      ...(p1 || p2 ? { persistent: true } : {}), ...(splash ? { splash: true } : {}), ...(nonlethal ? { nonlethal: true } : {}),
      ...(to ? { against: to.toLowerCase() } : {}), subtype: 'attack_damage', type: 'stat_block_section',
    };
  });
  return { damage, unread };
}

// The variant as a ranged weapon mode: martial, bomb group, 20 feet, its item bonus and damage. Splash takes Strength
// off the damage (strikeRules reads it); data_traits puts thrown in the Strike's data without printing a Thrown trait.
export function bombMode(json, variant) {
  const text = variant?.text ?? '';
  const main = variant?.text === json?.stat_block?.text ? '' : json?.stat_block?.text ?? ''; // with no grades, its text is all there is
  const { damage, unread } = bombDamage([FIXED.exec(main)?.[1], text, ON_HIT.exec(main)?.[1]].filter(Boolean).join('. '));
  const bonus = BONUS.exec(text);
  const n = bonus ? Number(bonus[1] ?? bonus[2]) : 0;
  const not_encoded = [
    ...(unread.length ? [`${variant.name}: its damage isn't read ("${text}"), so its Strike has none`] : []),
    // A bonus worded some other way is said, never dropped.
    ...(!bonus && /bonus to attack/i.test(text) ? [`${variant.name}: its attack bonus isn't read ("${text}")`] : []),
  ];
  return {
    not_encoded,
    mode: {
      subtype: 'ranged', type: 'stat_block_section', hands: '1', attack_only: true, data_traits: ['thrown'],
      range: { range: 20, unit: 'feet', text: '20 ft.', subtype: 'range', type: 'stat_block_section' },
      // Bomb critical specialization (Player Core p. 283).
      weapon_group: { name: 'Bomb', text: "Increase the radius of the bomb's splash damage (if any) to 10 feet." },
      // Not modifiers: those read as a potency rune, which would name the gear '+1 …'. A bomb takes no runes.
      ...(n ? { item_bonus: n } : {}),
      item_level: variant?.level ?? json?.stat_block?.level, // the grade's (Burn It!)
      damage,
    },
  };
}
