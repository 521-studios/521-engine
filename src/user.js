// checkUserRecord (doc 14 §7, fc82.19 part b): a record a user wrote is declarative data only. The server runs this on
// every write and import, and build() on every user record it applies, so no compute, condition, expansion or stacking
// rule ever arrives from a user, and no record is big enough to stall a build.

// Starting caps (doc 14 §7), to be revisited with real records. Across one build (521-Architect): build, user effects;
// reads, user effects with a from; pairs, user effect-node pairs once wildcards are matched.
// appends: damage components appended by user records in a build, one per damage node each append reaches (fc82.26).
// Each brings three numbers that lines can target, so it bounds the pairs too.
export const USER_CAPS = { build: 1000, reads: 50, pairs: 2500, appends: 100, number: 1000000, effects: 100, choices: 50, grants: 50, nodes: 100, string: 20000, depth: 16, bytes: 256 * 1024 };

const FIELDS = ['id', 'name', 'type', 'text', 'traits', 'level', 'licence', 'license', 'nodes', 'effects', 'choices', 'grants', 'repeatable', 'json', 'not_encoded'];
const EFFECT = ['target', 'where', 'op', 'value', 'from', 'bonus_type', 'against', 'situation', 'level', 'new', 'entry', 'instead', 'id'];
const CHOICE = ['id', 'name', 'text', 'level', 'count', 'pool', 'options', 'from', 'number', 'node', 'distinct', 'new', 'effects', 'optional', 'access', 'at', 'typical', 'daily'];
const GRANT = ['id', 'level', 'ref'];
const NODE = ['base', 'data', 'list'];
// An appended damage component: its dice and type, and what a printed component may carry (pfsrd2 attack_damage).
const APPEND = ['count', 'die', 'flat', 'type', 'persistent', 'splash', 'notes'];

const SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'];
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// The shape of each field build() and the character document read, so a bad one is refused here and never throws there
// (521-Architect: traits: { a: 1 } threw in build()).
const str = (v) => typeof v === 'string';
const int = (v) => Number.isInteger(v);
const strings = (v) => Array.isArray(v) && v.every(str);
const SHAPES = {
  id: str, name: str, type: str, text: str, traits: strings, level: int, licence: (v) => isObject(v) || str(v), license: (v) => isObject(v) || str(v),
  nodes: isObject, effects: Array.isArray, choices: Array.isArray, grants: Array.isArray, repeatable: (v) => typeof v === 'boolean' || (Number.isInteger(v) && v >= 2), json: isObject, not_encoded: strings,
};
const EFFECT_SHAPES = { target: str, op: str, from: str, bonus_type: str, against: str, situation: str, level: int, new: str, where: isObject, entry: isObject, instead: isObject };
const CHOICE_SHAPES = {
  id: str, name: str, text: str, level: int, count: (v) => int(v) || isObject(v), pool: str, options: Array.isArray, from: isObject, number: isObject, node: str,
  distinct: (v) => typeof v === 'boolean', daily: (v) => typeof v === 'boolean', new: str, effects: Array.isArray, optional: (v) => typeof v === 'boolean', access: (v) => typeof v === 'boolean', at: str, typical: Array.isArray,
};
const GRANT_SHAPES = { id: str, level: int, ref: isObject };
const shaped = (o, shapes, at, bad) => { for (const k of Object.keys(o)) if (Object.hasOwn(shapes, k) && o[k] !== undefined && !shapes[k](o[k])) bad(`${at}${k} has the wrong shape`); };

