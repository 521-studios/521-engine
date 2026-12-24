// Creature templates (Phase 5): applies a pfsrd2-data monster template or family to a creature, reading the
// template's own changes and effects, as pfsrd2-data-api's Go template engine does (service/internal/template,
// the oracle; tools/template-parity.mjs checks the two agree). Each function here follows the Go function of
// the same name, quirks included, so the output matches what the Lab and Encounter Builder read today.
//
// Operations so far: adjustment and add_item (hgv6.2, Elite and Weak); replace, raise_to, size_increment,
// replace_highest_with, replace_one_die, set_reach, value_from and no_op (hgv6.3). Any other operation throws.
// templateObject() gives the same numeric changes as a game object, so explain() names the template on each.
// Effects are data only: targets are JSONPath-like strings, conditionals a small comparison language, and
// nothing in a template is evaluated as code.

import { DAG, Registry, diff } from '../src/index.js';
import { convertCreature } from './convert.js';
import { MODULES } from './modules.js';
import { PF2E_STACKING } from './rules.js';
import { TABLES } from './tables.js';

const REGISTRY = new Registry();
for (const [id, fn] of Object.entries(MODULES)) REGISTRY.addModule(id, fn);

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => JSON.parse(JSON.stringify(v));
const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);

// The template's rules: monster_family for a family, else monster_template.
const rulesOf = (t) => t.monster_family ?? t.monster_template ?? {};

// ---- paths ($.a.b[*].c, and [?(@.field == value)] filters) ----

// splitPath: "a.b[*].c" → ["a", "b", "[*]", "c"].
function splitPath(path) {
  const segments = [];
  let i = 0;
  while (i < path.length) {
    if (path[i] === '[') {
      const end = path.indexOf(']', i);
      if (end < 0) { segments.push(path.slice(i)); break; }
      segments.push(path.slice(i, end + 1));
      i = end + 1;
      if (path[i] === '.') i++;
    } else {
      let end = i;
      while (end < path.length && path[end] !== '.' && path[end] !== '[') end++;
      if (end > i) segments.push(path.slice(i, end));
      i = end;
      if (path[i] === '.') i++;
    }
  }
  return segments;
}
const segmentsOf = (path) => splitPath(path.replace(/^\$\./, ''));
const isFilter = (seg) => seg.startsWith('[?(') && seg.endsWith(')]');

// A resolved location: parent (object or array), key, and index, the innermost wildcard's position (-1 if none).
const get = (rv) => rv.parent[rv.key];
const set = (rv, v) => { rv.parent[rv.key] = v; };

function resolveSegments(current, segments, index) {
  const [seg, ...rest] = segments;
  if (isFilter(seg) || seg === '[*]') {
    if (!Array.isArray(current)) return [];
    return current.flatMap((elem, i) => {
      if (isFilter(seg) && !matchesFilter(elem, seg)) return [];
      return rest.length === 0 ? [{ parent: current, key: i, index: i }] : resolveSegments(elem, rest, i);
    });
  }
  if (!isObject(current) || !Object.hasOwn(current, seg)) return [];
  return rest.length === 0 ? [{ parent: current, key: seg, index }] : resolveSegments(current[seg], rest, index);
}
function resolvePath(statBlock, path) {
  if (path === '$' || path.replace(/^\$\./, '') === '') throw new Error('empty path');
  return resolveSegments(statBlock, segmentsOf(path), -1);
}
const resolveScalar = (statBlock, path) => {
  const [first] = resolvePath(statBlock, path);
  return first === undefined ? undefined : get(first);
};

