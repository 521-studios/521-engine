// Creature templates (Phase 5): applies a pfsrd2-data monster template or family to a creature, reading the
// template's own changes and effects, as pfsrd2-data-api's Go template engine does (service/internal/template,
// the oracle; tools/template-parity.mjs checks the two agree). Each function here follows the Go function of
// the same name, quirks included, so the output matches what the Lab and Encounter Builder read today.
//
// Operations so far: adjustment and add_item (hgv6.2, Elite and Weak); replace, raise_to, size_increment,
// replace_highest_with, replace_one_die, set_reach, value_from and no_op (hgv6.3); set_moral_axis (3shq); add_item in full, add_modifier,
// remove_item, remove_all_except, add_strike, value_from into an item, the undead strip, and add_items from the
// template's ability pool or sections, set_tradition_skill, and selections with spell swaps and choose_skill
// (hgv6.4); fill, the dc_for_level and moderate_spell_dc_for_level tables, "| op ± N", and the base_has_no_dc
// condition term (mot5); add_strike's copy and extra_damage, increase_reach and "| op * N" (e9zx7).
// templateObject() gives the same numeric changes as a game object, so explain() names the template on each.
// Effects are data only: targets are JSONPath-like strings, conditionals a small comparison language, and
// nothing in a template is evaluated as code.

import { DAG, Registry, diff } from '../src/index.js';
import { convertCreature } from './convert.js';
import { badSelection, deityPick, replacedSelects } from './deity.js';
import { DC_LEAD, badMark, isMarked, levelValueAt, markedItems, moveAcNotes, moveKnowledgeDcs, moveKnowledgeTypes, moveLevelValues } from './level.js';
import { MODULES } from './modules.js';
import { LEVEL_DCS, PF2E_STACKING } from './rules.js';
import { TABLES } from './tables.js';

const REGISTRY = new Registry();
for (const [id, fn] of Object.entries(MODULES)) REGISTRY.addModule(id, fn);

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => JSON.parse(JSON.stringify(v));
const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);

