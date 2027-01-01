// Whether each feat a person picked has its printed prerequisites (fc82.57, 521-Architect; doc 14 §4). build() stays free of
// it: withPrerequisites(result) returns build()'s result with a rule mark, code prerequisite, for each feat that lacks one,
// so the character document colours what the feat gives, and with prerequisites: [{ app, unread: [words] }], the printed parts
// this can't read ("not checked: ..."). Nothing is ever refused, and a part that isn't sure is never marked.
//
// A part is one of the "; "-separated pieces, all of which must hold. It's read as a list joined by "or", or by "and" and
// commas; one that mixes the two, or an "and" with a piece that isn't read, isn't read. What can be read: a rank ("expert in
// *Stealth*"), an attribute ("Strength +2", legacy "Strength 14"), and a feat, class feature, heritage or subclass by the link print gives its name.
// A familiar's ability says what it needs in its record's needs (records/familiar_ability), and a companion's advancement in its own, read as of now.
// Everything is as it was at the level the feat was taken, with all that was gained at that level. A daily pick is as of now.
import { entryId, orderId } from './records.js';
import { OVERLAYS } from './records/index.js';
import { SKILL_ATTRIBUTES } from './rules.js';

const RANKS = { trained: 1, expert: 2, master: 3, legendary: 4 };
const NUMBERS = {
  perception: 'perception', 'fortitude saves': 'saves.fortitude', 'reflex saves': 'saves.reflex', 'will saves': 'saves.will',
  'light armor': 'armor.light', 'medium armor': 'armor.medium', 'heavy armor': 'armor.heavy', 'unarmored defense': 'armor.unarmored',
  'unarmed attacks': 'weapons.unarmed', 'simple weapons': 'weapons.simple', 'martial weapons': 'weapons.martial', 'advanced weapons': 'weapons.advanced',
};
const ATTRIBUTE = /^(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) (?:\+(\d)|(\d\d))$/;
// The published kinds of record the engine applies under their own ids, and the word print puts after a subclass's name.
const KINDS = new Set(['Archetypes', 'Feats', 'Heritages', 'ArcaneSchools', 'ArcaneThesis', 'Bloodlines', 'Causes', 'ConsciousMinds', 'Doctrines', 'DruidicOrders', 'Eidolons', 'HuntersEdge', 'HybridStudies', 'Innovations',
  'Instincts', 'Methodologies', 'Muses', 'Mysteries', 'Patrons', 'Practices', 'Rackets', 'ResearchFields', 'Styles', 'SubconsciousMinds', 'Ways']);
const NOUN = /^(?: (?:muse|racket|doctrine|order|instinct|innovation|methodology|mystery|cause|practice|subconscious mind|conscious mind|hybrid study|research field))?$/;
// Links that name a class feature: matched by name, since a feature has no id of its own.
const FEATURES = new Set(['Classes', 'Actions', 'MonsterAbilities']);
const SOCIAL = ['deception', 'diplomacy', 'intimidation'];
const VERSATILE_PERFORMANCE = 'versatile performance';
const MULTIFARIOUS_MUSE = 'multifarious muse';

const lower = (s) => String(s ?? '').toLowerCase().replaceAll('’', "'");
const list = (x) => (Array.isArray(x) ? x : []);
const plain = (s) => s.replaceAll('*', '').trim();
const boosted = (n) => (n > 4 ? 4 + Math.floor((n - 4) / 2) : n); // Player Core p. 19, as modules.js's BOOSTED
// What a sentence says of a rank. One about "it" or "them" is read with the sentence before.
const RANKED = /\b(?:trained|expert|master|legendary|proficien\w*|skill increases?)\b/i;
const ranked = (text, level) => String(text ?? '').split(/(?<=[.!?])\s+|\n+/)
  .flatMap((t, i, all) => (RANKED.test(t) ? [{ level, sentence: /\b(?:it|them|both|each)\b/i.test(t) && i ? `${all[i - 1]} ${t}` : t }] : []));