// createAtLeaf: as resolveSegments, but a missing last field becomes an empty list.
function createAtLeaf(current, segments, index) {
  const [seg, ...rest] = segments;
  if (rest.length === 0) {
    if (!isObject(current)) return [];
    if (!Object.hasOwn(current, seg)) current[seg] = [];
    return [{ parent: current, key: seg, index }];
  }
  if (isFilter(seg) || seg === '[*]') {
    if (!Array.isArray(current)) return [];
    return current.flatMap((elem, i) => (isFilter(seg) && !matchesFilter(elem, seg) ? [] : createAtLeaf(elem, rest, i)));
  }
  if (!isObject(current) || !Object.hasOwn(current, seg)) return [];
  return createAtLeaf(current[seg], rest, index);
}
const resolveOrCreate = (statBlock, path) => {
  const segments = segmentsOf(path);
  return segments.length ? createAtLeaf(statBlock, segments, -1) : [];
};
// Creates only under the wildcard elements some effect's conditional holds for.
function resolveOrCreateConditional(statBlock, path, effects) {
  const segments = segmentsOf(path);
  const w = segments.indexOf('[*]');
  if (w < 0) return createAtLeaf(statBlock, segments, -1);
  let parent = statBlock;
  for (const seg of segments.slice(0, w)) {
    if (!isObject(parent)) return [];
    parent = parent[seg];
  }
  if (!Array.isArray(parent)) return [];
  const rest = segments.slice(w + 1);
  return parent.flatMap((elem, i) => {
    if (!effects.some((e) => evaluateConditional(statBlock, e.conditional, i))) return [];
    return rest.length === 0 ? [{ parent, key: i, index: i }] : createAtLeaf(elem, rest, i);
  });
}

// [?(@ == "x")] on strings, [?(@.field op value)] on objects.
function matchesFilter(elem, filter) {
  if (filter.length < 6) return false;
  const inner = filter.slice(3, -2).trim();
  if (inner.startsWith('@ ==') || inner.startsWith('@==')) {
    return typeof elem === 'string' && elem === filterValue(inner.slice(inner.indexOf('==') + 2));
  }
  if (!inner.startsWith('@.')) return false;
  // As Go: the first operator of this list found anywhere in the filter, not the leftmost.
  for (const op of ['==', '!=', '>=', '<=', '>', '<']) {
    const at = inner.indexOf(op);
    if (at < 0) continue;
    const actual = inner.slice(2, at).trim().split('.').reduce((v, k) => (isObject(v) ? v[k] : undefined), elem);
    const expected = filterValue(inner.slice(at + op.length));
    if (op === '==') return filterEquals(actual, expected);
    if (op === '!=') return !filterEquals(actual, expected);
    const c = filterCompare(actual, expected);
    return { '>': c > 0, '<': c < 0, '>=': c >= 0, '<=': c <= 0 }[op];
  }
  return false;
}
// A quoted value loses its quotes and backslash escapes; anything else is taken as written.
function filterValue(s) {
  s = s.trim();
  const quoted = s.length >= 2 && ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"')));
  return quoted ? s.slice(1, -1).replace(/\\(.)/g, '$1') : s;
}
function filterEquals(actual, expected) {
  if (typeof actual === 'string') return actual === expected;
  if (isNumber(actual)) {
    const n = parseRHS(expected);
    return isNumber(n) && actual === n;
  }
  return false;
}
function filterCompare(actual, expected) {
  const b = parseRHS(expected);
  if (!isNumber(actual) || !isNumber(b)) return 0;
  return actual < b ? -1 : actual > b ? 1 : 0;
}

// ---- conditionals: "default", "$.a.b <= 1", "x != null && y == null" ----

function evaluateConditional(statBlock, cond, index = -1) {
  cond = (cond ?? '').trim();
  if (cond === '' || cond === 'default') return true;
  return cond.split('&&').every((part) => evaluateSingle(statBlock, part.trim(), index));
}
function evaluateSingle(statBlock, cond, index) {
  for (const op of ['!=', '>=', '<=', '==', '>', '<']) {
    const at = cond.indexOf(` ${op} `);
    if (at < 0) continue;
    return compareValues(statBlock, cond.slice(0, at).trim(), op, cond.slice(at + op.length + 2).trim(), index);
  }
  return false;
}
function compareValues(statBlock, lhsExpr, op, rhsExpr, index) {
  const lhs = valueExpr(statBlock, lhsExpr, index);
  if (rhsExpr === 'null') {
    const isNil = lhs === undefined || lhs === null;
    return op === '==' ? isNil : op === '!=' ? !isNil : false;
  }
  const rhs = parseRHS(rhsExpr);
  if (!isNumber(lhs) || !isNumber(rhs)) return false;
  return { '==': lhs === rhs, '!=': lhs !== rhs, '>=': lhs >= rhs, '<=': lhs <= rhs, '>': lhs > rhs, '<': lhs < rhs }[op];
}
function valueExpr(statBlock, expr, index) {
  expr = expr.trim();
  if (!expr.startsWith('$.')) return parseRHS(expr);
  if (expr.includes('[*]') && index >= 0) return resolveAtIndex(statBlock, expr, index);
  return resolveScalar(statBlock, expr);
}
// Every [*] in the path takes the same index.
function resolveAtIndex(statBlock, path, index) {
  let current = statBlock;
  for (const seg of segmentsOf(path)) {
    if (seg === '[*]') {
      if (!Array.isArray(current) || index >= current.length) return undefined;
      current = current[index];
    } else {
      if (!isObject(current) || !Object.hasOwn(current, seg)) return undefined;
      current = current[seg];
    }
  }
  return current;
}
// Go's strconv.ParseFloat: a whole-string number, else the string itself.
function parseRHS(s) {
  s = s.trim();
  if (s === 'null') return null;
  return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) ? Number(s) : s;
}

