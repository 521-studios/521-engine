// calculated_level: the level a stat block plays at, read off the GM Core tables.
// Run it on a published creature or on dag.applyTo() output. Nothing in the DAG reads it.
import { TABLES, LEVEL_WEIGHTS } from './tables.js';
import { DEFAULT_RANKS, LEVEL_DCS, RANKS } from './rules.js';

// Average of a damage formula such as "2d8+9" or "1d6+1d4-1".
export function averageDamage(formula) {
  let total = 0;
  for (const [, sign, n, die] of String(formula).replace(/[–−]/g, '-').matchAll(/([+-]?)\s*(\d+)(?:d(\d+))?/g)) {
    total += (sign === '-' ? -1 : 1) * (die === undefined ? Number(n) : (Number(n) * (Number(die) + 1)) / 2);
  }
  return total;
}

// The level at which value sits in the stat's reference column: linear between levels,
// extrapolated past -1 and 24. Equal rows are split by a tiny slope so the result is defined.
export function impliedLevel(stat, value) {
  const t = TABLES[stat];
  const c = t.columns.indexOf(t.reference);
  const y = t.rows.map((r, i) => r[c] + (i - 1) * 1e-6);
  const n = y.length - 1;
  if (value < y[0]) return -1 + (value - y[0]) / Math.max(y[1] - y[0], 1);
  if (value > y[n]) return n - 1 + (value - y[n]) / (y[n] - y[n - 1]);
  const i = y.findIndex((v, k) => value <= y[k + 1]);
  return i - 1 + (value - y[i]) / (y[i + 1] - y[i]);
}

// The table column nearest to value at a level (ties go to the first column listed).
export function rate(stat, level, value) {
  const t = TABLES[stat];
  const row = t.rows[Math.min(Math.max(Math.round(level), -1), 24) + 1];
  let best;
  row.forEach((v, i) => {
    if (v !== null && (best === undefined || Math.abs(v - value) < Math.abs(row[best] - value))) best = i;
  });
  return t.columns[best];
}

const isInt = Number.isInteger;
const max = (xs) => (xs.length ? Math.max(...xs) : undefined);

// The values calculated_level reads. Strike damage is the best Strike's average, counting every
// component except persistent damage (bd 3ws6.1; its weight is small, so the choice barely matters).
export function levelInputs(doc) {
  const sb = doc.stat_block ?? {};
  const d = sb.defense ?? {};
  const saves = ['fort', 'ref', 'will'].map((k) => d.saves?.[k]?.value).filter(isInt);
  const actions = sb.offense?.offensive_actions ?? [];
  const strikes = actions.map((a) => a.attack).filter(Boolean);
  const damage = strikes
    .map((s) => (s.damage ?? []).filter((c) => typeof c.formula === 'string' && !c.persistent).reduce((t, c) => t + averageDamage(c.formula), 0))
    .filter((v) => v !== 0);
  return {
    ac: isInt(d.ac?.value) ? d.ac.value : undefined,
    hp: isInt(d.hitpoints?.[0]?.hp) ? d.hitpoints[0].hp : undefined,
    save: saves.length ? saves.reduce((a, b) => a + b, 0) / saves.length : undefined,
    perception: isInt(sb.senses?.perception?.value) ? sb.senses.perception.value : undefined,
    strike_attack: max(strikes.map((s) => s.bonus?.bonuses?.[0]).filter(isInt)),
    strike_damage: max(damage),
    spell_dc: max(actions.map((a) => a.spells?.saving_throw?.dc).filter((v) => isInt(v) && v !== 0)),
  };
}

// const + sum(weight x implied level). A missing stat counts as the mean of the present ones.
export function calculatedLevel(doc, weights = LEVEL_WEIGHTS) {
  const inputs = {};
  for (const [stat, value] of Object.entries(levelInputs(doc))) {
    if (value !== undefined) inputs[stat] = { value, implied_level: impliedLevel(stat, value), weight: weights[stat] };
  }
  const present = Object.values(inputs).map((i) => i.implied_level);
  if (present.length === 0) throw new Error(`${doc.name}: no stats to calculate a level from`);
  const mean = present.reduce((a, b) => a + b, 0) / present.length;
  let exact = weights.const;
  for (const stat of Object.keys(levelInputs(doc))) exact += weights[stat] * (inputs[stat]?.implied_level ?? mean);
  return { level: Math.round(exact), exact, inputs };
}

// The rank Monster Core p. 7 calls usual for a listed skill or Perception at a level. Computed, never stored.
export function defaultRank(kind, level) {
  const steps = DEFAULT_RANKS[kind];
  return steps.filter(([from]) => level >= from).at(-1)?.[1] ?? steps[0][1];
}

// What a rank adds to a skill or Perception at a level: level + 2 per step above untrained, or nothing untrained.
export const proficiency = (rank, level) => (rank === 'untrained' ? 0 : level + 2 * RANKS.indexOf(rank));

// Moves each Recall Knowledge DC in a stat block from one level to another by the level-DC difference, so a
// rarity adjustment stays (bd rmj3). Outside -1 to 25, or a DC that isn't a number, nothing moves.
export function moveKnowledgeDcs(statBlock, from, to) {
  const [a, b] = [from, to].map((l) => LEVEL_DCS[l + 1]);
  if (!Number.isInteger(a) || !Number.isInteger(b) || a === b) return;
  const knowledge = statBlock?.creature_type?.knowledge;
  for (const k of Array.isArray(knowledge) ? knowledge : []) if (Number.isFinite(k?.dc)) k.dc += b - a;
}
