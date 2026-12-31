// choose_deity (w6dve; 521-architect docs/architecture/monster-lab.md section 1, "A choice can take a deity"): a
// template option that takes any published deity. How to read a deity is here; which parts a page takes and where
// they go is the option's `parts` (docs/design/07-pf2e-integration.md has the shape). It gives ordinary template
// effects, so applySelections applies them like any option's.

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const named = (v) => list(v).filter((x) => typeof x?.name === 'string' && x.name.trim() !== '');
const lower = (link) => link.name.trim().toLowerCase();

// A caller's mistake in the selections (Go's ErrBadSelection): code 'bad_selection', which the rules API sends as a 400.
export const badSelection = (msg) => Object.assign(new Error(`bad selection: ${msg}`), { code: 'bad_selection' });

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th'];
const ALIGNMENT_WORDS = { L: 'Lawful', N: 'Neutral', C: 'Chaotic', G: 'Good', E: 'Evil' };
// LG → ["Lawful", "Good"], N → ["Neutral"]; "No Alignment", "Any" and a missing field → none.
const alignmentWords = (d) => (/^([LNC][GNE]|N)$/.test(d.alignment ?? '') ? [...new Set([...d.alignment].map((c) => ALIGNMENT_WORDS[c]))] : []);

const link = (l, gameObj) => ({ name: lower(l), alt: lower(l), aonid: l.aonid ?? null, 'game-obj': gameObj, type: 'link' });
const spell = (l) => ({ name: lower(l), subtype: 'spell', type: 'stat_block_section', count: 1, links: [link(l, 'Spells')] });

// A spell entry at half the creature's level, rounded up, its DC (and attack) read from where the page says.
function spellEntry(part, level, spells, { cantrips, focusPoints, attack }) {
  const rank = Math.min(Math.max(Math.ceil(level / 2), 1), 10);
  const text = ORDINALS[rank - 1];
  const at = `$.offense.offensive_actions[?(@.name=='${part.name}')].spells`;
  const item = {
    name: part.name, type: 'stat_block_section', subtype: 'offensive_action', offensive_action_type: 'spells',
    spells: {
      name: part.name, type: 'stat_block_section', subtype: 'spells', spell_type: part.spell_type, spell_tradition: 'Divine',
      ...(focusPoints === undefined ? {} : { focus_points: focusPoints }),
      saving_throw: { type: 'stat_block_section', subtype: 'save_dc', text: 'DC' },
      spell_list: [{ type: 'stat_block_section', subtype: 'spell_list', ...(cantrips ? { cantrips: true } : {}), level: rank, level_text: cantrips ? `(${text})` : text, spells: spells.map(spell) }],
    },
  };
  return [
    ...list(part.effects),
    { operation: 'add_item', target: '$.offense.offensive_actions', item },
    { operation: 'fill', target: `${at}.saving_throw.dc`, value_from: part.dc },
    ...(attack ? [{ operation: 'fill', target: `${at}.spell_attack`, value_from: attack }] : []),
  ];
}

// "a dagger", "an urumi", "jaws".
function withArticle(name) {
  if (/[^s]s$/.test(name) && name !== 'kris') return name;
  return `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`;
}

