// The character document (format 0.1, labs.md §7 and §13 step 3; doc 14, step 4 PR 4): build()'s result written as
// a pf2e stat block plus the character section. The wrappers are fixed here; the facts (size, traits, languages,
// sources) come from the published records the applications carry (record.json); the numbers come from the graph.
// Every list is in a fixed order, whatever order the steps were stored in.
import { gearEntry, gearKind, modeKind, raisedNote, shieldStats, strikeLabel, strikeTraits } from './apply.js';
import { RARITY } from './records.js';
import { RESISTANCES, SPEEDS } from './rules.js';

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
const section = (subtype, rest = {}) => ({ ...rest, subtype, type: 'stat_block_section' });
const title = (id) => id.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
// Names by name, Common first (languages).
const byName = (first) => (a, b) => (b.name === first) - (a.name === first) || cmp(a.name, b.name);

// The ref the character section shows: a published ref as the step had it, or a user-written record's { name, lab }.
const refOf = (a) => (a.ref?.lab ? { name: a.record.name ?? a.ref.json?.name, lab: a.ref.lab } : a.ref);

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

export function characterDocument(result, { name, license } = {}) {
  const { graph, applications, picks } = result;
  const has = new Set(graph.names());
  const value = (n) => (has.has(n) ? graph.resolve(n) : 0);
  // The application answering root/<slot>: the smallest step id if a slot was answered twice (marked by build()).
  const top = Object.fromEntries(TOP.map((t) => [t, applications.filter((a) => a.slot === `root/${t}`).sort((a, b) => cmp(a.path, b.path))[0]]));
  const ancestry = top.ancestry?.record.json?.ancestry ?? {};
  const size = sizeOf(top.ancestry, ancestry, picks);

  const sources = [];
  for (const t of TOP) {
    for (const s of top[t]?.record.json?.sources ?? []) if (!sources.some((o) => o.name === s.name && o.page === s.page)) sources.push(s);
  }
  // Traits, languages and senses: the build's lists (fc82.2), each entry by its printed name, else its id in title case.
  const held = (list) => (result.held?.[list] ?? []).map((e) => e.name ?? title(e.id));
  const traits = held('traits').filter((t) => !RARITY.has(t.toLowerCase())).map((t) => ({ name: t, type: 'trait' }));
  const languages = held('languages').map((l) => section('language', { name: l })).sort(byName('Common'));
  // The strongest of a vision family shows; held keeps every entry.
  const ids = new Set((result.held?.senses ?? []).map((e) => e.id));
  const weaker = { low_light_vision: ['darkvision', 'greater_darkvision'], darkvision: ['greater_darkvision'] };
  const senses = (result.held?.senses ?? []).filter((e) => !(weaker[e.id] ?? []).some((w) => ids.has(w)))
    .map((e) => section('ability', {
      name: e.name ?? title(e.id), ability_type: 'special_sense',
      // As monsters in pfsrd2-data write "imprecise scent 30 feet": acuity a modifier, range in feet.
      ...(typeof e.acuity === 'string' ? { modifiers: [section('modifier', { name: e.acuity })] } : {}),
      ...(Number.isFinite(e.range) ? { range: section('range', { range: e.range, text: `${e.range} feet`, unit: 'feet' }) } : {}),
    }));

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

  const key = picks.filter((p) => p.slot.endsWith('/key-attribute')).sort((a, b) => cmp(a.step, b.step))[0];
  const character = {
    ...Object.fromEntries(TOP.map((t) => [t, top[t] ? refOf(top[t]) : null])),
    key_attribute: key?.value ?? null,
    class_dc: 0,
    proficiencies,
    attribute_boosts: picks.filter((p) => (p.choice.effects ?? []).some((e) => e.target === 'boosts.{pick}'))
      .map((p) => ({ level: p.level, slot: p.slot, attribute: p.value }))
      .sort((a, b) => a.level - b.level || cmp(a.slot, b.slot) || ATTRIBUTES.indexOf(a.attribute) - ATTRIBUTES.indexOf(b.attribute)),
    feats: applications.filter((a) => a.record.type === 'feat')
      .map((a) => ({ level: a.level, kind: KINDS.includes(a.via?.feat_kind) ? a.via.feat_kind : 'bonus', slot: a.slot, feat: refOf(a), path: a.path }))
      .sort((a, b) => a.level - b.level || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || cmp(a.slot, b.slot) || cmp(a.path, b.path)).map(({ path, ...f }) => f),
    class_features: applications.filter((a) => a.record.type === 'class_feature')
      .map((a) => ({ level: a.level, slot: a.slot, name: a.record.name, path: a.path }))
      .sort((a, b) => a.level - b.level || cmp(a.slot, b.slot) || cmp(a.path, b.path)).map(({ path, ...f }) => f),
  };

  const doc = graph.applyTo({ name, type: 'character', ...(license ? { license } : {}), stat_block, character });
  const sb = doc.stat_block;
  for (const m of sb.offense.speed.movement) m.name = `${m.value} feet`;
  // Other Speeds and resistances (fc82.6), as pfsrd2-data writes a monster's: "climb 20 feet"; cold 1 under hitpoints.
  for (const s of SPEEDS) if (value(`speed.${s}`) > 0) sb.offense.speed.movement.push(section('speed', { movement_type: s, name: `${s} ${value(`speed.${s}`)} feet`, value: value(`speed.${s}`) }));
  // No land Speed (an aquatic animal's) is no walk entry, as pfsrd2-data writes a swimming monster's.
  if (sb.offense.speed.movement.length > 1 && sb.offense.speed.movement[0].value <= 0) sb.offense.speed.movement.shift();
  const resistances = RESISTANCES.filter((r) => value(`resistances.${r}`) > 0).map((r) => section('resistance', { name: r, value: value(`resistances.${r}`) }));
  if (resistances.length) sb.defense.hitpoints[0].resistances = resistances;

  // Gear: everything equipped (an equip step's application) that has a published record, by step id. Strikes: every
  // application whose overlay lists them, equipped or granted (a heritage's claws), by application path (so by the
  // step that brought it, a grant under its record's step), then the overlay's order
  // (strikes: { <id>: { mode, kind } }). The printed parts come from the published record, the numbers from its
  // nodes (doc 14 §1).
  const byPath = (a, b) => cmp(a.path, b.path);
  const equipped = applications.filter((a) => a.slot === undefined && a.path !== 'root' && a.record.json?.stat_block).sort(byPath);
  for (const a of equipped) {
    const entry = gearEntry(a.record.json);
    if (gearKind(a.record.json) === 'shield' && shieldStats(a.record.json).length) entry.modifiers = shieldStats(a.record.json);
    sb.gear.push(entry);
  }
  for (const a of applications.filter((x) => x.record.strikes).sort(byPath)) {
    // A grant shown only while a node is above 0 and nothing else applies its record (the root's Fist, which an
    // animal attack replaces, or a picked Fist repeats).
    if (typeof a.via?.shown_while === 'string' && (value(a.via.shown_while) <= 0 || applications.some((b) => b !== a && b.record.id === a.record.id))) continue;
    const item = a.record.json;
    for (const [id, s] of Object.entries(a.record.strikes)) {
      const mode = (item?.stat_block?.offense?.weapon_modes ?? []).find((m) => m?.subtype === s?.mode);
      // A mistake in the overlay, not in the build: say so.
      if (!mode) throw new Error(`${a.record.id}: Strike ${id} uses weapon mode ${JSON.stringify(s?.mode)}, which ${item?.name ?? 'its published record'} lacks`);
      const at = modeKind(mode) === 'ranged' ? 'ranged' : s.kind ?? 'melee';
      const n = `strikes.${a.path}.${id}`;
      const label = strikeLabel(at);
      const damage = has.has(`${n}.damage.0.count`) ? graph.explain(`${n}.damage`).components.filter((c) => !c.passthrough) : [];
      sb.offense.offensive_actions.push(section('offensive_action', {
        name: label, offensive_action_type: 'attack',
        attack: section('attack', {
          name: label, attack_type: at, weapon: String(item.name).toLowerCase(),
          bonus: section('attack_bonus', { bonuses: ['attack', 'map2', 'map3'].map((k) => value(`${n}.${k}`)) }),
          // A component keeps its other fields (persistent, notes), as applyTo keeps an appended one's.
          damage: damage.map(({ formula, type, source, count, die, flat, ...rest }) => section('attack_damage', { ...rest, formula, damage_type: type })),
          traits: strikeTraits(item, mode, at),
        }),
      }));
    }
  }
  // A shield adds AC only while raised: an AC note, as on a creature (the first shield equipped).
  const shield = equipped.find((a) => gearKind(a.record.json) === 'shield');
  const bonus = shield?.record.json.stat_block.defense?.ac_bonus?.bonus_value;
  if (Number.isFinite(bonus)) sb.defense.ac.modifiers = [raisedNote(sb.defense.ac.value + bonus)];
  // Skills: trained or better, by name; a Lore by its label (doc 14 §2), else its id in title case.
  sb.statistics.skills = Object.keys(proficiencies.skills).map((s) => {
    const label = graph.explain(`rank.skills.${s}`).data?.label;
    return section('skill', { name: label && label !== s ? label : title(s), value: value(`skills.${s}`) });
  }).sort((a, b) => cmp(a.name, b.name));
  return doc;
}