// Where applyTemplate's checks go: its warn option, set for the length of one call (the engine is synchronous).
let warn = () => {};
const CREATES = new Set(['add_item', 'add_items', 'set_tradition_skill']);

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
// Whether an add target makes the list it lacks on every block an earlier segment matches (761r, oi7i): its last
// segment is a key, and some earlier one passes test. A last [*], filter or [N] names elements, not a list to make (2g2h).
const makesLists = (target, test) => {
  const segs = segmentsOf(target);
  return segs.length > 0 && !segs.at(-1).startsWith('[') && segs.slice(0, -1).some(test);
};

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
  // [N]: element N, as Go does since pfsrd2-data-api #161 (gycc).
  const n = /^\[(\d+)\]$/.exec(seg);
  if (n) {
    const i = Number(n[1]);
    if (!Array.isArray(current) || i >= current.length) return [];
    return rest.length === 0 ? [{ parent: current, key: i, index }] : resolveSegments(current[i], rest, index);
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

// ---- conditionals: "default", "$.a.b <= 1", "x != null && y == null", "base_has_no_dc && ..." ----

// base_has_no_dc is a whole condition term: the creature, as the template received it, has no DC in any save of its
// abilities or spells (mot5; Divine Warden). Every other term reads the stat block as the changes so far left it.
// Its answer is set for the length of one applyTemplate call, worked out before the first change and only when
// some conditional uses it; outside a call it is false (Go settles it the same way, settleBaseTerms).
const BASE_HAS_NO_DC = 'base_has_no_dc';
let baseHasNoDc;
const SAVE_PATHS = ['$.offense.offensive_actions[*].ability.saving_throw', '$.offense.offensive_actions[*].spells.saving_throw',
  '$.defense.automatic_abilities[*].saving_throw', '$.defense.reactive_abilities[*].saving_throw', '$.interaction_abilities[*].saving_throw'];
// A save list or one save (a spell list has one); a Flat Check's DC is fixed, not the creature's. Knowledge DCs and the
// family's own text are not saves, so they never count.
const anySaveDc = (saves) => (Array.isArray(saves) ? saves.some(anySaveDc) : isObject(saves) && isNumber(saves.dc) && saves.save_type !== 'Flat Check');
const hasSaveDc = (statBlock) => SAVE_PATHS.some((path) => resolvePath(statBlock, path).some((rv) => anySaveDc(get(rv))));
// Whether any conditional in v, a select's options included, has the term.
const usesBase = (v) => (Array.isArray(v) ? v.some(usesBase) : isObject(v) && Object.entries(v).some(([k, x]) => (k === 'conditional' && typeof x === 'string'
  ? x.split('&&').some((t) => t.trim() === BASE_HAS_NO_DC) : usesBase(x))));

function evaluateConditional(statBlock, cond, index = -1) {
  cond = (cond ?? '').trim();
  if (cond === '' || cond === 'default') return true;
  return cond.split('&&').every((part) => evaluateSingle(statBlock, part.trim(), index));
}
function evaluateSingle(statBlock, cond, index) {
  if (cond === BASE_HAS_NO_DC) return baseHasNoDc === true;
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

// The outcome fields, which only a changed dc is rewritten in.
const DC_TEXT_KEYS = ['effect', 'success', 'failure', 'critical_success', 'critical_failure'];
// Whether the number between before and after is a DC (ggdro, the same rule as pfsrd2-data-api's Go engine): "DC" stands
// before it with no digit or stop between ("DC 30", "DC 27/29", "the DC to Escape is 29", "the DC drops to 25"), and it isn't a flat
// check's, which is fixed (1exr). Any other number is a distance, a duration, a Rupture value or another thing's AC.
const FLAT_BEFORE = /\bflat (?:DC |check[^.;|\n]*)$/i;
const FLAT_AFTER = /^ (?:[\w-]+ )?flat check/i;
// "A DC 15 flat check, or a DC 20 Will save": a flat check that has its DC already doesn't take the next one.
const FLAT_DONE = /\bDC \d+ (?:[\w-]+ )?flat check/gi;
const isDcAt = (before, after) => DC_LEAD.test(before) && !FLAT_BEFORE.test(before.replace(FLAT_DONE, '')) && !FLAT_AFTER.test(after);
// The rewrites waiting to be written: map -> key -> old -> new. A dc's go only where the text has a DC, any other number's
// only where it hasn't. Done together, so a number one rewrite writes is never rewritten again by the next (two saves 2 apart
// under +2). A DC's wait for the end of the whole change (raose): an ability's saves and checks are different targets, so a
// save of 22 and an Escape of 20 under -2 must not both read 18. Any other number's wait for the end of its effect group, since
// a later effect of the change may read a name or a formula.
let pendingText = null;
let pendingDcs = null;
const newBatch = () => ({ rewrites: new Map(), first: new Map() });
function updateSiblingText(statBlock, target, rv, oldVal, newVal) {
  if (oldVal === newVal) return;
  if (rv.key === 'value' && rv.parent === statBlock.defense?.ac) moveAcNotes(rv.parent, newVal - oldVal);
  const dc = segmentsOf(target).at(-1) === 'dc';
  const batch = dc ? pendingDcs : pendingText;
  // A number the batch has already changed: its text still says the one it had first. Otherwise the first new value for an old one wins.
  const again = dc && batch.first.has(rv.parent);
  const old = again ? batch.first.get(rv.parent) : oldVal;
  if (dc) batch.first.set(rv.parent, old);
  for (const m of ancestorsOf(statBlock, target, rv.parent)) {
    if (!batch.rewrites.has(m)) batch.rewrites.set(m, new Map());
    const byKey = batch.rewrites.get(m);
    for (const key of dc ? [...DISPLAY_TEXT_KEYS, ...DC_TEXT_KEYS] : DISPLAY_TEXT_KEYS) {
      if (typeof m[key] !== 'string') continue;
      if (!byKey.has(key)) byKey.set(key, new Map());
      const olds = byKey.get(key);
      if (again || !olds.has(formatNum(old))) olds.set(formatNum(old), formatNum(newVal));
    }
  }
}
function withDcBatch(fn) {
  if (pendingDcs) return fn();
  pendingDcs = newBatch();
  try {
    return fn();
  } finally {
    const batch = pendingDcs;
    pendingDcs = null;
    writeText(batch, true);
  }
}
const withTextBatch = (fn) => withDcBatch(() => {
  pendingText = newBatch();
  try {
    fn();
  } finally {
    const batch = pendingText;
    pendingText = null;
    writeText(batch, false);
  }
});
function writeText({ rewrites }, dc) {
  for (const [m, byKey] of rewrites) {
    for (const [key, olds] of byKey) {
      if (typeof m[key] !== 'string') continue;
      // (?!\d), not a consumed boundary, so "27/29" still finds the 29.
      const pattern = new RegExp(`(^|[^\\d])(${[...olds.keys()].map(escapeRegExp).join('|')})(?!\\d)`, 'g');
      m[key] = m[key].replace(pattern, (was, a, n, at, all) => (isDcAt(all.slice(0, at) + a, all.slice(at + was.length)) === dc ? `${a}${olds.get(n)}` : was));
    }
  }
}

// minimum on a plain adjustment (9ll5): "increase by 10 feet or to 40 feet, whichever is higher" floors an increase at
// the minimum; "reduce by 10 feet, to a minimum of 15 feet" floors a reduction there, but never raises a value already
// under it. With value_from, minimum belongs to the computed value (withComputedValue), not the result.
function applyAdjustment(statBlock, rv, eff) {
  const adj = eff.value;
  if (!isNumber(adj)) throw new Error(`adjustment value is not numeric: ${adj}`);
  const minimum = eff.value_from === undefined && isNumber(eff.minimum) ? eff.minimum : undefined;
  const floor = (was, v) => (minimum === undefined ? v : Math.max(v, adj < 0 ? Math.min(was, minimum) : minimum));
  const cap = (v) => (isNumber(eff.maximum) && v > eff.maximum ? eff.maximum : v);
  const current = get(rv);
  if (isNumber(current)) {
    const next = cap(floor(current, current + adj));
    set(rv, next);
    updateSiblingText(statBlock, eff.target, rv, current, next);
  } else if (Array.isArray(current)) {
    current.forEach((v, i) => { if (isNumber(v)) current[i] = cap(floor(v, v + adj)); });
  } else {
    throw new Error(`cannot adjust a non-number at ${eff.target}`);
  }
}

const lowerOf = (v) => (typeof v === 'string' ? v.toLowerCase() : undefined);
// The entry an added item matches, if any: by name, any case; an item with an attack also by attack.weapon, any case, a
// missing weapon "", and only an entry with an attack, since every Strike is named Melee or Ranged (ph0y, as Go).
const weaponOf = (e) => (typeof e.attack.weapon === 'string' ? e.attack.weapon.toLowerCase() : '');
const sameItem = (arr, name, item) => arr.find((e) => lowerOf(typeof e === 'string' ? e : isObject(e) ? e.name : undefined) === name.toLowerCase()
  && (!isObject(item?.attack) || (isObject(e) && isObject(e.attack) && weaponOf(e) === weaponOf(item))));
// A speed's name around its value: 'swim 15 feet', or bare '25 feet' for walk.
function setMovementName(item, value) {
  if (typeof item.movement_type !== 'string' || !isNumber(value)) return;
  const feet = `${Math.trunc(value)} feet`;
  item.name = item.movement_type === 'walk' ? feet : `${item.movement_type} ${feet}`;
}

// add_item: appends a copy of the item (or a string, or eff.name) to the list, made if missing. A movement of a
// type already there raises it if faster, else nothing; a name already there (any case; a Strike by its weapon too,
// sameItem) raises a lower value, else nothing.
function applyAddItem(rv, eff) {
  const arr = Array.isArray(get(rv)) ? get(rv) : [];
  const item = isObject(eff.item) ? eff.item : undefined;
  const addName = (typeof item?.name === 'string' && item.name) || eff.name || '';
  if (typeof item?.movement_type === 'string' && item.movement_type !== '') {
    const same = arr.find((e) => isObject(e) && lowerOf(e.movement_type ?? '') === item.movement_type.toLowerCase());
    if (same) {
      if (isNumber(item.value) && (!isNumber(same.value) || item.value > same.value)) {
        same.value = item.value;
        if (typeof item.name === 'string') same.name = item.name;
        else setMovementName(same, item.value);
      }
      return;
    }
  }
  if (addName !== '' && sameItem(arr, addName, item) !== undefined) {
    if (!isNumber(item?.value)) return;
    if (item.subtype === 'resistance' || item.subtype === 'weakness') return addResistance(rv, arr, item, addName);
    const same = sameItem(arr.filter(isObject), addName, item);
    if (same && mergeMarked(same, item)) return;
    if (same && isNumber(same.value) && item.value > same.value) same.value = item.value;
    return;
  }
  if (item) arr.push(clone(item));
  else if (typeof eff.item === 'string' && eff.item !== '') arr.push(eff.item);
  else if (eff.name) arr.push(arr.length > 0 && typeof arr[0] !== 'string' ? { name: eff.name } : eff.name);
  else throw new Error('add_item requires item or name');
  set(rv, arr);
}

// Merges item into a same-name entry when either has a level_value mark (6vuhg), and says whether it did: the higher
// value and the mark, its minimum raised to the unmarked one's value, so a printed 7 that meets a marked 6 stays 7 and
// is 8 at level 8. Of two marks, the higher value's stays. A bad mark on the creature counts as none.
function mergeMarked(entry, item) {
  const [a, b] = [entry, item].map((x) => (isMarked(x) && !badMark(x) ? x.level_value : undefined));
  if (!isNumber(entry.value) || !isNumber(item.value) || (!a && !b)) return false;
  if (a && b) { if (item.value > entry.value) entry.level_value = clone(b); }
  else entry.level_value = { ...clone(a ?? b), minimum: Math.max((a ?? b).minimum ?? 0, a ? item.value : entry.value) };
  entry.value = Math.max(entry.value, item.value);
  return true;
}

// A resistance or weakness over same-name ones (ovqs). Only the highest applies (Player Core), and each entry keeps
// its own modifiers. X covers Y when they share a name, X >= Y, and either their modifier sets are equal or X has
// none and all of Y's are plain exceptions ('except silver'; not 'double resistance vs. non-magical' or 'see
// Energy Ward'). An item something covers does nothing; else it raises the first entry with its modifiers, or
// joins the end; then every other entry it covers goes. As Go's applyAddItem.
const modsOf = (e) => (Array.isArray(e.modifiers) ? e.modifiers : []).map((m) => lowerOf(m?.name) ?? '').sort();
const plainException = (m) => /^except\b[^;]*$/.test(m);
function covers(x, y, name) {
  if (!isObject(x) || !isObject(y) || lowerOf(x.name) !== name || lowerOf(y.name) !== name || !isNumber(x.value) || !isNumber(y.value) || x.value < y.value) return false;
  const mx = modsOf(x), my = modsOf(y);
  return mx.join('\n') === my.join('\n') || (mx.length === 0 && my.every(plainException));
}
function addResistance(rv, arr, item, addName) {
  const name = addName.toLowerCase();
  const added = { ...item, name: addName }; // compared under its add name (eff.name for a nameless item), as Go
  if (!arr.some((e) => isObject(e) && lowerOf(e.name) === name)) return; // only a string of that name: as before
  const mods = modsOf(item).join('\n');
  let kept = arr.find((e) => isObject(e) && lowerOf(e.name) === name && modsOf(e).join('\n') === mods);
  if (kept && mergeMarked(kept, item)) return set(rv, arr.filter((e) => e === kept || !covers(kept, e, name)));
  if (arr.some((e) => covers(e, added, name))) return;
  if (kept) {
    if (!isNumber(kept.value)) return;
    kept.value = item.value;
  } else {
    kept = clone(item);
    arr = [...arr, kept];
  }
  set(rv, arr.filter((e) => e === kept || !covers(added, e, name)));
}

// add_modifier: appends a copy of the modifier (no template uses it today).
function applyAddModifier(rv, eff) {
  set(rv, [...(Array.isArray(get(rv)) ? get(rv) : []), { ...(isObject(eff.modifier) ? eff.modifier : {}) }]);
}

// remove_item: drops the strings and items named exactly eff.name, or any of eff.names (c6b6: one effect for a
// family's ~170 living traits, the same as one remove_item per name). Never both, and names is a non-empty list of
// strings, so a mistake fails instead of removing nothing.
function removedNames(eff) {
  if (eff.names === undefined) return [eff.name ?? ''];
  if (eff.name !== undefined) throw new Error('remove_item: name and names together');
  if (!Array.isArray(eff.names) || eff.names.length === 0 || !eff.names.every((n) => typeof n === 'string')) {
    throw new Error('remove_item: names must be a non-empty list of strings');
  }
  return eff.names;
}
const named = (e, names) => (typeof e === 'string' ? names.has(e) : isObject(e) && typeof e.name === 'string' && names.has(e.name));
function applyRemoveItem(rv, eff) {
  const names = new Set(removedNames(eff));
  const arr = get(rv);
  if (!Array.isArray(arr)) return;
  set(rv, arr.filter((e) => !named(e, names)));
}

// a2cw: the names a remove_item would find nothing to remove for, in its order (each of names, c6b6). A false
// conditional misses none; a target that resolves to nothing, or to no list, misses all; with several lists (a
// wildcard), a name is missing only if no list has it. Names match exactly, as remove_item's do.
// A removal whose target or names can't be read isn't reported: this only reports, and applying it fails as it
// always has.
function removalMissing(statBlock, eff) {
  try {
    return removalMissingNow(statBlock, eff);
  } catch {
    return [];
  }
}
function removalMissingNow(statBlock, eff) {
  const names = removedNames(eff);
  const wild = typeof eff.target === 'string' && eff.target.includes('[*]');
  if (!wild && !evaluateConditional(statBlock, eff.conditional)) return [];
  const resolved = resolvePath(statBlock, eff.target);
  const lists = wild ? resolved.filter((rv) => evaluateConditional(statBlock, eff.conditional, rv.index)) : resolved;
  if (resolved.length > 0 && lists.length === 0) return [];
  const have = new Set(lists.flatMap((rv) => (Array.isArray(get(rv)) ? get(rv) : [])
    .map((e) => (typeof e === 'string' ? e : isObject(e) && typeof e.name === 'string' ? e.name : undefined))));
  return names.filter((n) => !have.has(n));
}
// The names an option's removals would miss, in effect order, once each.
function missingNames(statBlock, effects) {
  const names = [];
  for (const eff of effects) {
    if (isObject(eff) && eff.operation === 'remove_item') for (const n of removalMissing(statBlock, eff)) if (!names.includes(n)) names.push(n);
  }
  return names;
}

// remove_all_except: keeps only the movements of eff.movement_type (Ghost keeps fly).
function applyRemoveAllExcept(rv, eff) {
  const arr = get(rv);
  if (!Array.isArray(arr)) return;
  if (typeof eff.movement_type !== 'string' || eff.movement_type === '') throw new Error('remove_all_except: movement_type required');
  set(rv, arr.filter((e) => isObject(e) && lowerOf(e.movement_type) === eff.movement_type.toLowerCase()));
}

// add_strike: a natural Strike copied from the melee Strike with the lowest average first damage (item.copy "highest": the
// highest; "agile": the highest agile one, or three-quarters of the highest when none is agile; e9zx7), with the item's
// weapon, traits and damage type and only that first damage; skipped if a Strike's weapon already holds the weapon
// or one of skip_if_weapons as whole words, or there is no melee Strike.
function averageDamage(formula) {
  const g = typeof formula === 'string' ? formula.match(DICE) : null;
  if (g) return (Number(g[1]) * (Number(g[2]) + 1)) / 2 + Number(g[3] ?? 0);
  return /^[+-]?\d+$/.test(formula ?? '') ? Number(formula) : -1;
}
const words = (s) => String(s).toLowerCase().split(/\s+/).filter(Boolean);
function weaponContains(wp, want) {
  const [a, b] = [words(wp), words(want)];
  if (b.length === 0 || a.length < b.length) return false;
  for (let i = 0; i + b.length <= a.length; i++) if (b.every((w, j) => a[i + j] === w)) return true;
  return false;
}
// A formula cut to three-quarters of its average (e9zx7, Impossible Lands p. 333: "three-quarters that damage"; print gives no
// rounding, so pm-masterwork-tools ruled it): the dice stay if their own average fits, else the die steps down, then the
// number of dice, to 1d4 at the least; what is left over is the flat bonus, rounded down. A flat number: at least 1. A cut
// that would average more than the source (1d4 from a 1d4-1) leaves it as it is, so a copy never beats its original.
function threeQuarters(formula) {
  const cut = cutFormula(formula);
  return averageDamage(cut) > averageDamage(formula) ? formula : cut;
}
function cutFormula(formula) {
  const m = formula.match(DICE);
  if (!m) return String(Math.max(1, Math.floor((Number(formula) * 3) / 4)));
  let [count, die] = [Number(m[1]), Number(m[2])];
  // In eighths, so nothing is rounded before the end: 3/4 of N(S+1)/2 + M.
  const target = 3 * (count * (die + 1) + 2 * Number(m[3] ?? 0));
  const fits = () => 4 * count * (die + 1) <= target;
  for (const smaller of [12, 10, 8, 6, 4]) if (!fits() && smaller < die) die = smaller;
  while (!fits() && count > 1) count--;
  const flat = Math.max(0, Math.floor((target - 4 * count * (die + 1)) / 8));
  return `${count}d${die}${flat ? `+${flat}` : ''}`;
}
const signed = (n) => (n < 0 ? String(n) : `+${n}`);
const isAgile = (traits) => (Array.isArray(traits) ? traits : []).some((t) => isObject(t) && lowerOf(t.name) === 'agile');
function applyAddStrike(statBlock, rv, eff) {
  const cfg = isObject(eff.item) ? eff.item : undefined;
  if (!cfg) throw new Error('add_strike requires an item config');
  const weapon = typeof cfg.weapon === 'string' ? cfg.weapon : '';
  if (weapon === '') throw new Error('add_strike: item.weapon is required');
  if (cfg.copy !== undefined && cfg.copy !== 'highest' && cfg.copy !== 'agile') throw new Error(`add_strike: item.copy is not highest or agile: ${cfg.copy}`);
  if (cfg.extra_damage !== undefined && !(Array.isArray(cfg.extra_damage) && cfg.extra_damage.every(isObject))) throw new Error('add_strike: item.extra_damage is not a list of damage entries');
  const actions = get(rv);
  if (!Array.isArray(actions)) return;
  const skip = [weapon, ...(Array.isArray(cfg.skip_if_weapons) ? cfg.skip_if_weapons.filter((w) => typeof w === 'string') : [])];
  const weaponOf = (w) => (isObject(w) && isObject(w.attack) && typeof w.attack.weapon === 'string' ? w.attack.weapon : '');
  if (actions.some((w) => isObject(w) && isObject(w.attack) && skip.some((x) => weaponContains(weaponOf(w), x)))) return;
  const pick = (better, only = () => true) => {
    let source;
    let best = 0;
    for (const w of actions) {
      const atk = isObject(w) ? w.attack : undefined;
      if (!isObject(atk) || atk.attack_type !== 'melee' || !Array.isArray(atk.damage) || atk.damage.length === 0 || !only(atk)) continue;
      const avg = averageDamage(isObject(atk.damage[0]) && typeof atk.damage[0].formula === 'string' ? atk.damage[0].formula : '');
      if (avg < 0) continue;
      if (source === undefined || better(avg, best)) [source, best] = [w, avg];
    }
    return source;
  };
  const higher = (a, b) => a > b;
  const agile = cfg.copy === 'agile' ? pick(higher, (atk) => isAgile(atk.traits)) : undefined;
  const source = agile ?? pick(cfg.copy === undefined ? (a, b) => a < b : higher);
  if (!source) return;
  const wrapper = clone(source);
  const first = source.attack.damage[0];
  const entry = { damage_type: first.damage_type ?? null, formula: first.formula ?? null, subtype: 'attack_damage', type: 'stat_block_section' };
  if (first.persistent === true) entry.persistent = true;
  if (typeof cfg.damage_type === 'string' && cfg.damage_type !== '') entry.damage_type = cfg.damage_type;
  Object.assign(wrapper.attack, {
    weapon,
    traits: (Array.isArray(cfg.traits) ? cfg.traits : []).flatMap((t) => (typeof t === 'string' ? [{ name: t, type: 'stat_block_section' }]
      : isObject(t) ? [{ ...clone(t), type: 'stat_block_section' }] : [])),
    damage: [entry],
  });
  if (cfg.copy === 'agile' && !agile) entry.formula = threeQuarters(entry.formula);
  wrapper.attack.damage.push(...clone(cfg.extra_damage ?? []));
  // A copy's multiple attack penalty is its own traits', not the source's.
  const bonus = wrapper.attack.bonus;
  if (cfg.copy !== undefined && isObject(bonus) && Array.isArray(bonus.bonuses) && bonus.bonuses.length === 3 && isNumber(bonus.bonuses[0])) {
    const [b, step] = [bonus.bonuses[0], isAgile(wrapper.attack.traits) ? 4 : 5];
    bonus.bonuses = [b, b - step, b - 2 * step];
    const shown = `${signed(b - step)}/${signed(b - 2 * step)}`;
    if (isObject(bonus.link)) for (const k of ['name', 'alt']) if (typeof bonus.link[k] === 'string') bonus.link[k] = shown;
  }
  for (const e of reachIncreases.get(statBlock) ?? []) increaseReach(wrapper.attack, e);
  set(rv, [...actions, wrapper]);
}

// replace: sets the value; a number is also changed in its ancestors' text. keep (a spell swap's own effect, never
// data's) names keys the replaced object keeps: each slot its own count (wsn5).
function applyReplace(statBlock, rv, eff) {
  const old = get(rv);
  const value = clone(eff.value); // the template's own object stays its own
  if (Array.isArray(eff.keep) && isObject(old) && isObject(value)) for (const k of eff.keep) if (Object.hasOwn(old, k)) value[k] = old[k];
  set(rv, value);
  if (typeof value === 'string') pendingDcs?.rewrites.get(rv.parent)?.delete(rv.key); // new words: an earlier DC change isn't about them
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

// set_moral_axis: "it becomes evil" (3shq). The alignment's moral word becomes the value (NG→NE, N→NE), the alignment
// traits follow one per word (a word already there keeps its trait, a new one is a copy of the item) where they were,
// and creature_types swaps the old word for the new. Only "Neutral" or "<Lawful|Neutral|Chaotic> <Good|Neutral|Evil>"
// changes: "Any", no alignment (remastered creatures) or anything else stays as it is.
const MORALS = ['Good', 'Neutral', 'Evil'];
const ETHICS = ['Lawful', 'Neutral', 'Chaotic'];
function applySetMoralAxis(statBlock, rv, eff) {
  if (!MORALS.includes(eff.value)) throw new Error(`set_moral_axis value is not Good, Neutral or Evil: ${eff.value}`);
  if (!isObject(eff.item) || eff.item.name !== eff.value) throw new Error(`set_moral_axis item is not the ${eff.value} trait`);
  const cur = get(rv);
  if (typeof cur !== 'string') return;
  const words = cur.split(' ');
  const [ethic, moral] = cur === 'Neutral' ? ['Neutral', 'Neutral'] : words;
  if (words.length !== 2 && cur !== 'Neutral') return;
  if (!ETHICS.includes(ethic) || !MORALS.includes(moral) || moral === eff.value) return;
  const next = ethic === 'Neutral' && eff.value === 'Neutral' ? ['Neutral'] : [ethic, eff.value];
  set(rv, next.join(' '));
  const ct = statBlock.creature_type;
  if (!isObject(ct)) return;
  if (Array.isArray(ct.traits)) {
    const isAlignment = (t) => isObject(t) && Array.isArray(t.classes) && t.classes.includes('alignment');
    const old = ct.traits.filter(isAlignment);
    // Only the value's word is new: an ethic word with no trait of its own (an edited creature) gets none.
    const traits = next.flatMap((w) => {
      const at = old.findIndex((t) => t.name === w);
      if (at >= 0) return old.splice(at, 1);
      return w === eff.value ? [clone(eff.item)] : [];
    });
    const first = ct.traits.findIndex(isAlignment);
    const kept = ct.traits.filter((t) => !isAlignment(t));
    kept.splice(Math.max(first, 0), 0, ...traits);
    ct.traits = kept;
  }
  if (Array.isArray(ct.creature_types)) ct.creature_types = ct.creature_types.map((n) => (n === moral ? eff.value : n));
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

// increase_reach: every melee Strike's reach grows by value feet (e9zx7). No number on the Reach trait is the weapon
// trait's 10 feet (Core Rulebook p. 283); no Reach trait is 5 feet, so the item, the Reach trait, is added. Text after the
// number stays. One on every Strike is kept for the creature, so a Strike added after it gets it too: the order of the
// picks doesn't matter.
const reachIncreases = new WeakMap();
function increaseReach(attack, eff) {
  if (attack.attack_type !== 'melee') return;
  const reaches = (Array.isArray(attack.traits) ? attack.traits : []).filter((t) => isObject(t) && t.name === 'Reach');
  if (!reaches.length) attack.traits = [...(Array.isArray(attack.traits) ? attack.traits : []), { ...clone(eff.item), value: `${5 + eff.value} feet` }];
  for (const t of reaches) {
    const m = /^\s*(\d+)(?:\s*feet)?(.*)$/s.exec(t.value ?? '10');
    if (m) t.value = `${Number(m[1]) + eff.value} feet${m[2]}`;
    else warn(`increase_reach: a Reach of ${JSON.stringify(t.value)} has no number of feet`);
  }
}
function applyIncreaseReach(statBlock, rv, eff) {
  if (!Number.isInteger(eff.value) || eff.value <= 0 || eff.value_from) throw new Error(`increase_reach value is not a whole number of feet: ${eff.value_from ?? eff.value}`);
  if (!isObject(eff.item)) throw new Error('increase_reach requires item to be the Reach trait object');
  if (/\[\*\]\.attack$/.test(eff.target)) {
    if (!reachIncreases.has(statBlock)) reachIncreases.set(statBlock, new Set());
    reachIncreases.get(statBlock).add(eff);
  }
  if (isObject(get(rv))) increaseReach(get(rv), eff);
}

// set_tradition_skill: the skill of each of the creature's spell traditions (Arcana, Nature, Occultism, Religion)
// takes the value, added if missing; a creature with no tradition is left alone, and the list made for it goes.
const TRADITION_SKILLS = { arcane: 'Arcana', primal: 'Nature', occult: 'Occultism', divine: 'Religion' };
function applySetTraditionSkill(statBlock, rv, eff) {
  const names = resolvePath(statBlock, '$.offense.offensive_actions[*].spells.spell_tradition')
    .map((t) => TRADITION_SKILLS[lowerOf(get(t)) ?? '']).filter(Boolean);
  const skills = Array.isArray(get(rv)) ? get(rv) : [];
  if (names.length === 0) {
    if (isObject(rv.parent) && skills.length === 0) delete rv.parent[rv.key];
    return;
  }
  for (const name of names) {
    const same = skills.find((x) => isObject(x) && abilityNameOf(x).toLowerCase() === name.toLowerCase());
    if (same) same.value = eff.value;
    else skills.push({ name, value: eff.value, subtype: 'skill', type: 'stat_block_section' });
  }
  set(rv, skills);
}

const OPERATIONS = {
  set_tradition_skill: applySetTraditionSkill,
  select: () => {},
  adjustment: applyAdjustment,
  add_item: (statBlock, rv, eff) => applyAddItem(rv, eff),
  add_modifier: (statBlock, rv, eff) => applyAddModifier(rv, eff),
  remove_item: (statBlock, rv, eff) => applyRemoveItem(rv, eff),
  remove_all_except: (statBlock, rv, eff) => applyRemoveAllExcept(rv, eff),
  add_strike: applyAddStrike,
  replace: applyReplace,
  raise_to: applyRaiseTo,
  size_increment: applySizeIncrement,
  set_moral_axis: applySetMoralAxis,
  replace_highest_with: (statBlock, rv, eff) => applyReplaceHighestWith(rv, eff),
  replace_one_die: (statBlock, rv, eff) => applyReplaceOneDie(rv, eff),
  set_reach: (statBlock, rv, eff) => applySetReach(rv, eff),
  increase_reach: applyIncreaseReach,
  no_op: () => {},
  // A key with no value (absent or null) gets one; one that has a value keeps it (mot5).
  fill: (statBlock, rv, eff) => {
    if (eff.value === undefined || eff.value === null) throw new Error('fill needs a value or value_from');
    if (get(rv) === undefined || get(rv) === null) set(rv, clone(eff.value));
  },
};

// ---- value_from: "<path>", "<path> / N", "<path> | max|min|<table>_for_level", "<path> | op / N", "<path> | op ± N", "<path> | op * N" ----

class ValueFromMissing extends Error {}
class ValueFromShape extends Error {}
// Go's tables for the *_for_level operators are pf2e/tables.js's (level -1 to 24); a spell attack is the DC - 8.
// dc_for_level is the DCs by Level (rules.js), clamped to -1..25. GM Core's table (p. 53) starts at 0; level -1 takes 13,
// as the printed creatures do: all 109 level -1 Recall Knowledge DCs without a rarity adjustment are 13 (the others are
// 15, 18 and 23: +2, +5, +10) (mot5; pm-521-studios, 2026-12-27).
// The level is read when the effect runs, so a template's level change comes first.
const byLevel = (row, low = -1, high = 24) => (statBlock) => {
  const level = resolveScalar(statBlock, '$.creature_type.level');
  if (level === undefined) throw new ValueFromMissing('no creature level');
  if (!isNumber(level)) throw new ValueFromShape('creature level is not numeric');
  return row(Math.max(low, Math.min(high, Math.trunc(level))));
};
const forLevel = (table, column, offset = 0) => byLevel((l) => TABLES[table].rows[l + 1][TABLES[table].columns.indexOf(column)] + offset);
const LEVEL_OPS = {
  high_for_level: forLevel('skill', 'high'),
  extreme_for_level: forLevel('skill', 'extreme'),
  high_spell_dc_for_level: forLevel('spell_dc', 'high'),
  extreme_spell_dc_for_level: forLevel('spell_dc', 'extreme'),
  moderate_spell_dc_for_level: forLevel('spell_dc', 'moderate'),
  high_spell_attack_for_level: forLevel('spell_dc', 'high', -8),
  extreme_spell_attack_for_level: forLevel('spell_dc', 'extreme', -8),
  dc_for_level: byLevel((l) => LEVEL_DCS[l + 1], -1, 25),
};
// "op + N" / "op - N" -> [op, ±N]; anything else -> [op, 0]. N is a non-negative number, and not with "/ N" (Go's splitPlus).
function splitPlus(op) {
  const space = op.indexOf(' ');
  const rest = space < 0 ? '' : op.slice(space + 1).trim();
  if (space < 0 || !/[+-]/.test(rest)) return [op, 0];
  const n = parseRHS(rest.slice(1).trim());
  if (!isNumber(n) || n < 0 || rest.includes('/') || (rest[0] !== '+' && rest[0] !== '-')) throw new Error(`invalid offset in value_from: ${op}`);
  return [op.slice(0, space), rest[0] === '-' ? -n : n];
}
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
    const [op, plus] = splitPlus(expr.slice(pipe + 3).trim());
    // An exact fraction, "increase their HP by 1/10" (e9zx7): rounded down to a whole number, at least 1. The billionth is for
    // products such as 100 * 0.29, which come out just under the whole number.
    const times = op.indexOf(' * ');
    if (times >= 0) {
      const factor = parseRHS(op.slice(times + 3).trim());
      if (!isNumber(factor) || factor <= 0) throw new Error(`invalid factor in value_from: ${op}`);
      return floor(Math.max(1, Math.floor(aggregate(statBlock, path, op.slice(0, times).trim()) * factor + 1e-9)));
    }
    const slash = op.indexOf(' / ');
    if (slash >= 0) {
      const divisor = divisorOf(op.slice(slash + 3)); // as Go: a bad divisor fails before the path is looked at
      return floor(toFive(aggregate(statBlock, path, op.slice(0, slash).trim()), divisor));
    }
    return floor(aggregate(statBlock, path, op) + plus);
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
  // A level_value item's number comes from its mark (6vuhg); with no level on the creature it is the minimum, if any.
  if (eff.operation === 'add_item' && isMarked(eff.item)) {
    const level = statBlock.creature_type?.level;
    const value = isNumber(level) ? levelValueAt(eff.item.level_value, level) : eff.item.level_value.minimum;
    return value === undefined ? undefined : { ...eff, item: { ...eff.item, value } };
  }
  if (!eff.value_from) return eff;
  let computed;
  try {
    computed = evaluateValueFrom(statBlock, eff.value_from, eff.minimum);
  } catch (e) {
    if (e instanceof ValueFromMissing && isNumber(eff.minimum)) computed = eff.minimum;
    else if (e instanceof ValueFromMissing || e instanceof ValueFromShape) return undefined;
    else throw new Error(`value_from ${eff.value_from}: ${e.message}`);
  }
  if (!isObject(eff.item)) return { ...eff, value: computed };
  const item = { ...eff.item, value: computed };
  setMovementName(item, computed);
  return { ...eff, item };
}
function applyOperation(statBlock, rv, eff) {
  const op = OPERATIONS[eff.operation];
  if (!op) throw new Error(`template operation ${eff.operation} is not supported yet`);
  // A flat check's DC is fixed, not one of the creature's (1exr); its text stays with it.
  if (rv.key === 'dc' && rv.parent?.save_type === 'Flat Check') return;
  // A damage entry a rune added names it (rune): striking replaces the number of the weapon's own dice, not of these (1n3n5).
  if (eff.operation === 'replace' && typeof rv.parent?.rune === 'string') return;
  op(statBlock, rv, eff);
}
const ACCUMULATING = new Set(['add_item', 'remove_item', 'add_modifier', 'fill']);

// Where fill may write: the target's last key, there or not, on every object its parent path matches. Nothing on the
// way is made (Go's resolveFill).
function resolveFill(statBlock, target) {
  const segments = segmentsOf(target);
  const last = segments.at(-1);
  if (last === undefined || last === '$' || last.startsWith('[')) throw new Error(`fill needs a target that ends in a key, got "${target}"`);
  if (segments.length === 1) return [{ parent: statBlock, key: last, index: -1 }];
  return resolveSegments(statBlock, segments.slice(0, -1), -1).filter((p) => isObject(get(p))).map((p) => ({ parent: get(p), key: last, index: p.index }));
}
const resolveFor = (operation) => (operation === 'fill' ? resolveFill : resolvePath);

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
  // add_item on a filtered target makes the missing list on every matching element, as [*] does, not only when no
  // element has one yet (761r: King Merlokrep's first spell block missed its note).
  // A [*] target goes through applyWildcardEffects instead.
  const filtered = eff.operation === 'add_item' && typeof eff.target === 'string' && makesLists(eff.target, isFilter);
  let resolved = filtered ? resolveOrCreate(statBlock, eff.target) : resolveFor(eff.operation)(statBlock, eff.target);
  if (resolved.length === 0 && (eff.operation === 'add_item' || eff.operation === 'set_tradition_skill')) resolved = resolveOrCreate(statBlock, eff.target);
  if (resolved.length === 0 && !CREATES.has(eff.operation)) warn(`${eff.operation}: ${eff.target} resolves to nothing on this creature`);
  withTextBatch(() => { for (const rv of resolved) applyOperation(statBlock, rv, eff); });
}

// A wildcard target: each element takes every effect whose conditional holds there (adding), or the first.
function applyWildcardEffects(statBlock, effects) {
  const { target, operation } = effects[0];
  let resolved = resolveFor(operation)(statBlock, target);
  if (operation === 'add_item') {
    const conditional = effects.some((e) => e.conditional && e.conditional !== 'default');
    resolved = conditional ? resolveOrCreateConditional(statBlock, target, effects) : resolveOrCreate(statBlock, target);
  }
  if (resolved.length === 0 && !CREATES.has(operation)) warn(`${operation}: ${target} resolves to nothing on this creature`);
  const accumulating = ACCUMULATING.has(operation);
  withTextBatch(() => {
    for (const rv of resolved) {
      for (const eff of effects) {
        if (!evaluateConditional(statBlock, eff.conditional, rv.index)) continue;
        const computed = withComputedValue(statBlock, eff);
        if (computed !== undefined) applyOperation(statBlock, rv, computed);
        if (!accumulating) break;
      }
    }
  });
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

// Fails a change on a bad level_value mark in what it adds, before any of it applies. Only an add_item's own item has
// its number worked out; any other marked item needs one.
function checkMarks(effects, pool, sections) {
  for (const eff of effects) {
    if (!isObject(eff)) continue;
    let added = eff.operation === 'add_item' ? [eff.item] : [];
    if (eff.operation === 'add_items') {
      try { added = collectPoolItems({ ...eff, target: String(eff.target ?? '') }, pool, sections).flatMap(([, items]) => items); } catch { /* applying it says why */ }
    }
    for (const [item] of markedItems(added).filter(([x]) => isMarked(x))) {
      const own = eff.operation === 'add_item' && item === eff.item;
      const bad = badMark(item) ?? (own && (Object.hasOwn(item, 'value') || eff.value_from) ? `level_value on "${item.name ?? ''}": not with a value or value_from`
        : !own && !isNumber(item.value) ? `level_value on "${item.name ?? ''}": it has no value` : undefined);
      if (bad) throw new Error(bad);
    }
  }
}

// Go's containsWildcard counts [*] only; a filter target goes through applySingleEffect.
function applyChange(statBlock, change, pool, sections) {
  const level = statBlock.creature_type?.level;
  // A malformed remove_item fails before anything applies, even where its target resolves to nothing (c6b6).
  for (const eff of change.effects ?? []) if (isObject(eff) && eff.operation === 'remove_item') removedNames(eff);
  checkMarks(change.effects ?? [], pool, sections);
  withDcBatch(() => applyGroups(statBlock, change, pool, sections));
  moveKnowledgeDcs(statBlock, level, statBlock.creature_type?.level);
}
function applyGroups(statBlock, change, pool, sections) {
  for (const effects of groupEffects(change.effects ?? [])) {
    if (effects[0].operation === 'add_items') {
      for (const eff of effects) {
        try {
          applyAddItems(statBlock, eff, pool, sections);
        } catch (e) {
          throw new Error(`add_items (${eff.item !== undefined ? `ability ${abilityNameOf(eff.item)}` : eff.source ?? ''}, target "${eff.target}"): ${e.message}`);
        }
      }
      continue;
    }
    if (effects[0].operation === 'select') continue;
    const was = statBlock.creature_type?.level;
    applyEffectGroup(statBlock, effects);
    // At once, so an item this change adds later, already at the new level, isn't moved again (6vuhg).
    moveLevelValues(statBlock, was, statBlock.creature_type?.level, warn);
  }
}

// ---- add_items: a template's abilities, from its pool or its sections ----

// The pool: every change's abilities, then the template's.
const abilityPool = (rules) => [...(rules.changes ?? []).flatMap((c) => c.abilities ?? []), ...(rules.abilities ?? [])];
const CATEGORY_TARGETS = {
  special_sense: '$.senses.special_senses',
  hp_automatic: '$.defense.hitpoints[*].automatic_abilities',
  automatic: '$.defense.automatic_abilities',
  reactive: '$.defense.reactive_abilities',
  interaction: '$.interaction_abilities',
  offensive: '$.offense.offensive_actions',
};
// An ability-only template becomes one change adding each ability where its category puts it.
function targetForAbility(a) {
  const category = isObject(a) && typeof a.ability_category === 'string' ? a.ability_category : '';
  if (Object.hasOwn(CATEGORY_TARGETS, category)) return CATEGORY_TARGETS[category];
  return CATEGORY_TARGETS.automatic;
}
const synthesizeAbilitiesChange = (abilities) => ({
  change_category: 'abilities', text: '- Add the following abilities.', abilities,
  effects: abilities.map((a) => ({ operation: 'add_items', item: a, target: targetForAbility(a) })),
});

const SOURCE_NAME = /\[\?\(@\.name=='((?:[^'\\]|\\.)*)'\)\]/;
const unescapeFilter = (v) => v.replace(/\\(.)/gs, '$1');
const isSenseTarget = (target) => target.endsWith('special_senses');
// Every ability pfsrd2-data grants carries its category (in13), so a sense is one by category, never by name (u07x).
const isSenseAbility = (a) => isObject(a) && a.ability_category === 'special_sense';
function toSpecialSense(a) {
  if (!isObject(a)) return a;
  const ss = { ...clone(a), subtype: 'special_sense', type: 'stat_block_section' };
  delete ss.ability_type;
  return ss;
}
// An offensive ability goes in the wrapper real creatures use; one that is already a wrapper goes as it is.
function wrapOffensive(a) {
  if (!isObject(a) || ['ability', 'attack', 'spells', 'mythic_ability'].some((k) => Object.hasOwn(a, k))) return clone(a);
  return { name: abilityNameOf(a), ability: clone(a), offensive_action_type: 'ability', subtype: 'offensive_action', type: 'stat_block_section' };
}
const itemForTarget = (a, target) => (isSenseTarget(target) ? toSpecialSense(a) : target.endsWith('offensive_actions') ? wrapOffensive(a) : clone(a));

// The abilities an add_items effect adds, by target: its own item; the pool's by name filter; the abilities of a
// section ($.sections..., the last name filter naming it); or the whole pool, senses going to special_senses.
function collectPoolItems(eff, pool, sections) {
  if (eff.item !== undefined && eff.item !== null) return [[eff.target, [itemForTarget(eff.item, eff.target)]]];
  const source = eff.source ?? '';
  if (source === '') throw new Error('add_items effect has neither item nor source');
  if (source.startsWith('$.sections')) return [[eff.target, sectionAbilities(sections, source, eff.target)]];
  if (source.includes('[?(')) {
    const m = source.match(SOURCE_NAME);
    if (!m) throw new Error(`unparseable filter in add_items source "${source}"`);
    const want = unescapeFilter(m[1]).toLowerCase();
    const items = pool.filter((a) => abilityNameOf(a).toLowerCase() === want).map((a) => itemForTarget(a, eff.target));
    if (items.length === 0) throw new Error(`no template ability matches filter "${unescapeFilter(m[1])}"`);
    return [[eff.target, items]];
  }
  const senses = pool.filter(isSenseAbility).map(toSpecialSense);
  const rest = isSenseTarget(eff.target) ? [] : pool.filter((a) => !isSenseAbility(a)).map((a) => itemForTarget(a, eff.target));
  return [[CATEGORY_TARGETS.special_sense, senses], [eff.target, rest]].filter(([, items]) => items.length > 0);
}
function sectionAbilities(sections, source, target) {
  const filters = [...source.matchAll(new RegExp(SOURCE_NAME, 'g'))];
  if (filters.length === 0) throw new Error(`no name filter in sections source "${source}"`);
  const want = filters.at(-1)[1].toLowerCase(); // as Go: not unescaped
  const found = [];
  const walk = (nodes) => {
    for (const sec of Array.isArray(nodes) ? nodes : []) {
      if (!isObject(sec)) continue;
      if (String(sec.name ?? '<nil>').toLowerCase() === want && Array.isArray(sec.abilities)) found.push(...sec.abilities);
      walk(sec.sections);
    }
  };
  walk(sections);
  if (found.length === 0) throw new Error(`sections source "${source}" matched no abilities`);
  return found.map((a) => itemForTarget(a, target));
}
// Appends each item whose name isn't there yet to every list at target, made if missing; each list gets its own copy.
function applyAddItems(statBlock, effect, pool, sections) {
  const eff = { ...effect, target: typeof effect.target === 'string' ? effect.target : '' };
  for (const [target, items] of collectPoolItems(eff, pool, sections)) {
    // On a [*] or filter target every matching block gets the list it lacks, not only when none has one (oi7i, as 761r
    // for add_item: Orochi's body had no list, its head had one, so the body got nothing). A filter as the last segment
    // names elements, not a list to make. collectPoolItems never gives an empty list of items, so no list made here stays empty.
    const many = makesLists(target, (seg) => seg === '[*]' || isFilter(seg));
    let resolved = many ? resolveOrCreate(statBlock, target) : resolvePath(statBlock, target);
    if (resolved.length === 0) resolved = resolveOrCreate(statBlock, target);
    if (resolved.length === 0) throw new Error(`add_items target "${target}" does not resolve and cannot be created`);
    resolved.forEach((rv, i) => {
      const arr = Array.isArray(get(rv)) ? get(rv) : [];
      for (const item of i > 0 ? items.map(clone) : items) {
        const name = abilityNameOf(item);
        if (name === '' || sameItem(arr, name, item) === undefined) arr.push(item);
      }
      set(rv, arr);
    });
  }
}

// ---- the undead strip (Go's undead_strip.go) ----

// When a template makes a living creature undead, its abilities that need a living body go: a disease, an olfactory aura,
// Deep Breath and Hold Breath, and on a skeleton Swallow Whole. Abilities the template granted are kept by name
// only in that a base ability of the same name goes too, as in Go.
const traitNameOf = (t) => (typeof t === 'string' ? t : isObject(t) && typeof t.name === 'string' ? t.name : '');
const hasTrait = (traits, name) => (Array.isArray(traits) ? traits : []).some((t) => traitNameOf(t).toLowerCase() === name);
const creatureTraits = (sb) => (isObject(sb.creature_type) && Array.isArray(sb.creature_type.traits) ? sb.creature_type.traits : []);
const abilityCore = (a) => (isObject(a) ? (isObject(a.ability) ? a.ability : a) : undefined);
const abilityNameOf = (a) => (isObject(a) && typeof a.name === 'string' ? a.name : '');
const BREATH = new Set(['deep breath', 'hold breath']);
function livingBiology(a, skeleton) {
  const m = abilityCore(a);
  if (!m) return false;
  const name = abilityNameOf(m).trim().toLowerCase();
  return hasTrait(m.traits, 'disease') || (hasTrait(m.traits, 'aura') && hasTrait(m.traits, 'olfactory'))
    || BREATH.has(name) || (skeleton && name === 'swallow whole');
}
// Calls fn on every ability list, writing back its result.
function eachAbilityList(sb, fn) {
  const rewrite = (parent, key) => { if (isObject(parent) && Array.isArray(parent[key])) parent[key] = fn(parent[key]); };
  rewrite(sb.senses, 'special_senses');
  rewrite(sb.defense, 'automatic_abilities');
  rewrite(sb.defense, 'reactive_abilities');
  rewrite(sb, 'interaction_abilities');
  rewrite(sb.offense, 'offensive_actions');
  for (const hp of (isObject(sb.defense) && Array.isArray(sb.defense.hitpoints) ? sb.defense.hitpoints : [])) rewrite(hp, 'automatic_abilities');
}
const becameUndead = (base, result) => !hasTrait(creatureTraits(base), 'undead') && hasTrait(creatureTraits(result), 'undead');
function stripUndead(base, result) {
  if (!becameUndead(base, result)) return;
  // Its creature types stay (Devon, kgnp, 2026-12-27): the template adds undead, as its text says, and drops none.
  const skeleton = hasTrait(creatureTraits(result), 'skeleton');
  const gone = new Set();
  eachAbilityList(base, (arr) => {
    for (const a of arr) if (livingBiology(a, skeleton)) gone.add(abilityNameOf(abilityCore(a)).toLowerCase());
    return arr;
  });
  if (gone.size > 0) eachAbilityList(result, (arr) => arr.filter((a) => !gone.has(isObject(a) ? abilityNameOf(abilityCore(a)).toLowerCase() : '')));
}

// From schema 1.4, a special sense is an ability with ability_type special_sense.
function normalizeSenseShapes(creature, groups = []) {
  const [major, minor] = String(creature.schema_version ?? '').split('.').map(Number);
  if (!(major > 1 || (major === 1 && minor >= 4))) return;
  const values = groups.flatMap((g) => g.operations.filter((o) => o.path.includes('/special_senses')).map((o) => o.value));
  for (const senses of [creature.stat_block?.senses?.special_senses, ...values]) sensesAsAbilities(senses);
}
function sensesAsAbilities(senses) {
  for (const s of [senses, ...(Array.isArray(senses) ? senses : [])]) {
    if (isObject(s) && s.subtype === 'special_sense') {
      s.subtype = 'ability';
      s.ability_type = 'special_sense';
      delete s.ability_category;
    }
  }
}

// ---- selections: a template's choices, answered ----

// effectsFromOption's error, as a bad selection.
const optionEffects = (opt, target, where) => {
  try {
    return effectsFromOption(opt, target);
  } catch (e) {
    throw badSelection(`${where}: ${e.message}`);
  }
};
// An option is a bundle { effects: [...] }, one effect, or a named object with no operation, added at the target.
function effectsFromOption(opt, target) {
  if (isObject(opt) && Array.isArray(opt.effects) && opt.effects.length > 0) return opt.effects;
  if (!isObject(opt)) throw new Error('option has no operation and no name/target to add');
  if (!opt.operation) {
    if (typeof opt.name === 'string' && opt.name !== '' && target) return [{ operation: 'add_item', target, item: opt }];
    throw new Error('option has no operation and no name/target to add');
  }
  return [opt];
}
const SLOT_KEYS = ['count', 'count_text'];
const escapeFilterName = (name) => name.replaceAll('\\', '\\\\').replaceAll("'", "\\'");
const SKILL_NAME = /^[A-Za-z][A-Za-z' -]{0,60}$/;
// choose_skill: each pool ability whose text says 'the chosen skill' names the skill, in its text and its name.
function poolWithSkill(pool, skill) {
  const renames = new Map();
  const out = pool.map((a) => {
    if (!isObject(a) || typeof a.text !== 'string' || !a.text.toLowerCase().includes('the chosen skill')) return a;
    const cp = { ...clone(a), text: a.text.replace(/the chosen skill/gi, () => skill) };
    if (typeof cp.name === 'string' && cp.name !== '') {
      cp.name = `${a.name} (${skill})`;
      renames.set(a.name, cp.name);
    }
    return cp;
  });
  return [out, renames];
}
// Spell swaps: each { from, replacement_entry_id, replacement_game_id } becomes a replace of that spell, the
// replacement found with resolveSpell (an entry id or a game id → spell document) and checked against the selection's
// trait constraint and the slot. Either id is enough; the entry id is read first, then the game id (quck).
// Two or more swaps replace the original spells all at once (dlgs): each from becomes a placeholder, then each
// placeholder its spell, so A→B with B→C gives B and C, not C and C. A spell swapped twice is a bad selection.
function spellSwapEffects(statBlock, sel, swaps, resolveSpell) {
  if (sel.selection.action !== 'replace') throw badSelection(`selection does not accept spell swaps (action "${sel.selection.action ?? ''}")`);
  const constraint = typeof sel.selection.constraint === 'string' ? sel.selection.constraint : '';
  if (constraint === '') throw badSelection('selection has no trait constraint');
  if (!resolveSpell) throw badSelection('spell swaps are not supported here (no spell resolver)');
  const byName = (name) => `${sel.target}[?(@.name=='${escapeFilterName(name)}')]`;
  const seen = new Set();
  const effects = swaps.map((sw) => {
    if (!sw?.from || !(sw.replacement_entry_id || sw.replacement_game_id)) throw badSelection('spell swap requires from and replacement_entry_id or replacement_game_id');
    if (seen.has(sw.from.toLowerCase())) throw badSelection(`"${sw.from}" is swapped twice`);
    seen.add(sw.from.toLowerCase());
    const id = sw.replacement_entry_id || sw.replacement_game_id;
    const slots = [];
    for (const oa of (isObject(statBlock.offense) && Array.isArray(statBlock.offense.offensive_actions) ? statBlock.offense.offensive_actions : [])) {
      for (const l of (isObject(oa?.spells) && Array.isArray(oa.spells.spell_list) ? oa.spells.spell_list : [])) {
        for (const sp of (isObject(l) && Array.isArray(l.spells) ? l.spells : [])) {
          if (isObject(sp) && typeof sp.name === 'string' && sp.name.toLowerCase() === sw.from.toLowerCase()) {
            slots.push({ rank: isNumber(l.level) ? Math.trunc(l.level) : 0, cantrip: l.cantrips === true, entry: sp });
          }
        }
      }
    }
    if (slots.length === 0) throw badSelection(`creature has no spell "${sw.from}"`);
    if (slots.some((x) => x.rank !== slots[0].rank || x.cantrip !== slots[0].cantrip)) throw badSelection(`"${sw.from}" appears at multiple ranks on this creature; swap is ambiguous`);
    const doc = resolveSpell(id) ?? (sw.replacement_entry_id && sw.replacement_game_id ? resolveSpell(sw.replacement_game_id) : undefined);
    if (!doc) throw badSelection(`replacement spell "${id}" not found`);
    const spell = isObject(doc.spell) ? doc.spell : undefined;
    if (typeof doc.name !== 'string' || doc.name === '' || !spell) throw badSelection(`entry "${id}" is not a spell`);
    const traits = (Array.isArray(spell.traits) ? spell.traits : []).map((t) => (isObject(t) && typeof t.name === 'string' ? t.name.toLowerCase() : ''));
    if (!traits.includes(constraint.toLowerCase())) throw badSelection(`${doc.name} lacks the ${constraint} trait`);
    const cantrip = traits.includes('cantrip');
    const [slot] = slots;
    if (slot.cantrip && !cantrip) throw badSelection(`${doc.name} is not a cantrip (cantrips replace cantrips)`);
    if (!slot.cantrip && cantrip) throw badSelection(`${doc.name} is a cantrip; the replaced spell is rank ${slot.rank}`);
    if (!slot.cantrip && (!isNumber(spell.rank) || Math.trunc(spell.rank) !== slot.rank)) throw badSelection(`${doc.name} is rank ${spell.rank}, the replaced spell is rank ${slot.rank} (same rank required)`);
    const lower = doc.name.toLowerCase();
    const value = { name: lower, subtype: 'spell', type: 'stat_block_section', links: [{ name: lower, alt: lower, aonid: doc.aonid ?? null, 'game-obj': 'Spells', type: 'link' }] };
    // The filter matches a name exactly, so one replace per spelling the creature has (pwzz).
    const names = [...new Set(slots.map((x) => x.entry.name))];
    return names.map((name) => ({ operation: 'replace', target: byName(name), value, keep: SLOT_KEYS }));
  });
  if (effects.length < 2) return effects.flat();
  const held = (i) => `\u0000swap${i}`;
  return [
    ...effects.flatMap((es, i) => es.map((e) => ({ ...e, value: { name: held(i) } }))),
    ...effects.map(([e], i) => ({ ...e, target: byName(held(i)) })),
  ];
}
// Applies each answered selection (by id, c<change>/e<effect>), each effect as its own change; an unanswered one
// offered (4dqj: listed in offered) takes its default option. One not offered applies only if answered.
// An option with choose_deity (w6dve) takes its effects from the deity the choice names; what it leaves open, and the
// answers it doesn't offer, go on the listed selection, and so does replaced_by on a select whose answer it wins over.
function applySelections(working, rules, chosen, pool, sections, resolvers, patches, offered, missing = []) {
  const statBlock = working.stat_block;
  const byId = new Map();
  (rules.changes ?? []).forEach((change, ci) => (change.effects ?? []).forEach((eff, ei) => {
    if (eff.operation === 'select' && isObject(eff.selection)) byId.set(`c${ci}/e${ei}`, { change, target: eff.target, selection: eff.selection });
  }));
  const answered = new Set(chosen.map((c) => c?.id));
  const all = [...chosen];
  const listed = new Set(offered.map((x) => x.id));
  for (const [id, sel] of byId) {
    const at = answered.has(id) || !listed.has(id) ? -1 : (Array.isArray(sel.selection.options) ? sel.selection.options : []).findIndex((o) => isObject(o) && o.default === true);
    if (at >= 0) all.push({ id, option_indices: [at] });
  }
  const replacedBy = new Map();
  for (const choice of all) {
    for (const idx of Array.isArray(choice?.option_indices) ? choice.option_indices : []) {
      const spec = byId.get(choice.id)?.selection.options?.[idx]?.choose_deity;
      for (const id of isObject(spec) ? replacedSelects(spec) : []) {
        if (!byId.has(id)) throw new Error(`choose_deity replaces "${id}", which is not a selection on this template`);
        replacedBy.set(id, choice.id);
      }
    }
  }
  const seen = new Set();
  for (const choice of all) {
    if (seen.has(choice.id)) throw badSelection(`selection "${choice.id}" answered twice`);
    seen.add(choice.id);
    const sel = byId.get(choice.id);
    if (!sel) throw badSelection(`selection "${choice.id}" does not exist on this template`);
    const listing = offered.find((x) => x.id === choice.id);
    if (replacedBy.has(choice.id)) {
      if (listing && picksSomething(choice)) listing.replaced_by = replacedBy.get(choice.id);
      continue;
    }
    const opts = Array.isArray(sel.selection.options) ? sel.selection.options : [];
    const effects = [...(Array.isArray(choice.effects) ? choice.effects : [])];
    // The option each effect came from (a2cw): only an option's removals are reported, not the client's own effects.
    const from = effects.map(() => undefined);
    const fromOption = (idx, list) => (effects.push(...list), from.push(...list.map(() => idx)));
    const indices = Array.isArray(choice.option_indices) ? choice.option_indices : [];
    let choicePool = pool;
    let renames = new Map();
    if (choice.skill) {
      const skill = String(choice.skill).trim();
      if (sel.selection.action !== 'choose_skill') throw badSelection(`selection "${choice.id}" does not take a skill`);
      if (!SKILL_NAME.test(skill)) throw badSelection(`invalid skill name "${skill}"`);
      [choicePool, renames] = poolWithSkill(pool, skill);
      if (indices.length === 0 && effects.length === 0) {
        if (opts.length === 0) throw badSelection(`selection "${choice.id}" has no options to apply`);
        if (opts.length > 1) throw badSelection(`selection "${choice.id}" has ${opts.length} options; send option_indices with the skill`);
        fromOption(0, optionEffects(opts[0], sel.target, `selection "${choice.id}"`));
      }
    }
    if (Array.isArray(choice.spell_swaps) && choice.spell_swaps.length > 0) {
      try {
        const swaps = spellSwapEffects(statBlock, sel, choice.spell_swaps, resolvers.resolveSpell);
        effects.push(...swaps);
        from.push(...swaps.map(() => undefined));
      } catch (e) {
        // resolveSpell's own failure (a store down) is not the caller's: it goes on as it is.
        if (e?.code !== 'bad_selection') throw e;
        throw Object.assign(new Error(`selection "${choice.id}": ${e.message}`), { code: 'bad_selection' });
      }
    }
    if (indices.length > 0) {
      const max = isNumber(sel.selection.max) && sel.selection.max > 0 ? Math.trunc(sel.selection.max) : undefined;
      if (max !== undefined && indices.length > max) throw badSelection(`selection "${choice.id}" allows at most ${max} option(s), got ${indices.length}`);
      const picked = new Set();
      for (const idx of indices) {
        if (picked.has(idx)) throw badSelection(`selection "${choice.id}": option ${idx} chosen twice`);
        picked.add(idx);
        if (!Number.isInteger(idx) || idx < 0 || idx >= opts.length) throw badSelection(`selection "${choice.id}": option index ${idx} out of range (${opts.length} options)`);
        if (!isObject(opts[idx]?.choose_deity)) {
          fromOption(idx, optionEffects(opts[idx], sel.target, `selection "${choice.id}" option ${idx}`));
          continue;
        }
        let pick;
        try {
          pick = deityPick(opts[idx].choose_deity, choice, statBlock.creature_type?.level ?? 0, resolvers.resolveRecord);
        } catch (e) {
          if (e?.code !== 'bad_selection') throw e;
          throw Object.assign(new Error(`selection "${choice.id}": ${e.message}`), { code: 'bad_selection' });
        }
        const { effects: own, questions, dropped, missing: none } = pick;
        fromOption(idx, own);
        if (listing) Object.assign(listing, questions.length ? { questions } : {}, dropped.length ? { dropped_answers: dropped } : {}, none.length ? { missing: none } : {});
      }
    }
    if (effects.length === 0) continue;
    const before = patches?.snapshot(unitsOf(effects, statBlock));
    for (const [i, eff] of effects.entries()) {
      let e = eff;
      if (from[i] !== undefined && isObject(e) && e.operation === 'remove_item') {
        for (const name of removalMissing(statBlock, e)) missing.push({ selection_id: choice.id, option_index: from[i], name, target: e.target ?? '' });
      }
      if (renames.size > 0 && typeof e.source === 'string' && e.source !== '') {
        let source = e.source;
        for (const [from, to] of renames) source = source.replaceAll(`=='${from}'`, () => `=='${escapeFilterName(to)}'`);
        e = { ...e, source };
      }
      try {
        applyChange(statBlock, { change_category: sel.change.change_category, text: sel.change.text, effects: [e] }, choicePool, sections);
      } catch (err) {
        throw new Error(`apply selection "${choice.id}": ${err.message}`);
      }
    }
    if (patches?.add(before, sel.change, choice.id)) patches.applied.push(choice.id);
  }
}

// Checks every add_items, select options' included (one effect or a bundle), before anything applies: a named
// ability sent to a list other than its category's (mutant cryptids' Marrowlance); and pool abilities none names,
// counting the options, which Go's warning misses (brnt). An unfiltered source takes them all; one into
// special_senses, all senses.
function warnUnconsumed(changes, pool) {
  const names = new Set();
  let all = false;
  let senses = false;
  const note = (eff) => {
    if (!isObject(eff) || eff.operation !== 'add_items') return;
    if (eff.item !== undefined && eff.item !== null) names.add(abilityNameOf(eff.item).toLowerCase());
    else if (typeof eff.source === 'string' && eff.source !== '') {
      const m = eff.source.match(SOURCE_NAME);
      if (m) {
        const name = unescapeFilter(m[1]).toLowerCase();
        names.add(name);
        for (const a of pool.filter((x) => isObject(x) && abilityNameOf(x).toLowerCase() === name && Object.hasOwn(CATEGORY_TARGETS, x.ability_category))) {
          const home = CATEGORY_TARGETS[a.ability_category];
          if (home !== eff.target) warn(`add_items: ${abilityNameOf(a)} is ${a.ability_category} but goes to ${eff.target}, not ${home}`);
        }
      }
      else if (eff.source.includes('[?(')) return;
      else if (isSenseTarget(eff.target ?? '')) senses = true;
      else all = true;
    }
  };
  for (const c of changes) {
    for (const eff of c.effects ?? []) {
      note(eff);
      if (eff.operation === 'select' && isObject(eff.selection)) {
        for (const opt of Array.isArray(eff.selection.options) ? eff.selection.options : []) {
          (isObject(opt) && Array.isArray(opt.effects) ? opt.effects : [opt]).forEach(note);
        }
      }
    }
  }
  for (const a of all ? [] : pool) {
    const name = abilityNameOf(a);
    if (name !== '' && !names.has(name.toLowerCase()) && !(senses && isSenseAbility(a))) warn(`template ability ${name} is not added by any add_items`);
  }
}

// The creature with the template applied, as a new document. selections answer the template's choices
// ({ id, option_indices, effects, spell_swaps, skill, record, answers }); resolveSpell finds a swapped-in spell by game
// id, and resolveRecord a deity by its ref and a domain by its link ({ 'game-obj', aonid }). warn
// (message) hears what Go leaves silent: an effect whose target is not on the creature, a pool ability nothing
// adds, a named ability sent somewhere other than its category's list.
export function applyTemplate(creature, template, selections = [], options = {}) {
  return withWarn(options.warn, () => applyTemplateNow(creature, template, selections, options).creature);
}

// applyTemplate's creature with the patch document pfsrd2-data-api's Go engine sends beside it (bd 055m):
// applied_patches, a group of RFC 6902 ops per change, then per answered selection, then the undead strip;
// selections, the template's choices by id; applied_selections, the ids that changed something.
// recorder is for tests.
export function applyTemplateResult(creature, template, selections = [], options = {}, recorder = unitRecorder) {
  return withWarn(options.warn, () => applyTemplateNow(creature, template, selections, options, recorder));
}
function withWarn(onWarn, fn) {
  const saved = warn;
  warn = onWarn ?? (() => {});
  try {
    return fn();
  } finally {
    warn = saved;
  }
}
function applyTemplateNow(creature, template, selections, resolvers, recorder) {
  const patches = recorder?.(creature);
  const working = patches?.working ?? clone(creature);
  const statBlock = working.stat_block;
  if (!isObject(statBlock)) throw new Error('creature has no stat_block');
  const rules = rulesOf(template);
  const saved = baseHasNoDc;
  baseHasNoDc = usesBase(rules.changes) ? !hasSaveDc(statBlock) : undefined;
  try {
    return applyRulesNow(creature, template, selections, resolvers, working, patches, rules);
  } finally {
    baseHasNoDc = saved;
  }
}
function applyRulesNow(creature, template, selections, resolvers, working, patches, rules) {
  const statBlock = working.stat_block;
  const pool = abilityPool(rules);
  const changes = (rules.changes ?? []).length === 0 && pool.length > 0 ? [synthesizeAbilitiesChange(rules.abilities ?? [])] : rules.changes ?? [];
  if ((rules.changes ?? []).length > 0) warnUnconsumed(rules.changes, pool);
  for (const change of changes) {
    const before = patches?.snapshot(unitsOf(change.effects ?? [], statBlock));
    applyChange(statBlock, change, pool, template.sections);
    patches?.add(before, change);
  }
  const offered = selectionList(rules, statBlock, selections ?? []);
  const missing = [];
  applySelections(working, rules, selections ?? [], pool, template.sections, resolvers, patches, offered, missing);
  if (becameUndead(creature.stat_block, statBlock)) {
    const before = patches?.snapshot(STRIP_UNITS);
    stripUndead(creature.stat_block, statBlock);
    patches?.add(before, { change_category: 'undead', text: "- Remove the base creature's abilities that need a living body." });
  }
  // Once, at the end: one change can take Humanoid off and a later one add Undead (b7db9).
  const known = patches?.snapshot(new Set(['creature_type\0knowledge']));
  moveKnowledgeTypes(creature.stat_block, statBlock, creature.edition);
  patches?.add(known, { change_category: 'knowledge', text: '- Change Recall Knowledge to match the creature\'s types.' });
  if (patches && !patches.complete()) {
    warn('patch document: a step changed a part of the stat block it was not expected to; recording it again in full');
    // Quietly: the first pass has already given every other warning.
    return withWarn(undefined, () => applyTemplateNow(creature, template, selections, resolvers, fullRecorder));
  }
  normalizeSenseShapes(working, patches?.groups);
  if (!patches) return { creature: working };
  return {
    creature: working,
    patch_doc: { applied_patches: patches.groups.length ? patches.groups : null, selections: offered, applied_selections: patches.applied, missing_removals: missing.length ? missing : null },
  };
}

// Go diffs a JSON copy of the whole creature before and after each step. In goja that is too slow (bd 055m:
// ~45 ms an apply against ~6 for applyTemplate), so unitRecorder copies and diffs only the parts of the stat
// block a step's targets reach: a unit is a section ("offense") or, in a section that is an object, one of its
// keys ("offense\0offensive_actions"). The ops come out the same, since a diff of the units with the rest left out
// is the whole diff when the rest hasn't changed. Whether it hasn't is checked: every unit's JSON is compared with
// what the recorder last saw of it (or the base creature's), at each snapshot and once at the end; if any
// differ, complete() is false and the apply is recorded again with fullRecorder. No step is given anything but
// the stat block, so the rest of the document is not checked.
const UNIT = '\u0000';
const SECTION_FORM = '\u0000object';
const STRIP_UNITS = new Set(['creature_type\0traits', 'creature_type\0creature_types', 'senses\0special_senses', 'defense\0automatic_abilities',
  'defense\0reactive_abilities', 'defense\0hitpoints', 'interaction_abilities', 'offense\0offensive_actions']);
// The units effects can change: each target's section and key, the display text an adjustment rewrites in the
// section above it, the size trait a size_increment renames, and the Recall Knowledge DCs
// and level_value items a level change moves.
// A target of any other shape (none in pfsrd2-data) reaches the whole stat block.
function unitsOf(effects, statBlock) {
  const units = new Set(['creature_type\0knowledge']);
  for (const eff of effects) {
    if (eff?.operation === 'select') continue;
    const target = eff?.target;
    if (typeof target !== 'string' || !/^\$\.[A-Za-z_]/.test(target) || target.includes('..')) return new Set(['*']);
    const [a, b] = segmentsOf(target);
    if (a === 'creature_type' && (b === undefined || b === 'level')) for (const [, [x, y]] of markedItems(statBlock)) units.add(isObject(statBlock[x]) ? `${x}${UNIT}${y}` : x);
    if (b === undefined || b.startsWith('[') || b === '*') units.add(a);
    else units.add(`${a}${UNIT}${b}`);
    for (const k of DISPLAY_TEXT_KEYS) units.add(`${a}${UNIT}${k}`);
    if (eff.operation === 'size_increment') units.add('creature_type\0traits');
    if (eff.operation === 'set_moral_axis') units.add('creature_type\0traits').add('creature_type\0creature_types');
  }
  return units;
}
const json = (v) => (v === undefined ? undefined : JSON.stringify(v));
const statBlockOf = (doc) => (isObject(doc.stat_block) ? doc.stat_block : {});
// A unit's JSON in a stat block; a section that is an object reads as SECTION_FORM.
function unitJSON(sb, unit) {
  const at = unit.indexOf(UNIT);
  if (at < 0) return isObject(sb[unit]) ? SECTION_FORM : json(sb[unit]);
  const section = sb[unit.slice(0, at)];
  return isObject(section) ? json(section[unit.slice(at + 1)]) : undefined;
}

// The copy of the creature to work on, made a unit at a time, and each unit's JSON as it was.
function cloneByUnits(creature) {
  const base = new Map();
  const copy = (v, unit) => {
    const s = json(v);
    if (unit !== undefined) base.set(unit, s);
    return s === undefined ? undefined : JSON.parse(s);
  };
  const working = {};
  for (const [k, v] of Object.entries(creature)) {
    if (k !== 'stat_block' || !isObject(v)) {
      if (v !== undefined) working[k] = copy(v);
      continue;
    }
    working[k] = {};
    for (const [a, section] of Object.entries(v)) {
      if (!isObject(section)) {
        if (section !== undefined) working[k][a] = copy(section, a);
        continue;
      }
      base.set(a, SECTION_FORM);
      working[k][a] = {};
      for (const [b, x] of Object.entries(section)) if (x !== undefined) working[k][a][b] = copy(x, `${a}${UNIT}${b}`);
    }
  }
  return [working, base];
}

export function unitRecorder(creature) {
  const [working, base] = cloneByUnits(creature);
  const groups = [];
  const seen = new Map(); // unit -> its JSON when a step last saw it
  // The units the last add read. Nothing runs between one step's add and the next snapshot (or complete), so
  // their JSON is still seen's: they are neither read again nor checked.
  let fresh = new Set();
  let drift = false;
  const check = (unit, now) => {
    if ((seen.has(unit) ? seen.get(unit) : base.get(unit)) !== now) drift = true;
  };
  return {
    working,
    groups,
    applied: [],
    // Each section the units are in: its keys' JSON (all of them for a whole section), or its own if it is no object.
    snapshot(units) {
      const sb = statBlockOf(working);
      const sections = new Map(); // section -> null (whole) | Set of keys
      for (const unit of units.has('*') ? Object.keys(sb) : units) {
        const at = unit.indexOf(UNIT);
        const a = at < 0 ? unit : unit.slice(0, at);
        if (at < 0) sections.set(a, null);
        else if (sections.get(a) !== null) (sections.get(a) ?? sections.set(a, new Set()).get(a)).add(unit.slice(at + 1));
      }
      const snap = new Map();
      const read = (unit, v) => (fresh.has(unit) ? seen.get(unit) : json(v));
      for (const [a, keys] of sections) {
        const section = sb[a];
        check(a, isObject(section) ? SECTION_FORM : read(a, section));
        if (!isObject(section)) {
          snap.set(a, { value: read(a, section) });
          continue;
        }
        const before = new Map();
        for (const b of keys ?? Object.keys(section)) {
          before.set(b, read(`${a}${UNIT}${b}`, section[b]));
          check(`${a}${UNIT}${b}`, before.get(b));
        }
        snap.set(a, { keys: before, whole: keys === null });
      }
      return snap;
    },
    add(snap, change, selectionId) {
      const sb = statBlockOf(working);
      fresh = new Set();
      const saw = (unit, s) => {
        seen.set(unit, s);
        fresh.add(unit);
      };
      const [was, now] = [{}, {}];
      const parse = (s) => (s === undefined ? undefined : JSON.parse(s));
      for (const [a, rec] of snap) {
        const section = sb[a];
        if (rec.keys && isObject(section)) {
          [was[a], now[a]] = [{}, {}];
          for (const b of rec.whole ? new Set([...rec.keys.keys(), ...Object.keys(section)]) : rec.keys.keys()) {
            const after = json(section[b]);
            saw(`${a}${UNIT}${b}`, after);
            if (after === rec.keys.get(b)) continue; // the same JSON: no ops
            if (rec.keys.get(b) !== undefined) was[a][b] = parse(rec.keys.get(b));
            if (after !== undefined) now[a][b] = section[b];
          }
          saw(a, SECTION_FORM);
          continue;
        }
        // No object before or after: the section whole. Any object stands in for one that was (a replace or
        // remove of the section carries only the new value).
        if (rec.keys) was[a] = {};
        else if (rec.value !== undefined) was[a] = parse(rec.value);
        const after = json(section);
        if (after !== undefined) now[a] = parse(after);
        saw(a, isObject(section) ? SECTION_FORM : after);
        for (const b of rec.keys?.keys() ?? []) saw(`${a}${UNIT}${b}`, undefined);
        if (isObject(section)) for (const b of Object.keys(section)) saw(`${a}${UNIT}${b}`, json(section[b]));
      }
      return record(groups, goDiff({ stat_block: was }, { stat_block: now }, 0), change, selectionId);
    },
    complete() {
      const units = new Set([...seen.keys(), ...base.keys()]);
      const sb = statBlockOf(working);
      for (const a of Object.keys(sb)) {
        units.add(a);
        if (isObject(sb[a])) for (const b of Object.keys(sb[a])) units.add(`${a}${UNIT}${b}`);
      }
      for (const unit of units) if (!fresh.has(unit)) check(unit, unitJSON(sb, unit));
      return !drift;
    },
  };
}

// Go's way: the whole creature before and after each step. Nothing changes it between one step's add and the
// next one's snapshot, so a step's after copy is the next one's before.
function fullRecorder(creature) {
  const working = clone(creature);
  const groups = [];
  let last;
  return {
    working,
    groups,
    applied: [],
    snapshot: () => last ?? clone(working),
    add(before, change, selectionId) {
      last = clone(working);
      return record(groups, goDiff(before, last), change, selectionId);
    },
    complete: () => true,
  };
}

function record(groups, operations, change, selectionId) {
  if (operations.length === 0) return false;
  const group = { change_category: change.change_category ?? '', description: change.text ?? '' };
  if (selectionId) group.selection_id = selectionId;
  groups.push({ ...group, operations });
  return true;
}

// An answer with only an id, or empty lists, picks nothing: a client may clear a choice that way.
const picksSomething = (c) => ['option_indices', 'effects', 'spell_swaps'].some((k) => Array.isArray(c?.[k]) && c[k].length > 0)
  || Boolean(c?.skill);

// The template's choices, as Go lists them for the client to answer: every select effect with a selection whose
// conditional holds on the creature as the changes left it (4dqj: Air's sub-8th fly Speed is not offered at 9th).
// Its default applies only if offered; an answer to one not offered still applies, so a saved answer never becomes a
// bad selection, and it is listed with unmet: true (qrc8p), so the GM can see it and clear it.
function selectionList(rules, statBlock, chosen) {
  const answered = new Set(chosen.filter(picksSomething).map((c) => c.id));
  return (rules.changes ?? []).flatMap((change, ci) => (change.effects ?? []).flatMap((eff, ei) => {
    if (eff.operation !== 'select' || !isObject(eff.selection)) return [];
    const unmet = !evaluateConditional(statBlock, eff.conditional);
    if (unmet && !answered.has(`c${ci}/e${ei}`)) return [];
    // a2cw: an option whose removals would find nothing carries missing: [names], on a copy, so the picker can warn.
    const options = Array.isArray(eff.selection.options) ? eff.selection.options : [];
    const marked = options.map((opt) => {
      if (!isObject(opt)) return opt;
      let list;
      try {
        list = effectsFromOption(opt, eff.target);
      } catch {
        return opt;
      }
      const names = missingNames(statBlock, list);
      return names.length ? { ...opt, missing: names } : opt;
    });
    const selection = marked.some((o, i) => o !== options[i]) ? { ...eff.selection, options: marked } : eff.selection;
    const sel = { id: `c${ci}/e${ei}`, change_category: change.change_category ?? '', target: eff.target ?? '', selection };
    if (typeof eff.conditional === 'string' && eff.conditional !== '') sel.conditional = eff.conditional;
    if (unmet) sel.unmet = true;
    return [sel];
  }));
}

// RFC 6902 ops the way wI2L/jsondiff v0.7.0's CompareJSON makes them with no options, which is what Go's
// patches are: object keys in byte (code point) order; arrays by index, a shorter one removed at its first gone
// index over and over before the common items are compared, a longer one appended at /-; a type change is a
// replace; and an op whose value is null has no value key (Go's omitempty).
// jsonDepth: how deep a value's JSON is compared before walking it (unitRecorder passes 0: its units differ).
export function goDiff(before, after, jsonDepth = 3) {
  const ops = [];
  // A value is copied: after may be the working creature, which later steps change.
  const push = (op, path, value) => ops.push(value === null || value === undefined ? { op, path } : { op, path, value: copyOf(value) });
  const copyOf = (v) => (typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v);
  const kind = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
  // jsondiff skips an equal value. Near the top, where values are big, JSON.stringify (native in goja) finds them
  // equal faster than walking them; below, walking an equal value makes no ops either.
  const walk = (a, b, path, depth = 0) => {
    if (kind(a) !== kind(b)) return push('replace', path, b);
    if (depth < jsonDepth && typeof a === 'object' && a !== null && JSON.stringify(a) === JSON.stringify(b)) return;
    if (Array.isArray(a)) {
      const common = Math.min(a.length, b.length);
      for (let i = common; i < a.length; i++) push('remove', `${path}/${common}`);
      for (let i = 0; i < common; i++) if (a[i] !== b[i]) walk(a[i], b[i], `${path}/${i}`, depth + 1);
      for (let i = common; i < b.length; i++) push('add', `${path}/-`, b[i]);
    } else if (kind(a) === 'object') {
      // Each key's ops in any order, then the keys that made ops put in jsondiff's order: most objects have none.
      const start = ops.length;
      const made = [];
      const visit = (key) => {
        if (a[key] === b[key] && Object.hasOwn(a, key) === Object.hasOwn(b, key)) return;
        const from = ops.length;
        const p = `${path}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`;
        if (!Object.hasOwn(b, key)) push('remove', p);
        else if (!Object.hasOwn(a, key)) push('add', p, b[key]);
        else walk(a[key], b[key], p, depth + 1);
        if (ops.length > from) made.push([key, from, ops.length]);
      };
      for (const key of Object.keys(a)) visit(key);
      for (const key of Object.keys(b)) if (!Object.hasOwn(a, key)) visit(key);
      if (made.length > 1) {
        const mine = ops.slice(start);
        ops.length = start;
        for (const [, from, to] of made.sort((x, y) => byCodePoint(x[0], y[0]))) ops.push(...mine.slice(from - start, to - start));
      }
    } else if (a !== b) push('replace', path, b);
  };
  walk(before, after, '');
  return ops;
}
function byCodePoint(a, b) {
  for (let i = 0; i < a.length && i < b.length;) {
    const x = a.codePointAt(i);
    const y = b.codePointAt(i);
    if (x !== y) return x - y;
    i += x > 0xffff ? 2 : 1;
  }
  return a.length - b.length;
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
