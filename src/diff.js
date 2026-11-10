// RFC 6902 diff between two JSON documents: [{ op, path, value }].
// Arrays compare by index (same as wI2L/jsondiff's default in pfsrd2-data-api),
// so the patches match what consumers already highlight.

const escape = (key) => String(key).replaceAll('~', '~0').replaceAll('/', '~1');
const kind = (v) => (Array.isArray(v) ? 'array' : v !== null && typeof v === 'object' ? 'object' : 'scalar');

export function diff(before, after, path = '', ops = []) {
  const k = kind(before);
  if (k !== kind(after) || (k === 'scalar' && before !== after)) {
    ops.push({ op: 'replace', path, value: after });
  } else if (k === 'array') {
    const common = Math.min(before.length, after.length);
    for (let i = 0; i < common; i++) diff(before[i], after[i], `${path}/${i}`, ops);
    for (let i = before.length - 1; i >= common; i--) ops.push({ op: 'remove', path: `${path}/${i}` });
    for (let i = common; i < after.length; i++) ops.push({ op: 'add', path: `${path}/${i}`, value: after[i] });
  } else if (k === 'object') {
    for (const key of Object.keys(before)) {
      const p = `${path}/${escape(key)}`;
      if (!(key in after)) ops.push({ op: 'remove', path: p });
      else diff(before[key], after[key], p, ops);
    }
    for (const key of Object.keys(after)) {
      if (!(key in before)) ops.push({ op: 'add', path: `${path}/${escape(key)}`, value: after[key] });
    }
  }
  return ops;
}
