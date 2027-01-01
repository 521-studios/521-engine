// The character document (format 0.1, labs.md §7 and §13 step 3; doc 14, step 4 PR 4): build()'s result written as
// a pf2e stat block plus the character section. The wrappers are fixed here; the facts (size, traits, languages,
// sources) come from the published records the applications carry (record.json); the numbers come from the graph.
// Every list is in a fixed order, whatever order the steps were stored in.
import { gearEntry, gearKind, raisedNote, shieldStats, strikeKind, strikeLabel, strikeTraits } from './apply.js';
import { isBomb } from './bombs.js';
import { HUNTED_PREY, STRIKE_DATA, strikeMode } from './strikes.js';
import { appendSegment, damageFormula, switchKey } from '../src/index.js';
import { RARITY, entryId } from './records.js';
import { FOCUS_BLOCKS, RESISTANCES, SKILL_ATTRIBUTES, SPEEDS, TRADITIONS } from './rules.js';
import { familiarSection } from './familiar.js';
import { companionSection } from './companion.js';
import { snaresSection } from './snares.js';
import { alchemySection } from './alchemy.js';
import { CURSEBOUND, condition, conditionInfo, curse } from './conditions.js';
import { activeEffects, activeSource } from './active.js';
import { MODULES } from './modules.js';
import { Registry } from '../src/registry.js';

// The vetted modules a character's condition lines use (fc82.29 part 2): play() loads conditions without the host's
// registry. Made on first use: in goja's bundle the modules may not be defined yet when this file is.
let conditionModules;
const CONDITION_MODULES = () => {
  if (!conditionModules) {
    conditionModules = new Registry();
    for (const [id, fn] of Object.entries(MODULES)) conditionModules.addModule(id, fn);
  }
  return conditionModules;
};

