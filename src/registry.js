// Catalog of game objects by id, plus the vetted compute modules they may name by cmp:<hash> id.
// Never compiles code: modules arrive as functions built at build time (doc 06).

const copy = (o) => JSON.parse(JSON.stringify(o));

export class Registry {
  #objects = new Map();
  #modules = new Map();

  addModule(id, fn) {
    if (typeof id !== 'string' || !/^cmp:[0-9a-f]+$/.test(id)) throw new Error(`module id must be cmp:<hex>, got ${id}`);
    if (typeof fn !== 'function') throw new Error(`module ${id} must be a function`);
    if (this.#modules.has(id)) throw new Error(`duplicate module: ${id}`);
    this.#modules.set(id, fn);
  }

  module(id) {
    if (!this.#modules.has(id)) throw new Error(`unknown module: ${id}`);
    return this.#modules.get(id);
  }

  register(obj) {
    const o = copy(obj ?? {});
    const { id, name, type } = o;
    if (![id, name, type].every((v) => typeof v === 'string' && v !== '')) throw new Error('game object needs non-empty string id, name and type');
    for (const key of ['tags', 'requires']) {
      if (o[key] !== undefined && !(Array.isArray(o[key]) && o[key].every((v) => typeof v === 'string'))) {
        throw new Error(`${id}: ${key} must be an array of strings`);
      }
    }
    const effects = o.effects ?? [];
    if (!Array.isArray(effects) || !effects.every((e) => e !== null && typeof e === 'object' && !Array.isArray(e))) {
      throw new Error(`${id}: effects must be an array of objects`);
    }
    if (this.#objects.has(id)) throw new Error(`duplicate game object: ${id}`);
    for (const effect of effects) {
      for (const key of ['compute', 'condition']) {
        const ref = effect[key];
        if (ref !== undefined && !this.#modules.has(ref)) throw new Error(`unknown module: ${ref} in ${id}`);
      }
    }
    this.#objects.set(id, o);
  }

  has(id) {
    return this.#objects.has(id);
  }

  get(id) {
    if (!this.#objects.has(id)) throw new Error(`unknown game object: ${id}`);
    return copy(this.#objects.get(id));
  }

  find({ type, name, tags = [] } = {}) {
    if (!Array.isArray(tags)) throw new Error('find: tags must be an array');
    return [...this.#objects.values()]
      .filter((o) => (type === undefined || o.type === type) && (name === undefined || o.name === name))
      .filter((o) => tags.every((t) => (o.tags ?? []).includes(t)))
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map(copy);
  }

  // The object and its transitive requires, dependencies first, each once.
  withRequires(id) {
    const out = [];
    const done = new Set();
    const visit = (oid, path, requiredBy) => {
      if (path.includes(oid)) throw new Error(`circular requires: ${[...path, oid].join(' -> ')}`);
      if (done.has(oid)) return;
      if (!this.#objects.has(oid)) {
        throw new Error(requiredBy === undefined ? `unknown game object: ${oid}` : `missing dependency: ${oid} (required by ${requiredBy})`);
      }
      const obj = this.#objects.get(oid);
      for (const dep of obj.requires ?? []) visit(dep, [...path, oid], oid);
      done.add(oid);
      out.push(copy(obj));
    };
    visit(id, [], undefined);
    return out;
  }
}
