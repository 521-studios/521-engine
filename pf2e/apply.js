// Monster Lab steps on a pfsrd2 creature document (521-architect monster-lab.md §1-2).
// Targets are JSON Pointers in which a list item is written @<lab_id>, never by index.
// applyStep never changes its input and never throws for a step it can't apply.
import { DAG, Registry } from '../src/index.js';
import { PF2E_STACKING } from './rules.js';
import { MODULES } from './modules.js';
import { convertCreature } from './convert.js';

const copy = (v) => JSON.parse(JSON.stringify(v));
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const slugOf = (item) => {
  const s = [item.name, item.damage_type, item.effect, item.type].find((v) => typeof v === 'string' && v !== '') ?? '';
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
};

// Every array of objects is an item list; each item without a lab_id gets <origin>.<slug>.<nth>.
export function tagItems(doc, origin) {
  const out = copy(doc);
  const walk = (v) => {
    if (Array.isArray(v)) {
      const taken = new Set(v.filter(isObject).map((i) => i.lab_id));
      const nth = {};
      for (const item of v) {
        if (!isObject(item) || item.lab_id !== undefined) continue;
        const slug = slugOf(item);
        let id;
        do id = `${origin}.${slug}.${(nth[slug] = (nth[slug] ?? -1) + 1)}`; while (taken.has(id));
        item.lab_id = id;
      }
    }
    if (v !== null && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(out);
  return out;
}

export function untagItems(doc) {
  return JSON.parse(JSON.stringify(doc), (k, v) => (isObject(v) ? (({ lab_id, ...rest }) => rest)(v) : v));
}

const nameOf = (id) => {
  const slug = id.split('.').at(-2) ?? id;
  return slug.charAt(0).toUpperCase() + slug.slice(1).replaceAll('-', ' ');
};

function locate(doc, target) {
  if (typeof target !== 'string' || !target.startsWith('/')) return { status: 'failed', reason: `target must be a JSON Pointer, got ${target}` };
  const keys = target.split('/').slice(1).map((k) => k.replaceAll('~1', '/').replaceAll('~0', '~'));
  let parent = doc;
  const real = [];
  for (const [i, k] of keys.entries()) {
    const last = i === keys.length - 1;
    let key = k;
    if (k === '__proto__') return { status: 'failed', reason: `${target}: __proto__ is not a field` };
    if (Array.isArray(parent)) {
      const items = parent.some(isObject);
      if (k.startsWith('@')) {
        if (parent.length > 0 && !items) return { status: 'failed', reason: `${target}: ${k} names an item, but this list holds plain values` };
        key = parent.findIndex((x) => isObject(x) && x.lab_id === k.slice(1));
        if (key < 0) return { status: 'waiting', reason: `${nameOf(k.slice(1))}: no longer on the creature` };
      } else if (items) {
        return { status: 'failed', reason: `${target}: use the item's lab id (@<id>), not a position` };
      } else if (/^(0|[1-9]\d*)$/.test(k)) {
        key = Number(k);
        if (key >= parent.length) return { status: 'waiting', reason: `${target} is not on the creature` };
      } else {
        return { status: 'failed', reason: `${target}: ${k} is not a position` };
      }
    } else if (!isObject(parent)) {
      return { status: 'failed', reason: `${target}: /${real.join('/')} holds no fields` };
    } else if (!Object.hasOwn(parent, k) && !last) {
      const item = keys.slice(i + 1).find((x) => x.startsWith('@'));
      return { status: 'waiting', reason: item ? `${nameOf(item.slice(1))}: no longer on the creature` : `${target} is not on the creature` };
    }
    real.push(String(key).replaceAll('~', '~0').replaceAll('/', '~1'));
    if (last) return { parent, key, pointer: `/${real.join('/')}`, holder: holderOf(doc, real) };
    parent = parent[key];
  }
  return { status: 'failed', reason: 'target must name a value inside the creature' };
}

// The nearest object holding the target, for a roll note.
function holderOf(doc, real) {
  let holder = doc;
  let v = doc;
  for (const k of real.slice(0, -1)) {
    v = v[k.replaceAll('~1', '/').replaceAll('~0', '~')];
    if (isObject(v)) holder = v;
  }
  return holder;
}

// A number the engine models moves what is built on it; any other number is written as is.
function addToNumber(doc, pointer, value, source) {
  const obj = convertCreature(doc);
  const node = Object.entries(obj.nodes).find(([, n]) => n.pointer === pointer)?.[0];
  if (node === undefined) return undefined;
  const registry = new Registry();
  for (const [id, fn] of Object.entries(MODULES)) registry.addModule(id, fn);
  const dag = new DAG();
  dag.load(PF2E_STACKING);
  dag.load(obj, registry);
  dag.addModifier({ source, target: node, value });
  return dag.applyTo(doc);
}

export function applyStep(doc, step) {
  const fail = (reason) => ({ status: 'failed', reason });
  if (!isObject(step)) return fail('a step must be an object');
  if (step.v !== 1) return fail(`step version ${step.v} is not supported`);
  if (step.kind !== 'bonus' && step.kind !== 'set') return fail(`unknown step kind ${step.kind}`);
  const params = step.params ?? {};
  const out = copy(doc);
  const at = locate(out, params.target);
  if (at.status) return at;
  const { parent, key, pointer, holder } = at;
  const current = parent[key];
  const source = `lab:${step.id}`;

  if (step.kind === 'bonus') {
    const { amount, on, note } = params;
    if (!Number.isFinite(amount)) return fail(`bonus amount must be a number, got ${amount}`);
    if (on !== 'value' && on !== 'roll') return fail(`bonus on must be value or roll, got ${on}`);
    if (current === undefined) return { status: 'waiting', reason: `${params.target} is not on the creature` };
    if (typeof current !== 'number') return fail(`${params.target} is not a number`);
    if (on === 'roll') {
      const name = typeof note === 'string' && note !== '' ? note : `${amount < 0 ? '' : '+'}${amount}`;
      (holder.modifiers ??= []).push({ name, type: 'stat_block_section', subtype: 'modifier' });
      return { doc: out, status: 'applied' };
    }
    const moved = addToNumber(out, pointer, amount, source);
    if (moved) return { doc: moved, status: 'applied' };
    parent[key] = current + amount;
    return { doc: out, status: 'applied' };
  }

  const { value } = params;
  if (value === undefined) return fail('set needs a value');
  if (typeof current === 'number') {
    if (!Number.isFinite(value)) return fail(`${params.target} is a number; set it to a number`);
    // As a delta, so the value lands as typed and what it is built on (an attribute) still moves it later.
    const moved = addToNumber(out, pointer, value - current, source);
    if (moved) return { doc: moved, status: 'applied' };
  }
  if (isObject(current) && current.lab_id !== undefined) {
    if (!isObject(value)) return fail(`${params.target} is an item; set it to an object`);
    parent[key] = { ...copy(value), lab_id: current.lab_id };
  } else {
    parent[key] = copy(value);
  }
  return { doc: out, status: 'applied' };
}