const ATTRIBUTES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const KINDS = ['ancestry', 'class', 'skill', 'general', 'archetype', 'bonus'];
const TOP = ['ancestry', 'heritage', 'background', 'class'];
// Ranks the character section always lists; skills and weapon groups list only trained or better (the schema).
const RANKS = {
  perception: 0, saves: { fortitude: 0, reflex: 0, will: 0 }, class_dc: 0,
  armor: { unarmored: 0, light: 0, medium: 0, heavy: 0 }, weapons: { unarmed: 0, simple: 0, martial: 0, advanced: 0 },
  weapon_groups: {}, skills: {},
};
// An ancestry's or heritage's rarity is about access to it, not a trait of the character (521-architect, PR 4).

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
// A line's or situational entry's switch (fc82.21): its label ignoring case, and whether it's a situation.
const keyOf = (x) => switchKey(x.situation ? { situation: x.against } : { against: x.against });
const vs = (x) => `${x.situation ? '' : 'vs. '}${x.against}`;
const sw = (x) => (x.situation ? { situation: x.against } : { against: x.against });
const PARTS = ['count', 'die', 'flat'];
// A damage component's count, die and flat situational entries by switch, each key worked out once: { count: Map(key
// -> entry), die, flat }.
const bySwitch = (c) => Object.fromEntries(PARTS.map((p) => [p, new Map((c[p].situational ?? []).map((y) => [keyOf(y), y]))]));
// The switches on any of them: [key, a situational entry], each once, in key order.
const switchesOn = (s) => {
  const keys = new Map();
  for (const p of PARTS) for (const [k, x] of s[p]) if (!keys.has(k)) keys.set(k, x);
  return [...keys].sort(([a], [b]) => cmp(a, b));
};
const onDice = (s, k) => s.count.has(k) || s.die.has(k);
// A component's formula from its count, die and flat explain()s, each in switch k's situation if it has one there.
// Each .situational entry already holds that switch's total, so one explain serves every switch (521-Architect on #132:
// a view per switch was cubic in the switches).
const formulaFrom = (c, s, k) => damageFormula(...PARTS.map((p) => s[p].get(k)?.resolved ?? c[p].resolved));
const words = (c) => `${c.persistent ? 'persistent ' : ''}${c.splash ? 'splash ' : ''}${c.type}`;
const section = (subtype, rest = {}) => ({ ...rest, subtype, type: 'stat_block_section' });
const title = (id) => id.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const ordinal = (n) => `${n}${[11, 12, 13].includes(n % 100) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
// Names by name, Common first (languages).
const byName = (first) => (a, b) => (b.name === first) - (a.name === first) || cmp(a.name, b.name);

// The ref the character section shows: a published ref as the step had it, or a user-written record's { name, lab }.
// A record written in a give step has no ref: it's named, with the step that holds it (fc82.19 c).
const refOf = (a) => (a.ref?.lab ? { name: a.record.name ?? a.ref.json?.name, lab: a.ref.lab }
  : a.ref ?? (a.how === 'given' ? { ...(typeof a.record.name === 'string' ? { name: a.record.name } : {}), step: a.path } : undefined));

// Size (Devon, #98): one printed size is the character's. An ancestry that prints several (Automaton, Fleshwarp: Medium
// or Small; Awakened Animal: Tiny to Large) gives no default, so its overlay must offer them as a choice at
// SIZE_AT; until it's answered the block shows them as printed ('Medium or Small'), and build() lists the slot open.
export const SIZE_AT = '/stat_block/creature_type/size';
const SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'];
function sizeOf(app, ancestry, picks) {
  const sizes = Array.isArray(ancestry.sizes) ? ancestry.sizes : [];
  if (sizes.length <= 1) return sizes[0] ?? 'Medium';
  const choice = (app.record.choices ?? []).find((c) => c.at === SIZE_AT);
  if (!choice) throw new Error(`${app.record.id}: ${app.record.json?.name ?? app.record.name ?? 'the ancestry'} prints ${sizes.length} sizes, so its overlay needs a choice at ${SIZE_AT}`);
  const pick = picks.filter((p) => p.slot === `${app.path}/${choice.id}`).sort((a, b) => cmp(a.step, b.step))[0];
  // A pick that no longer fits stays applied (Devon, doc 14 §5): any of the six sizes shows, though build() marks one
  // the ancestry doesn't print off_list; anything else keeps the printed alternatives.
  const picked = pick && (sizes.find((s) => s.toLowerCase() === pick.value) ?? (SIZES.includes(pick.value) ? title(pick.value) : undefined));
  return picked ?? `${sizes.slice(0, -1).join(', ')}${sizes.length > 2 ? ',' : ''} or ${sizes.at(-1)}`;
}

// Returns { json, paths }. json is the document. paths (fc82.19) is its companion, never in the exported file: keyed by
// JSON pointer into json, each value { app?, node? }: the application path (or paths) a part came from, and the node a
// number is read from, for a host to show where it came from (explain(node), and the application's record). skipped, only
// when there are any: list entries the document couldn't write, each { list, id, why } (fc82.10).
export function characterDocument(result, opts) {
  const { json, paths, skipped } = write(result, opts, result.graph, false);
  return { json, paths, ...(skipped.length ? { skipped } : {}) };
}

// The writer, from the build's graph (the document) or from a view with switches on (play()'s drawn, fc82.21). Which
// Strikes, gear and feats there are always comes from the build's own graph: a switch never adds or removes one. drawn
// lists every damage component, keyed ones too, never as notes; components gives each Strike component's place.
// writeCompanion writes a companion's sheet (pf2e/companion.js).
function write(result, { name, license } = {}, graph, drawn, writeCompanion = characterDocument) {
  const { applications, picks } = result;
  const has = new Set(graph.names());
  const value = (n) => (has.has(n) ? graph.resolve(n) : 0);
  const paths = {};
  const place = (pointer, fields) => { paths[pointer] = { ...paths[pointer], ...fields }; };
  const component = new Map(); // a damage formula's pointer -> its component in the damage node, for paths.rule
  const components = []; // each Strike component written: { pointer (its formula's), node, i, c (its explain) }
  // A node's situational lines (against, doc 02), as pfsrd2 prints a creature's: "+2 status vs. emotion", the type left
  // out when untyped. One per label, the difference it makes; a label that changes nothing isn't printed.
  const situations = (n) => {
    if (!has.has(n)) return [];
    const resolved = graph.resolve(n);
    return (graph.situational(n) ?? []).flatMap((x) => {
      const lines = x.modifiers.filter((m) => m.against !== undefined && keyOf(m) === keyOf(x) && m.kept);
      const types = [...new Set(lines.map((m) => m.bonus_type))];
      const change = x.resolved - resolved;
      // The type only when the lines count in full: +2 status vs. emotion over an always-on +1 status adds 1, and
      // "+1 status" would read as a second status bonus that doesn't stack (521-Architect, #127).
      const whole = lines.reduce((sum, m) => sum + m.value, 0) === change;
      return change === 0 ? [] : [{ against: x.against, ...(x.situation ? { situation: true } : {}), value: change, type: whole && types.length === 1 && types[0] !== 'untyped' ? types[0] : undefined, sources: lines.map((m) => m.source).sort() }];
    });
  };
  // A situation ('in forests') is printed as written, with no "vs." (fc82.19).
  const note = (x, to = '') => section('modifier', { name: `${x.value < 0 ? x.value : `+${x.value}`}${x.type ? ` ${x.type}` : ''}${to} ${vs(x)}` });
  // The application answering root/<slot>: the smallest step id if a slot was answered twice (marked by build()).
  const top = Object.fromEntries(TOP.map((t) => [t, applications.filter((a) => a.slot === `root/${t}`).sort((a, b) => cmp(a.path, b.path))[0]]));
  const ancestry = top.ancestry?.record.json?.ancestry ?? {};
  const size = result.form ? result.form.size : graph.names().includes('size.small') && graph.resolve('size.small') > 0 ? 'Small' : sizeOf(top.ancestry, ancestry, picks); // Ant Kholo

  const sources = [];
  for (const t of TOP) {
    for (const s of top[t]?.record.json?.sources ?? []) if (!sources.some((o) => o.name === s.name && o.page === s.page)) sources.push(s);
  }
  // Traits, languages and senses: the build's lists (fc82.2), each entry by its printed name, else its id in title case.
  // Each is [entry id, what's written], so paths can name the entry's sources (fc82.19).
  const held = (list) => (result.held?.[list] ?? []).map((e) => [e.id, e.name ?? title(e.id)]);
  // A trait entry with its published ids (aonid, game_id, entry_id) carries them, as pfsrd2-data writes a trait (fc82.14).
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const traitList = (result.held?.traits ?? []).map((e) => [e.id, e.name ?? title(e.id), e]).filter(([, t]) => !RARITY.has(t.toLowerCase()))
    .map(([id, t, e]) => [id, { name: t, type: 'trait', ...(Number.isInteger(e.aonid) && /^[0-9a-f]{32}$/.test(e.game_id ?? '') && UUID.test(e.entry_id ?? '')
      ? { 'game-obj': 'Traits', 'game-id': e.game_id, 'entry-id': e.entry_id, link: { alt: t, aonid: e.aonid, 'game-obj': 'Traits', name: t, type: 'link' } } : {}) }]);
  const languageList = held('languages').map(([id, l]) => [id, section('language', { name: l })]).sort(([, a], [, b]) => byName('Common')(a, b));
  // The strongest of a vision family shows; held keeps every entry.
  const sensed = new Set((result.held?.senses ?? []).map((e) => e.id));
  const weaker = { low_light_vision: ['darkvision', 'greater_darkvision'], darkvision: ['greater_darkvision'] };
  const senseList = (result.held?.senses ?? []).filter((e) => !(weaker[e.id] ?? []).some((w) => sensed.has(w)))
    .map((e) => [e.id, section('ability', {
      name: e.name ?? title(e.id), ability_type: 'special_sense',
      // As monsters in pfsrd2-data write "imprecise scent 30 feet": acuity a modifier, range in feet.
      ...(typeof e.acuity === 'string' ? { modifiers: [section('modifier', { name: e.acuity })] } : {}),
      ...(Number.isFinite(e.range) ? { range: section('range', { range: e.range, text: `${e.range} feet`, unit: 'feet' }) } : {}),
    })]);
  const [traits, languages, senses] = [traitList, languageList, senseList].map((list) => list.map(([, x]) => x));

  const stat_block = {
    name, type: 'stat_block', sources,
    creature_type: section('creature_type', {
      name: 'creature_type', level: 0, size, rarity: 'Common',
      // As on every monster in pfsrd2-data: each trait name but size, rarity and alignment, which a character's traits lack.
      creature_types: traits.map((t) => t.name), traits,
    }),
    senses: section('senses', { perception: section('perception', { value: 0 }), ...(senses.length ? { special_senses: senses } : {}) }),
    statistics: section('statistics', {
      ...Object.fromEntries(ATTRIBUTES.map((a) => [a, 0])), skills: [],
      ...(languages.length ? { languages: section('languages', { languages }) } : {}),
    }),
    defense: section('defense', {
      ac: section('armor_class', { value: 0 }),
      saves: section('saves', Object.fromEntries([['fort', 'Fort'], ['ref', 'Ref'], ['will', 'Will']].map(([k, n]) => [k, section('save', { name: n, value: 0 })]))),
      hitpoints: [section('hitpoints', { hp: 0 })],
    }),
    offense: section('offense', {
      speed: section('speeds', { movement: [section('speed', { movement_type: 'walk', name: '', value: 0 })] }),
      offensive_actions: [],
    }),
    gear: [],
  };

  const proficiencies = JSON.parse(JSON.stringify(RANKS)); // goja has no structuredClone
  for (const n of has) {
    if (!n.startsWith('rank.')) continue;
    // Only the schema's places: a rank RANKS lists, or a trained skill or weapon group. Any other rank node stays out.
    const keys = n.slice(5).split('.');
    const k = keys.at(-1);
    const listed = keys.length === 2 && (keys[0] === 'skills' || keys[0] === 'weapon_groups' || keys[0] === 'weapon_groups_advanced');
    // weapon_groups_advanced is optional (fc82.7): the key appears with its first trained group.
    if (keys[0] === 'weapon_groups_advanced' && keys.length === 2 && graph.resolve(n) > 0) proficiencies.weapon_groups_advanced ??= {};
    const parent = keys.slice(0, -1).reduce((o, x) => o?.[x], proficiencies);
    if (!parent || typeof parent !== 'object' || typeof parent[k] === 'object') continue;
    const r = graph.resolve(n);
    if (Object.hasOwn(parent, k) || (listed && r > 0)) parent[k] = r;
  }
  for (const list of ['skills', 'weapon_groups', 'weapon_groups_advanced']) if (proficiencies[list]) proficiencies[list] = Object.fromEntries(Object.entries(proficiencies[list]).sort(([a], [b]) => cmp(a, b)));

  const crossedOut = new Set((result.crossed ?? []).filter((c) => c.line === undefined).map((c) => c.app));
  // A deity the character follows: one picked only for its spells (Divine Access, fc82.98.7) isn't.
  const followed = (a) => a.record.type === 'deity' && !a.ended && a.via?.entry_only === undefined;
  // The favored weapon (fc82.54): the rank, and the names print gives.
  const favored = [...new Set(applications.filter((a) => followed(a) && !crossedOut.has(a.path)).flatMap((a) => a.record.json?.deity?.devotee_benefits?.favored_weapon ?? []).map((w) => w?.name).filter((n) => typeof n === 'string'))];
  if (favored.length && graph.resolve('rank.weapons.favored') > 0) proficiencies.favored_weapon = { rank: graph.resolve('rank.weapons.favored'), weapons: favored };

  const key = picks.filter((p) => p.slot.endsWith('/key-attribute')).sort((a, b) => cmp(a.step, b.step))[0];
  const givenApps = applications.filter((a) => a.how === 'given').sort((a, b) => a.level - b.level || cmp(a.path, b.path));
  // What a feat's own value choices hold, by choice id, with printed names (fc82.39: "Assurance (Athletics)"): a grant's
  // answer first, then people's picks by step id.
  // A pick of a Lore something else made (Assurance's) takes the Lore's own name.
  const loreName = (c, s) => {
    const label = (c.new ?? c.made) === 'skill' && graph.hasNode(`rank.skills.${s}`) ? graph.explain(`rank.skills.${s}`).data?.label : undefined;
    return label !== s ? label : undefined;
  };
  const picked = (a) => {
    // A prepared spell is in its spells block.
    const of = (a.record.choices ?? []).filter((c) => !c.prepares).map((c) => [c.id, picks.filter((p) => p.slot === `${a.path}/${c.id}` && typeof p.value === 'string')
      .sort((p, q) => (q.grant !== undefined) - (p.grant !== undefined) || cmp(p.step ?? '', q.step ?? '')).map((p) => ({ id: p.value, name: p.name || loreName(c, p.value) || title(p.value), ...(c.daily === true ? { daily: true } : {}) }))]).filter(([, ps]) => ps.length);
    return of.length ? { picks: Object.fromEntries(of) } : {};
  };
  // A grant shown only while a node is above 0 (Warpriest's Deadly Simplicity, fc82.54).
  const hidden = (a) => typeof a.via?.shown_while === 'string' && (has.has(a.via.shown_while) ? graph.resolve(a.via.shown_while) : 0) <= 0;
  // A legacy option with no remastered version, which a remastered character may use (fc82.66, Devon): marked, so a host can show it and filter on it.
  const legacy = (a) => (a.record.legacy === true ? { legacy: true } : {});
  const feats = applications.filter((a) => a.record.type === 'feat' && !hidden(a) && !a.ended)
    .map((a) => ({ level: a.level, kind: KINDS.includes(a.via?.feat_kind) ? a.via.feat_kind : 'bonus', slot: a.slot, feat: refOf(a), ...legacy(a), ...picked(a), ...(a.via?.daily === true ? { daily: true } : {}), path: a.path }))
    .sort((a, b) => a.level - b.level || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || cmp(a.slot ?? '', b.slot ?? '') || cmp(a.path, b.path));
  const features = applications.filter((a) => a.record.type === 'class_feature' && !a.ended)
    .map((a) => ({ level: a.level, slot: a.slot, name: a.record.name, path: a.path }))
    .sort((a, b) => a.level - b.level || cmp(a.slot ?? '', b.slot ?? '') || cmp(a.path, b.path)); // a given one has no slot: first
  // A class's subclass (fc82.41: the Rogue's racket), with what its own choices hold.
  const subclasses = applications.filter((a) => a.record.type === 'subclass' && !a.ended)
    .map((a) => ({ level: a.level, ...(a.slot !== undefined ? { slot: a.slot } : {}), kind: a.record.kind, subclass: refOf(a), ...picked(a), path: a.path }))
    .sort((a, b) => a.level - b.level || cmp(a.slot ?? '', b.slot ?? '') || cmp(a.path, b.path));
  // A class archetype (fc82.66), and the parts of the class it replaces, by name.
  // Of two, the smallest step id's, which is the one that isn't over the count.
  const archetype = applications.filter((a) => a.record.type === 'archetype').sort((a, b) => cmp(a.slot ?? '~', b.slot ?? '~') || cmp(a.path, b.path))[0];
  const replaced = [...new Set((result.replaced ?? []).filter((x) => x.by === archetype?.path).map((x) => x.name))];
  // The deity a class's Deity feature holds (fc82.54), written as a subclass is.
  const deities = applications.filter(followed)
    .map((a) => ({ level: a.level, ...(a.slot !== undefined ? { slot: a.slot } : {}), deity: refOf(a), ...picked(a), path: a.path }))
    .sort((a, b) => a.level - b.level || cmp(a.slot ?? '', b.slot ?? '') || cmp(a.path, b.path));
  // A class's learned spells (the Wizard's spellbook), cantrips first, then by rank and name. One a person's own effect adds
  // without a name, or a rank from 1 to 10, is skipped and reported.
  const skipped = [];
  const isCantrip = (e) => Array.isArray(e.traits) && e.traits.includes('cantrip');
  const readable = (e) => typeof e.name === 'string' && e.name.trim() !== '' && Number.isInteger(e.level) && e.level >= 1 && e.level <= 10;
  // Its ref is its pick's, never one a person's own effect wrote.
  const adders = new Map(applications.filter((a) => a.via?.adds !== undefined).map((a) => [`${a.record.id}@${a.path}`, a]));
  // One no pick gave (a muse's spell) has its AoN id instead.
  const adderOf = (e, list) => e.sources.map((s) => adders.get(s)).find((x) => (x?.via.adds?.list ?? x?.via.adds) === list);
  const learnedRef = (e, list) => { const a = adderOf(e, list); return a ? { ref: refOf(a) } : Number.isInteger(e.aonid) ? { aonid: e.aonid } : {}; };
  // The signature spells: entries the picks of a signature choice name.
  const signed = new Set(picks.filter((p) => p.choice.signature === true).map((p) => `${p.choice.from?.list}\u0000${p.value}`));
  const learnedOf = (node) => (result.held?.[`${node}.learned`] ?? []).filter(readable)
    .sort((a, b) => isCantrip(b) - isCantrip(a) || a.level - b.level || cmp(a.name, b.name) || cmp(a.id, b.id));
  // A divine font (fc82.54): its slots, at the highest rank the class has below 10th, and the spell they hold.
  const fontSpells = () => [...new Map([...(result.held?.['deity.font'] ?? []), ...(result.held?.['deity.font_versatile'] ?? [])]
    .filter((e) => typeof e.name === 'string' && Number.isInteger(e.aonid)).map((e) => [e.id, e])).values()];
  const highest = (slots) => Math.max(0, ...Object.keys(slots).map(Number).filter((r) => r < 10));
  const fontOf = (node, slots) => {
    const spells = fontSpells();
    const n = has.has(`${node}.font_slots`) ? graph.resolve(`${node}.font_slots`) : 0;
    const rank = highest(slots);
    return n > 0 && rank > 0 && spells.length ? { font: { slots: n, rank, spells: spells.map((e) => e.name) } } : {};
  };
  // Slots a feat adds at the highest rank for the spells it names (fc82.107: Divine Evolution), on the list <class>.extra_slots; not one whose own rank is higher. Never
  // 10th: print keeps those slots from abilities that give more.
  const named = (x) => typeof x?.name === 'string' && x.name.trim() !== '';
  const holdsSpells = (e) => named(e) && Number.isInteger(e.slots) && e.slots > 0 && Array.isArray(e.spells) && e.spells.length > 0 && e.spells.every(named);
  const extraSlots = (node, slots) => (highest(slots) === 0 ? [] : (result.held?.[`${node}.extra_slots`] ?? []).filter(holdsSpells)
    .sort((a, b) => cmp(a.name, b.name) || cmp(a.id, b.id)).map((e) => ({ ...e, rank: highest(slots), spells: e.spells.filter((s) => !(s.rank > highest(slots))) })));
  // Each spellcasting class's numbers (fc82.42), in the classes' order: what print gives, and the slots of each rank it has. Not a
  // class crossed out whole; one picked twice is listed once. A homemade record's own node can have no data.
  const casters = applications.filter((a) => a.record.type === 'class' && typeof a.record.name === 'string' && !crossedOut.has(a.path));
  const spellcasting = casters.filter((a, i) => casters.findIndex((b) => entryId(b.record.name) === entryId(a.record.name)) === i).flatMap((a) => {
    const node = `spellcasting.${entryId(a.record.name)}`;
    if (!has.has(`rank.${node}`) || graph.resolve(`rank.${node}`) === 0) return []; // a Ranger with no warden spells casts none
    const { tradition: printed, type } = graph.explain(`rank.${node}`).data ?? {};
    // A Witch's is its patron's (fc82.58), on a list; two patrons of two traditions name none.
    const given = result.held?.[`${node}.tradition`] ?? [];
    const tradition = printed ?? (given.length === 1 && TRADITIONS.includes(given[0].id) ? given[0].id : undefined);
    const attribute = has.has(`${node}.attack`) ? graph.explain(`${node}.attack`).data?.attribute : undefined;
    const slots = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((r) => has.has(`${node}.slots.${r}`) && graph.resolve(`${node}.slots.${r}`) > 0).map((r) => [r, graph.resolve(`${node}.slots.${r}`)]));
    return [{ node, class: a.record.name, ...(tradition ? { tradition } : {}), ...(type ? { type } : {}), rank: graph.resolve(`rank.${node}`),
      ...(attribute ? { attribute, attack: graph.resolve(`${node}.attack`), dc: graph.resolve(`${node}.dc`) } : {}),
      ...(has.has(`${node}.cantrips`) ? { cantrips: graph.resolve(`${node}.cantrips`), slots } : {}),
      ...(has.has(`${node}.collection`) && graph.resolve(`${node}.collection`) > 0 ? { collection: graph.resolve(`${node}.collection`) } : {}),
      ...fontOf(node, slots),
      ...((x) => (x.length ? { extra_slots: x.map((e) => ({ name: e.name, slots: e.slots, rank: e.rank, spells: e.spells.map((s) => ({ name: s.name, ...(typeof s.entry_id === 'string' ? { entry_id: s.entry_id } : {}) })) })) } : {}))(extraSlots(node, slots)),
      ...((l) => (l.length ? { learned: l } : {}))(learnedOf(node).map((e) => ({ name: e.name, rank: e.level, ...(Number.isInteger(e.own_level) && e.own_level > 0 && e.own_level !== e.level ? { own_rank: e.own_level } : {}), ...(isCantrip(e) ? { cantrip: true } : {}), ...(signed.has(`${node}.learned\u0000${e.id}`) ? { signature: true } : {}), ...learnedRef(e, `${node}.learned`) }))) }];
  });
  const character = {
    ...Object.fromEntries(TOP.map((t) => [t, top[t] ? refOf(top[t]) : null])),
    key_attribute: key?.value ?? null,
    class_dc: 0,
    proficiencies,
    attribute_boosts: picks.filter((p) => (p.choice.effects ?? []).some((e) => e.target === 'boosts.{pick}'))
      .map((p) => ({ level: p.level, slot: p.slot, attribute: p.value }))
      .sort((a, b) => a.level - b.level || cmp(a.slot, b.slot) || ATTRIBUTES.indexOf(a.attribute) - ATTRIBUTES.indexOf(b.attribute)),
    feats: feats.map(({ path, ...f }) => f),
    class_features: features.map(({ path, ...f }) => f),
    ...(subclasses.length ? { subclasses: subclasses.map(({ path, ...s }) => s) } : {}),
    ...(archetype ? { class_archetype: { archetype: refOf(archetype), ...legacy(archetype), ...(archetype.slot !== undefined ? { slot: archetype.slot } : {}), ...(replaced.length ? { replaced } : {}) } } : {}),
    ...(deities.length ? { deities: deities.map(({ path, ...x }) => x) } : {}),
    ...(spellcasting.length ? { spellcasting: spellcasting.map(({ node, ...s }) => s) } : {}),
    // Everything put on the character without a slot (fc82.19 c): by level, then step id. A given feat or class feature
    // is in feats or class_features too, with no slot.
    // Notes (fc82.19, labs.md §3): by step id, each naming what it's about, never a place on the sheet.
    notes: (result.notes ?? []).map((n) => ({ step: n.step, on: n.on, text: n.text })),
    given: givenApps.map((a) => {
      const name = a.record.name ?? a.record.json?.name;
      const text = a.record.text ?? a.record.json?.text;
      return { level: a.level, ...(typeof name === 'string' ? { name } : {}), ...(typeof text === 'string' ? { text } : {}),
        ...(a.why !== undefined ? { why: a.why } : {}), ...(a.ref ? { ref: refOf(a) } : {}) };
    }),
    // Crossed out (fc82.20): by step id, so the host draws the struck-through row and an export says so. Only when there are any.
    ...((result.crossed ?? []).length ? { crossed: result.crossed.map((c) => {
      const a = applications.find((x) => x.path === c.app);
      const label = a?.record.name ?? a?.record.json?.name;
      const why = result.marks?.find((m) => m.code === 'crossed_out' && m.step === c.step)?.why;
      return { step: c.step, app: c.app, ...(why !== undefined ? { why } : {}), ...(typeof label === 'string' ? { name: label } : {}), ...(c.line !== undefined ? { line: c.line } : {}) };
    }) } : {}),
  };
  const creature = { result, graph, value, live: applications.filter((a) => !crossedOut.has(a.path) && !a.ended && !hidden(a)), picked, spellcasting, section, title, place };
  for (const kind of ['familiar', 'pet']) { const x = familiarSection(creature, kind); if (x) character[kind] = x; }
  const snares = snaresSection({ result, value, crossed: crossedOut, learnedRef, adderOf, skipped, place, cmp });
  if (snares) character.snares = snares;
  const alchemy = alchemySection({ result, value, applications, crossed: crossedOut, learnedRef, refOf, skipped, place, cmp });
  if (alchemy) character.alchemy = alchemy;
  const companions = companionSection(result, writeCompanion, place, skipped);
  if (companions) character.companions = companions;
  const featApps = feats.map((f) => f.path);
  const featureApps = features.map((f) => f.path);

  const doc = graph.applyTo({ name, type: 'character', ...(license ? { license } : {}), stat_block, character });
  const sb = doc.stat_block;
  for (const m of sb.offense.speed.movement) m.name = `${m.value} feet`;
  // Other Speeds and resistances (fc82.6), as pfsrd2-data writes a monster's: "climb 20 feet"; cold 1 under hitpoints.
  // A status, circumstance or item bonus adds to a Speed the character has; it doesn't make one (Meddling Futures, fc82.98.7), nor does the floor under a penalty.
  const hasSpeed = (n) => graph.explain(n).modifiers.some((m) => m.kept && m.op !== 'floor' && m.value > 0 && !['status', 'circumstance', 'item'].includes(m.bonus_type));
  for (const s of SPEEDS) if (value(`speed.${s}`) > 0 && hasSpeed(`speed.${s}`)) sb.offense.speed.movement.push(section('speed', { movement_type: s, name: `${s} ${value(`speed.${s}`)} feet`, value: value(`speed.${s}`) }));
  // No land Speed (an aquatic animal's) is no walk entry, as pfsrd2-data writes a swimming monster's.
  if (sb.offense.speed.movement.length > 1 && sb.offense.speed.movement[0].value <= 0) sb.offense.speed.movement.shift();
  const resistances = RESISTANCES.filter((r) => value(`resistances.${r}`) > 0).map((r) => section('resistance', { name: r, value: value(`resistances.${r}`) }));
  if (resistances.length) sb.defense.hitpoints[0].resistances = resistances;
  // The Warrior of Legend's cursed weakness (fc82.66), and an Oracle's curse's (fc82.98.7; to spells, the Battle mystery's).
  const weaknesses = [...RESISTANCES, 'spells'].filter((r) => graph.hasNode(`weaknesses.${r}`) && value(`weaknesses.${r}`) > 0).map((r) => section('weakness', { name: r, value: value(`weaknesses.${r}`) }));
  if (weaknesses.length) sb.defense.hitpoints[0].weaknesses = weaknesses;
  // Chain and wood armor specialization (fc82.18, Core Rulebook p. 275, Treasure Vault p. 9): an ability with its number,
  // named for the armor when an armor's line counts in the node, and for the effect when only a given bonus does.
  const armorApps = new Set(applications.filter((a) => a.how === 'equipped' && a.record.json?.stat_block && gearKind(a.record.json) === 'armor').map((a) => a.path));
  // Named for the armor whenever a worn armor's line is above 0 (521-Architect): an untyped or larger given bonus on top doesn't
  // change that the specialization is active; explain() shows which line counts.
  const fromArmor = (n) => graph.explain(n).modifiers.some((m) => m.value > 0 && armorApps.has(String(m.source).slice(String(m.source).lastIndexOf('@') + 1)));
  const critical = [];
  for (const [n, group, other, text, extra] of [
    ['armor_specialization.critical_reduction', 'chain', 'Critical damage reduction',
      (v) => `Reduce the damage from critical hits against you by ${v}. This can't reduce the damage to less than the damage rolled for the hit before doubling for a critical hit.`, () => ({})],
    ['armor_specialization.critical_retaliation', 'wood', 'Critical retaliation',
      // The type goes in damage, as pfsrd2's ability schema has it (additionalProperties false: no damage_type on an ability).
      (v) => `If a foe critically hits you with a melee unarmed attack or critically hits you with any melee attack while adjacent to you, it takes ${v} piercing damage.`,
      (v) => ({ damage: [section('attack_damage', { formula: String(v), damage_type: 'piercing' })] })],
  ]) {
    const v = value(n);
    if (v > 0) critical.push([n, section('ability', { ability_type: 'automatic', name: fromArmor(n) ? `Armor Specialization (${group})` : other, text: text(v), value: v, ...extra(v) })]);
  }
  if (critical.length) (sb.defense.automatic_abilities ??= []).push(...critical.map(([, a]) => a));

  // Gear: everything equipped (an equip step's application) that has a published record, by step id. Strikes: every
  // application whose overlay lists them, equipped or granted (a heritage's claws), by application path (so by the
  // step that brought it, a grant under its record's step), then the overlay's order
  // (strikes: { <id>: { mode, kind } }). The printed parts come from the published record, the numbers from its
  // nodes (doc 14 §1).
  const byPath = (a, b) => cmp(a.path, b.path);
  const equipped = applications.filter((a) => a.how === 'equipped' && a.record.json?.stat_block && a.for === undefined).sort(byPath); // one worn by a companion is in its gear
  for (const a of equipped) {
    const entry = gearEntry(a.record.json);
    if (gearKind(a.record.json) === 'shield' && shieldStats(a.record.json).length) entry.modifiers = shieldStats(a.record.json);
    sb.gear.push(entry);
  }
  // "Double your weapons' range increments": an unarmed attack isn't a weapon.
  const far = (item, mode) => value('weapons.far_shot') > 0 && String(mode.category ?? item.stat_block?.statistics?.category).toLowerCase() !== 'unarmed';
  // Two of one bomb for the day are one Strike; character.alchemy has the count. A crossed-out one's stays (fc82.110), as any Strike's does, unless another is live.
  const sameItem = (a) => JSON.stringify([a.record.id, a.record.json?.name]);
  const prepared = new Set();
  const livePrepared = new Set(applications.filter((a) => a.via?.prepares?.alchemy && !a.ended && !crossedOut.has(a.path)).map(sameItem));
  // Yours first, then a battle form's, so a pointer to one of yours still holds.
  const ofForm = (a) => result.form !== undefined && a.active === result.form.active;
  for (const a of applications.filter((x) => x.record.strikes).sort((x, y) => ofForm(x) - ofForm(y) || byPath(x, y))) {
    if (a.via?.prepares?.alchemy) {
      const key = sameItem(a);
      if (a.ended || prepared.has(key) || (crossedOut.has(a.path) && livePrepared.has(key))) continue;
      prepared.add(key);
    }
    // A grant shown only while a node is above 0 and nothing else applies its record (the root's Fist, which an
    // animal attack replaces, or a picked Fist repeats).
    if (typeof a.via?.shown_while === 'string' && (hidden(a) || applications.some((b, i) => b !== a && b.record.id === a.record.id && !hidden(b) && (typeof b.via?.shown_while !== 'string' || i < applications.indexOf(a))))) continue;
    const item = a.record.json;
    for (const [id, s] of Object.entries(a.record.strikes)) {
      const mode = strikeMode(item, s);
      // A mistake in the overlay, not in the build: say so.
      if (!mode) throw new Error(`${a.record.id}: Strike ${id} uses weapon mode ${JSON.stringify(s?.mode)}, which ${item?.name ?? 'its published record'} lacks`);
      if (typeof s.shown_while === 'string' && !(value(s.shown_while) > 0)) continue;
      const at = strikeKind(mode, s);
      const n = `strikes.${a.path}.${id}`;
      const label = strikeLabel(at);
      // The printed components first, then appended ones; a printed one's situational lines go in its notes. A component
      // with a switch ("+1d6 persistent vitality vs. undead") is a note on the first one, never in the list a reader adds
      // up; the document is always the default state, every switch off (fc82.21).
      const all = has.has(`${n}.damage.0.count`) ? graph.explain(`${n}.damage`).components.map((c, i) => [c, i]).filter(([c]) => !c.passthrough && !c.absent && !(ofForm(a) && c.source !== undefined)) : []; // nothing of yours adds damage to a form's Strike
      const damage = drawn ? all : all.filter(([c]) => c.against === undefined);
      // Its words keep persistent, splash and its own notes; a line on it with another switch is a note of both.
      // Read in one view with its own switch on, only its three numbers: their situational entries are then "its switch
      // plus that one".
      const keyed = drawn ? [] : all.filter(([c]) => c.against !== undefined).flatMap(([c, i]) => {
        const view = graph.view([sw(c)]);
        const on = Object.fromEntries(PARTS.map((p) => [p, view.explain(`${n}.damage.${c.source !== undefined ? appendSegment(c.source, c.id) : i}.${p}`)]));
        const s = bySwitch(on);
        const tail = c.notes ? ` (${c.notes})` : '';
        const own = formulaFrom(on, s);
        return [`+${own} ${words(c)} ${vs(c)}${tail}`, ...switchesOn(s).flatMap(([k, x]) => {
          const f = formulaFrom(on, s, k);
          return f === own ? [] : [`+${f} ${words(c)} ${vs(c)}, ${vs(x)}${tail}`];
        })];
      });
      const where = `/stat_block/offense/offensive_actions/${sb.offense.offensive_actions.length}`;
      // A lower multiple attack penalty (Flurry) is a note of its own: "+2 to your second attack vs. your hunted prey".
      const attack = [...situations(`${n}.attack`).map((x) => note(x)), ...[['map2', ' to your second attack'], ['map3', ' to your third and later attacks']]
        .flatMap(([m, to]) => situations(`${n}.${m}`).map((x) => note({ ...x, ...(x.type === 'multiple_attack' ? { type: undefined } : {}) }, to)))];
      sb.offense.offensive_actions.push(section('offensive_action', {
        name: label, offensive_action_type: 'attack',
        attack: section('attack', {
          name: label, attack_type: at, weapon: String(mode.name ?? item.name).toLowerCase(),
          // modifiers: our one addition to pfsrd2's attack_bonus (doc 14), shaped as a save's.
          bonus: section('attack_bonus', { bonuses: ['attack', 'map2', 'map3'].map((k) => value(`${n}.${k}`)), ...(attack.length ? { modifiers: attack } : {}) }),
          // A component keeps its other fields (persistent, notes), as applyTo keeps an appended one's.
          // The Strike's data (group, traits…) is for where, not print (fc82.19).
          damage: damage.map(([c, i], j) => {
            const { formula, type, source, id, count, die, flat, against, situation, off, ...rest } = c;
            // A switch on its count or die is its formula in that situation, "2d4 vs. unholy targets"; one on its flat
            // alone is "+2 vs. undead". A switch on both is the one formula.
            const s = bySwitch(c);
            // In drawn, a keyed component that's off keeps the note of what a line under its own switch makes it ("2d6 vs.
            // undead"); on, the view no longer lists that switch (521-Architect on #134).
            const dice = switchesOn(s).filter(([k]) => onDice(s, k)).flatMap(([k, x]) => {
              const f = formulaFrom(c, s, k);
              return f === formula ? [] : [[k, `${f} ${vs(x)}`]];
            });
            const flats = situations(`${n}.damage.${source !== undefined ? appendSegment(source, id) : i}.flat`).filter((x) => !onDice(s, keyOf(x)));
            const notes = [rest.notes, ...dice.map(([, t]) => t), ...flats.map((x) => note(x).name), ...(j === 0 ? keyed : [])].filter(Boolean);
            return section('attack_damage', {
              ...Object.fromEntries(Object.entries(rest).filter(([k]) => !STRIKE_DATA.includes(k) && k !== 'rune')), ...(notes.length ? { notes: notes.join(', ') } : {}), formula, damage_type: type });
          }),
          // Reload from 1 (fc82.32, yf4yg): strikeTraits writes it, with its unit.
          traits: [...strikeTraits(item, mode, at, { far: far(item, mode), ...(value('weapons.far_lobber') > 0 && isBomb(item) ? { range: 30 } : {}) }), ...(a.via?.prepares?.alchemy ? [{ name: 'Infused' }] : [])],
        }),
      }));
      place(where, { app: a.path });
      ['attack', 'map2', 'map3'].forEach((k, i) => place(`${where}/attack/bonus/bonuses/${i}`, { app: a.path, node: `${n}.${k}` }));
      damage.forEach(([c, i], j) => {
        place(`${where}/attack/damage/${j}/formula`, { app: a.path, node: `${n}.damage` });
        component.set(`${where}/attack/damage/${j}/formula`, i);
        components.push({ pointer: `${where}/attack/damage/${j}/formula`, node: `${n}.damage`, i, c });
      });
    }
  }
  // Innate spells (fc82.10, 521-Architect's design on the bead): the spells.innate list, one '<Tradition> Innate Spells'
  // action per tradition, as pfsrd2-data writes a creature's. "A cantrip is heightened to a spell rank
  // equal to half your level rounded up" (Seer Elf, Player Core p. 47), worked out here. Any other spell has a rank (fc82.94), a number or the node that
  // gives one; so may a cantrip that isn't at that automatic rank (Arcane Sense). An entry without a usable name, tradition, aonid or rank is skipped and reported.
  // One cantrip twice in a tradition is listed once, at its higher rank. Any other spell is cast once per day ("usually once
  // per day", Player Core p. 298) unless its uses say otherwise, a number or a node as rank is; twice at one rank, they add up.
  // tradition: { list } (fc82.93) is the one tradition on that list, a Witch's patron's; none or two name none, as for its own spells.
  const innate = {};
  const given = (t) => { const on = result.held?.[t?.list] ?? []; return t?.list === undefined ? t : on.length === 1 ? on[0].id : undefined; };
  const rank = Math.ceil(value('level') / 2);
  const read = (x) => (typeof x === 'string' && has.has(x) ? value(x) : x);
  for (const e of (result.held?.['spells.innate'] ?? []).map((x) => ({ ...x, tradition: given(x.tradition), rank: x.rank === undefined && x.cantrip === true ? rank : read(x.rank), count: x.uses === undefined || x.cantrip === true ? 1 : read(x.uses), node: x.cantrip === true || !has.has(x.uses) ? undefined : x.uses }))) {
    const why = typeof e.name !== 'string' || e.name.trim() === '' ? 'no name'
      : !TRADITIONS.includes(e.tradition) ? 'no tradition' : !Number.isInteger(e.aonid) ? 'no aonid' : !(Number.isInteger(e.rank) && e.rank >= 1 && e.rank <= 10) ? 'no rank from 1 to 10' : !(Number.isInteger(e.count) && e.count >= 1) ? 'uses not 1 or more' : undefined;
    if (why) { skipped.push({ list: 'spells.innate', id: e.id, why }); continue; }
    const m = (innate[e.tradition] ??= new Map());
    const key = `${e.cantrip === true ? 'cantrip' : e.rank} ${e.name.toLowerCase()}`;
    const had = m.get(key);
    m.set(key, !had ? e : e.cantrip === true ? { ...had, rank: Math.max(had.rank, e.rank) } : { ...had, count: had.count + e.count, node: undefined }); // two sources' sum is no one node's
  }
  // Every tradition's block carries the spell attack and DC (fc82.32), as a printed creature's does.
  const dc = value('spells.innate_dc');
  for (const t of TRADITIONS.filter((x) => innate[x])) {
    const name = `${title(t)} Innate Spells`;
    const where = `/stat_block/offense/offensive_actions/${sb.offense.offensive_actions.length}/spells`;
    place(`${where}/saving_throw/dc`, { node: 'spells.innate_dc' });
    place(`${where}/spell_attack`, { node: 'spells.innate_attack' });
    sb.offense.offensive_actions.push(section('offensive_action', { name, offensive_action_type: 'spells', spells: section('spells', {
      name, saving_throw: section('save_dc', { dc, text: `DC ${dc}` }), spell_attack: value('spells.innate_attack'), spell_tradition: title(t), spell_type: 'Innate Spells',
      // Ranks highest first, then the cantrips. A count from a node has its path, so a host can change it as any number.
      spell_list: [false, true].flatMap((cantrips) => {
        const spells = [...innate[t].values()].filter((e) => (e.cantrip === true) === cantrips);
        return [...new Set(spells.map((e) => e.rank))].sort((a, b) => b - a).map((r) => section('spell_list', { ...(cantrips ? { cantrips } : {}), level: r, level_text: cantrips ? `(${ordinal(r)})` : ordinal(r),
          spells: spells.filter((e) => e.rank === r).map((e) => section('spell', { name: e.name, count: e.count, links: [{ alt: e.name, aonid: e.aonid, 'game-obj': 'Spells', name: e.name, type: 'link' }] })) }));
      }).map((l, i) => { l.spells.forEach((s, j) => { const { node } = innate[t].get(`${l.cantrips ? 'cantrip' : l.level} ${s.name.toLowerCase()}`); if (node) place(`${where}/spell_list/${i}/spells/${j}/count`, { node }); }); return l; }),
    }) }));
  }

  // Prepared spells (fc82.42): the picks of the choices that prepare one, by the slot's rank, highest first and cantrips last,
  // with a repeat counted, as pfsrd2-data writes a creature's "Arcane Prepared Spells".
  // A spontaneous caster's (the Bard's) has the whole repertoire, with each rank's slots on its last spell, as a creature's has.
  // A Cleric prepares from the whole list, so its picks are the spells themselves; the font's spell is listed with its slots.
  const pickedSpells = applications.filter((a) => a.via?.prepares && a.record.entry && !a.ended && !crossedOut.has(a.path)).sort((a, b) => cmp(a.path, b.path));
  for (const { node, tradition, type, attack, dc, learned, slots, font } of spellcasting) {
    for (const e of (result.held?.[`${node}.extra_slots`] ?? []).filter((x) => !holdsSpells(x))) skipped.push({ list: `${node}.extra_slots`, id: e.id, why: 'no name, no number of slots, or no named spells' });
    for (const e of (result.held?.[`${node}.learned`] ?? []).filter((x) => !readable(x))) skipped.push({ list: `${node}.learned`, id: e.id, why: 'no name, or no rank from 1 to 10' });
    const book = new Map((learned ? learnedOf(node) : []).map((e) => [e.id, e]));
    const ranks = new Map(); // rank, 0 for cantrips -> entry -> how many
    for (const p of picks.filter((x) => !x.ended && x.choice.prepares && !x.choice.prepares.font && !x.choice.prepares.collection && `spellcasting.${x.choice.prepares.class}` === node)) {
      const e = book.get(p.value);
      if (!e) { skipped.push({ list: `${node}.learned`, id: p.value, why: 'prepared, but not learned' }); continue; }
      const r = p.choice.prepares.cantrips ? 0 : p.choice.prepares.rank;
      if (!ranks.has(r)) ranks.set(r, new Map());
      ranks.get(r).set(e, (ranks.get(r).get(e) ?? 0) + 1);
    }
    const prepared = new Map(); // one spell in two slots is one row
    for (const a of pickedSpells.filter((x) => !x.via.prepares.collection && `spellcasting.${x.via.prepares.class}` === node)) {
      const r = a.via.prepares.cantrips ? 0 : a.via.prepares.rank;
      const e = prepared.get(a.record.entry.id) ?? a.record.entry;
      prepared.set(e.id, e);
      if (!ranks.has(r)) ranks.set(r, new Map());
      ranks.get(r).set(e, (ranks.get(r).get(e) ?? 0) + 1);
    }
    // A font of one spell fills its slots with it. With both (Versatile Font), the day's picks say how many of each.
    for (const e of font ? fontSpells() : []) {
      const n = font.spells.length === 1 ? font.slots : picks.filter((p) => p.choice.prepares?.font && p.value === e.id).length;
      if (!n) continue;
      if (!ranks.has(font.rank)) ranks.set(font.rank, new Map());
      ranks.get(font.rank).set({ ...e }, n);
    }
    // A flexible spellcaster's collection (fc82.66), a block of its own beside what is still prepared: at each rank with slots below 10th, every
    // spell of it that can be cast there, since any can be heightened. Its slots are counted as a spontaneous caster's are.
    const collected = new Map([...picks.filter((p) => !p.ended && p.choice.prepares?.collection && `spellcasting.${p.choice.prepares.class}` === node).map((p) => {
      if (!book.has(p.value)) skipped.push({ list: `${node}.learned`, id: p.value, why: 'in the collection, but not learned' });
      return book.get(p.value);
    }), ...pickedSpells.filter((x) => x.via.prepares.collection && `spellcasting.${x.via.prepares.class}` === node).map((a) => a.record.entry)].filter(Boolean).map((e) => [e.id, e]));
    const collection = new Map(Object.keys(slots ?? {}).map(Number).filter((r) => r < 10)
      .map((r) => [r, new Map([...collected.values()].filter((e) => e.level <= r).map((e) => [e, 1]))]).filter(([, es]) => es.size));
    if (type === 'spontaneous') for (const e of book.values()) {
      const r = isCantrip(e) ? 0 : e.level;
      if (!ranks.has(r)) ranks.set(r, new Map());
      ranks.get(r).set(e, 1);
    }
    // Extra slots are a block of their own, under the feat's name, so they aren't taken for the class's.
    const own = type === 'spontaneous' ? 'Spontaneous Spells' : 'Prepared Spells';
    for (const [kind, at, counts, label] of [[own, ranks, type === 'spontaneous' ? slots : undefined], ['Spell Collection', collection, slots],
      ...extraSlots(node, slots ?? {}).map((e) => [own, new Map([[e.rank, new Map(e.spells.map((s) => [{ ...s, id: s.name }, 1]))]]), { [e.rank]: e.slots }, e.name])]) {
      if (!at.size) continue;
      const name = label ?? `${tradition ? `${title(tradition)} ` : ''}${kind}`;
      const where = `/stat_block/offense/offensive_actions/${sb.offense.offensive_actions.length}/spells`;
      if (dc !== undefined) {
        place(`${where}/saving_throw/dc`, { node: `${node}.dc` });
        place(`${where}/spell_attack`, { node: `${node}.attack` });
      }
      sb.offense.offensive_actions.push(section('offensive_action', { name, offensive_action_type: 'spells', spells: section('spells', {
        name, ...(dc !== undefined ? { saving_throw: section('save_dc', { dc, text: `DC ${dc}` }), spell_attack: attack } : {}), ...(tradition ? { spell_tradition: title(tradition) } : {}), spell_type: kind,
        spell_list: [...at].sort(([a], [b]) => b - a).map(([r, es]) => section('spell_list', { ...(r ? {} : { cantrips: true }), level: r || rank, level_text: r ? ordinal(r) : `(${ordinal(rank)})`,
          spells: [...es].sort(([a], [b]) => cmp(a.name, b.name) || cmp(a.id, b.id)).map(([e, count], i, all) => {
            const n = r && i === all.length - 1 ? counts?.[r] : undefined;
            const spell = Number.isInteger(e.aonid) ? e.name.toLowerCase() : e.name; // print's are lower case
            return section('spell', { name: spell, ...(n ? { count_text: `${n} slot${n === 1 ? '' : 's'}` } : { count, ...(count > 1 ? { count_text: `×${count}` } : {}) }), ...(Number.isInteger(e.aonid) ? { links: [{ alt: spell, aonid: e.aonid, 'game-obj': 'Spells', name: spell, type: 'link' }] } : {}) });
          }) })),
      }) }));
    }
  }

  // Focus spells (fc82.42): the spells.focus list, { id, name, aonid, class, block }, one block for each class and name of
  // block ("Wizard School Spells"), as pfsrd2-data writes a creature's, with that class's numbers from character.spellcasting. "Focus spells
  // are automatically heightened to half your level rounded up", as cantrips are (every class with them prints it). One pool,
  // so every block has the same Focus Points.
  const focus = new Map();
  for (const e of result.held?.['spells.focus'] ?? []) {
    const caster = spellcasting.find((c) => c.node === `spellcasting.${e.class}`);
    const why = typeof e.name !== 'string' || e.name.trim() === '' ? 'no name' : !Number.isInteger(e.aonid) ? 'no aonid'
      : typeof e.block !== 'string' || e.block.trim() === '' ? 'no block' : !caster ? 'no class that casts' : undefined;
    if (why) { skipped.push({ list: 'spells.focus', id: e.id, why }); continue; }
    const block = e.block.trim();
    const key = JSON.stringify([e.class, block]);
    if (!focus.has(key)) focus.set(key, { ...caster, name: block, spells: [] });
    focus.get(key).spells.push(e);
  }
  for (const { node, name, spells, tradition, attack, dc } of [...focus.values()].sort((a, b) => cmp(a.name, b.name) || cmp(a.node, b.node))) {
    const where = `/stat_block/offense/offensive_actions/${sb.offense.offensive_actions.length}/spells`;
    if (dc !== undefined) {
      place(`${where}/saving_throw/dc`, { node: `${node}.dc` });
      place(`${where}/spell_attack`, { node: `${node}.attack` });
    }
    place(`${where}/focus_points`, { node: 'focus_points' });
    sb.offense.offensive_actions.push(section('offensive_action', { name, offensive_action_type: 'spells', spells: section('spells', {
      name, focus_points: value('focus_points'), ...(dc !== undefined ? { saving_throw: section('save_dc', { dc, text: `DC ${dc}` }), spell_attack: attack } : {}),
      ...(tradition ? { spell_tradition: title(tradition) } : {}), spell_type: FOCUS_BLOCKS.includes(name) ? name : 'Focus Spells',
      spell_list: [false, true].map((cantrips) => [cantrips, spells.filter((e) => (e.cantrip === true) === cantrips).sort((a, b) => cmp(a.name, b.name))]).filter(([, es]) => es.length)
        .map(([cantrips, es]) => section('spell_list', { ...(cantrips ? { cantrips } : {}), level: rank, level_text: cantrips ? `(${ordinal(rank)})` : ordinal(rank), spells: es.map((e) => section('spell', {
          name: e.name.toLowerCase(), count: 1, links: [{ alt: e.name.toLowerCase(), aonid: e.aonid, 'game-obj': 'Spells', name: e.name.toLowerCase(), type: 'link' }],
        })) })),
    }) }));
  }

  // Reactions (fc82.13): the abilities.reactive list, each { id, name, aonid, game_obj }, written under reactive_abilities as
  // pfsrd2-data writes a creature's: its name, the reaction and its link (the link is the rules, as a printed creature has
  // it). A person's record can add here, so only a link to a known kind of record is written; the rest is skipped, reported.
  const LINKED = ['Actions', 'Feats', 'MonsterAbilities'];
  // pfsrd2's ability name: 2 characters or more, a word character among them (creature.schema 1.4).
  const unnamed = (e) => typeof e.name !== 'string' || e.name.trim().length < 2 || !/\w/.test(e.name);
  // One reaction from two sources is written once, naming every application that gives it (paths, 521-Architect):
  // key -> { row, apps }.
  const reactive = new Map();
  const react = (key, row, apps) => {
    if (!reactive.has(key)) reactive.set(key, { row, apps: new Set() });
    for (const a of apps) reactive.get(key).apps.add(a);
  };
  for (const e of result.held?.['abilities.reactive'] ?? []) {
    const why = unnamed(e) ? 'no name' : !LINKED.includes(e.game_obj) ? 'no known game_obj'
      : !Number.isInteger(e.aonid) ? 'no aonid' : undefined;
    if (why) { skipped.push({ list: 'abilities.reactive', id: e.id, why }); continue; }
    react(`${e.game_obj}:${e.aonid}`, section('ability', { name: e.name.trim(), ability_type: 'reactive', action_type: section('action_type', { name: 'Reaction' }),
      links: [{ alt: e.name.trim(), aonid: e.aonid, 'game-obj': e.game_obj, name: e.name.trim(), type: 'link' }] }), (e.sources ?? []).map((src) => src.slice(src.lastIndexOf('@') + 1)));
  }
  // Reactions from print (fc82.31, 521-Architect): a feat printed as a Reaction, or a Free Action with a trigger, linked
  // as Reactive Strike is (the link is the rules); and the same kinds printed inside a feat, heritage or background
  // (feat.abilities: Draconic Salvation), copied whole, as they have no entry to link to. pfsrd2 lists a triggered free
  // action among a creature's reactions too. Not a person's own record (its json is theirs), and not one crossed out
  // whole (its own row stays, struck through). By level, name and application path; class features add to the list.
  const reacts = (a) => a?.action_type?.name === 'Reaction' || (a?.action_type?.name === 'Free Action' && typeof a.trigger === 'string' && a.trigger.trim() !== '');
  // A class feature's are in its class's record, under the feature's name (fc82.41: Debilitating Strike).
  const bodyOf = (a) => (a.record.type === 'class_feature' ? [applications.find((x) => x.record.type === 'class' && x.record.json?.['entry-id'] === a.record.class?.entry_id)?.record.json.class?.features].flat().find((f) => f?.name === a.record.feature)
    : a.record.json?.[a.record.type]);
  const printed = applications.filter((a) => ['feat', 'heritage', 'background', 'class_feature'].includes(a.record.type) && !a.user && !crossedOut.has(a.path) && bodyOf(a))
    .sort((a, b) => a.level - b.level || cmp(a.record.name ?? '', b.record.name ?? '') || cmp(a.path, b.path));
  for (const a of printed) {
    const { json } = a.record;
    const body = bodyOf(a);
    if (a.record.type === 'feat' && reacts(body) && Number.isInteger(json.aonid) && !unnamed(json)) {
      react(`Feats:${json.aonid}`, section('ability', { name: json.name.trim(), ability_type: 'reactive', action_type: section('action_type', { name: body.action_type.name }),
        links: [{ alt: json.name.trim(), aonid: json.aonid, 'game-obj': 'Feats', name: json.name.trim(), type: 'link' }] }), [a.path]);
    }
    for (const x of (Array.isArray(body.abilities) ? body.abilities : []).filter((x) => reacts(x) && !unnamed(x))) {
      // One that links to its action's own entry is that link, as Reactive Strike's is.
      if (a.record.type === 'class_feature' && LINKED.includes(x.link?.['game-obj']) && Number.isInteger(x.link.aonid)) {
        react(`${x.link['game-obj']}:${x.link.aonid}`, section('ability', { name: x.name.trim(), ability_type: 'reactive', action_type: section('action_type', { name: x.action_type.name }),
          links: [{ alt: x.name.trim(), aonid: x.link.aonid, 'game-obj': x.link['game-obj'], name: x.name.trim(), type: 'link' }] }), [a.path]);
        continue;
      }
      const row = { ...JSON.parse(JSON.stringify(x)), ability_type: 'reactive' };
      react(JSON.stringify(row), row, [a.path]);
    }
  }
  const reactions = [...reactive.values()];
  if (reactions.length) (sb.defense.reactive_abilities ??= []).push(...reactions.map((r) => r.row));

  // Automatic abilities (fc82.14, 521-Architect): rules that change no number, on the sheet where a printed creature has
  // them. Each { id, name } with a link (aonid, game_obj), its text, or printed: true, the text of the printed ability of
  // that name on the record that adds it, a class feature's own, or a class archetype's section. on: 'hitpoints' puts it on the Hit Points line (void healing). After chain and
  // wood's abilities, whose paths keep their indexes. A bad entry is skipped and reported.
  const autos = { hitpoints: [], defense: [] };
  const seen = new Set();
  for (const e of result.held?.['abilities.automatic'] ?? []) {
    const link = e.aonid !== undefined || e.game_obj !== undefined;
    const from = e.printed === true ? (e.sources ?? []).map((src) => applications.find((a) => a.path === src.slice(src.lastIndexOf('@') + 1)))
      .map((a) => a && [...(bodyOf(a)?.abilities ?? []), ...(a.record.type === 'class_feature' ? [bodyOf(a)] : a.record.type === 'archetype' ? bodyOf(a)?.sections ?? [] : [])].find((x) => x?.name === e.name && typeof x.text === 'string')).find(Boolean) : undefined;
    const why = unnamed(e) ? 'no name' : ![undefined, 'hitpoints'].includes(e.on) ? 'no known place'
      : link && !LINKED.includes(e.game_obj) ? 'no known game_obj' : link && !Number.isInteger(e.aonid) ? 'no aonid'
        : e.printed === true && !from ? 'no printed ability' : !link && !from && (typeof e.text !== 'string' || !e.text.trim()) ? 'no text' : undefined;
    if (why) { skipped.push({ list: 'abilities.automatic', id: e.id, why }); continue; }
    const name = e.name.trim();
    const text = from?.text ?? (typeof e.text === 'string' && e.text.trim() ? e.text.trim() : undefined);
    // One ability from two sources is written once: the same place and link, or the same place, name and text.
    const key = JSON.stringify([e.on ?? 'defense', link ? [e.game_obj, e.aonid] : [name, text]]);
    if (seen.has(key)) continue;
    seen.add(key);
    const links = [...(link ? [{ alt: name, aonid: e.aonid, 'game-obj': e.game_obj, name, type: 'link' }] : []), ...(from?.links ?? []).map((l) => ({ ...l }))];
    autos[e.on ?? 'defense'].push(section('ability', { name, ability_type: 'automatic', ...(text ? { text } : {}), ...(links.length ? { links } : {}) }));
  }
  if (autos.hitpoints.length) (sb.defense.hitpoints[0].automatic_abilities ??= []).push(...autos.hitpoints);
  if (autos.defense.length) (sb.defense.automatic_abilities ??= []).push(...autos.defense);

  // A shield adds AC only while raised: an AC note, as on a creature (the first shield equipped).
  const shield = equipped.find((a) => gearKind(a.record.json) === 'shield');
  const bonus = shield?.record.json.stat_block.defense?.ac_bonus?.bonus_value;
  const ac = [...situations('ac').map((x) => note(x)), ...(Number.isFinite(bonus) && !result.form ? [raisedNote(sb.defense.ac.value + bonus + (/buckler/i.test(shield.record.json.name ?? '') ? value('shields.buckler') : 0))] : [])];
  if (ac.length) sb.defense.ac.modifiers = ac;
  const perception = situations('perception');
  if (perception.length) sb.senses.perception.modifiers = perception.map((x) => note(x));
  // Saves: one source giving all three the same value and label is "to all saves"; anything else is the one save's.
  const SAVES = [['fort', 'saves.fortitude'], ['ref', 'saves.reflex'], ['will', 'saves.will']];
  const bySave = SAVES.map(([, n]) => situations(n));
  const same = (x) => JSON.stringify([keyOf(x), x.value, x.type ?? null, x.sources]);
  const all = bySave[0].filter((x) => x.sources.length === 1 && bySave.every((list) => list.some((y) => same(y) === same(x))));
  if (all.length) sb.defense.saves.modifiers = all.map((x) => note(x, ' to all saves'));
  SAVES.forEach(([k], i) => {
    const own = bySave[i].filter((x) => !all.some((y) => same(y) === same(x)));
    if (own.length) sb.defense.saves[k].modifiers = own.map((x) => note(x));
  });
  // Skills (fc82.30, 521-Architect): every skill, trained or not, as a printed sheet lists them, so a printed bonus on an
  // untrained one shows; a Lore when it's trained (a Lore's node exists only then: a line on another is a bad_reference).
  // By name; a Lore by its label (doc 14 §2), else its id in title case. character.proficiencies.skills stays trained-only.
  const listedSkills = [...new Set([...Object.keys(SKILL_ATTRIBUTES), ...Object.keys(proficiencies.skills)])];
  sb.statistics.skills = listedSkills.map((s) => {
    const label = graph.explain(`rank.skills.${s}`).data?.label;
    const lines = situations(`skills.${s}`);
    return [s, section('skill', { name: label && label !== s ? label : title(s), value: value(`skills.${s}`), ...(lines.length ? { modifiers: lines.map((x) => note(x)) } : {}) })];
  }).sort(([, a], [, b]) => cmp(a.name, b.name)).map(([s, skill], i) => (place(`/stat_block/statistics/skills/${i}/value`, { node: `skills.${s}` }), skill));

  // paths: every number a node writes, by its pointer; the rest by the application it came from.
  for (const n of has) {
    const p = graph.pointer(n);
    if (p !== undefined && !p.startsWith('/stat_block/offense/speed/')) place(p, { node: n });
  }
  sb.offense.speed.movement.forEach((m, i) => place(`/stat_block/offense/speed/movement/${i}/value`, { node: m.movement_type === 'walk' ? 'speed' : `speed.${m.movement_type}` }));
  (sb.defense.hitpoints[0].resistances ?? []).forEach((r, i) => place(`/stat_block/defense/hitpoints/0/resistances/${i}/value`, { node: `resistances.${r.name}` }));
  (sb.defense.hitpoints[0].weaknesses ?? []).forEach((r, i) => place(`/stat_block/defense/hitpoints/0/weaknesses/${i}/value`, { node: `weaknesses.${r.name}` }));
  critical.forEach(([n, a]) => place(`/stat_block/defense/automatic_abilities/${sb.defense.automatic_abilities.indexOf(a)}/value`, { node: n }));
  const ranks = (o, pointer, node) => Object.entries(o).forEach(([k, v]) => (typeof v === 'object' ? ranks(v, `${pointer}/${k}`, `${node}.${k}`) : has.has(`${node}.${k}`) && place(`${pointer}/${k}`, { node: `${node}.${k}` })));
  ranks(doc.character.proficiencies, '/character/proficiencies', 'rank');
  for (const t of TOP) if (top[t]) place(`/character/${t}`, { app: top[t].path });
  if (top.ancestry) place('/stat_block/creature_type/size', { app: top.ancestry.path });
  const listed = (pointer, list) => list.forEach((app, i) => place(`${pointer}/${i}`, { app }));
  listed('/character/feats', featApps);
  listed('/character/given', givenApps.map((a) => a.path));
  listed('/character/class_features', featureApps);
  spellcasting.forEach(({ node, slots, collection }, i) => {
    extraSlots(node, slots ?? {}).forEach((e, j) => { const apps = [...new Set(e.sources.map((s) => s.slice(s.lastIndexOf('@') + 1)))].sort(); place(`/character/spellcasting/${i}/extra_slots/${j}`, { app: apps.length === 1 ? apps[0] : apps }); });
    for (const k of ['attack', 'dc', 'cantrips', ...(collection ? ['collection'] : [])]) if (has.has(`${node}.${k}`)) place(`/character/spellcasting/${i}/${k}`, { node: `${node}.${k}` });
    place(`/character/spellcasting/${i}/rank`, { node: `rank.${node}` });
    for (const r of Object.keys(slots ?? {})) place(`/character/spellcasting/${i}/slots/${r}`, { node: `${node}.slots.${r}` });
    const from = new Map((result.held?.[`${node}.learned`] ?? []).map((e) => [e.id, [...new Set(e.sources.map((s) => s.slice(s.lastIndexOf('@') + 1)))].sort()]));
    learnedOf(node).forEach((e, j) => { const apps = from.get(e.id); place(`/character/spellcasting/${i}/learned/${j}`, { app: apps.length === 1 ? apps[0] : apps }); });
  });
  listed('/character/subclasses', subclasses.map((s) => s.path));
  listed('/character/deities', deities.map((x) => x.path));
  listed('/stat_block/gear', equipped.map((a) => a.path));
  // A list entry names every application (or pick's step) that adds it: its sources are '<record>@<app>'.
  const appsOf = (list, id) => (result.held?.[list] ?? []).find((e) => e.id === id)?.sources.map((src) => src.slice(src.lastIndexOf('@') + 1));
  reactions.forEach(({ apps }, i) => {
    const list = [...apps].sort();
    if (list.length) place(`/stat_block/defense/reactive_abilities/${i}`, { app: list.length === 1 ? list[0] : list });
  });
  for (const [list, written, pointer] of [['traits', traitList, '/stat_block/creature_type/traits'],
    ['languages', languageList, '/stat_block/statistics/languages/languages'], ['senses', senseList, '/stat_block/senses/special_senses']]) {
    written.forEach(([id], i) => {
      const apps = [...new Set(appsOf(list, id) ?? [])].sort();
      if (apps.length) place(`${pointer}/${i}`, { app: apps.length === 1 ? apps[0] : apps });
    });
  }
  // rule (fc82.19, labs.md §3): on a number, the parts that count in it from an application a rule mark names, or from
  // one under it (what a homemade record grants), each { app, value } with the marked application; a rank's { app }.
  // Direct parts only: a homemade +1 to Dexterity marks Dexterity, not each save that reads it. A Strike's later
  // attacks follow the first. A host colours the number red until every app in rule is approved, then blue.
  // A crossed-out line isn't counted, so its mark reddens nothing else of the record (521-Architect, fc82.20).
  // An off_book mark (fc82.28) reddens only its own node, below.
  const marked = new Set((result.marks ?? []).filter((m) => m.kind === 'rule' && m.code !== 'crossed_out' && m.code !== 'off_book').flatMap((m) => [m.app, m.step, ...(m.apps ?? [])]).filter((x) => x !== undefined));
  const parentOf = new Map(applications.map((a) => [a.path, a.parent]));
  // Every marked application on the way up through parent, nearest first: a number stays red until all are approved
  // (521-Architect: a pick into a homemade record's slot needs the record approved too).
  const ruled = (app) => {
    const found = [];
    for (let at = app, seen = 0; at !== undefined && seen < 64; at = parentOf.get(at), seen++) if (marked.has(at)) found.push(at);
    return found;
  };
  const numbers = new Set([...has, ...graph.damages()]);
  if (marked.size) {
    const damageParts = new Map(); // a damage node's parts, once each
    for (const [pointer, p] of Object.entries(paths)) {
      if (p.companion !== undefined || !numbers.has(p.node)) continue; // a companion's node is in its own graph
      let parts;
      if (component.has(pointer)) {
        if (!damageParts.has(p.node)) damageParts.set(p.node, graph.parts(p.node));
        parts = damageParts.get(p.node).filter((x) => x.component === component.get(pointer));
      } else if (/\.map[23]$/.test(p.node)) {
        // A later attack: the first's parts, and its own but for the line that reads the first.
        const first = p.node.replace(/\.map[23]$/, '.attack');
        parts = [...graph.parts(first), ...graph.parts(p.node).filter((x) => x.from !== first)];
      } else parts = graph.parts(p.node);
      const seen = new Set();
      const rule = parts.flatMap(({ source, value, op }) => {
        const apps = ruled(source.slice(source.lastIndexOf('@') + 1));
        if (!apps.length || (value === undefined && seen.has(apps.join()))) return [];
        seen.add(apps.join());
        return [{ apps, ...(value !== undefined ? { value } : {}), ...(op ? { op } : {}) }];
      });
      if (rule.length) p.rule = rule;
    }
  }
  // off_book (fc82.28, 521-Architect): the parts of its own node that come from its application, and nothing else.
  for (const m of (result.marks ?? []).filter((x) => x.code === 'off_book' && numbers.has(x.node))) {
    const parts = graph.parts(m.node).filter(({ source }) => source.slice(source.lastIndexOf('@') + 1) === m.app);
    if (!parts.length) continue;
    for (const p of Object.values(paths).filter((x) => x.node === m.node && x.companion === undefined)) {
      p.rule = [...(p.rule ?? []).filter((x) => !(x.apps.length === 1 && x.apps[0] === m.app)), ...parts.map(({ value }) => ({ apps: [m.app], ...(value !== undefined ? { value } : {}) }))];
    }
  }
  // A part of an application crossed out whole (a feat, a class feature, a Strike and its numbers) says so: crossed, the step.
  const whole = new Map((result.crossed ?? []).filter((c) => c.line === undefined).map((c) => [c.app, c.step]));
  for (const p of Object.values(paths)) if (typeof p.app === 'string' && whole.has(p.app)) p.crossed = whole.get(p.app);
  // paths isn't in the exported file, so a cross step's own entry names its Strikes there (521-Architect, fc82.110).
  for (const c of doc.character?.crossed ?? []) {
    const strikes = doc.stat_block.offense.offensive_actions.map((_, i) => `/stat_block/offense/offensive_actions/${i}`).filter((at) => paths[at]?.crossed === c.step);
    if (strikes.length) c.strikes = strikes;
  }
  return { json: doc, paths: Object.fromEntries(Object.entries(paths).sort(([a], [b]) => cmp(a, b))), components, skipped };
}

