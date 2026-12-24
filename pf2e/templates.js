// Creature templates (Phase 5): applies a pfsrd2-data monster template or family to a creature, reading the
// template's own changes and effects, as pfsrd2-data-api's Go template engine does (service/internal/template,
// the oracle; tools/template-parity.mjs checks the two agree). Each function here follows the Go function of
// the same name, quirks included, so the output matches what the Lab and Encounter Builder read today.
//
// Operations so far: adjustment and add_item (hgv6.2, Elite and Weak). Any other operation throws.
// templateObject() gives the same numeric changes as a game object, so explain() names the template on each.
// Effects are data only: targets are JSONPath-like strings, conditionals a small comparison language, and
// nothing in a template is evaluated as code.

import { DAG, Registry } from '../src/index.js';
import { convertCreature } from './convert.js';
import { MODULES } from './modules.js';
import { PF2E_STACKING } from './rules.js';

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
  for (const op of ['==', '!=', '>=', '<=', '>', '<']) {
    const at = inner.indexOf(op);
    if (at < 0) continue;
    throw new Error(`filter ${filter} is not supported yet`);
  }
  return false;
}
const filterValue = (s) => s.trim().replace(/^['"]|['"]$/g, '');

// ---- conditionals: "default", "$.a.b <= 1", "x != null && y == null" ----

function evaluateConditional(statBlock, cond = '', index = -1) {
  cond = cond.trim();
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

const nameOf = (v) => (typeof v === 'string' ? v : isObject(v) && typeof v.name === 'string' ? v.name : '');
const containsName = (arr, name) => arr.some((v) => nameOf(v).toLowerCase() === name.toLowerCase());

// Appends to a list, but an item already there by name is kept (or, for an item with a value, raised to it);
// a movement already there by type is raised to the new Speed.
function applyAddItem(rv, eff) {
  const arr = Array.isArray(get(rv)) ? get(rv) : [];
  const item = isObject(eff.item) ? eff.item : undefined;
  const addName = (typeof item?.name === 'string' && item.name) || eff.name || '';
  if (item && typeof item.movement_type === 'string' && item.movement_type !== '') {
    throw new Error('add_item of a movement is not supported yet');
  }
  if (addName && containsName(arr, addName)) {
    if (isNumber(item?.value)) {
      const old = arr.find((v) => isObject(v) && typeof v.name === 'string' && v.name.toLowerCase() === addName.toLowerCase());
      if (old && isNumber(old.value) && item.value > old.value) old.value = item.value;
    }
    return;
  }
  if (item) arr.push(clone(item));
  else if (typeof eff.item === 'string' && eff.item !== '') arr.push(eff.item);
  else if (eff.name) arr.push(arr.length > 0 && typeof arr[0] !== 'string' ? { name: eff.name } : eff.name);
  else throw new Error('add_item requires item or name');
  set(rv, arr);
}

const OPERATIONS = { adjustment: applyAdjustment, add_item: (statBlock, rv, eff) => applyAddItem(rv, eff) };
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

function applySingleEffect(statBlock, eff) {
  if (eff.value_from) throw new Error('value_from is not supported yet');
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
      if (eff.value_from) throw new Error('value_from is not supported yet');
      applyOperation(statBlock, rv, eff);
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
// in an ability's text) is only in applyTemplate's document.
export function templateObject(creature, template, selections = []) {
  const after = applyTemplate(creature, template, selections);
  const name = rulesOf(template).name ?? template.name ?? 'Template';
  const obj = { id: `pf2e:template:${template['game-id'] ?? name}`, name, type: 'template', effects: [] };
  const base = convertCreature(creature);
  const targets = Object.entries(base.nodes)
    .filter(([, n]) => n.pointer !== undefined && isNumber(valueAt(creature, n.pointer)) && isNumber(valueAt(after, n.pointer)))
    .map(([node, n]) => [node, valueAt(after, n.pointer)]);
  // Each pass adds what is still missing on every node; a node fixed only through another nets to nothing.
  const share = new Map();
  for (let pass = 0; ; pass++) {
    const dag = new DAG();
    dag.load(PF2E_STACKING);
    dag.load(base, REGISTRY);
    dag.load({ ...obj, effects: [...share].map(([target, value]) => ({ target, value })) }, REGISTRY);
    const missing = targets.map(([node, want]) => [node, want - dag.resolve(node)]).filter(([, gap]) => gap !== 0);
    if (missing.length === 0) break;
    if (pass === 10) throw new Error(`templateObject: ${missing.map(([n]) => n).join(', ')} won't settle`);
    for (const [node, gap] of missing) share.set(node, (share.get(node) ?? 0) + gap);
  }
  obj.effects = [...share].filter(([, value]) => value !== 0).map(([target, value]) => ({ target, value }));
  return obj;
}