// ---- operations ----

// The fields where a changed number also shows as text: a speed's "25 feet", "Hardness 6", a strike's "1d6".
const DISPLAY_TEXT_KEYS = ['name', 'text', 'formula'];
const formatNum = (v) => String(v);
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The objects on the way to the changed number (the one holding it included, the stat block not), taking at each
// wildcard the element that holds it.
function ancestorsOf(statBlock, path, parent) {
  const segments = segmentsOf(path);
  if (segments.length <= 1) return [];
  const found = [];
  const walk = (current, segs) => {
    if (segs.length === 0) return current === parent;
    const [seg, ...rest] = segs;
    if (seg === '[*]' || seg.startsWith('[?(')) {
      if (!Array.isArray(current)) return false;
      for (const elem of current) {
        if (seg !== '[*]' && !matchesFilter(elem, seg)) continue;
        if (!isObject(elem)) continue;
        found.push(elem);
        if (walk(elem, rest)) return true;
        found.pop();
      }
      return false;
    }
    if (!isObject(current)) return false;
    const next = current[seg];
    if (!isObject(next)) return walk(next, rest);
    found.push(next);
    if (walk(next, rest)) return true;
    found.pop();
    return false;
  };
  walk(statBlock, segments.slice(0, -1));
  return found;
}

function updateSiblingText(statBlock, target, rv, oldVal, newVal) {
  if (oldVal === newVal) return;
  const pattern = new RegExp(`(^|[^\\d])${escapeRegExp(formatNum(oldVal))}($|[^\\d])`, 'g');
  for (const m of ancestorsOf(statBlock, target, rv.parent)) {
    for (const key of DISPLAY_TEXT_KEYS) {
      if (typeof m[key] === 'string') m[key] = m[key].replace(pattern, `$1${formatNum(newVal)}$2`);
    }
  }
}

function applyAdjustment(statBlock, rv, eff) {
  const adj = eff.value;
  if (!isNumber(adj)) throw new Error(`adjustment value is not numeric: ${adj}`);
  const cap = (v) => (isNumber(eff.maximum) && v > eff.maximum ? eff.maximum : v);
  const current = get(rv);
  if (isNumber(current)) {
    const next = cap(current + adj);
    set(rv, next);
    updateSiblingText(statBlock, eff.target, rv, current, next);
  } else if (Array.isArray(current)) {
    current.forEach((v, i) => { if (isNumber(v)) current[i] = cap(v + adj); });
  } else {
    throw new Error(`cannot adjust a non-number at ${eff.target}`);
  }
}

// Appends a copy of the item to the list (made if missing). Go keeps an item already there by name, raises one
// with a value, and raises a movement by type; Elite and Weak add only unnamed damage entries and notes, so a
// named item, a bare name and a movement wait for the templates that use them (hgv6.4).
function applyAddItem(rv, eff) {
  const arr = Array.isArray(get(rv)) ? get(rv) : [];
  if (isObject(eff.item) && eff.item.name === undefined && eff.item.movement_type === undefined) arr.push(clone(eff.item));
  else if (typeof eff.item === 'string' && eff.item !== '') arr.push(eff.item);
  else throw new Error('add_item of a named item, a name or a movement is not supported yet');
  set(rv, arr);
}

// replace: sets the value; a number is also changed in its ancestors' text.
function applyReplace(statBlock, rv, eff) {
  const old = get(rv);
  set(rv, clone(eff.value)); // the template's own object stays its own
  if (isNumber(old) && isNumber(eff.value)) updateSiblingText(statBlock, eff.target, rv, old, eff.value);
}

// raise_to: replace, but only upwards.
function applyRaiseTo(statBlock, rv, eff) {
  if (!isNumber(eff.value)) throw new Error(`raise_to needs a numeric value, got ${eff.value}`);
  if (isNumber(get(rv)) && get(rv) >= eff.value) return;
  applyReplace(statBlock, rv, eff);
}