const TRAITS = '$.creature_type.traits';
// Each part a page can take, in the order they apply. ctx: { deity, level, ask, domains }; ask settles a question and gives
// what is known.
const PARTS = {
  alignment(part, { deity }) {
    const words = alignmentWords(deity);
    if (words.length === 0) return [];
    return [
      { operation: 'replace', target: '$.creature_type.alignment', value: words.join(' ') },
      ...[...Object.values(ALIGNMENT_WORDS), 'Any'].filter((w) => !words.includes(w))
        .map((w) => ({ operation: 'remove_item', target: TRAITS, name: w, conditional: `${TRAITS}[?(@.name=='${w}')] != null` })),
      ...words.map((w) => {
        const item = list(part.traits).find((t) => t?.name === w);
        if (!item) throw new Error(`choose_deity: parts.alignment.traits has no ${w} trait`);
        return { operation: 'add_item', target: TRAITS, item, conditional: `${TRAITS}[?(@.name=='${w}')] == null` };
      }),
    ];
  },
  sanctification(part, { benefits, ask }) {
    const holy = benefits.divine_sanctification;
    const options = list(holy?.options).filter((o) => o === 'holy' || o === 'unholy').map((o) => ({ id: o, name: o }));
    const note = typeof holy?.note === 'string' ? ` (${holy.note})` : '';
    const must = holy?.choice === 'must';
    const text = must ? `Choose holy or unholy${note}.` : `The deity allows ${options.map((o) => o.id).join(' or ')}${note}. Leave it empty for no sanctification.`;
    return ask('sanctification', text, 1, options, { optional: !must }).flatMap((o) => effectsFor(part, o.id, 'sanctification'));
  },
  font(part, { benefits, ask }) {
    const options = [...new Set(named(benefits.divine_font).map(lower))].filter((f) => f === 'heal' || f === 'harm').map((f) => ({ id: f, name: f }));
    return ask('font', "Choose the deity's divine font: heal or harm.", 1, options).flatMap((o) => effectsFor(part, o.id, 'font'));
  },
  cantrip(part, { deity, level, ask }) {
    // A deity with any alignment component gives the spell; a neutral one, or one of "No Alignment" or "Any", the
    // other. One with no alignment field (every remastered deity) is unknown, not neutral: the GM says.
    const words = alignmentWords(deity);
    const known = words.length > 0 || deity.alignment === 'No Alignment' || deity.alignment === 'Any';
    const both = part.neutral ? [part.spell, part.neutral] : [part.spell];
    const options = part.neutral && known ? [words.some((w) => w !== 'Neutral') ? part.spell : part.neutral] : both;
    const text = `The deity's alignment isn't known. Choose ${both.map(lower).join(' or ')}: ${lower(part.spell)} if it has any lawful, chaotic, good or evil component.`;
    return ask('cantrip', text, 1, options.map((l) => ({ id: lower(l), name: lower(l) }))).flatMap(({ id }) => {
      const picked = options.find((l) => lower(l) === id);
      return spellEntry(part, level, [picked], { cantrips: true, attack: picked === part.spell ? part.attack : undefined });
    });
  },
  domains(part, { benefits, level, ask, domain }) {
    const options = named(benefits.domains).map(domain);
    const picked = ask('domains', `Choose ${part.count} of the deity's domains.`, part.count, options.map((o) => o.ref));
    if (picked.length === 0) return [];
    const docs = options.filter((o) => picked.includes(o.ref)).map((o) => o.doc); // the deity's order, however answered
    const spells = docs.map((d) => d.domain_spell);
    const advanced = part.advanced && level >= part.advanced.level;
    if (advanced) spells.push(...docs.map((d) => d.advanced_domain_spell));
    return spellEntry(part, level, spells, { focusPoints: advanced ? part.advanced.focus_points : part.focus_points });
  },
  weapon(part, { benefits, ask }) {
    const weapons = named(benefits.favored_weapon);
    const picked = ask('weapon', "Choose which of the deity's favored weapons it wields.", 1, weapons.map((w) => ({ id: lower(w), name: lower(w) })));
    return picked.flatMap(({ id }) => [
      { operation: 'replace', target: `${part.target}.text`, value: part.text.replaceAll('{weapon}', () => withArticle(id)) },
      { operation: 'add_item', target: `${part.target}.links`, item: link(weapons.find((w) => lower(w) === id), 'Weapons') },
    ]);
  },
};
function effectsFor(part, value, name) {
  if (!Array.isArray(part.effects?.[value])) throw new Error(`choose_deity: parts.${name}.effects has no ${value}`);
  return part.effects[value];
}

// The ids of the page's own selects the deity's values win over: an answer to one is not applied.
export const replacedSelects = (spec) => Object.values(spec.parts ?? {}).flatMap((p) => list(p?.replaces));