// It gives a rank and doesn't say in what: "a skill of your choice", "the chosen saving throw".
const GIVES = /\b(?:becomes?|gains?|increases?|instead|choice|choose|chosen|determined|awaken)\b/i;
const FAMILIES = {
  skills: [/\bskills?\b(?! (?:feat|check|action))/i], saves: [/\b(?:saves?|saving throws?)\b/i, /\b(?:Fortitude|Reflex|Will)\b/],
  weapons: [/\b(?:weapons?|attacks?)\b/i, /\b(?:simple|martial|advanced|unarmed|spell attacks?)\b/i], armor: [/\b(?:armors?|defenses?)\b/i, /\b(?:light|medium|heavy|unarmored)\b/i],
};
const unnamed = (family, t) => Object.hasOwn(FAMILIES, family) && GIVES.test(t) && FAMILIES[family][0].test(t) && !FAMILIES[family][1]?.test(t);
// Every string of a record's body but its traits' descriptions, its links and its own prerequisite.
const strings = (x) => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.entries(x).flatMap(([k, v]) => (['traits', 'links', 'prerequisite'].includes(k) ? [] : strings(v))) : []);
let named; // the class features we have records of, so one a character lacks is known to be lacking
const features = () => (named ??= new Set(OVERLAYS.filter((o) => o.type === 'class_feature').map((o) => lower(o.name))));

// A prerequisite's parts: { text, any, atoms }, atoms undefined for one that isn't read. An atom is { rank, node, skill? },
// { attribute, min }, { link, name }, { focus: a class whose focus spells count }, { tradition: a bloodline's } or undefined.
export function readPrerequisite(feat) {
  // A class archetype's name ("*Vindicator*") is linked as the feat's own archetype; the feat's text may link another thing of that name, its edge.
  const links = [...list(feat?.archetype).map((x) => x?.link).filter(Boolean), ...list(feat?.links)];
  return String(typeof feat?.prerequisite === 'string' ? feat.prerequisite : '').split(';').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean).map((text) => {
    const names = [];
    // "[Druid] *animal order*", on a feat two classes have: only that class's, and not checked for another.
    const [, only] = /^\[(\w+)\] /.exec(text) ?? [];
    const bare = (only ? text.slice(only.length + 3) : text).replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, (_, n) => `\u0001${names.push(n.trim()) - 1}\u0001`).replace(/\b(in )?either (?=\u0001)/i, '$1');
    const [or, and] = [/\bor\b/i.test(bare), /\band\b/i.test(bare)];
    // "master in either *Arcana* or *Nature*, expert in the other", "..., depending on bloodline": any one of them isn't enough.
    if ((or && and) || /\b(?:as well as|the other|depending)\b/i.test(bare)) return { text };
    let rank; // "trained in *Arcana* or *Nature*": the rank is both's
    const atoms = bare.split(/\s*,\s*(?:(?:or|and)\s+)*|\s+(?:(?:or|and)\s+)+/i).filter(Boolean).map((piece) => {
      const [, word, rest] = /^(?:(trained|expert|master|legendary) in )?(.*)$/i.exec(piece);
      if (word) rank = RANKS[word.toLowerCase()];
      if (!word && lower(rest) === 'warden spells') return { focus: 'ranger' };
      if (!word && lower(rest) === 'qi spells') return { focus: 'monk' }; // Harmonize Self's has no link to the feat
      const [, grants] = /^bloodline that grants (\w+) spells$/i.exec(rest) ?? [];
      if (!word && grants) return { tradition: lower(grants) };
      if (!word && lower(rest) === 'bloodline spell') return { focus: 'sorcerer' };
      const starred = /^\u0001(\d+)\u0001(.*)$/.exec(rest);
      if (!starred) {
        const at = ATTRIBUTE.exec(rest);
        if (at && !word) return { attribute: at[1].slice(0, 3).toLowerCase(), min: at[2] !== undefined ? Number(at[2]) : Math.floor((Number(at[3]) - 10) / 2) };
        return rank && Object.hasOwn(NUMBERS, lower(rest)) ? { rank, node: NUMBERS[lower(rest)] } : undefined;
      }
      const name = names[starred[1]];
      const link = links.find((l) => l?.name === name) ?? links.find((l) => lower(l?.name) === lower(name));
      const id = entryId(name);
      // A skill, or a Lore by its own name; a link of a skill's name may be another kind's (Nature is a domain too).
      if (Object.hasOwn(SKILL_ATTRIBUTES, id) || /_lore$/.test(id)) return rank && starred[2] === '' ? { rank, node: `skills.${id}`, skill: id } : undefined;
      if (word || !NOUN.test(starred[2]) || !(KINDS.has(link?.['game-obj']) || FEATURES.has(link?.['game-obj']))) return undefined;
      return { link, name };
    });
    // "trained in *Intimidation* and at least one of *Arcana*, *Nature*...": a list with a piece that isn't read may not be all of them.
    return { text, ...(only ? { only } : {}), ...(or || atoms.every(Boolean) ? { any: or, atoms } : {}) };
  });
}