// size_increment: steps the size along the ladder (clamped), and renames the size trait to match.
const SIZES = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'];
function applySizeIncrement(statBlock, rv, eff) {
  if (!isNumber(eff.value)) throw new Error(`size_increment value is not numeric: ${eff.value}`);
  if (!Number.isInteger(eff.value)) throw new Error(`size_increment value is not a whole number: ${eff.value}`);
  const cur = get(rv);
  if (typeof cur !== 'string') throw new Error('size_increment target is not a string');
  const at = SIZES.findIndex((x) => x.toLowerCase() === cur.toLowerCase());
  if (at < 0) throw new Error(`size_increment: unknown size ${cur}`);
  const next = SIZES[Math.min(SIZES.length - 1, Math.max(0, at + eff.value))];
  if (next === cur) return;
  set(rv, next);
  const traits = statBlock.creature_type?.traits;
  if (!isObject(statBlock.creature_type) || !Array.isArray(traits)) return;
  for (const t of traits) if (isObject(t) && typeof t.name === 'string' && t.name.toLowerCase() === cur.toLowerCase()) t.name = next;
}

// replace_highest_with: the fastest entry (by value) becomes the item, at that speed; nothing if it is already of
// the item's movement type.
function applyReplaceHighestWith(rv, eff) {
  const arr = get(rv);
  if (!Array.isArray(arr)) return;
  let maxAt = -1;
  let max = -Infinity;
  arr.forEach((e, i) => { if (isObject(e) && isNumber(e.value) && e.value > max) { max = e.value; maxAt = i; } });
  const item = isObject(eff.item) ? eff.item : undefined;
  const sameType = (a, b) => typeof a.movement_type === 'string' && a.movement_type !== ''
    && typeof b.movement_type === 'string' && a.movement_type.toLowerCase() === b.movement_type.toLowerCase();
  if (maxAt < 0 || !item || sameType(arr[maxAt], item)) return;
  const next = { ...clone(item), value: max };
  if (typeof next.movement_type === 'string') next.name = `${next.movement_type} ${Math.trunc(max)} feet`;
  arr[maxAt] = next;
}

// replace_one_die: one die of a Strike's damage becomes the given type: with one die in all, a flat 1 of it is
// added; else one die comes off the first entry of 2+ dice (not already that type) as its own entry; else the last
// other-type entry changes type. Persistent and splash riders don't count.
const DICE = /^(\d+)d(\d+)([+-]\d+)?$/;
function applyReplaceOneDie(rv, eff) {
  const type = eff.value;
  if (typeof type !== 'string') throw new Error('replace_one_die: value must be a string');
  const arr = get(rv);
  if (!Array.isArray(arr) || arr.length === 0) return;
  let total = 0;
  const cands = [];
  arr.forEach((m, i) => {
    if (!isObject(m) || m.persistent === true || m.splash === true) return;
    const g = typeof m.formula === 'string' ? m.formula.match(DICE) : null;
    if (!g) return;
    total += Number(g[1]);
    if (m.damage_type === type) return;
    cands.push({ i, m, count: Number(g[1]), die: Number(g[2]), mod: g[3] ?? '' });
  });
  if (total === 0) return;
  const entry = (formula) => ({ damage_type: type, formula, subtype: 'attack_damage', type: 'stat_block_section' });
  if (total === 1) { set(rv, [...arr, entry('1')]); return; }
  const split = cands.find((c) => c.count >= 2);
  if (split) {
    split.m.formula = `${split.count - 1}d${split.die}${split.mod}`;
    set(rv, [...arr.slice(0, split.i + 1), entry(`1d${split.die}`), ...arr.slice(split.i + 1)]);
    return;
  }
  if (cands.length) cands.at(-1).m.damage_type = type;
}

