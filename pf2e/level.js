// calculated_level: the level a stat block plays at, read off the GM Core tables.
// Run it on a published creature or on dag.applyTo() output. Nothing in the DAG reads it.
import { TABLES, LEVEL_WEIGHTS } from './tables.js';
import { DEFAULT_RANKS, LEVEL_DCS, RANKS } from './rules.js';

// An AC note gives the whole AC in some case ('26 with shield raised', '23 when broken', '30 with shield raised, 32 behind cover', 'or 36
// vs. non-magical'), so it moves with AC (gsyso). A bonus ('+1 status vs. evil creatures') and a page number don't.
export function moveAcNotes(ac, by) {
  if (!by || !Array.isArray(ac?.modifiers)) return;
  ac.modifiers = ac.modifiers.map((m) => (typeof m?.name === 'string' ? { ...m, name: m.name.replace(/(^(?:or )?|, (?:or )?)(\d+)(?= )(?! feet\b)/g, (_, lead, n) => `${lead}${Number(n) + by}`) } : m));
}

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
  const [a, b] = [from, to].map((l) => (Number.isInteger(l) ? LEVEL_DCS[l + 1] : undefined)); // no level (null) isn't level 0
  if (!Number.isInteger(a) || !Number.isInteger(b) || a === b) return;
  const knowledge = statBlock?.creature_type?.knowledge;
  for (const k of Array.isArray(knowledge) ? knowledge : []) if (Number.isFinite(k?.dc)) k.dc += b - a;
}

// The skills that Recall Knowledge about each creature type, as print has them: all 3,660 published creatures with a line match it.
const KNOWLEDGE_SKILLS = Object.fromEntries(Object.entries({
  Arcana: 'Dragon', 'Arcana,Crafting': 'Construct', 'Arcana,Nature': 'Beast Elemental', Nature: 'Animal Fey Fungus Plant', Occultism: 'Aberration Astral Dream Ethereal Ooze Spirit Time',
  Religion: 'Celestial Fiend Monitor Petitioner Shade Undead', Society: 'Humanoid',
}).flatMap(([skills, types]) => types.split(' ').map((t) => [t, skills.split(',')])));
// Each skill's AoN id in the Core Rulebook; Player Core's is 33 more.
const SKILL_AONIDS = { Arcana: 2, Crafting: 4, Nature: 10, Occultism: 11, Religion: 13, Society: 14 };
const RARITY_DC = { uncommon: 2, rare: 5, unique: 10 };
const lowerName = (x) => (typeof x?.name === 'string' ? x.name.toLowerCase() : '');
const traitNames = (statBlock) => new Set((Array.isArray(statBlock?.creature_type?.traits) ? statBlock.creature_type.traits : []).map(lowerName));
const knowledgeEntry = (type, dc, edition) => {
  const link = (name, aonid, obj) => ({ type: 'link', name, alt: name, 'game-obj': obj, aonid });
  return { type: 'stat_block_section', subtype: 'knowledge', name: type, link: link(`Recall Knowledge - ${type}`, 2638, 'Rules'), dc,
    skills: KNOWLEDGE_SKILLS[type].map((s) => ({ type: 'stat_block_section', subtype: 'knowledge_skill', name: s, link: link(s, SKILL_AONIDS[s] + (edition === 'legacy' ? 0 : 33), 'Skills') })) };
};

