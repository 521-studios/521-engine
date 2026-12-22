// RFC 6902 diff between two JSON documents: [{ op, path, value }].
// Arrays compare by index (same as wI2L/jsondiff's default in pfsrd2-data-api),
// so the patches match what consumers already highlight.

const escape = (key) => String(key).replaceAll('~', '~0').replaceAll('/', '~1');
const kind = (v) => (Array.isArray(v) ? 'array' : v !== null && typeof v === 'object' ? 'object' : 'scalar');

export function diff(before, after) {
  const ops = [];
  const walk = (a, b, path) => {
    const k = kind(a);
    if (k !== kind(b) || (k === 'scalar' && a !== b)) {
      ops.push({ op: 'replace', path, value: b });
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