// set_reach: a number lowers every Reach trait above it to it; { baseline, notable } with the Reach trait as item
// does that for melee Strikes and gives one with no Reach trait the baseline.
function applySetReach(rv, eff) {
  let baseline = 0;
  let notable;
  let reach;
  if (isNumber(eff.value)) notable = Math.trunc(eff.value);
  else if (isObject(eff.value) && isNumber(eff.value.baseline) && isNumber(eff.value.notable)) {
    if (!isObject(eff.item)) throw new Error('set_reach: baseline form requires item to be the Reach trait object');
    [baseline, notable, reach] = [Math.trunc(eff.value.baseline), Math.trunc(eff.value.notable), eff.item];
  } else throw new Error('set_reach: value must be numeric or a {baseline, notable} object');
  const attack = get(rv);
  if (!isObject(attack)) return;
  if (reach && attack.attack_type !== 'melee') return;
  const traits = Array.isArray(attack.traits) ? attack.traits : undefined;
  let found = false;
  for (const t of traits ?? []) {
    if (!isObject(t) || t.name !== 'Reach') continue;
    found = true;
    const feet = typeof t.value === 'string' ? t.value.match(/^\s*([+-]?\d+)/) : null;
    if (feet && Number(feet[1]) <= notable) continue;
    t.value = `${notable} feet`;
  }
  if (reach && !found) attack.traits = [...(traits ?? []), { ...clone(reach), value: `${baseline} feet` }];
}

const OPERATIONS = {
  adjustment: applyAdjustment,
  add_item: (statBlock, rv, eff) => applyAddItem(rv, eff),
  replace: applyReplace,
  raise_to: applyRaiseTo,
  size_increment: applySizeIncrement,
  replace_highest_with: (statBlock, rv, eff) => applyReplaceHighestWith(rv, eff),
  replace_one_die: (statBlock, rv, eff) => applyReplaceOneDie(rv, eff),
  set_reach: (statBlock, rv, eff) => applySetReach(rv, eff),
  no_op: () => {},
};

// ---- value_from: "<path>", "<path> / N", "<path> | max|min|<table>_for_level", "<path> | op / N" ----

class ValueFromMissing extends Error {}
class ValueFromShape extends Error {}
// Go's tables for the *_for_level operators are pf2e/tables.js's (level -1 to 24); a spell attack is the DC - 8.
const forLevel = (table, column, offset = 0) => (statBlock) => {
  const level = resolveScalar(statBlock, '$.creature_type.level');
  if (level === undefined) throw new ValueFromMissing('no creature level');
  if (!isNumber(level)) throw new ValueFromShape('creature level is not numeric');
  const t = TABLES[table];
  return t.rows[Math.max(-1, Math.min(24, Math.trunc(level))) + 1][t.columns.indexOf(column)] + offset;
};
const LEVEL_OPS = {
  high_for_level: forLevel('skill', 'high'),
  extreme_for_level: forLevel('skill', 'extreme'),
  high_spell_dc_for_level: forLevel('spell_dc', 'high'),
  extreme_spell_dc_for_level: forLevel('spell_dc', 'extreme'),
  high_spell_attack_for_level: forLevel('spell_dc', 'high', -8),
  extreme_spell_attack_for_level: forLevel('spell_dc', 'extreme', -8),
};
function aggregate(statBlock, path, op) {
  if (LEVEL_OPS[op]) return LEVEL_OPS[op](statBlock);
  if (op !== 'max' && op !== 'min') throw new Error(`unknown value_from operator: ${op}`);
  const resolved = resolvePath(statBlock, path);
  if (resolved.length === 0) throw new ValueFromMissing(`no values at ${path}`);
  const nums = resolved.map(get).filter(isNumber);
  if (nums.length === 0) throw new ValueFromShape(`no numeric values at ${path}`);
  return (op === 'max' ? Math.max : Math.min)(...nums);
}
const toFive = (n, divisor) => Math.floor(n / divisor / 5) * 5;
function evaluateValueFrom(statBlock, expr, minimum) {
  expr = expr.trim();
  const floor = (v) => (isNumber(minimum) && v < minimum ? minimum : v);
  const divisorOf = (d) => {
    const n = parseRHS(d);
    if (!isNumber(n) || n === 0) throw new Error(`invalid divisor in value_from: ${d}`);
    return n;
  };
  const pipe = expr.lastIndexOf(' | ');
  if (pipe >= 0) {
    const path = expr.slice(0, pipe).trim();
    const op = expr.slice(pipe + 3).trim();
    const slash = op.indexOf(' / ');
    if (slash >= 0) {
      const divisor = divisorOf(op.slice(slash + 3)); // as Go: a bad divisor fails before the path is looked at
      return floor(toFive(aggregate(statBlock, path, op.slice(0, slash).trim()), divisor));
    }
    return floor(aggregate(statBlock, path, op));
  }
  const slash = expr.lastIndexOf(' / ');
  if (slash >= 0) {
    const divisor = divisorOf(expr.slice(slash + 3).trim());
    const [first] = resolvePath(statBlock, expr.slice(0, slash).trim());
    if (first === undefined) throw new ValueFromMissing(`no value at ${expr}`);
    if (!isNumber(get(first))) throw new ValueFromShape(`non-numeric value at ${expr}`);
    return floor(toFive(get(first), divisor));
  }
  const [first] = resolvePath(statBlock, expr);
  if (first === undefined) throw new ValueFromMissing(expr);
  return isNumber(get(first)) ? floor(get(first)) : get(first);
}