// The Recall Knowledge line follows the creature's types (b7db9): between base and result, a type that went takes its entry with
// it, and one that came gets one, by name, unless it's there. Any other entry stays as it is. The DC is the entries' own, as they were; with none left,
// the level's, adjusted for rarity. A creature with no line gets none; one whose last type went keeps an empty list, for the next. made: what to put
// on each new entry.
export function moveKnowledgeTypes(base, result, edition, made = (x) => x) {
  const ct = result?.creature_type;
  if (!Array.isArray(ct?.knowledge)) return;
  const [had, has] = [traitNames(base), traitNames(result)];
  const types = Object.keys(KNOWLEDGE_SKILLS);
  const went = types.map((t) => t.toLowerCase()).filter((t) => had.has(t) && !has.has(t));
  const came = types.filter((t) => has.has(t.toLowerCase()) && !had.has(t.toLowerCase()));
  const own = ct.knowledge.find((k) => Number.isFinite(k?.dc))?.dc;
  if (went.length) ct.knowledge = ct.knowledge.filter((k) => !went.includes(lowerName(k)));
  const byLevel = Number.isInteger(ct.level) ? LEVEL_DCS[ct.level + 1] : undefined;
  const dc = own ?? (byLevel === undefined ? undefined : byLevel + (Object.entries(RARITY_DC).find(([r]) => has.has(r))?.[1] ?? 0));
  if (dc === undefined) return;
  for (const type of came) {
    const name = type.toLowerCase();
    if (ct.knowledge.some((k) => lowerName(k) === name)) continue;
    const at = ct.knowledge.findIndex((k) => lowerName(k) > name);
    ct.knowledge.splice(at < 0 ? ct.knowledge.length : at, 0, made(knowledgeEntry(type, dc, edition)));
  }
}

// ---- numbers print makes equal to the creature's level (6vuhg) ----
// level_value: { times: 0.5 | 1 | 2, minimum? } beside an item's value: it is times x level rounded down, never below
// minimum (0 when absent), and follows every later level change by the difference, so a GM's own bonus on it stays.
// In place of times, steps: [[level, value], …] (a2s8d), levels rising: the value of the last one the level has reached, or below the first, the first's
// (a ghost's resistance: 5, 10 from 9th level, 15 from 16th).
// As Go's level_value.go.
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const isMarked = (item) => isObject(item) && Object.hasOwn(item, 'level_value');

// What is wrong with an item's mark, or undefined.
export function badMark(item) {
  const m = item.level_value;
  const bad = (why) => `level_value on "${item.name ?? ''}": ${why}`;
  if (isObject(m) && Object.hasOwn(m, 'steps')) {
    if (Object.hasOwn(m, 'times')) return bad('times and steps, not both');
    const ok = Array.isArray(m.steps) && m.steps.length > 0 && m.steps.every((s, i) => Array.isArray(s) && s.length === 2 && Number.isInteger(s[0]) && Number.isFinite(s[1]) && (i === 0 || s[0] > m.steps[i - 1][0]));
    if (!ok) return bad('steps must be [level, value] pairs, levels rising');
  } else if (!isObject(m) || ![0.5, 1, 2].includes(m.times)) return bad('times must be 0.5, 1 or 2');
  return m.minimum === undefined || Number.isFinite(m.minimum) ? undefined : bad('minimum is not a number');
}
export const levelValueAt = (mark, level) => Math.max(mark.minimum ?? 0, mark.steps ? (mark.steps.findLast(([from]) => from <= level) ?? mark.steps[0])[1] : Math.floor(mark.times * level));

// level_scaling beside a damage entry's formula (srfy3; pfsrd2's schema): an increment, damage = (the base if additive, else nothing) + k x increment,
// k counting start_level and each per_levels after it, its dice never under minimum's, and below_start what print gives below start_level; or steps,
// [{ min_level, formula }]. Every published base is one increment, so it isn't kept, and it is also what the templates give where a rule gives nothing.
// Undefined: a rule it can't read, or a level below the first step, whose damage the data has only where it says below_start.
export const isScaled = (item) => isObject(item) && Object.hasOwn(item, 'level_scaling');
const DICE = /^(\d+)d(\d+)([+-]\d+)?$/;
const diceOf = (f) => { const m = typeof f === 'string' && DICE.exec(f); return m ? [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)] : undefined; };
const formulaOf = ([n, die, flat]) => `${n}d${die}${flat ? (flat > 0 ? '+' : '') + flat : ''}`;
export function scaledDamageAt(mark, level) {
  if (Array.isArray(mark?.steps)) return mark.steps.findLast((s) => s?.min_level <= level)?.formula ?? mark.below_start;
  const each = diceOf(mark?.increment);
  if (!each || !Number.isInteger(mark.start_level) || !(mark.per_levels > 0)) return undefined;
  const k = level < mark.start_level ? 0 : Math.floor((level - mark.start_level) / mark.per_levels) + 1;
  if (k === 0 && mark.below_start) return mark.below_start;
  const times = Math.max(mark.additive ? k + 1 : k, 1);
  return formulaOf([Math.max(times * each[0], diceOf(mark.minimum)?.[0] ?? 0), each[1], times * each[2]]);
}
// A scaled entry's formula moved from one level to another. Only one with the dice its rule gives at the old level moves, keeping a bonus a GM added to
// it; other dice are the GM's own and stay. From below the first step, where the data gives no formula, dice no better than that step's are taken as the base.
function rescale({ formula, level_scaling: mark }, from, to) {
  const [now, was, next] = [formula, scaledDamageAt(mark, from), scaledDamageAt(mark, to)].map(diceOf);
  if (!now || !next) return formula;
  const dice = ([n, die]) => n * (die + 1);
  const first = was ? undefined : diceOf(mark.steps?.[0]?.formula);
  if (was ? was[0] !== now[0] || was[1] !== now[1] : !first || dice(now) > dice(first)) return formula;
  return formulaOf([next[0], next[1], next[2] + now[2] - (was?.[2] ?? 0)]);
}