// The deity a choice names, as template effects, with the questions print leaves open and the answers it doesn't
// offer. choice: { record: ref, answers? }. resolveRecord: a ref, or a link's { 'game-obj', aonid } → the document, or
// a list of the documents that match.
export function deityPick(spec, choice, level, resolveRecord) {
  if (spec.from?.type !== 'deity' || !isObject(spec.parts)) throw new Error('choose_deity needs from.type "deity" and parts');
  const unknown = Object.keys(spec.parts).filter((k) => !Object.hasOwn(PARTS, k));
  if (unknown.length) throw new Error(`choose_deity has no part ${unknown.join(', ')}`);
  if (!choice.record?.entry_id && !choice.record?.game_id) throw badSelection('no deity is named (record needs an entry_id or game_id)');
  if (!resolveRecord) throw badSelection('a deity is not supported here (no record resolver)');
  const id = choice.record.entry_id || choice.record.game_id;
  // One entry printed in two books is one entry.
  const find = (ref, what) => {
    const got = resolveRecord(ref);
    const docs = [...new Map((Array.isArray(got) ? got : [got]).filter(isObject).map((d) => [d['entry-id'] ?? d, d])).values()];
    if (docs.length > 1) throw new Error(`${what} matches ${docs.length} entries`);
    return docs[0];
  };
  const doc = find(choice.record, `deity "${id}"`);
  if (!doc) throw badSelection(`deity "${choice.record.name ?? id}" not found`);
  if (!isObject(doc.deity)) throw badSelection(`entry "${id}" is not a deity`);
  if (list(spec.except).includes(doc['entry-id'])) throw badSelection(`${doc.name} gives nothing to take here`);

  const answers = isObject(choice.answers) ? choice.answers : {};
  const given = (key) => (Array.isArray(answers[key]) ? answers[key] : [answers[key]]).filter((a) => a !== undefined && a !== null && a !== '');
  const questions = [];
  const kept = new Map();
  const has = new Set(); // the parts the deity has something for
  // A ref is the option with its entry id, or its game id where it has none; a word is the option's id.
  const matches = (o, a) => (isObject(a) ? (a.entry_id ? o.entry_id === a.entry_id : Boolean(a.game_id) && o.game_id === a.game_id) : o.id !== undefined && o.id === a);
  const ask = (key, description, count, options, { optional = false } = {}) => {
    const settled = !optional && options.length <= count;
    if (options.length) has.add(key);
    const known = [];
    const good = [];
    for (const a of given(key)) {
      const o = options.find((x) => matches(x, a));
      if (o && known.includes(o)) good.push(a); // the same answer twice counts once
      else if (o && (settled || known.length < count)) { known.push(o); good.push(a); }
    }
    kept.set(key, good);
    if (settled) return options;
    if (options.length) questions.push({ id: key, description, count, ...(optional ? { optional: true } : {}), ...(!optional && known.length < count ? { open: true } : {}), options });
    return known;
  };
  const domain = (l) => {
    const what = `${doc.name}'s domain ${l.name} (Domains ${l.aonid})`;
    const d = find({ 'game-obj': 'Domains', aonid: l.aonid }, what);
    if (!isObject(d?.domain) || !d.domain.domain_spell?.name || !d.domain.advanced_domain_spell?.name) throw new Error(`${what} is not a domain in our data`);
    return { doc: d.domain, ref: { entry_id: d['entry-id'], game_id: d['game-id'], version: version(d.schema_version), name: d.name } };
  };
  const ctx = { deity: doc.deity, benefits: doc.deity.devotee_benefits ?? {}, level, ask, domain };
  const missing = [];
  const effects = Object.entries(PARTS).flatMap(([key, read]) => {
    if (!isObject(spec.parts[key])) return [];
    const own = read(spec.parts[key], ctx);
    if (!own.length && !has.has(key)) missing.push(key); // w6dve.7: the host says what the deity gives none of
    return own;
  });
  const dropped = Object.keys(answers).flatMap((key) => given(key).filter((a) => !(kept.get(key) ?? []).includes(a)).map((answer) => ({ id: key, answer })));
  return { effects, questions, dropped, missing };
}
// The files hold 1.0 as a number, which JSON.parse makes 1.
const version = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
