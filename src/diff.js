// RFC 6902 diff between two JSON documents: [{ op, path, value }], valid applied in order.
// Arrays compare by index (same as wI2L/jsondiff's default in pfsrd2-data-api), so the patches match what
// consumers already highlight. An item list tagged by tagItems (every item in `before` an object with its own
// lab_id) pairs items by lab_id instead, so one Strike put in mid-list is one add, not a change to every later one.

const copyJSON = (v) => JSON.parse(JSON.stringify(v));
const escape = (key) => String(key).replaceAll('~', '~0').replaceAll('/', '~1');
const kind = (v) => (Array.isArray(v) ? 'array' : v !== null && typeof v === 'object' ? 'object' : 'scalar');

// Pair by lab_id: every item of a has a unique lab_id, and the items b keeps are in the same order (a reorder
// would need moves; it goes by index).
function byLabId(a, b) {
  if (a.length === 0 || !a.every((x) => kind(x) === 'object' && x.lab_id !== undefined)) return false;
  const at = new Map(a.map((x, i) => [x.lab_id, i]));
  if (at.size !== a.length) return false;
  const order = b.filter((x) => kind(x) === 'object' && at.has(x.lab_id)).map((x) => at.get(x.lab_id));
  return new Set(order).size === order.length && order.every((v, i) => i === 0 || v > order[i - 1]);
}

export function diff(before, after) {
  const ops = [];
  const walk = (a, b, path) => {
    const k = kind(a);
    if (k !== kind(b) || (k === 'scalar' && a !== b)) {
      ops.push({ op: 'replace', path, value: b });
    } else if (k === 'array' && byLabId(a, b)) {
      const ids = new Set(b.map((x) => x?.lab_id));
      for (let i = a.length - 1; i >= 0; i--) if (!ids.has(a[i].lab_id)) ops.push({ op: 'remove', path: `${path}/${i}` });
      const kept = new Map(a.filter((x) => ids.has(x.lab_id)).map((x) => [x.lab_id, x]));
      // After the removals the kept items are in b's order, so each b item lands at its own index.
      b.forEach((x, i) => (kept.has(x?.lab_id) ? walk(kept.get(x.lab_id), x, `${path}/${i}`) : ops.push({ op: 'add', path: `${path}/${i}`, value: x })));
    } else if (k === 'array') {
      const common = Math.min(a.length, b.length);
      for (let i = 0; i < common; i++) walk(a[i], b[i], `${path}/${i}`);
      for (let i = a.length - 1; i >= common; i--) ops.push({ op: 'remove', path: `${path}/${i}` });
      for (let i = common; i < b.length; i++) ops.push({ op: 'add', path: `${path}/${i}`, value: b[i] });
    } else if (k === 'object') {
      for (const key of Object.keys(a)) {
        const p = `${path}/${escape(key)}`;
        if (!Object.hasOwn(b, key)) ops.push({ op: 'remove', path: p });
        else walk(a[key], b[key], p);
      }
      for (const key of Object.keys(b)) {
        if (!Object.hasOwn(a, key)) ops.push({ op: 'add', path: `${path}/${escape(key)}`, value: b[key] });
      }
    }
  };
  walk(before, after, '');
  return ops;
}

// Applies RFC 6902 add/remove/replace ops (all diff() makes) to doc, and returns it (a new one for path '').
export function applyOps(doc, ops) {
  const unescape = (k) => k.replaceAll('~1', '/').replaceAll('~0', '~');
  for (const { op, path, value } of ops) {
    if (path === '') { doc = copyJSON(value); continue; }
    const keys = path.slice(1).split('/').map(unescape);
    const last = keys.pop();
    const parent = keys.reduce((node, k) => node[Array.isArray(node) ? Number(k) : k], doc);
    if (Array.isArray(parent)) {
      const i = last === '-' ? parent.length : Number(last);
      if (op === 'add') parent.splice(i, 0, copyJSON(value));
      else if (op === 'remove') parent.splice(i, 1);
      else parent[i] = copyJSON(value);
    } else if (op === 'remove') delete parent[last];
    else parent[last] = copyJSON(value);
  }
  return doc;
}