// The effect with value_from worked out into its value, or undefined when it has nothing to apply here: the source
// is missing (with no minimum to fall back on) or the wrong shape.
function withComputedValue(statBlock, eff) {
  if (!eff.value_from) return eff;
  if (eff.item !== undefined) throw new Error('value_from into an item is not supported yet');
  let computed;
  try {
    computed = evaluateValueFrom(statBlock, eff.value_from, eff.minimum);
  } catch (e) {
    if (e instanceof ValueFromMissing && isNumber(eff.minimum)) computed = eff.minimum;
    else if (e instanceof ValueFromMissing || e instanceof ValueFromShape) return undefined;
    else throw new Error(`value_from ${eff.value_from}: ${e.message}`);
  }
  return { ...eff, value: computed };
}
function applyOperation(statBlock, rv, eff) {
  const op = OPERATIONS[eff.operation];
  if (!op) throw new Error(`template operation ${eff.operation} is not supported yet`);
  op(statBlock, rv, eff);
}
const ACCUMULATING = new Set(['add_item', 'remove_item', 'add_modifier']);

// ---- changes ----

// Effects grouped by target and operation, in first-seen order.
function groupEffects(effects) {
  const groups = new Map();
  for (const e of effects) {
    const key = `${e.target}\u0000${e.operation}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  return [...groups.values()];
}

function applySingleEffect(statBlock, effect) {
  const eff = withComputedValue(statBlock, effect);
  if (eff === undefined) return;
  let resolved = resolvePath(statBlock, eff.target);
  if (resolved.length === 0 && eff.operation === 'add_item') resolved = resolveOrCreate(statBlock, eff.target);
  for (const rv of resolved) applyOperation(statBlock, rv, eff);
}

// A wildcard target: each element takes every effect whose conditional holds there (adding), or the first.
function applyWildcardEffects(statBlock, effects) {
  const { target, operation } = effects[0];
  let resolved = resolvePath(statBlock, target);
  if (operation === 'add_item') {
    const conditional = effects.some((e) => e.conditional && e.conditional !== 'default');
    resolved = conditional ? resolveOrCreateConditional(statBlock, target, effects) : resolveOrCreate(statBlock, target);
  }
  const accumulating = ACCUMULATING.has(operation);
  for (const rv of resolved) {
    for (const eff of effects) {
      if (!evaluateConditional(statBlock, eff.conditional, rv.index)) continue;
      const computed = withComputedValue(statBlock, eff);
      if (computed !== undefined) applyOperation(statBlock, rv, computed);
      if (!accumulating) break;
    }
  }
  // A list made for the effects but left empty goes again.
  for (const rv of resolved) {
    const v = get(rv);
    if (Array.isArray(v) && v.length === 0 && isObject(rv.parent)) delete rv.parent[rv.key];
  }
}

function applyEffectGroup(statBlock, effects) {
  const { target, operation } = effects[0];
  if (target.includes('[*]')) return applyWildcardEffects(statBlock, effects);
  if (ACCUMULATING.has(operation)) {
    for (const eff of effects) if (evaluateConditional(statBlock, eff.conditional)) applySingleEffect(statBlock, eff);
    return undefined;
  }
  const first = effects.find((eff) => evaluateConditional(statBlock, eff.conditional));
  if (first) applySingleEffect(statBlock, first);
  return undefined;
}

// Go's containsWildcard counts [*] only; a filter target goes through applySingleEffect.
function applyChange(statBlock, change) {
  for (const effects of groupEffects(change.effects ?? [])) {
    if (effects[0].operation === 'add_items') throw new Error('add_items is not supported yet');
    if (effects[0].operation === 'select') continue;
    applyEffectGroup(statBlock, effects);
  }
}

// From schema 1.4, a special sense is an ability with ability_type special_sense.
function normalizeSenseShapes(creature) {
  const [major, minor] = String(creature.schema_version ?? '').split('.').map(Number);
  if (!(major > 1 || (major === 1 && minor >= 4))) return;
  const senses = creature.stat_block?.senses?.special_senses;
  for (const s of [senses, ...(Array.isArray(senses) ? senses : [])]) {
    if (isObject(s) && s.subtype === 'special_sense') {
      s.subtype = 'ability';
      s.ability_type = 'special_sense';
      delete s.ability_category;
    }
  }
}

// The creature with the template applied, as a new document. selections answer a template's choices; none of
// Elite's or Weak's has any.
export function applyTemplate(creature, template, selections = []) {
  const working = clone(creature);
  const statBlock = working.stat_block;
  if (!isObject(statBlock)) throw new Error('creature has no stat_block');
  const rules = rulesOf(template);
  const changes = rules.changes ?? [];
  if (changes.length === 0 && (rules.abilities ?? []).length > 0) throw new Error('ability-only templates are not supported yet');
  if (changes.some((c) => (c.effects ?? []).some((e) => e.operation === 'select')) || selections.length > 0) {
    throw new Error('template selections are not supported yet');
  }
  for (const change of changes) applyChange(statBlock, change);
  normalizeSenseShapes(working);
  return working;
}

const valueAt = (doc, pointer) => pointer.split('/').slice(1)
  .map((k) => k.replaceAll('~1', '/').replaceAll('~0', '~'))
  .reduce((v, k) => (v !== null && typeof v === 'object' ? v[k] : undefined), doc);

// The template as a game object for the creature it is applied to: untyped modifiers that make every converted
// number it changes (AC, saves, Perception, skills, Strike bonuses, HP, level and the rest) resolve to what
// applyTemplate writes, so explain() names the template. A node computed from another gets only its own share:
// a Strike's 2nd and 3rd attack follow its 1st, and HP's Con x level part follows the level change, so the
// template's HP line is what is left of the change after that. What has no node (a damage entry it adds, a DC
// in an ability's text) is only in applyTemplate's document; the object's elsewhere lists those paths.
export function templateObject(creature, template, selections = []) {
  const after = applyTemplate(creature, template, selections);
  const name = rulesOf(template).name ?? template.name ?? 'Template';
  const obj = { id: `pf2e:template:${template['game-id'] ?? name}`, name, type: 'template', effects: [] };
  const base = convertCreature(creature);
  const targets = Object.entries(base.nodes)
    .filter(([, n]) => n.pointer !== undefined && isNumber(valueAt(creature, n.pointer)) && isNumber(valueAt(after, n.pointer)))
    .map(([node, n]) => [node, valueAt(after, n.pointer)]);
  // A template writes the printed number, as a Lab edit does, so a floor for penalties (a Speed's 5 feet) doesn't
  // hold it up: a number it takes below its floor is set, not added to.
  const sets = targets.filter(([node, want]) => {
    const min = base.nodes[node].data?.min;
    return min !== undefined && want < Math.min(min, valueAt(creature, base.nodes[node].pointer));
  });
  const setEffects = sets.map(([target, value]) => ({ target, op: 'set', value }));
  // Each pass adds what is still missing on every node; a node fixed only through another nets to nothing.
  const share = new Map();
  for (let pass = 0; ; pass++) {
    const dag = new DAG();
    dag.load(PF2E_STACKING);
    dag.load(base, REGISTRY);
    dag.load({ ...obj, effects: [...setEffects, ...[...share].map(([target, value]) => ({ target, value }))] }, REGISTRY);
    const missing = targets.map(([node, want]) => [node, want - dag.resolve(node)]).filter(([, gap]) => gap !== 0);
    if (missing.length === 0) break;
    if (pass === 10) throw new Error(`templateObject: ${missing.map(([n]) => n).join(', ')} won't settle`);
    for (const [node, gap] of missing) share.set(node, (share.get(node) ?? 0) + gap);
  }
  obj.effects = [...setEffects, ...[...share].filter(([, value]) => value !== 0).map(([target, value]) => ({ target, value }))];
  // Where the template changed the document beyond those numbers (a damage entry it added, a DC in text).
  const modeled = new Set(targets.map(([node]) => base.nodes[node].pointer));
  obj.elsewhere = [...new Set(diff(creature, after).map((op) => op.path).filter((p) => !modeled.has(p)))];
  return obj;
}