// The build's traits and senses with a battle form's: one you have keeps your entry, unless the form's reaches further.
function inForm(held = {}, form) {
  const source = activeSource(form.active);
  const add = (have = [], more) => [...have.filter((e) => !more.some((m) => m.id === e.id && (m.range ?? 0) > (e.range ?? 0) && e.range !== undefined)),
    ...more.filter((m) => !have.some((e) => e.id === m.id && !(e.range !== undefined && (m.range ?? 0) > e.range))).map((m) => ({ ...m, sources: [source] }))];
  return { ...held, traits: add(held.traits, form.traits), senses: add(held.senses, form.senses) };
}

// An entry of switches.situations as a key; and whether it's the one switch an owner and its companion share, since it's the same prey.
const entryKey = (k) => switchKey(k.against !== undefined ? { against: k.against } : { situation: k.situation });
const isShared = (k) => typeof k?.against === 'string' && k.against.trim().toLowerCase() === HUNTED_PREY;
// The sheet for play (fc82.21, 521-Architect's design on the bead): play(result, { on, off }) -> { drawn, paths, switches }.
// on: switches to count, { against: label } or { situation: label }; off: damage types to switch off on every Strike.
// drawn has the document's shape, written by the same writer from a view, so texts made from numbers follow; it is
// never exported (characterDocument is always the default state). A Strike lists every component, off ones included:
// paths on its formula's pointer says why, off: { type } or { against | situation }, and a host draws it off and doesn't
// roll it. A number that differs from the default has paths[pointer].play = { from, parts }: what it was, and the keyed
// lines that count in it directly (empty when the change came through another number). switches lists the situations
// that reach this sheet, every damage type on its Strikes, and unused: what was passed that isn't on it, which changes
// nothing (a host keeps it, so drawing the sword again restores the switch). A toggle runs no replay: keep build()'s
// result and call play() again.
// conditions (fc82.29, 521-Architect): [{ name, value?, ...options }], as conditions.js's condition() takes them, applied
// as passed (gaining() is for the moment one is gained) to a copy of the graph, never build()'s. A condition's line in
// parts says condition: <key>; it is neither a switch nor a rule break. Off-guard { against } is a switch like any other.
// An unknown name throws.
// companions (fc82.73): each companion's own { on, off, conditions, active }, in character.companions' order, and switches.companions is
// each one's switches. "your hunted prey" is shared: the owner's on counts on both, and it's offered here if either reads it; in a
// companion's own on it's ignored.
// active (fc82.102): [{ id, ref, variant?, rank?, picks?, benefit?, together? }], the effects active now, in the order they started, with recordFor, the function build()
// takes. A part one changes says active: its id. switches.active has what each asks and does; one that doesn't count is in unused, with the reason.
export function play(result, { on: given = [], off = [], conditions = [], active = [], recordFor, companions = [], name, license } = {}) {
  if (!Array.isArray(given) || !Array.isArray(off) || !off.every((t) => typeof t === 'string')) throw new Error('play takes on: [switches] and off: [damage types]');
  if (!Array.isArray(conditions) || !conditions.every((c) => c !== null && typeof c === 'object' && typeof c.name === 'string')) {
    throw new Error('play takes conditions: [{ name, value?, ...options }]');
  }
  if (!Array.isArray(companions) || !companions.every((c) => c !== null && typeof c === 'object' && !Array.isArray(c) && ['on', 'off', 'conditions', 'active'].every((k) => c[k] === undefined || Array.isArray(c[k])))) throw new Error('play takes companions: [{ on, off, conditions, active }]');
  const loaded = [];
  let bound;
  const listed = new Set();
  for (const { name: cname, value, ...options } of conditions) {
    // Once each: a creature has one value of a condition (off-guard to different creatures is one each).
    const { key } = conditionInfo(cname);
    const once = `${key}\u0000${options.against ?? ''}`;
    if (listed.has(once)) throw new Error(`${key} is listed twice${options.against !== undefined ? ` against ${options.against}` : ''}`);
    listed.add(once);
    if (key === CURSEBOUND) bound = { value };
    else loaded.push(condition(cname, value, options, { nodes: 'character' }));
  }
  // The oracular curse (fc82.98.7, 521-Architect): the mystery's lines, while it and the curse are on the character. On any other, cursebound is unused.
  const crossed = new Set((result.crossed ?? []).filter((c) => c.line === undefined).map((c) => c.app));
  const max = result.graph.hasNode('cursebound.max') ? result.graph.resolve('cursebound.max') : 0;
  const lines = max > 0 ? result.applications.find((a) => Array.isArray(a.record.cursebound) && !a.ended && !crossed.has(a.path))?.record.cursebound : undefined;
  // Only a switch's key is read, so a host can pass back switches.situations entries ({ against, on, sources }) as they
  // are (review of #134). Anything else still fails view()'s check.
  const on = given.map((k) => (k !== null && typeof k === 'object' && !Array.isArray(k) && ('against' in k) !== ('situation' in k)
    ? ('against' in k ? { against: k.against } : { situation: k.situation }) : k));
  const base = result.graph;
  if (lines && bound) loaded.push(...curse(lines, bound.value, base.view(on))); // last, so on a tie the host's own clumsy is the one that counts
  // A condition's source -> { condition: its key }, with as: the one the curse comes through.
  const bySource = new Map(loaded.map((o) => { const [key, as] = o.id.split(':').slice(2); return [o.id, { condition: key, ...(as ? { as } : {}) }]; }));
  const effects = activeEffects(active, recordFor, base, { conditions: [...bySource.keys()],
    // Whose Strikes are on the sheet: not one crossed out or ended, nor a Fist another attack replaces.
    strikers: result.applications.filter((a) => a.record.strikes && !a.ended && !crossed.has(a.path) && !(typeof a.via?.shown_while === 'string' && !(base.hasNode(a.via.shown_while) && base.resolve(a.via.shown_while) > 0))).map((a) => a.path) });
  const { form } = effects;
  for (const { id } of effects.entries) bySource.set(activeSource(id), { active: id });
  loaded.push(...effects.loaded);
  const now = loaded.length || effects.strikes.length ? base.copy() : base;
  for (const s of effects.strikes) now.load(s.record, CONDITION_MODULES(), { app: s.path });
  for (const o of loaded) now.load(o, CONDITION_MODULES());
  const view = now.view(on);
  const theirs = []; // each companion's switches
  const { json: drawn, paths, components } = write(effects.strikes.length || form ? { ...result, applications: [...result.applications, ...effects.strikes], ...(form ? { form, held: inForm(result.held, form) } : {}) } : result, { name, license }, view, true, (own, opts, i) => {
    const mine = companions[i] ?? {};
    const sheet = play(own, { ...opts, off: mine.off, conditions: mine.conditions, active: mine.active, recordFor, on: [...(mine.on ?? []).filter((k) => !isShared(k)), ...on.filter(isShared)] });
    theirs[i] = sheet.switches;
    return { json: sheet.drawn, paths: sheet.paths, form: sheet.drawn.character?.form && { ...sheet.drawn.character.form, size: sheet.drawn.stat_block.creature_type.size } };
  });
  // A battle form: the Strikes on the sheet are the form's, and yours stay, switched off. Casting, speaking and hands as the polymorph trait has them.
  if (form) {
    drawn.character.form = { active: form.active, name: form.name, reach: form.reach, cast: false, speak: false, hands: false, activate: false };
    drawn.stat_block.offense.offensive_actions.forEach((a, i) => {
      const at = `/stat_block/offense/offensive_actions/${i}`;
      if (a.offensive_action_type === 'attack' && !String(paths[at]?.app).startsWith(`active/${form.active}/`)) paths[at].off = { active: form.active };
    });
  }
  const offTypes = new Set(off);
  // A condition's line worth 0 (a finesse attack's that the other attribute escapes) isn't a reason.
  const keyed = (x) => x.against !== undefined || x.situation !== undefined || (bySource.has(x.source) && x.value !== 0);
  const line = ({ source, value, against, situation }) => ({ source, value, ...bySource.get(source),
    ...(against !== undefined ? { against } : situation !== undefined ? { situation } : {}) });
  for (const { pointer, c } of components) {
    if (offTypes.has(c.type)) paths[pointer].off = { type: c.type };
    else if (c.off) paths[pointer].off = sw(c);
  }
  // Numbers by node: a Speed's row can appear only in the view, so its default is the node's.
  const numbers = new Set(base.names());
  for (const p of Object.values(paths)) {
    if (p.companion !== undefined || !numbers.has(p.node)) continue;
    const was = base.resolve(p.node);
    if (view.resolve(p.node) !== was) p.play = { from: was, parts: view.parts(p.node).filter(keyed).map(line) };
  }
  const defaults = new Map(); // damage node -> [its default components, its parts in the view]
  for (const { pointer, node, i, c } of components) {
    if (!base.hasNode(`${node}.0.count`)) continue; // a Strike an active effect gives: nothing to compare with
    if (!defaults.has(node)) defaults.set(node, [base.explain(node).components, view.parts(node)]);
    const [was, parts] = defaults.get(node);
    if (c.formula !== was[i].formula) paths[pointer].play = { from: was[i].formula, parts: parts.filter((x) => x.component === i && keyed(x) && x.value !== undefined).map(line) };
  }
  // The situations whose lines reach a number or Strike on this sheet, or a Speed or resistance it could show.
  // A crossed-out Strike offers none (fc82.20).
  const sheet = new Set(Object.values(paths).filter((p) => p.crossed === undefined && p.companion === undefined).map((p) => p.node).filter((n) => n !== undefined));
  // The land Speed too: its row is left out at 0 when another Speed shows (521-Architect on #134).
  for (const n of numbers) if (n === 'speed' || n.startsWith('speed.') || n.startsWith('resistances.')) sheet.add(n);
  const passed = new Set(on.map(switchKey));
  const found = now.switches([...sheet]);
  for (const { sources, on: _, ...k } of theirs.flatMap((s) => s.situations).filter(isShared)) {
    const same = found.find((f) => entryKey(f) === entryKey(k));
    if (same) same.sources = [...new Set([...same.sources, ...sources])].sort();
    else found.push({ ...k, sources });
  }
  const situations = found.sort((a, b) => cmp(entryKey(a), entryKey(b))).map(({ sources, ...k }) => ({ ...k, on: passed.has(switchKey(k)), sources }));
  const offered = new Set(situations.map(({ sources, on: _, ...k }) => switchKey(k)));
  const types = [...new Set(components.filter(({ pointer }) => paths[pointer].crossed === undefined).map(({ c }) => c.type))].sort();
  // Each once: by switch, then by type.
  const unusedKeys = new Map();
  for (const k of on) if (!offered.has(switchKey(k)) && !unusedKeys.has(switchKey(k))) unusedKeys.set(switchKey(k), k);
  const unused = [...unusedKeys.values(), ...(bound && !lines ? [{ condition: CURSEBOUND }] : []), ...effects.unused, ...new Set(off.filter((t) => !types.includes(t)))].map((x) => (typeof x === 'string' ? { type: x } : { ...x }))
    .sort((a, b) => cmp(JSON.stringify(a), JSON.stringify(b)));
  return { drawn, paths, switches: { situations, damage_types: types.map((type) => ({ type, on: !offTypes.has(type) })), unused, ...(lines ? { cursebound: { max, value: bound?.value ?? 0 } } : {}), ...(active.length ? { active: effects.entries } : {}),
    ...(theirs.length ? { companions: theirs.map((s) => ({ ...s, situations: s.situations.filter((k) => !isShared(k)), unused: s.unused.filter((k) => !isShared(k)) })) } : {}) } };
}

// The value a character gains a condition at (fc82.29, 521-Architect): the value printed, plus the condition_gained.<key>
// lines (Bravery's -1 to frightened), never below 0; 0 means it isn't gained. A host calls it when the condition is
// gained and keeps what it returns; play() applies a value as passed. A condition without a value comes back as it was.
export function gaining(result, name, value) {
  const { key, valued } = conditionInfo(name);
  if (!valued) return { value, changes: [] };
  if (!Number.isInteger(value) || value < 0) throw new Error(`${key} needs a whole number value of 0 or more, got ${value}`);
  const node = `condition_gained.${key}`;
  if (!result.graph.hasNode(node)) return { value, changes: [] };
  const changes = result.graph.parts(node).filter((p) => p.value).map(({ source, value: v }) => ({ source, value: v }));
  return { value: Math.max(0, value + result.graph.resolve(node)), changes };
}
