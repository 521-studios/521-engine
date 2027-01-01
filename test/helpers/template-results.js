// The engine's own result for every template and family on a few creatures (qn7m4), run by node and by goja: key -> hash.
// A result is the creature, its patches and the engine's warnings. An apply that changes nothing, offers no choice and warns
// of nothing isn't listed, so one that starts or stops doing so shows too.
// corpus is NDJSON, { path, doc } a line; index says which creatures, and the answers that need more than an option's number.
// onResult(key, result) sees each listed result, for tools/template-results.mjs.
export function templateResults({ corpus, index, apply, hash, onResult = () => {} }) {
  const lines = corpus.split('\n').filter((l) => l !== '');
  const pathOf = (l) => JSON.parse(`${l.slice(0, l.indexOf(',"doc":'))}}`).path;
  const docs = new Map(lines.map((l) => [pathOf(l), l]));
  const load = (path) => JSON.parse(docs.get(path)).doc;
  const creatures = [...index.creatures, ...index.more_creatures].map((path) => ({ path, doc: load(path) }));
  const records = [...docs.keys()].filter((p) => p.startsWith('records/')).map(load);
  const options = {
    resolveSpell: (id) => records.find((r) => r['entry-id'] === id),
    resolveRecord: (ref) => records.filter((r) => (ref.entry_id ? r['entry-id'] === ref.entry_id : ref.game_id ? r['game-id'] === ref.game_id : r['game-obj'] === ref['game-obj'] && r.aonid === ref.aonid)),
  };
  const go = (creature, template, selections) => {
    const warnings = [];
    return { ...apply(creature, template, selections, { ...options, warn: (m) => warnings.push(m) }), warnings };
  };
  const results = {};
  const idle = [];
  const add = (key, r) => { results[key] = hash(JSON.stringify(r)); onResult(key, r); };
  for (const path of [...docs.keys()].filter((p) => p.startsWith('monster_'))) {
    const template = load(path);
    const plain = creatures.map(() => undefined);
    const nothing = (i) => (plain[i] ??= go(creatures[i].doc, template, []));
    for (let i = 0; i < index.creatures.length; i += 1) {
      const r = nothing(i);
      if (r.warnings.length || r.patch_doc.applied_patches || r.patch_doc.selections?.length || JSON.stringify(r.creature) !== JSON.stringify(creatures[i].doc)) add(`${path} @ ${creatures[i].path}`, r);
    }
    // Each option once, on the first creature where it does something; a default is what nothing chosen gives.
    const rules = template.monster_template ?? template.monster_family;
    (rules?.changes ?? []).forEach((c, ci) => (c.effects ?? []).forEach((e, ei) => (e.operation === 'select' ? e.selection?.options ?? [] : []).forEach((o, oi) => {
      if (o.choose_deity) return; // index.answers has these
      const key = `${path} c${ci}/e${ei} option ${oi}${o.name ? ` (${o.name})` : ''}`;
      for (let i = 0; i < creatures.length; i += 1) {
        const r = go(creatures[i].doc, template, [{ id: `c${ci}/e${ei}`, option_indices: [oi] }]);
        if (o.default === true || JSON.stringify(r.creature) !== JSON.stringify(nothing(i).creature)) return void add(`${key} @ ${creatures[i].path}`, r);
      }
      idle.push(key);
    })));
  }
  for (const a of index.answers) {
    const r = go(load(a.creature), load(a.template), a.selections);
    if (JSON.stringify(r.creature) === JSON.stringify(go(load(a.creature), load(a.template), []).creature)) idle.push(a.name);
    else add(`${a.template}: ${a.name} @ ${a.creature}`, r);
  }
  return { results, idle };
}