// Each item in v a level change moves, marked level_value or level_scaling, with its path: [[item, path], …]. The options in an embedded family aren't on the creature, so they are left out.
export function markedItems(v, path = []) {
  if (v === null || typeof v !== 'object' || (path.length === 2 && path[0] === 'creature_type' && path[1] === 'family')) return [];
  return [...(isMarked(v) || isScaled(v) ? [[v, path]] : []), ...Object.entries(v).flatMap(([k, x]) => markedItems(x, [...path, k]))];
}

// What stands before a DC: "DC ", "DC 27/", "the DC to Escape is " (templates.js's DC text rule reads it too).
export const DC_LEAD = /\bDC\b[^\d.,;|\n]*(?:\d+\/)?$/;
// Whether an equal number there is another thing's: a distance, a duration, dice, an ordinal, a level, a DC or an AC, or
// part of a longer number ("6.5", "6,000"). The marked one is none of these.
const OTHER_BEFORE = /(?:\d[.,]|\dd|\bd|\b(?:levels?|AC) )$/i;
const OTHER_AFTER = /^(?:[.,]\d|d\d|%|(?:st|nd|rd|th)\b|(?:(?: (?:to|or) |[-–/])\d+)*[ -](?:f(?:oo|ee)?t|miles?|squares?|rounds?|turns?|seconds?|minutes?|hours?|days?|weeks?|months?|years?)\b)/i;
const isOtherAt = (before, after) => OTHER_BEFORE.test(before) || OTHER_AFTER.test(after) || DC_LEAD.test(before);

// Moves every marked item's value, and that number in its own display text, from one level to another, and every scaled formula (its ability's
// words give the rule, not the total, so they stay). Returns what
// moved as { path, from, to }; a bad mark, or one with no number, goes to warn and stays.
export function moveLevelValues(statBlock, from, to, warn = () => {}) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) return [];
  const moved = [];
  for (const [item, path] of markedItems(statBlock)) {
    if (isScaled(item)) {
      const was = item.formula;
      const now = rescale(item, from, to);
      if (now !== was) moved.push({ path: [...path, 'formula'], from: was, to: item.formula = now });
      else if (scaledDamageAt(item.level_scaling, from) && !scaledDamageAt(item.level_scaling, to)) warn(`level_scaling: no damage for level ${to}; ${was} left alone`);
    }
    if (!isMarked(item)) continue;
    const bad = badMark(item) ?? (Number.isFinite(item.value) ? undefined : `level_value on "${item.name ?? ''}": it has no value`);
    if (bad) { warn(`${bad}; left alone`); continue; }
    const was = item.value;
    const now = was + levelValueAt(item.level_value, to) - levelValueAt(item.level_value, from);
    if (now === was) continue;
    item.value = now;
    const whole = new RegExp(`(^|[^\\d])${String(was).replace('.', '\\.')}(?!\\d)`, 'g');
    for (const k of ['name', 'text', 'formula']) if (typeof item[k] === 'string') item[k] = item[k].replace(whole, (m, a, at, all) => (isOtherAt(all.slice(0, at) + a, all.slice(at + m.length)) ? m : `${a}${now}`));
    moved.push({ path: [...path, 'value'], from: was, to: now });
  }
  return moved;
}