// options.typed: target prefixes where an effect without a bonus_type gets a hint, not a refusal (pf2e: a Speed or a
// resistance, whose untyped adds stack where a typed one wouldn't). Returns { ok, errors, hints }.
export function checkUserRecord(given, { typed = [] } = {}) {
  const errors = [];
  const hints = [];
  if (!isObject(given)) return { ok: false, errors: ['a record must be an object'], hints };
  const bad = (msg) => errors.push(msg);

  // Plain data: no functions, nothing too deep, no string too long. JSON.stringify gives the size; the checks run on
  // a parsed copy, so a getter can't answer one way here and another way later.
  let size;
  let record;
  try {
    const text = JSON.stringify(given);
    size = text.length;
    record = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['a record must be plain JSON'], hints };
  }
  if (size > USER_CAPS.bytes) bad(`the record is ${size} bytes, over ${USER_CAPS.bytes}`);
  const walk = (v, at, depth) => {
    if (depth > USER_CAPS.depth) return bad(`${at}: nested deeper than ${USER_CAPS.depth}`), false;
    if (typeof v === 'string' && v.length > USER_CAPS.string) bad(`${at}: a string over ${USER_CAPS.string} characters`);
    else if (typeof v === 'number' && !Number.isFinite(v)) bad(`${at}: not a finite number`);
    else if (typeof v === 'number' && Math.abs(v) > USER_CAPS.number) bad(`${at}: a number past ${USER_CAPS.number}`);
    else if (v !== null && typeof v === 'object') {
      // A getter could answer this check one way and build() another: only plain values (a record from JSON has none).
      for (const k of Object.keys(v)) if (Object.getOwnPropertyDescriptor(v, k).get) return bad(`${at}/${k}: a getter, not plain data`), false;
      for (const [k, x] of Object.entries(v)) if (!walk(x, `${at}/${k}`, depth + 1)) return false;
    } else if (!['string', 'number', 'boolean'].includes(typeof v) && v !== null) bad(`${at}: not plain data`);
    return true;
  };
  // The walk reads the original, where a NaN or a function is still itself (JSON would quietly turn it into null).
  if (!walk(given, '', 0)) return { ok: false, errors, hints };

  for (const k of Object.keys(record)) if (!FIELDS.includes(k)) bad(`unknown field ${k}`);
  shaped(record, SHAPES, '', bad);
  // A typed record is listed by name (feats, class features, the saved copy's ref): it needs one (521-Architect, #130).
  if (record.name === '') bad('name is empty');
  else if (record.type !== undefined && typeof record.name !== 'string') bad('needs a name: it has a type');
  if (errors.length) return { ok: false, errors, hints };
  const list = (k, cap) => {
    const v = record[k];
    if (v === undefined) return [];
    if (!Array.isArray(v)) return bad(`${k} must be a list`), [];
    if (v.length > cap) bad(`${v.length} ${k}, over ${cap}`);
    return v;
  };
  const keys = (o, allowed, at) => {
    if (!isObject(o)) return bad(`${at} must be an object`), false;
    for (const k of Object.keys(o)) if (!allowed.includes(k)) bad(`${at}: ${k} isn't allowed${['compute', 'args', 'condition'].includes(k) ? ' in a user record' : ''}`);
    return true;
  };
  const effect = (e, at) => {
    if (!keys(e, EFFECT, at)) return;
    shaped(e, EFFECT_SHAPES, `${at}: `, bad);
    if (e.against !== undefined && e.situation !== undefined) bad(`${at}: against or situation, not both`);
    for (const k of ['against', 'situation']) if (str(e[k]) && e[k].trim() === '') bad(`${at}: ${k} is empty`);
    // An append takes only its component and a key (DAG #addAppend, fc82.21): the rest is refused here, so the step
    // waits rather than applying with a fault.
    if (e.op === 'remove') bad(`${at}: remove isn't allowed in a user record`); // not needed yet (fc82.40)
    if (e.op === 'append') for (const k of ['from', 'bonus_type', 'where', 'level']) if (e[k] !== undefined) bad(`${at}: an append takes no ${k}`);
    if (e.id !== undefined && (e.op !== 'append' || !str(e.id) || !/^[a-z][a-z0-9_]*$/.test(e.id))) bad(`${at}: id is a plain name, on an append only`);
    if (e.op === 'append' && isObject(e.value)) for (const k of Object.keys(e.value)) if (!APPEND.includes(k)) bad(`${at}: ${k} isn't allowed in an appended component`);
    if (typeof e.target !== 'string' || e.target === '') bad(`${at}: needs a target`);
    else if (e.bonus_type === undefined && (e.op ?? 'add') === 'add' && e.entry === undefined && typed.some((p) => e.target.startsWith(p))) {
      hints.push(`${at}: ${e.target} with no bonus_type stacks with everything; give it a type unless it should`);
    }
  };
  list('effects', USER_CAPS.effects).forEach((e, i) => effect(e, `effects/${i}`));
  // Two appends that can reach one damage need distinct ids (fc82.25, 521-Architect): targets meet when they have as many
  // segments and each pair is equal or one is '*'; a missing id counts as one id, so one of the two may go without.
  const appends = (Array.isArray(record.effects) ? record.effects : []).map((e, i) => [e, i]).filter(([e]) => isObject(e) && e.op === 'append' && str(e.target));
  const meet = (a, b) => {
    const [x, y] = [a.split('.'), b.split('.')];
    // {app} isn't filled yet here: it may be any application, so it meets anything, as '*' does.
    const any = (p) => p === '*' || p.includes('{app}');
    return x.length === y.length && x.every((p, k) => p === y[k] || any(p) || any(y[k]));
  };
  appends.forEach(([e, i], n) => {
    if (appends.slice(0, n).some(([f]) => (f.id ?? null) === (e.id ?? null) && meet(f.target, e.target))) bad(`effects/${i}: two appends need distinct ids`);
  });
  let choiceEffects = 0;
  list('choices', USER_CAPS.choices).forEach((c, i) => {
    if (!keys(c, CHOICE, `choices/${i}`)) return;
    shaped(c, CHOICE_SHAPES, `choices/${i}: `, bad);
    if (c.effects !== undefined && !Array.isArray(c.effects)) return bad(`choices/${i}: effects must be a list`);
    if (Array.isArray(c.options) && c.options.some((o) => isObject(o) && 'effects' in o)) return bad(`choices/${i}: an option can't carry effects; use the choice's`);
    if (Array.isArray(c.options) && c.options.some((o) => isObject(o) && o.access !== undefined && !(Array.isArray(o.access) && o.access.length && o.access.every(str)))) return bad(`choices/${i}: an option's access must be a list of words`);
    (c.effects ?? []).forEach((e, j) => effect(e, `choices/${i}/effects/${j}`));
    choiceEffects += c.effects?.length ?? 0;
  });
  if (choiceEffects > USER_CAPS.effects) bad(`${choiceEffects} choice effects, over ${USER_CAPS.effects}`);
  list('grants', USER_CAPS.grants).forEach((g, i) => {
    if (!keys(g, GRANT, `grants/${i}`)) return;
    if (!isObject(g.ref)) bad(`grants/${i}: needs a ref`);
    shaped(g, GRANT_SHAPES, `grants/${i}: `, bad);
  });
  if (record.nodes !== undefined) {
    if (!isObject(record.nodes)) bad('nodes must be an object');
    else {
      const names = Object.keys(record.nodes);
      if (names.length > USER_CAPS.nodes) bad(`${names.length} nodes, over ${USER_CAPS.nodes}`);
      for (const n of names) keys(record.nodes[n], NODE, `nodes/${n}`);
    }
  }
  // json is plain data the character document reads: its sources must be { name, page? } entries.
  const sources = record.json?.sources;
  if (sources !== undefined && !(Array.isArray(sources) && sources.every((x) => isObject(x) && typeof x.name === 'string'))) bad('json/sources must be a list of { name, page }');
  // An ancestry's sizes, which the document's size choice reads: printed size names.
  const sizes = record.json?.ancestry?.sizes;
  if (sizes !== undefined && !(Array.isArray(sizes) && sizes.every((x) => typeof x === 'string' && SIZES.includes(x.toLowerCase())))) bad(`json/ancestry/sizes must be a list of ${SIZES.join(', ')}`);
  return { ok: errors.length === 0, errors, hints };
}