export function withPrerequisites(result) {
  const { graph, applications } = result;
  const gone = new Set(list(result.crossed).filter((c) => c.line === undefined).map((c) => c.app));
  const hidden = (a) => typeof a.via?.shown_while === 'string' && !(graph.hasNode(a.via.shown_while) && graph.resolve(a.via.shown_while) > 0);
  const live = applications.filter((a) => !gone.has(a.path) && !a.ended && !hidden(a));
  const parents = new Map(applications.map((a) => [a.path, a]));
  const under = (a, test) => { for (let x = a; x; x = parents.get(x.parent)) if (test(x)) return true; return false; };
  const daily = new Set(live.filter((a) => under(a, (x) => x.via?.daily === true)));
  const nameOf = (a) => lower(a.record.name ?? a.record.json?.name);
  const lines = new Map(list(result.not_encoded).map((x) => [x.app, x.rules]));

  // Something on the character that isn't read may give what looks missing: a record with no rules yet, or a not_encoded
  // line. Then it isn't known to be missing. said: what each says of a rank, a sentence at a time (521-Architect).
  const vague = new Map(); // application -> { text, said: [{ level, sentence }] }
  for (const a of live) {
    const rules = list(lines.get(a.path));
    if (!rules.length) continue;
    const { json } = a.record;
    const texts = [...rules, ...(rules.some((l) => /its rules aren't read yet$/.test(l)) ? strings(json?.[json?.type] ?? json?.stat_block) : [])];
    const said = texts.flatMap((t) => ranked(t, 0));
    // A class with no rules yet has only its features' names: "juggernaut (level 7)".
    for (const l of rules) {
      const [, name, level] = /^(.+) \(level (\d+)\)$/.exec(l) ?? [];
      for (const f of name ? list(json?.class?.features) : []) if (lower(f?.name) === lower(name) && f.level === Number(level)) said.push(...ranked(f.text, f.level));
    }
    vague.set(a, { text: lower(texts.join('\n')), said, unread: rules.some((l) => /its rules aren't read yet$/.test(l)) });
  }
  const maybe = (has, word) => has.some((a) => vague.get(a)?.text.includes(word));
  const maybeRank = (has, at, { node, skill }) => {
    const [family, own] = node.split('.');
    const word = new RegExp(`\\b${(skill ?? own ?? family).replaceAll('_', ' ')}\\b`, 'i');
    return has.some((a) => vague.get(a)?.said.some(({ level, sentence: t }) => level <= at && ((own === 'will' ? /\bWill\b/ : word).test(t) || unnamed(family, t))));
  };

  // A value pick's step -> the application whose choice it answers (Order Explorer's order).
  const pickedOn = new Map(list(result.picks).map((p) => [p.step ?? p.grant, p.slot.slice(0, p.slot.lastIndexOf('/'))]));
  const isClass = (name) => live.some((x) => x.record.type === 'class' && nameOf(x) === lower(name));

  const marks = [];
  const prerequisites = [];
  // A need: { any: [needs] }, { feat: its name }, { ability: id }, { list, id } (or pick: its choice whose answer is the id), or { node, min, max } (a * in it is any one). One that names nothing here is lacking.
  const has = (need, path) => {
    if (need.any) return need.any.some((x) => has(x, path));
    if (need.feat) return live.some((x) => x.record.type === 'feat' && x.record.name === need.feat);
    if (need.ability) return live.some((x) => x.record.id === need.ability);
    if (need.list) {
      const ids = need.pick ? list(result.picks).filter((p) => p.slot === `${path}/${need.pick}`).map((p) => p.value) : [need.id];
      return ids.every((x) => list(result.held?.[need.list]).some((e) => e.id === x));
    }
    const parts = need.node.split('*');
    const names = parts.length === 1 ? [need.node] : graph.names().filter((n) => n.startsWith(parts[0]) && n.endsWith(parts[1]));
    const values = names.filter((n) => graph.hasNode(n)).map((n) => graph.resolve(n));
    const v = values.length ? Math.max(...values) : 0;
    return v >= (need.min ?? -Infinity) && v <= (need.max ?? Infinity);
  };
  // What a specific familiar grants, it has whatever the ability needs.
  for (const a of live) {
    const lacks = a.user || a.how === 'granted' || !['familiar_ability', 'specific_familiar', 'companion_advancement'].includes(a.record.type) ? [] : list(a.record.needs).filter((x) => !has(x, a.path)).map((x) => x.text);
    if (lacks.length) marks.push({ code: 'prerequisite', app: a.path, text: lacks.join('; '), kind: 'rule', ...(a.why !== undefined ? { why: a.why } : {}) });
  }
  // A slot for a feat of certain skills (fc82.98.6, Skillful Lessons: via.skill_attributes; fc82.98.8, Stylish Tricks: via.skill_list, a list of skills), told by the skill picked on the feat or those its prerequisites name. One that names none isn't marked: it says it wasn't checked.
  const lesson = (a, parts) => {
    const { skill_attributes: attributes, skill_list } = a.via ?? {};
    const held = skill_list === undefined ? undefined : list(result.held?.[skill_list]).map((e) => e.id);
    if (!Array.isArray(attributes) && !held) return;
    // The skill picked on the feat itself first (Assurance, Additional Lore).
    const own = list(result.picks).filter((p) => p.slot.startsWith(`${a.path}/`) && graph.hasNode(`rank.skills.${p.value}`)).map((p) => p.value);
    const skills = own.length ? own : parts.flatMap((p) => p.atoms ?? []).map((x) => x?.skill).filter(Boolean);
    if (!skills.length && parts.some((p) => /\bLore\b/.test(p.text))) skills.push('_lore');
    if (!skills.length) prerequisites.push({ app: a.path, unread: [`which skill it's for: ${a.via.text}`] });
    else if (!skills.some((s) => (held ? held.includes(s) : attributes.includes(SKILL_ATTRIBUTES[s] ?? 'int')))) marks.push({ code: 'off_list', app: a.path, slot: a.slot, reason: a.via.text, kind: 'rule', ...(a.why !== undefined ? { why: a.why } : {}) });
  };
  for (const a of live) {
    const feat = a.record.type === 'feat' ? a.record.json?.feat : undefined;
    if (a.how !== 'picked' || a.user) continue;
    if (feat && typeof feat.prerequisite !== 'string') lesson(a, []);
    if (typeof feat?.prerequisite !== 'string') continue;
    const today = daily.has(a);
    const at = today ? result.level : a.level;
    // Not itself or what it gives; and a feat for the day counts only for another day's one, of its own slot's level or higher.
    const by = live.filter((x) => (daily.has(x) ? today && x.level <= a.level : x.level <= at));
    const has = by.filter((x) => !under(x, (y) => y === a));
    const rankAt = (node) => {
      if (!graph.hasNode(`rank.${node}`)) return 0;
      const { steps, modifiers, resolved } = graph.explain(`rank.${node}`);
      if (!steps) return resolved;
      return Math.max(0, ...steps.filter((s) => s.level <= at).map((s) => s.rank), ...(today ? modifiers.filter((m) => m.temporary && (m.level ?? 0) <= at).map((m) => m.value) : []));
    };
    // What isn't a boost (an item's) counts whenever it came, so it's never marked wrongly.
    const attributeAt = (t) => {
      const boosts = graph.explain(`boosts.${t}`);
      const later = boosts.modifiers.filter((m) => m.kept && (m.level ?? 0) > at).reduce((n, m) => n + m.value, 0);
      return graph.resolve(`attributes.${t}`) - boosted(boosts.resolved) + boosted(boosts.resolved - later);
    };
    const id = (link, x) => Number.isInteger(link.aonid) && (x?.aonid === link.aonid || x?.alternate_link?.aonid === link.aonid);
    // A name is a feat's or a class feature's: Immediate Rebuke links *Reactive Strike* as the feat, which a Fighter has as a feature.
    const same = (link, name, { record }) => (KINDS.has(link['game-obj']) && record.json?.['game-obj'] === link['game-obj'] && id(link, record.json))
      || ((link['game-obj'] === 'Feats' || FEATURES.has(link['game-obj'])) && ['class_feature', 'feat'].includes(record.type) && nameOf({ record }) === lower(name));
    // "your muse is now also a muse of that type": the muse the feat Multifarious Muse gives requires,
    // that feat's own included.
    const muses = by.filter((x) => !gone.has(x.parent) && nameOf(parents.get(x.parent) ?? { record: {} }) === MULTIFARIOUS_MUSE).flatMap((x) => readPrerequisite(x.record.json?.feat)).flatMap((p) => p.atoms ?? []).filter((x) => x?.link?.['game-obj'] === 'Muses');
    const performs = list(a.record.traits).includes('skill') && has.some((x) => nameOf(x) === VERSATILE_PERFORMANCE);
    // The Snarecrafter archetype, Player Core 2 p. 216: "If you are a ranger, you can use Survival instead of Crafting for all prerequisites".
    const survival = isClass('ranger') && list(a.record.json.feat.archetype).some((x) => x?.link?.['game-obj'] === 'Archetypes' && x.link.aonid === 265);
    // true, false, or undefined: not known.
    const focused = (test) => {
      const paths = new Set(has.filter((y) => !gone.has(y.parent)).map((y) => y.path));
      return list(result.held?.['spells.focus']).some((e) => test(e) && list(e.sources).some((s) => { const at = s.slice(s.lastIndexOf('@') + 1); return paths.has(pickedOn.get(at) ?? at); }));
    };
    // A prerequisite that is only the name of a class feature or focus spell you have ("flurry of blows", "**Inner Upheaval**"). One you don't have stays unread.
    const named = (text) => { const n = lower(plain(text)); return has.some((y) => y.record.type === 'class_feature' && nameOf(y) === n) || focused((e) => lower(e.name) === n); };
    const holds = (x) => {
      if (!x) return undefined;
      if (x.attribute) return attributeAt(x.attribute) >= x.min;
      if (x.node) {
        const r = Math.max(rankAt(x.node), performs && SOCIAL.includes(x.skill) ? rankAt('skills.performance') : 0, survival && x.skill === 'crafting' ? rankAt('skills.survival') : 0,
          x.skill === 'medicine' && graph.hasNode('alchemy.crafting_for_medicine') && graph.resolve('alchemy.crafting_for_medicine') > 0 ? rankAt('skills.crafting') : 0);
        return r >= x.rank || (maybeRank(has, at, x) ? undefined : false);
      }
      // Warden spells: a focus spell the character has as a Ranger, whatever its traits (vindicator's mark has none). One picked on
      // a feat that's crossed out isn't on the sheet, so it doesn't count.
      // The bloodline's tradition; the class has no other.
      if (x.tradition) return list(result.held?.['spellcasting.sorcerer.tradition']).some((e) => e.id === x.tradition) || (maybe(has, 'bloodline') ? undefined : false);
      if (x.focus) {
        return focused((e) => e.class === x.focus)
          || (maybe(has, { monk: 'qi spell', ranger: 'warden spell', sorcerer: 'bloodline spell' }[x.focus]) ? undefined : false);
      }
      const { link, name } = x;
      const muse = link['game-obj'] === 'Muses';
      // An order you belong to: your own, one it's a variant of, or Order Explorer's. One that isn't read may give more.
      if (link['game-obj'] === 'DruidicOrders') {
        const paths = new Set(has.map((y) => y.path));
        const entry = list(result.held?.['druid.orders']).find((e) => e.id === orderId(name));
        const from = (s) => { const at = s.slice(s.lastIndexOf('@') + 1); return pickedOn.get(at) ?? at; };
        return list(entry?.sources).some((s) => paths.has(from(s))) || (has.some((y) => vague.get(y)?.unread && /\bdruidic orders?\b/.test(vague.get(y).text)) ? undefined : false);
      }
      if (has.some((y) => same(link, name, y)) || (muse && muses.some((m) => id(link, m.link) || lower(m.name) === lower(name)))) return true;
      if (FEATURES.has(link['game-obj']) && !features().has(lower(name))) return undefined;
      // A subclass can come from a feat that says only "choose a muse".
      return maybe(has, lower(name)) || (!['Feats', 'Heritages'].includes(link['game-obj']) && maybe(has, lower(name).split(' ').at(-1))) ? undefined : false;
    };
    const lacks = [];
    const unread = [];
    const parts = readPrerequisite(feat);
    lesson(a, parts);
    const ours = parts.some((p) => p.only && isClass(p.only)); // then another class's parts aren't this character's
    for (const { text, any, atoms, only } of parts) {
      if (only && !isClass(only)) { if (!ours) unread.push(plain(text)); continue; }
      const got = atoms?.map(holds) ?? [undefined];
      const met = any ? got.includes(true) || (got.includes(undefined) ? undefined : false) : !got.includes(false) && (got.includes(undefined) ? undefined : true);
      if (met === false) lacks.push(plain(text));
      else if (met === undefined && !named(text)) unread.push(plain(text));
    }
    if (lacks.length) marks.push({ code: 'prerequisite', app: a.path, text: lacks.join('; '), kind: 'rule', ...(a.why !== undefined ? { why: a.why } : {}) });
    if (unread.length) prerequisites.push({ app: a.path, unread });
  }
  return { ...result, marks: [...result.marks, ...marks], prerequisites };
}
