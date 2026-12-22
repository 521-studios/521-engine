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
    if (!this.#modules.has(id)) throw new Error(`unknown compute: ${id}`);
    return this.#modules.get(id);
  }

  register(obj) {
    const { id, name, type } = obj ?? {};
    if (![id, name, type].every((v) => typeof v === 'string')) throw new Error('game object needs string id, name and type');
    if (this.#objects.has(id)) throw new Error(`duplicate game object: ${id}`);
    for (const effect of obj.effects ?? []) {
      for (const key of ['compute', 'condition']) {
        const ref = effect[key];
        if (ref !== undefined && !this.#modules.has(ref)) throw new Error(`unknown compute: ${ref} in ${id}`);
      }
    }
    this.#objects.set(id, copy(obj));
  }

  has(id) {
    return this.#objects.has(id);
  }

  get(id) {
    if (!this.#objects.has(id)) throw new Error(`unknown game object: ${id}`);
    return copy(this.#objects.get(id));
  }

  find({ type, name, tags = [] } = {}) {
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
