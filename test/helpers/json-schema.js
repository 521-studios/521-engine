// The part of JSON Schema 2020-12 that schemas/ uses, so CI checks the examples without a dependency. A keyword it
// doesn't know throws rather than passing silently. Returns a list of errors, empty when the value is valid.
// ponytail: local $ref only; take a real validator (ajv) if a schema ever needs remote refs or dynamic anchors.
const KNOWN = new Set(['$schema', '$id', '$defs', 'title', 'description', 'type', 'const', 'enum', 'required', 'properties',
  'additionalProperties', 'items', 'minItems', 'minLength', 'pattern', 'minimum', 'maximum', '$ref', 'oneOf', 'allOf', 'if', 'then']);

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
const isType = (v, t) => typeOf(v) === t || (t === 'number' && typeOf(v) === 'integer');

export function validate(schema, value, root = schema, at = '') {
  for (const k of Object.keys(schema)) if (!KNOWN.has(k)) throw new Error(`json-schema helper: unsupported keyword ${k} at ${at || '/'}`);
  const errs = [];
  const err = (msg) => errs.push(`${at || '/'}: ${msg}`);
  if (schema.$ref) {
    const target = schema.$ref.replace(/^#\//, '').split('/').reduce((o, k) => o?.[k], root);
    if (!target) throw new Error(`json-schema helper: unresolved $ref ${schema.$ref}`);
    errs.push(...validate(target, value, root, at));
  }
  if (schema.type && ![schema.type].flat().some((t) => isType(value, t))) return [...errs, `${at || '/'}: expected ${schema.type}, got ${typeOf(value)}`];
  if ('const' in schema && JSON.stringify(value) !== JSON.stringify(schema.const)) err(`expected ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))) err(`${JSON.stringify(value)} is not one of ${JSON.stringify(schema.enum)}`);
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) err(`shorter than ${schema.minLength}`);
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) err(`${JSON.stringify(value)} doesn't match ${schema.pattern}`);
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) err(`${value} < ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) err(`${value} > ${schema.maximum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) err(`fewer than ${schema.minItems} items`);
    if (schema.items) value.forEach((v, i) => errs.push(...validate(schema.items, v, root, `${at}/${i}`)));
  }
  if (typeOf(value) === 'object') {
    for (const k of schema.required ?? []) if (!(k in value)) err(`missing ${k}`);
    for (const [k, v] of Object.entries(value)) {
      if (schema.properties?.[k]) errs.push(...validate(schema.properties[k], v, root, `${at}/${k}`));
      else if (schema.additionalProperties === false) err(`unknown field ${k}`);
      else if (typeof schema.additionalProperties === 'object') errs.push(...validate(schema.additionalProperties, v, root, `${at}/${k}`));
    }
  }
  if (schema.oneOf) {
    const n = schema.oneOf.filter((s) => validate(s, value, root, at).length === 0).length;
    if (n !== 1) err(`matches ${n} of oneOf, not exactly 1`);
  }
  for (const s of schema.allOf ?? []) errs.push(...validate(s, value, root, at));
  if (schema.if && validate(schema.if, value, root, at).length === 0 && schema.then) errs.push(...validate(schema.then, value, root, at));
  return errs;
}
