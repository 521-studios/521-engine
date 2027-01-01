// Monster Lab steps on a pfsrd2 creature document (521-architect monster-lab.md §1-2).
// Targets are JSON Pointers in which a list item is written @<lab_id>, never by index.
// applyStep never changes its input and never throws for a step it can't apply.
import { DAG, Registry } from '../src/index.js';
import { ARMOR_RESISTANCE_RUNES, LEGACY_PROPERTY_RUNE_DAMAGE, PF2E_STACKING, PROPERTY_RUNE_DAMAGE, RANKS, RESISTANCES, ROAD_MAPS, SKILL_ATTRIBUTES } from './rules.js';
import { MODULES } from './modules.js';
import { convertCreature } from './convert.js';
import { TABLES } from './tables.js';
import { WEAPONS } from './weapons.js';
import { averageDamage, defaultRank, isMarked, isScaled, moveAcNotes, moveKnowledgeDcs, moveKnowledgeTypes, moveLevelValues, proficiency, rate } from './level.js';
import { isBomb } from './bombs.js';

const copy = (v) => JSON.parse(JSON.stringify(v));
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const slugOf = (item) => {
  const s = [item.name, item.damage_type, item.effect, item.type].find((v) => typeof v === 'string' && v !== '') ?? '';
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
};

// Every array of objects is an item list; each item without a lab_id gets <origin>.<slug>.<nth>.
export function tagItems(doc, origin) {
  const out = copy(doc);
  const walk = (v) => {
    if (Array.isArray(v)) {
      const taken = new Set(v.filter(isObject).map((i) => i.lab_id));
      const nth = {};
      for (const item of v) {
        if (!isObject(item) || item.lab_id !== undefined) continue;
        const slug = slugOf(item);
        let id;
        do id = `${origin}.${slug}.${(nth[slug] = (nth[slug] ?? -1) + 1)}`; while (taken.has(id));
        item.lab_id = id;
      }
    }
    if (v !== null && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(out);
  return out;
}

export function untagItems(doc) {
  return JSON.parse(JSON.stringify(doc), (k, v) => (isObject(v) ? (({ lab_id, ...rest }) => rest)(v) : v));
}

const nameOf = (id) => {
  const slug = id.split('.').at(-2) ?? id;
  return slug.charAt(0).toUpperCase() + slug.slice(1).replaceAll('-', ' ');
};

function locate(doc, target) {
  if (typeof target !== 'string' || !target.startsWith('/')) return { status: 'failed', reason: `target must be a JSON Pointer, got ${target}` };
  const keys = target.split('/').slice(1).map((k) => k.replaceAll('~1', '/').replaceAll('~0', '~'));
  let parent = doc;
  const real = [];
  for (const [i, k] of keys.entries()) {
    const last = i === keys.length - 1;
    let key = k;
    if (k === '__proto__') return { status: 'failed', reason: `${target}: __proto__ is not a field` };
    if (Array.isArray(parent)) {
      const items = parent.some(isObject);
      if (k.startsWith('@')) {
        if (parent.length > 0 && !items) return { status: 'failed', reason: `${target}: ${k} names an item, but this list holds plain values` };
        key = parent.findIndex((x) => isObject(x) && x.lab_id === k.slice(1));
        if (key < 0) return { status: 'waiting', reason: `${nameOf(k.slice(1))}: no longer on the creature` };
      } else if (items) {
        return { status: 'failed', reason: `${target}: use the item's lab id (@<id>), not a position` };
      } else if (/^(0|[1-9]\d*)$/.test(k)) {
        key = Number(k);
        if (key >= parent.length) return { status: 'waiting', reason: `${target} is not on the creature` };
      } else {
        return { status: 'failed', reason: `${target}: ${k} is not a position` };
      }
    } else if (!isObject(parent)) {
      return { status: 'failed', reason: `${target}: /${real.join('/')} holds no fields` };
    } else if (!Object.hasOwn(parent, k) && !last) {
      const item = keys.slice(i + 1).find((x) => x.startsWith('@'));
      return { status: 'waiting', reason: item ? `${nameOf(item.slice(1))}: no longer on the creature` : `${target} is not on the creature` };
    }
    real.push(String(key).replaceAll('~', '~0').replaceAll('/', '~1'));
    if (last) return { parent, key, pointer: `/${real.join('/')}`, holder: holderOf(doc, real) };
    parent = parent[key];
  }
  return { status: 'failed', reason: 'target must name a value inside the creature' };
}

// The nearest object holding the target, for a roll note.
function holderOf(doc, real) {
  let holder = doc;
  let v = doc;
  for (const k of real.slice(0, -1)) {
    v = v[k.replaceAll('~1', '/').replaceAll('~0', '~')];
    if (isObject(v)) holder = v;
  }
  return holder;
}

// A number the engine models moves what is built on it; any other number is written as is.
function addToNumber(doc, pointer, value, source) {
  const obj = convertCreature(doc);
  const node = Object.entries(obj.nodes).find(([, n]) => n.pointer === pointer)?.[0];
  if (node === undefined) return undefined;
  // An edit sets the printed number itself, so a floor for penalties (a Speed's 5 feet) doesn't hold it up.
  delete obj.nodes[node].data?.min;
  const registry = new Registry();
  for (const [id, fn] of Object.entries(MODULES)) registry.addModule(id, fn);
  const dag = new DAG();
  dag.load(PF2E_STACKING);
  dag.load(obj, registry);
  dag.addModifier({ source, target: node, value });
  return dag.applyTo(doc);
}

const lower = (s) => String(s ?? '').toLowerCase();
const DICE = /^(\d+)d(\d+)([+-]\d+)?$/;
export const RARITIES = ['uncommon', 'rare', 'unique'];
const hasTrait = (traits, word) => (traits ?? []).some((t) => lower(t?.name).startsWith(word));
const strDamage = (kind, traits, str) => {
  if (kind === 'melee' || hasTrait(traits, 'thrown')) return str;
  if (hasTrait(traits, 'propulsive')) return str > 0 ? Math.floor(str / 2) : str;
  return 0;
};
// What armor adds to AC: its item bonus, less any Dex over its cap.
const armorAc = (item, dex) => {
  const { ac_bonus: bonus, dex_cap: cap } = item.stat_block.defense;
  return (bonus.bonus_value ?? 0) + (Number.isInteger(cap?.bonus_cap) && dex > cap.bonus_cap ? cap.bonus_cap - dex : 0);
};

function changeAc(out, delta, source) {
  const ac = out.stat_block?.defense?.ac;
  if (!Number.isFinite(ac?.value)) return { status: 'failed', reason: 'the creature has no AC to change' };
  const doc = addToNumber(out, '/stat_block/defense/ac/value', delta, source);
  follow(doc, '/stat_block/defense/ac/value', ac.value);
  return { doc, status: 'applied' };
}

// A shield adds AC only while raised, which a stat block prints as an AC note ('21 with shield raised'), and its
// Hardness, HP and BT go on its gear entry. A creature with a shield has Shield Block (Devon, 2026-12-23), as printed in
// pfsrd2-data (Bestiary pg. 344).
const REACTION = { name: 'Reaction', subtype: 'action_type', type: 'stat_block_section' };
const SHIELD_BLOCK = {
  ability_type: 'reactive', action_type: REACTION,
  links: [{ alt: 'Shield Block', aonid: 32, 'game-obj': 'MonsterAbilities', name: 'Shield Block', type: 'link' }],
  name: 'Shield Block', subtype: 'ability', type: 'stat_block_section',
  universal_monster_ability: {
    ability_type: 'universal_monster_ability', action_type: REACTION, aonid: 32, 'game-id': '853806d8ad49666fabbc332466cd96a2',
    'game-obj': 'MonsterAbilities', name: 'Shield Block', type: 'ability',
    trigger: 'The monster has its shield raised and takes damage from a physical attack.',
    effect: 'The monster snaps its shield into place to deflect a blow. The shield prevents the monster from taking an amount of damage up to the shield\u2019s Hardness. The monster and the shield each take any remaining damage, possibly breaking or destroying the shield.',
  },
};
const isShieldBlock = (a) => lower(a?.name) === 'shield block';
const RAISED = /^(-?\d+) with shield raised$/;
export const raisedNote = (n) => ({ name: `${n} with shield raised`, subtype: 'modifier', type: 'stat_block_section' });
function equipShield(out, item) {
  const ac = out.stat_block.defense?.ac;
  if (!Number.isFinite(ac?.value)) return { status: 'failed', reason: 'the creature has no AC to change' };
  const bonus = item.stat_block.defense.ac_bonus.bonus_value;
  if (!Number.isFinite(bonus)) return { status: 'failed', reason: `${item.name} has no shield bonus` };
  ac.modifiers = [...(ac.modifiers ?? []).filter((m) => !RAISED.test(m?.name)), raisedNote(ac.value + bonus)];
  const reactions = (out.stat_block.defense.reactive_abilities ??= []);
  if (!reactions.some(isShieldBlock)) reactions.push(copy(SHIELD_BLOCK));
  return { doc: out, status: 'applied' };
}
export const shieldStats = (item) => {
  const hp = item.stat_block.defense.hitpoints ?? {};
  return [['Hardness', hp.hardness], ['HP', hp.hp], ['BT', hp.break_threshold]].filter(([, v]) => Number.isFinite(v))
    .map(([k, v]) => ({ name: `${k} ${v}`, subtype: 'modifier', type: 'stat_block_section' }));
};
const isShieldGear = (g) => (g.links ?? []).some((l) => l?.['game-obj'] === 'Shields');
// ponytail: data bug 2cez links religious symbols and some poisons to Armor 22 (Gi); skip that link unless the
// entry is a gi. Remove once 2cez is fixed in pfsrd2-data.
const isArmorGear = (g) => (g.links ?? []).some((l) => l?.['game-obj'] === 'Armor'
  && !(String(l.aonid) === '22' && !/\bgi\b/i.test(g.name ?? '')));

// Runes. A printed gear entry names them ('+2 greater striking warhammer'); its Strike names only the base
// weapon, maybe after a property rune's word ('holy warhammer'). A composed item (data API /items/apply) carries
// potency and resilient as item bonuses, striking as dice_count, and property runes in stat_block.runes.
const TIER = { '': 1, greater: 2, major: 3, mythic: 4 };
function gearRunes(name) {
  let rest = lower(name).trim();
  const take = (re) => { const m = rest.match(re); if (m) rest = rest.slice(m[0].length); return m; };
  const potency = take(/^\+(\d+)\s+/);
  // Print also puts property runes first ('+2 fire resistant resilient hide'), so after a potency they're read anywhere before a
  // 'with'. What follows the last of them is the base.
  const read = (rune) => (potency ? new RegExp(`(?:^|\\s)(?:(greater|major|mythic)\\s+)?${rune}\\s+`) : new RegExp(`^(?:(greater|major|mythic)\\s+)?${rune}\\s+`)).exec(rest.split(/\s+with\s/)[0]);
  const [striking, resilient] = [read('striking'), read('resilient')];
  rest = rest.slice(Math.max(0, ...[striking, resilient].map((m) => (m ? m.index + m[0].length : 0))));
  return { base: rest.replace(/\s+with\s+\d+\s+\S+$/, ''), potency: potency ? Number(potency[1]) : 0, dice: striking ? 1 + TIER[striking[1] ?? ''] : 1, resilient: resilient ? TIER[resilient[1] ?? ''] : 0 };
}
// A Strike wields a gear weapon when one name ends with the other ('holy warhammer', 'composite shortbow'),
// ignoring a plural ('+1 daggers').
const wields = (weapon, base) => {
  const [w, b] = [lower(weapon), base].map((n) => n.trim().replace(/s$/, ''));
  return w !== '' && b !== '' && (w === b || w.endsWith(` ${b}`) || b.endsWith(` ${w}`));
};
const itemBonus = (mods, subtype) =>
  Math.max(0, ...(Array.isArray(mods) ? mods : []).filter((m) => m?.bonus_type === 'item' && m.subtype === subtype && Number.isFinite(m.bonus_value)).map((m) => m.bonus_value));
// A mode's own damage, without what a property rune's published effect added (fc82.81): each such entry has rune, the rune's
// name in lower case without its grade.
export const ownDamage = (mode) => (Array.isArray(mode?.damage) ? mode.damage : []).filter((d) => typeof d?.rune !== 'string');
export const runeEntries = (mode) => (Array.isArray(mode?.damage) ? mode.damage : []).filter((d) => typeof d?.rune === 'string');
export function itemRunes(item) {
  const sb = item.stat_block;
  if (sb.subtype !== 'shield' && sb.offense?.weapon_modes?.length) {
    const mode = sb.offense.weapon_modes.find(isObject) ?? {};
    const dice = ownDamage(mode)[0]?.dice_count;
    return { potency: itemBonus(mode.modifiers, 'attack'), dice: Number.isInteger(dice) && dice > 0 ? dice : 1, resilient: 0 };
  }
  // Not a weapon: armor or a shield, or a character's plain gear (a backpack), which has no defense.
  return { potency: itemBonus(sb.defense?.modifiers, 'ac'), dice: 1, resilient: itemBonus(sb.defense?.modifiers, 'save') };
}
const GRADES = 'lesser|moderate|greater|major|true';
// A composed item's property runes (data API /items/apply records them in stat_block.runes), lowercased.
// The catalog names a grade after the rune ('Flaming (Greater)'); printed gear puts it first ('greater flaming').
const runeWords = (r) => lower(r.name).trim().replace(new RegExp(`^(.+) \\((${GRADES})\\)$`), '$2 $1');
export const propertyRunes = (item) => propertyRuneEntries(item).map((r) => r.name);
// The same runes with what the crafter chose (data API item apply's choices, bd 3lz7g) and the rune's own edition, which an item
// composed before 2027 lacks: each { name, choices?, edition? } (fc82.28).
export const propertyRuneEntries = (item) => (Array.isArray(item.stat_block.runes) ? item.stat_block.runes : [])
  .filter((r) => r?.form === 'property' && typeof r.name === 'string')
  .map((r) => ({ name: runeWords(r), ...(isObject(r.choices) ? { choices: r.choices } : {}), ...(typeof r.edition === 'string' ? { edition: r.edition } : {}) }));
export const baseRune = (name) => name.replace(new RegExp(`^(?:${GRADES}) `), '');
// Own keys only, so a rune named 'constructor' adds nothing. A rune and its greater form count once. A mode's rune entry
// counts only where the table doesn't have its rune already.
const runeDamage = (item, mode, edition) => {
  const table = edition === 'legacy' ? LEGACY_PROPERTY_RUNE_DAMAGE : PROPERTY_RUNE_DAMAGE;
  const tabled = [...new Set(propertyRunes(item).map(baseRune))].filter((r) => Object.prototype.hasOwnProperty.call(table, r));
  return [...tabled.map((r) => table[r]), ...runeEntries(mode).filter((d) => !tabled.includes(d.rune) && typeof d.formula === 'string').map(({ rune: _, dice_count: _c, die_size: _s, ...d }) => copy(d))];
};
const tier = (n, word) => (n > 0 ? `${['', '', 'greater ', 'major ', 'mythic '][n] ?? ''}${word} ` : '');

// The resistances an armor's runes give (xg2kh), each { type, value }: energy-resistant and energy-absorbing give 5, or 10 when
// greater, to the type chosen when the rune was made. One with none chosen gives nothing.
const runeResist = (kind, greater, type) => {
  const t = lower(type).trim();
  return Object.hasOwn(ARMOR_RESISTANCE_RUNES, kind) && RESISTANCES.includes(t) ? [{ type: t, value: ARMOR_RESISTANCE_RUNES[kind][greater ? 'greater' : 'value'] }] : [];
};
const itemResists = (item) => propertyRuneEntries(item).flatMap(({ name, choices }) => runeResist(baseRune(name), baseRune(name) !== name, choices?.damage_type));
// A printed line's name has the type ('+1 cold-resistant leather armor', '+2 greater fire resistant hide', 'lightning-resistant').
const printedResists = (line) => [...lower(line.name).matchAll(/(?:^|\s)(greater\s+)?(acid|cold|electricity|lightning|fire)[- ]resistant(?=\s)/g)]
  .flatMap(([, greater, type]) => runeResist('energy-resistant', greater, type === 'lightning' ? 'electricity' : type));
// An equipped line's has the rune, and its data what was chosen for each.
// ponytail: one with no type chosen beside one with it can't be told apart, so neither counts when such a suit becomes the counted one.
const lineResists = (line) => {
  const names = [...lower(line.name).matchAll(/(?:^|\s)(greater\s+)?(energy-(?:resistant|absorbing))(?=\s)/g)];
  const types = listOr(line.runes).map((r) => r?.choices?.damage_type).filter((t) => t !== undefined);
  return [...printedResists(line), ...(names.length === types.length ? names.flatMap(([, greater, kind], i) => runeResist(kind, greater, types[i])) : [])];
};
// Only the highest of two resistances applies (Player Core p. 408), never the sum. The row a rune's resistance is on says so in
// armor, { value, was? } (521-Architect): was is the creature's own number, none on a row the armor added, and the row's value
// is the higher. A row with words of its own ('except silver') is another resistance.
const plainResist = (r, type) => isObject(r) && lower(r.name) === type && Number.isFinite(r.value) && !listOr(r.modifiers).length;
const withArmor = ({ value, was }) => Math.max(value, was ?? 0);
function addResists(sb, resists) {
  const pool = sb.defense?.hitpoints?.[0];
  if (!isObject(pool) || !Array.isArray(pool.resistances ?? [])) return;
  liftResists(sb); // what a suit whose gear line was removed by hand left
  for (const type of new Set(resists.map((r) => r.type))) {
    const value = Math.max(...resists.filter((r) => r.type === type).map((r) => r.value));
    const rows = (pool.resistances ??= []);
    const row = rows.find((r) => plainResist(r, type));
    if (row) {
      row.armor = { value, was: row.value };
      row.value = withArmor(row.armor);
      continue;
    }
    const next = rows.findIndex((r) => lower(r?.name) > type);
    rows.splice(next < 0 ? rows.length : next, 0, { armor: { value }, name: type, subtype: 'resistance', type: 'stat_block_section', value });
  }
}
// Takes the armor's part off each row that has one, and returns what puts it back: each { at, type, value, row? }, row when it's
// off the list. A number the mark doesn't give was changed since: it's the GM's, and stays. The rows still (each { type, value },
// a printed suit's) come off the list whole.
function liftResists(sb, still = []) {
  const rows = sb?.defense?.hitpoints?.[0]?.resistances;
  if (!Array.isArray(rows)) return [];
  const lifted = [];
  const kept = rows.filter((row, at) => {
    const type = lower(row?.name);
    if (!isObject(row?.armor)) {
      if (!still.some((r) => r.type === type && plainResist(row, type) && r.value === row.value)) return true;
      lifted.push({ at, type, row });
      return false;
    }
    const { value, was } = row.armor;
    if (row.value !== withArmor(row.armor)) { delete row.armor; return true; }
    if (was === undefined) { lifted.push({ at, type, row }); return false; }
    lifted.push({ at, type, value });
    row.value = was;
    delete row.armor;
    return true;
  });
  rows.splice(0, rows.length, ...kept);
  return lifted;
}
function putBackResists(sb, lifted) {
  const rows = sb.defense?.hitpoints?.[0]?.resistances;
  for (const { at, value, row } of lifted) {
    if (row) { rows.splice(at, 0, row); continue; }
    rows[at].armor = { value, was: rows[at].value };
    rows[at].value = withArmor(rows[at].armor);
  }
}
// Armor off. A printed suit's resistance has no mark, and is taken as the armor's when it's the number the rune gives, as on six
// of the seven such creatures that print one; the step's notes say so.
function dropResists(sb, printed) {
  const pool = sb.defense?.hitpoints?.[0];
  if (!Array.isArray(pool?.resistances) || !pool.resistances.length) return [];
  const marked = new Set(liftResists(sb).map((l) => l.type));
  const gone = liftResists(sb, printed.filter((r) => !marked.has(r.type)));
  if (!pool.resistances.length) delete pool.resistances;
  return gone.map(({ row }) => row);
}

// Armor's check penalty (on Str and Dex skills) and Speed penalty. Meeting its Strength value drops the check penalty
// and takes 5 feet off the Speed penalty.
function armorPenalties(item, str) {
  const d = item.stat_block.defense;
  const need = item.stat_block.statistics?.strength_requirement?.remastered_value;
  const strong = Number.isInteger(need) && str >= need;
  const check = Number.isFinite(d.check_penalty?.bonus_value) && !strong ? d.check_penalty.bonus_value : 0;
  const speed = Number.isFinite(d.speed_penalty?.bonus_value) ? Math.min(0, d.speed_penalty.bonus_value + (strong ? 5 : 0)) : 0;
  return { check, speed };
}

// A creature printed with two suits (Commander Arsiella Dei: +1 leather armor and a breastplate) has an AC that counts
// one. The counted suit is the one adding the most AC (its bonus and potency, less Dex over its cap), the first on a
// tie; clothing (category Unarmored) only when no armor is worn (Devon, 19rs). suits: [{ item, runes, at }], at its
// place in the gear before the step.
const isClothing = (item) => lower(item.stat_block.statistics?.category) === 'unarmored';
function countedSuit(suits, dex) {
  const armored = suits.filter((s) => !isClothing(s.item));
  const pool = armored.length ? armored : suits;
  const adds = (s) => armorAc(s.item, dex) + s.runes.potency;
  return pool.reduce((best, s) => (!best || adds(s) > adds(best) || (adds(s) === adds(best) && s.at < best.at) ? s : best), undefined);
}
const suitRunes = (line) => ({ ...gearRunes(line.name), resists: lineResists(line), printed: printedResists(line) });
const newRunes = (item) => ({ ...itemRunes(item), resists: itemResists(item) });
// The armor still in the gear, each with its catalog entry from worn (by lab id), which the caller resolves. The step
// took the entry at slot out of the gear.
function otherSuits(out, worn, kind, slot) {
  const suits = [];
  for (const [i, entry] of (out.stat_block.gear ?? []).entries()) {
    if (!isObject(entry) || !isArmorGear(entry)) continue;
    const item = isObject(worn) ? worn[entry.lab_id] : undefined;
    if (!isObject(item) || !isObject(item.stat_block?.defense?.ac_bonus)) {
      return { status: 'failed', reason: `the creature also wears ${entry.name}, and its AC counts one suit: ${kind} needs its catalog entry, in worn under ${entry.lab_id}` };
    }
    suits.push({ item, runes: suitRunes(entry), at: i >= slot ? i + 1 : i });
  }
  return suits;
}
// Takes the counted suit's numbers off and the new one's on, when they differ.
function changeSuit(out, was, now, source) {
  if (was === now) return { doc: out, status: 'applied' };
  const off = was ? wear(out, was.item, was.runes, -1, source) : { doc: out, status: 'applied' };
  if (off.status !== 'applied') return off;
  const on = now ? wear(off.doc, now.item, now.runes, 1, source) : off;
  if (on.status !== 'applied') return on;
  // Not one the new suit gives back, or that the creature has as high anyway (vw1ud).
  const left = listOr(on.doc.stat_block.defense?.hitpoints?.[0]?.resistances);
  const notes = (off.gone ?? []).filter((x) => !left.some((r) => plainResist(r, lower(x.name)) && r.value >= x.value)).map((x) => `${x.name} resistance ${x.value} came off with the armor`);
  return { doc: on.doc, status: 'applied', ...(notes.length ? { notes } : {}) };
}

// sign 1 puts armor on, -1 takes it off.
function wear(out, item, runes, sign, source) {
  const sb = out.stat_block;
  const dex = Number.isInteger(sb.statistics?.dex) ? sb.statistics.dex : 0;
  const str = Number.isInteger(sb.statistics?.str) ? sb.statistics.str : 0;
  const done = changeAc(out, sign * (armorAc(item, dex) + runes.potency), source);
  if (done.status !== 'applied') return done;
  let doc = done.doc;
  const move = (pointer, by) => {
    const was = pointer.split('/').slice(1).reduce((v, k) => v?.[k], doc);
    if (!Number.isFinite(was) || !by) return;
    doc = addToNumber(doc, pointer, by, source) ?? doc;
    follow(doc, pointer, was);
  };
  for (const k of ['fort', 'ref', 'will']) move(`/stat_block/defense/saves/${k}/value`, sign * runes.resilient);
  const { check, speed } = armorPenalties(item, str);
  (doc.stat_block.statistics?.skills ?? []).forEach((skill, i) => {
    if (['str', 'dex'].includes(SKILL_ATTRIBUTES[lower(skill?.name)])) move(`/stat_block/statistics/skills/${i}/value`, sign * check);
  });
  // A penalty can't take a Speed below 5 feet. Unequip gives the whole penalty back: printed Speeds already have the floor.
  (doc.stat_block.offense?.speed?.movement ?? []).forEach((m, i) =>
    move(`/stat_block/offense/speed/movement/${i}/value`, sign > 0 ? Math.max(speed, Math.min(0, 5 - m?.value)) : -speed));
  if (sign > 0) addResists(doc.stat_block, runes.resists);
  const gone = sign > 0 ? [] : dropResists(doc.stat_block, runes.printed);
  return { doc, status: 'applied', ...(gone.length ? { gone } : {}) };
}

// A template's damage on a Strike: a bare signed number with no damage type ('+2' notes 'Elite'). No printed Strike
// has one (pfsrd2-data, 13,778 damage entries), so the shape alone marks it.
const templateDamage = (d) => isObject(d) && !d.damage_type && /^[+\-−–]\d+$/.test(d.formula ?? '');

// A runed weapon's gear entry links its runes too ('striking', then 'warhammer'), so any Weapons link counts.
const weaponGear = (g) => !g.links?.length || g.links.some((l) => l?.['game-obj'] === 'Weapons');

// A Strike's traits, for one of a catalog weapon's modes, and its label. Shared with the character document
// (pf2e/character.js), so a character's Strike and a Monster Lab creature's read the same.
// Reload (yf4yg, 521-Architect), after Range as print writes it: the number for 'action' or no unit, else the value and
// unit ('1 minute', a Backpack Ballista's). A character's from 1 (#151); a creature's from 0 (zero), as most printed bows have it.
export function strikeTraits(item, mode, kind, { zero = false, far = false, range = mode.range?.range } = {}) {
  // A printed Strike never lists its weapon's rarity (none of the 9,140 in pfsrd2-data does).
  const traits = mode.own_traits ? [] : copy(item.stat_block.traits ?? []).filter((t) => !RARITIES.includes(lower(t?.name)));
  for (const t of Array.isArray(mode.traits) ? mode.traits : []) if (!traits.some((x) => lower(x?.name) === lower(t?.name))) traits.push(copy(t));
  // A weapon with any rune is Magical (h1hn.64, 521-Architect), sorted in as print does, once; a material alone isn't,
  // and a shield's own Strikes (fc82.36) never take its reinforcing rune's.
  const runed = !mode.own_traits && (Array.isArray(item.stat_block.runes) ? item.stat_block.runes : []).some((r) => ['fundamental', 'property'].includes(r?.form) && r.slot !== 'reinforcing');
  if (runed && !traits.some((t) => lower(t?.name) === 'magical')) {
    const at = traits.findIndex((t) => lower(t?.name) > 'magical');
    traits.splice(at < 0 ? traits.length : at, 0, { name: 'Magical' });
  }
  // A weapon entry writes a distance '20 ft.'; a printed Strike writes '20 feet' (760 of the 773 thrown, volley
  // and scatter values in pfsrd2-data).
  for (const t of traits) if (typeof t?.value === 'string') t.value = t.value.replace(/\b(\d+) ft\./g, '$1 feet');
  // far: Far Shot's doubled range increment (fc82.64), Range's or Thrown's own distance.
  if (far) for (const t of traits) if (lower(t?.name) === 'thrown' && typeof t.value === 'string') t.value = t.value.replace(/\d+/, (n) => String(2 * n));
  if (kind === 'ranged' && Number.isFinite(range)) traits.push({ name: 'Range', value: `increment ${range * (far ? 2 : 1)} feet` });
  const r = mode.reload;
  if (kind === 'ranged' && Number.isInteger(r?.value) && r.value >= (zero ? 0 : 1)) {
    traits.push({ name: 'Reload', value: r.unit === undefined || r.unit === null || r.unit === 'action' ? String(r.value) : `${r.value} ${r.unit}` });
  }
  return traits;
}
export const strikeLabel = (kind) => (kind === 'melee' ? 'Melee' : 'Ranged');
export const modeKind = (mode) => (mode?.subtype === 'ranged' ? 'ranged' : 'melee');
// How a character's Strike is used: a ranged mode's is ranged; a melee mode's is the overlay's kind (a thrown weapon's
// ranged Strike), else melee.
export const strikeKind = (mode, s) => (modeKind(mode) === 'ranged' ? 'ranged' : s?.kind ?? 'melee');

// A new Strike, based on the Strike it replaces, else the creature's best printed Strike of the same kind (a weapon's if it has one):
// the die, damage type and traits are the item's (less its rarity), and its attack attribute, Strength damage and runes are re-based.
function equipWeapon(out, item, replaces) {
  const sb = out.stat_block;
  const actions = ((sb.offense ??= {}).offensive_actions ??= []);
  const gear = (sb.gear ?? []).filter(weaponGear).map((g) => gearRunes(g.name));
  // Of two gear weapons a Strike could be ('+1 dagger', 'dagger'), the printed bonus is the better one's.
  const gearOf = (a) => gear.filter((g) => wields(a.weapon, g.base))
    .reduce((x, g) => (!x || g.potency > x.potency || (g.potency === x.potency && g.dice > x.dice) ? g : x), undefined);
  const usableOf = (kind) => actions.filter(({ attack: a }) => a?.attack_type === kind && Number.isInteger(a.bonus?.bonuses?.[0]) && DICE.test(a.damage?.[0]?.formula ?? ''));
  // A combination weapon has a mode per kind (melee and ranged), each with its own damage, traits and range; each
  // becomes its own Strike, as printed creatures carry them (Ambrost Mugland's cane pistol).
  const modes = item.stat_block.offense.weapon_modes.filter(isObject).map((mode) => ({ mode, kind: modeKind(mode) }));
  if (modes.length === 0) return { status: 'failed', reason: `${item.name} has no weapon modes` };
  const swap = replaces === undefined ? -1 : actions.findIndex((x) => x.lab_id === replaces);
  if (replaces !== undefined && swap < 0) return { status: 'waiting', reason: `${nameOf(replaces)}: no longer on the creature` };
  const swapped = swap >= 0 ? modes.find(({ kind }) => usableOf(kind).includes(actions[swap])) : undefined;
  if (swap >= 0 && !swapped) {
    const kinds = [...new Set(modes.map((m) => m.kind))].join(' or ');
    return { status: 'failed', reason: `${actions[swap].attack?.weapon ?? nameOf(replaces)} is not a ${kinds} Strike with a bonus and damage dice to base ${item.name} on` };
  }
  const runes = itemRunes(item);
  const strikeFor = ({ mode, kind }) => {
    const usable = usableOf(kind);
    const weapons = usable.filter(({ attack: a }) => gearOf(a));
    const pool = mode === swapped?.mode ? [actions[swap]] : weapons.length ? weapons : usable;
    if (pool.length === 0) return { reason: `no printed ${kind} Strike to base ${item.name} on` };
    // Highest bonus, then most dice, then highest flat, then the Strike itself, so the stat block's order never decides.
    const rank = ({ attack: a }) => {
      const [, count, , flat = 0] = a.damage[0].formula.match(DICE);
      return [a.bonus.bonuses[0], Number(count), Number(flat)];
    };
    const better = (x, y) => { const [a, b] = [rank(x), rank(y)]; const i = a.findIndex((v, k) => v !== b[k]); return i >= 0 ? a[i] > b[i] : JSON.stringify(x.attack) < JSON.stringify(y.attack); };
    const ref = pool.reduce((a, b) => (better(b, a) ? b : a)).attack;
    const [, count, , refFlat = 0] = ref.damage[0].formula.match(DICE);
    const [main] = ownDamage(mode);
    const die = Number.isInteger(main?.die_size) ? main.die_size : (main?.formula ?? '').match(DICE)?.[2];
    if (!die) return { reason: `${item.name} has no damage dice`, broken: true };
    const traits = strikeTraits(item, mode, kind, { zero: true });
    const str = Number.isInteger(sb.statistics?.str) ? sb.statistics.str : 0;
    const flat = Number(refFlat) - strDamage(kind, ref.traits, str) + strDamage(kind, traits, str);
    const was = gearOf(ref) ?? { potency: 0, dice: 1 };
    const attackAttr = (t) => {
      const dex = Number.isInteger(sb.statistics?.dex) ? sb.statistics.dex : 0;
      return kind === 'ranged' || (hasTrait(t, 'finesse') && dex > str) ? dex : str;
    };
    const first = ref.bonus.bonuses[0] - attackAttr(ref.traits) + attackAttr(traits) - was.potency + runes.potency;
    const dice = Math.max(1, Number(count) - was.dice + runes.dice);
    const step = hasTrait(traits, 'agile') ? 4 : 5;
    const label = strikeLabel(kind);
    return {
      ref,
      strike: {
        attack: {
          ...(ref.action_type ? { action_type: copy(ref.action_type) } : {}),
          attack_type: kind,
          bonus: { bonuses: [first, first - step, first - 2 * step], subtype: 'attack_bonus', type: 'stat_block_section' },
          damage: [
            { damage_type: main.damage_type, formula: `${dice}d${die}${flat ? (flat > 0 ? '+' : '') + flat : ''}`, subtype: 'attack_damage', type: 'stat_block_section' },
            ...runeDamage(item, mode, out.edition).map((d) => ({ ...d, subtype: 'attack_damage', type: 'stat_block_section' })),
            // Templates applied before the equip (Elite's +2): the new Strike inherits them from its base, as it does the attack bonus.
            ...ref.damage.slice(1).filter(templateDamage).map(copy),
          ],
          name: label, subtype: 'attack', traits, type: 'stat_block_section', weapon: lower(item.name),
        },
        name: label, offensive_action_type: 'attack', subtype: 'offensive_action', type: 'stat_block_section',
      },
    };
  };
  const built = modes.map((m) => ({ ...m, ...strikeFor(m) }));
  // Only a mode with no printed Strike of its kind is left out; a mode the catalog gives no dice fails the weapon.
  const fault = built.find((b) => b.broken) ?? (built.some((b) => b.strike) ? undefined : built[0]);
  if (fault) return { status: 'failed', reason: fault.reason };
  const swapping = built.find((b) => b.mode === swapped?.mode);
  let slot;
  if (swapping) {
    actions.splice(swap, 1, swapping.strike);
    // The old weapon's gear entry goes, the exact name first ('longsword' before 'silver longsword'), unless another
    // Strike has the same weapon (a dagger's thrown Strike).
    const ref = swapping.ref;
    const norm = (n) => lower(n).trim().replace(/s$/, '');
    if (!actions.some((x, i) => i !== swap && norm(x?.attack?.weapon) === norm(ref.weapon))) {
      const held = (sb.gear ?? []).map((g, i) => [g, i]).filter(([g]) => weaponGear(g) && wields(ref.weapon, gearRunes(g.name).base));
      const [, drop] = held.find(([g]) => norm(gearRunes(g.name).base) === norm(ref.weapon)) ?? held[0] ?? [];
      if (drop !== undefined) { sb.gear.splice(drop, 1); slot = drop; }
    }
  }
  for (const b of built) {
    if (b.strike && b !== swapping) actions.splice(strikeSlot(actions, b.kind), 0, b.strike);
  }
  // The new gear line takes the old one's place (h1hn.64), as armor's and a shield's do; with none removed, it's appended.
  return { doc: out, status: 'applied', ...(slot !== undefined ? { slot } : {}) };
}

// A gear entry taken out of out, by unequip (xymg) or a swap (k4c8), takes the Strikes of each weapon it links to (a
// musket with a bayonet, a shield with a shield boss, a staff with a talisman affixed). A link names only the base weapon
// ('dagger'), so a Strike another gear entry still holds by name ('+1 disrupting cold iron dagger') stays.
function dropLinkedStrikes(out, entry) {
  const linked = (entry.links ?? []).filter((l) => l?.['game-obj'] === 'Weapons' && typeof l.name === 'string').map((l) => lower(l.name));
  const offense = out.stat_block.offense;
  if (!linked.length || !Array.isArray(offense?.offensive_actions)) return;
  const held = (w) => (out.stat_block.gear ?? []).some((g) => isObject(g) && typeof g.name === 'string' && weaponGear(g) && wields(w, gearRunes(g.name).base));
  offense.offensive_actions = offense.offensive_actions.filter(({ attack: a }) => !a || !linked.some((w) => wields(a.weapon, w)) || held(a.weapon));
}

// A gear line as print writes one (h1hn.64, 521-Architect): potency, striking, resilient or reinforcing, property runes, the material
// (without its grade, once), then the item. Links: each striking, resilient, reinforcing and property rune, then the material, by the
// words in the line and only with their own aonid (the data API's apply route, bd he5ov); potency isn't linked; the item
// last, by its base name, which dropLinkedStrikes and Monster Lab's rune box read.
const linkTo = (x, name) => ({ alt: name, aonid: x.aonid, 'game-obj': x['game-obj'], name, type: 'link' });
const ownLink = (x, name) => (isObject(x) && x.aonid !== undefined && x.aonid !== null && typeof x['game-obj'] === 'string' && name ? [linkTo(x, name)] : []);
// The line's data beside its name (pxjpz, PFSRD2-Parser-ow0r's shape), from the ids on the catalog entry and on what the
// data API applied to it. A person's own item has no game-id, so no data. A rune or material with no ids makes both unknown,
// which pending says. A rune's grade is its level, given also for a rune with only one: the item doesn't say which those are.
// Every rune and material is equipment: the data API leaves out game-obj on one with no aonid.
const idsOf = (x, type) => {
  const entry_type = type ?? lower(x?.['game-obj'] ?? '');
  return isGameId(x?.['game-id']) && GEAR_TYPES.includes(entry_type) ? { game_id: x['game-id'], ...(isEntryId(x['entry-id']) ? { entry_id: x['entry-id'] } : {}), entry_type } : undefined;
};
const gearData = (item) => {
  if (!idsOf(item)) return {};
  // A grade's own name (graded, records.js), as published gear names it.
  const variants = item.stat_block.variants;
  const ids = { ...idsOf(item), qty: 1, ...(Array.isArray(variants) && variants.some((v) => v?.name === item.name) ? { variant: item.name } : {}) };
  const { material, runes: etched } = item.stat_block;
  const runes = (isBomb(item) || !Array.isArray(etched) ? [] : etched).map((r) => idsOf(r, 'equipment') && { ...idsOf(r, 'equipment'), ...(Number.isSafeInteger(r.level) ? { grade: r.level } : {}),
    ...(isObject(r.choices) && Object.keys(r.choices).length ? { choices: copy(r.choices) } : {}) }); // what was chosen for it (4fnk6)
  const made = isObject(material) ? idsOf(material, 'equipment') && { ...idsOf(material, 'equipment'), ...(['low', 'standard', 'high'].includes(material.grade) ? { grade: material.grade } : {}) } : null;
  if (runes.includes(undefined) || made === undefined) return { ...ids, pending: 'rune' };
  return { ...ids, ...(runes.length ? { runes } : {}), ...(made ? { material: made } : {}) };
};
export const gearEntry = (item) => {
  // A bomb takes no runes (GM Core p. 244): its grade's dice aren't striking.
  const bomb = isBomb(item);
  const { potency, dice, resilient } = bomb ? { potency: 0, dice: 1, resilient: 0 } : itemRunes(item);
  const base = lower(item.name);
  const sb = item.stat_block;
  const material = typeof sb.material?.name === 'string' && sb.material.name.trim() && !` ${base} `.includes(` ${lower(sb.material.name).trim()} `) ? lower(sb.material.name).trim() : '';
  const [striking, resilience] = [tier(dice - 1, 'striking').trim(), tier(resilient, 'resilient').trim()];
  const runes = bomb || !Array.isArray(sb.runes) ? [] : sb.runes.filter(isObject);
  // 'Reinforcing Rune (Supreme)' on a shield is 'supreme reinforcing', as print has it.
  const reinforcing = runes.find((r) => r.slot === 'reinforcing');
  const grade = /\((\w+)\)$/.exec(lower(reinforcing?.name ?? '').trim())?.[1];
  const reinforced = reinforcing ? [grade, 'reinforcing'].filter(Boolean).join(' ') : '';
  const name = [potency ? `+${potency}` : '', striking, resilience, reinforced, ...propertyRunes(item), material, base].filter(Boolean).join(' ');
  const links = [
    ...runes.filter((r) => r.slot === 'striking').flatMap((r) => ownLink(r, striking)),
    ...runes.filter((r) => r.slot === 'resilient').flatMap((r) => ownLink(r, resilience)),
    ...(reinforcing ? ownLink(reinforcing, reinforced) : []),
    ...runes.filter((r) => r.form === 'property' && typeof r.name === 'string').flatMap((r) => ownLink(r, runeWords(r))),
    ...(material ? ownLink(sb.material, material) : []),
    linkTo(item, base),
  ];
  return { links, name, subtype: 'item', type: 'stat_block_section', ...gearData(item) };
};

export const gearKind = (item) => {
  const { offense, defense, subtype } = item.stat_block;
  // A shield first: one whose traits attack carries weapon modes (fc82.36).
  // One with no AC bonus falls through, so an equip fails cleanly (review of #158).
  if (subtype === 'shield' && isObject(defense?.ac_bonus)) return 'shield';
  if (Array.isArray(offense?.weapon_modes) && offense.weapon_modes.length) return 'weapon';
  const bonus = defense?.ac_bonus;
  if (!isObject(bonus)) return undefined;
  return bonus.bonus_type === 'shield' || subtype === 'shield' ? 'shield' : 'armor';
};

// equip adds a catalog weapon, armor or shield; unequip takes a gear entry off. Both work as changes to the printed block,
// which can't be split into armor, proficiency and Dex (docs/design/08-creature-schema-migration.md).
function gearStep(doc, step, source) {
  const fail = (reason) => ({ status: 'failed', reason });
  const { item, target, replaces, replaced, worn: wornItems } = step.params ?? {};
  if (!isObject(item) || !isObject(item.stat_block)) return fail(`${step.kind} needs the item's catalog entry`);
  const kind = gearKind(item);
  if (!kind) return fail(`${item.name} is not a weapon, armor or a shield`);
  if (replaces !== undefined) {
    if (step.kind !== 'equip' || typeof replaces !== 'string' || replaces === '') return fail('replaces names the lab id of what an equip takes the place of');
    if (kind !== 'weapon') {
      if (!isObject(replaced) || !isObject(replaced.stat_block)) return fail(`replacing ${kind} needs its catalog entry, in replaced`);
      if (gearKind(replaced) !== kind) return fail(`${item.name} can't take the place of ${replaced.name}: one is ${kind === 'armor' ? 'armor' : 'a shield'} and the other isn't`);
    }
  }
  const out = copy(doc);
  if (!isObject(out.stat_block)) return fail('the creature has no stat block');

  if (step.kind === 'equip') {
    // Armor and shields are swapped in one step. The old armor's numbers come off first. An old shield leaves nothing to
    // take off: equipShield writes the new one's AC note over its own, and Shield Block stays as it was.
    // A creature wears one armor and holds one shield: a second waits until the first is gone, or swaps it in with
    // replaces. Explorer's clothing is armor too. (Otherwise an undone removal would put the old suit back on top.)
    // Armor is known by its gear entry's link to Armor (or Shields), so an entry with no link doesn't count. A swap
    // takes the suit it replaces as the worn one.
    const worn = kind === 'armor' ? isArmorGear : kind === 'shield' ? isShieldGear : undefined;
    const already = worn && replaces === undefined && (out.stat_block.gear ?? []).find((g) => isObject(g) && worn(g));
    if (already) return { status: 'waiting', reason: `the creature already has ${already.name}; take it off first, or swap it with replaces` };
    let start = out;
    let slot;
    let notes;
    if (replaces !== undefined && kind !== 'weapon') {
      const at = locate(out, `/stat_block/gear/@${replaces}`);
      if (at.status) return at;
      const [old] = at.parent.splice(at.key, 1);
      slot = at.key;
      dropLinkedStrikes(out, old);
      if (kind === 'armor') {
        const others = otherSuits(out, wornItems, 'equip', slot);
        if (!Array.isArray(others)) return others;
        const dex = Number.isInteger(out.stat_block.statistics?.dex) ? out.stat_block.statistics.dex : 0;
        const was = countedSuit([{ item: replaced, runes: suitRunes(old), at: slot }, ...others], dex);
        const now = countedSuit([{ item, runes: newRunes(item), at: slot }, ...others], dex);
        const swapped = changeSuit(out, was, now, source);
        if (swapped.status !== 'applied') return swapped;
        start = swapped.doc;
        notes = swapped.notes;
      }
    }
    const done = kind === 'weapon' ? equipWeapon(start, item, replaces) : kind === 'shield' ? equipShield(start, item)
      : slot !== undefined ? { doc: start, status: 'applied', ...(notes ? { notes } : {}) } : wear(start, item, newRunes(item), 1, source);
    if (done.status !== 'applied') return done;
    const entry = gearEntry(item);
    if (kind === 'shield' && shieldStats(item).length) entry.modifiers = shieldStats(item);
    const gear = (done.doc.stat_block.gear ??= []);
    gear.splice(slot ?? done.slot ?? gear.length, 0, entry);
    return done;
  }

  if (typeof target !== 'string' || !/^\/stat_block\/gear\/@[^/]+$/.test(target)) return fail('unequip targets a gear entry (/stat_block/gear/@<lab id>)');
  const at = locate(out, target);
  if (at.status) return at;
  const [entry] = at.parent.splice(at.key, 1);
  dropLinkedStrikes(out, entry);
  const runes = gearRunes(entry.name);
  if (kind === 'armor') {
    const others = otherSuits(out, wornItems, 'unequip', at.key);
    if (!Array.isArray(others)) return others;
    const dex = Number.isInteger(out.stat_block.statistics?.dex) ? out.stat_block.statistics.dex : 0;
    const off = { item, runes: suitRunes(entry), at: at.key };
    const was = countedSuit([off, ...others], dex);
    return changeSuit(out, was, was === off ? countedSuit(others, dex) : was, source);
  }
  if (kind === 'shield') {
    if (out.stat_block.gear.some(isShieldGear)) return { doc: out, status: 'applied' };
    const defense = out.stat_block.defense ?? {};
    if (Array.isArray(defense.ac?.modifiers)) {
      defense.ac.modifiers = defense.ac.modifiers.filter((m) => !RAISED.test(m?.name));
      if (defense.ac.modifiers.length === 0) delete defense.ac.modifiers;
    }
    // No shield left, so no Shield Block.
    if (Array.isArray(defense.reactive_abilities)) {
      defense.reactive_abilities = defense.reactive_abilities.filter((a) => !isShieldBlock(a));
      if (defense.reactive_abilities.length === 0) delete defense.reactive_abilities;
    }
    return { doc: out, status: 'applied' };
  }
  // Its Strikes go, unless another gear line still holds that weapon (h1hn.64, 521-Architect), as dropLinkedStrikes keeps them.
  // ponytail: a Strike names no gear line, so with two longswords both Strikes stay when one goes; link Strikes to lines to tell them apart.
  const actions = out.stat_block.offense?.offensive_actions;
  // An exact name first: taking 'silver longsword' off leaves 'longsword', which wields the silver Strike by name but isn't it.
  const norm = (n) => lower(n).trim().replace(/s$/, '');
  const bases = out.stat_block.gear.filter((g) => isObject(g) && typeof g.name === 'string' && weaponGear(g)).map((g) => gearRunes(g.name).base);
  const held = (w) => bases.some((b) => norm(b) === norm(w)) || (norm(w) !== norm(runes.base) && bases.some((b) => wields(w, b)));
  if (actions) out.stat_block.offense.offensive_actions = actions.filter(({ attack: a }) => !a || !wields(a.weapon, runes.base) || held(a.weapon));
  return { doc: out, status: 'applied' };
}

// Where needle stands as a whole in s: '2d6' is not in '12d6', '2d6+1' or '2d6-1', nor 'DC 41' in 'DC 410'.
function wholeAt(s, needle) {
  const at = [];
  if (typeof s !== 'string' || needle === '') return at;
  for (let i = s.indexOf(needle); i >= 0; i = s.indexOf(needle, i + 1)) {
    if (!/[A-Za-z0-9]/.test(s[i - 1] ?? '') && !/[A-Za-z0-9+-]/.test(s[i + needle.length] ?? '')) at.push(i);
  }
  return at;
}
const needleOf = (entry) => (Number.isFinite(entry?.dc) ? `DC ${entry.dc}` : typeof entry?.formula === 'string' ? entry.formula : undefined);
// An ability's prose: its sentence, its degrees of success and its affliction stages. proseSpan reads only the sentence.
const SENTENCE = ['text', 'effect'];
const prose = (ability) => [
  ...[...SENTENCE, 'critical_success', 'success', 'failure', 'critical_failure'],
  ...(Array.isArray(ability.stages) ? ability.stages.map((_, i) => `stages/${i}/text`) : []),
];
const valueAt = (obj, field) => field.split('/').reduce((v, k) => v?.[k], obj);
const hitsIn = (ability, needle, fields = prose(ability)) =>
  fields.flatMap((field) => wholeAt(valueAt(ability, field), needle).map((start) => ({ field, start, end: start + needle.length })));
const swapAt = (s, hits, to) => hits.reduceRight((acc, h) => acc.slice(0, h.start) + to + acc.slice(h.end), s);

// Every DC an ability stores: its saves and its checks (1n2za), and those of its degrees of success, each { entry, degree? }.
const dcEntries = (ability) => [ability, ...listOr(ability.degree_effects).filter(isObject)]
  .flatMap((x) => [...listOr(x.saving_throw), ...listOr(x.checks)].filter((e) => Number.isFinite(e?.dc)).map((entry) => ({ entry, ...(x === ability ? {} : { degree: x.degree }) })));
// Each "DC n" in fields that a stored DC has, as { field, start, end, all, owner }: all the entries with that DC, and the one
// the words are about. Two of one number are told apart by the words each was printed with, the longest winning: in
// "DC 33, … Escape DC 33" the second is "Escape DC 33"'s. No owner if they can't be. was: entry -> its { dc, text } before a change.
function dcMentions(ability, fields, was = new Map()) {
  const entries = dcEntries(ability).map((e) => ({ dc: e.entry.dc, text: e.entry.text, ...was.get(e.entry), ...e }));
  // The words may have emphasis the entry's text lacks: "*Escape* DC 33".
  const spans = (e, s) => (typeof e.text !== 'string' || !e.text.trim() ? [] : [...s.matchAll(new RegExp(e.text.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\*{0,2}\\s+\\*{0,2}'), 'g'))].map((m) => [m.index, m.index + m[0].length]));
  return [...new Set(entries.map((e) => e.dc))].flatMap((dc) => {
    const same = entries.filter((e) => e.dc === dc);
    return hitsIn(ability, `DC ${dc}`, fields).map((h) => {
      // A degree's own DC is in that degree's words, when it has any.
      const all = same.filter((e) => e.degree === undefined || e.degree === h.field || typeof ability[e.degree] !== 'string');
      if (!all.length) return { ...h, all: [] }; // a DC that isn't stored
      const told = all.map((e) => ({ e, own: e.degree === h.field, length: Math.max(-1, ...spans(e, valueAt(ability, h.field)).filter(([a, b]) => a <= h.start && b >= h.end).map(([a, b]) => b - a)) }))
        .filter((x) => x.length > 0).sort((a, b) => b.length - a.length || b.own - a.own);
      const [x, y] = told;
      // One whose words are nowhere could be the one meant.
      const lost = all.some((e) => !fields.some((f) => typeof valueAt(ability, f) === 'string' && spans(e, valueAt(ability, f)).length));
      const owner = all.length === 1 ? all[0] : lost || !x || (y && y.length === x.length && y.own === x.own) ? undefined : x.e;
      return { ...h, all: all.map((e) => e.entry), owner: owner?.entry };
    });
  });
}
// The ability's words follow its changed DCs, all at once, so none is changed twice. A mention goes to its owner's new DC, or to the
// one every entry it could be now has. was as in dcMentions. Nothing moves while a stored DC isn't in the words at all: they are
// stale, and whose number a match is can't be told.
function followDcs(ability, was) {
  const fields = prose(ability);
  if (dcEntries(ability).some(({ entry }) => hitsIn(ability, `DC ${was.get(entry)?.dc ?? entry.dc}`, fields).length === 0)) return;
  const swaps = dcMentions(ability, fields, was).flatMap(({ all, owner, ...h }) => {
    const to = new Set(all.map((e) => e.dc)).size === 1 ? all[0].dc : owner?.dc; // none: whose it is isn't known
    return to === undefined ? [] : [{ ...h, to: `DC ${to}` }];
  }).sort((a, b) => b.start - a.start);
  for (const h of swaps) {
    const path = h.field.split('/');
    const holder = path.length > 1 ? valueAt(ability, path.slice(0, -1).join('/')) : ability;
    holder[path.at(-1)] = swapAt(holder[path.at(-1)], [h], h.to);
  }
}

// Where an ability's sentence states one of its saves' DC ('DC 41') or damage entries' formula ('13d10'), for the Lab
// to make clickable, or a check's. null unless that is said exactly once in text and effect together, and no other entry
// shares it, or its own words tell it apart. A save's DC skips an 'Escape DC n' (Engulf: 'DC 33, … Escape DC 33').
export function proseSpan(ability, entry) {
  const needle = needleOf(entry);
  if (!isObject(ability) || needle === undefined) return null;
  if (Number.isFinite(entry.dc)) {
    const mine = dcMentions(ability, SENTENCE).filter((h) => h.owner === entry && (entry.subtype === 'action_check' || !/Escape\*{0,2} $/i.test(valueAt(ability, h.field).slice(0, h.start))));
    return mine.length === 1 ? (({ field, start, end }) => ({ field, start, end }))(mine[0]) : null;
  }
  const list = ability.damage;
  if (!Array.isArray(list) || list.filter((e) => needleOf(e) === needle).length > 1) return null;
  const hits = hitsIn(ability, needle, SENTENCE);
  return hits.length === 1 ? hits[0] : null;
}

// h1hn.65: the words a damage entry is printed as, '2d6+2 force' or '1d6 persistent fire', as 3,389 of 3,621 plain
// entries and 391 of 401 persistent ones in pfsrd2-data say them exactly once. The span where its ability's prose
// says them (any degree or stage), or null if not exactly once, or another entry of the ability shares them: then a
// change to its type or persistence leaves the text alone, which the Lab shows.
const damageWords = (e) => (isObject(e) && typeof e.formula === 'string' && typeof e.damage_type === 'string' && e.formula !== '' && e.damage_type !== ''
  ? `${e.formula} ${e.persistent ? 'persistent ' : ''}${e.damage_type}` : undefined);
export function damageWordsSpan(ability, entry, list = ability?.damage) {
  const words = damageWords(entry);
  if (!isObject(ability) || words === undefined || !Array.isArray(list)) return null;
  if (list.filter((e) => damageWords(e) === words).length > 1) return null;
  // Not the tail of a longer formula: '4 fire' is not in '1d6+4 fire', nor '2d6 fire' in '1d6+2d6 fire'.
  const hits = hitsIn(ability, words).filter((h) => !/[+-]/.test(valueAt(ability, h.field)[h.start - 1] ?? ''));
  return hits.length === 1 ? hits[0] : null;
}

// Printed text that repeats a changed number follows it: a speed's name, a save's text, and its ability's prose
// unless another entry has the old or the new number, or the prose no longer states another entry's (it is stale,
// and whose number a match is can't be told). A DC said twice changes both; damage only where it is said once, since a
// second '1d4' is often something else ('for 1d4 rounds').
// A level move has many DCs to follow, so it calls followDcs itself, once an ability: dcs false leaves the ability's words to it.
const DC_LISTS = ['saving_throw', 'checks'];
function follow(doc, pointer, was, { dcs = true } = {}) {
  const keys = pointer.split('/').slice(1).map((k) => k.replaceAll('~1', '/').replaceAll('~0', '~'));
  const up = (n) => keys.slice(0, -n).reduce((v, k) => v?.[k], doc);
  const [entry, field, list, ability] = [up(1), keys.at(-1), keys.at(-3), keys.at(-5) === 'degree_effects' ? up(5) : up(3)];
  const now = entry?.[field];
  const reword = (obj, hits, to) => {
    for (const f of new Set(hits.map((h) => h.field))) {
      const path = f.split('/');
      const holder = path.length > 1 ? valueAt(obj, path.slice(0, -1).join('/')) : obj;
      holder[path.at(-1)] = swapAt(holder[path.at(-1)], hits.filter((h) => h.field === f), to);
    }
  };
  // A damage type or persistence: the words that say the entry before the change become the words after (h1hn.65).
  if (list === 'damage' && (field === 'damage_type' || field === 'persistent') && isObject(ability) && ability.subtype === 'ability' && Array.isArray(ability.damage)) {
    const old = { ...entry, [field]: was };
    const [from, to] = [damageWords(old), damageWords(entry)];
    // Not onto another entry's words either: the text would then say them twice, and neither could follow again.
    const hit = from !== to && to !== undefined && !ability.damage.some((e) => e !== entry && damageWords(e) === to)
      && damageWordsSpan(ability, old, ability.damage.map((e) => (e === entry ? old : e)));
    if (hit) reword(ability, [hit], to);
    return;
  }
  if (!isObject(entry) || now === was || typeof now !== typeof was) return;
  const own = (f, from) => wholeAt(entry[f], from).map((start) => ({ field: f, start, end: start + from.length }));
  if (field === 'value' && entry.subtype === 'speed') reword(entry, own('name', `${was} feet`), `${now} feet`);
  if (pointer === '/stat_block/defense/ac/value') moveAcNotes(entry, now - was);
  if (field === 'dc' && (DC_LISTS.includes(list) || keys.at(-2) === 'saving_throw')) {
    const before = { dc: was, text: entry.text };
    reword(entry, own('text', `DC ${was}`), `DC ${now}`);
    if (dcs && DC_LISTS.includes(list) && isObject(ability) && ability.subtype === 'ability' && Number.isFinite(was) && Number.isFinite(now)) followDcs(ability, new Map([[entry, before]]));
    return;
  }
  if (!isObject(ability) || ability.subtype !== 'ability' || !Array.isArray(ability[list])) return;
  const [from, to] = [needleOf({ [field]: was }), needleOf({ [field]: now })];
  if (from === undefined || to === undefined) return;
  const others = ability[list].filter((e) => e !== entry && needleOf(e) !== undefined);
  if (others.some((e) => needleOf(e) === from || needleOf(e) === to || hitsIn(ability, needleOf(e)).length === 0)) return;
  const hits = hitsIn(ability, from);
  if (field === 'formula' && list === 'damage' && hits.length === 1) reword(ability, hits, now);
}

// A formula's flat part: '1d6+2' and 2 give '1d6+4', '1d4' and 1 give '1d4+1', '3' and 1 give '4'.
function addFlat(formula, amount) {
  const m = formula.match(/^(?:(\d+d\d+)([+-]\d+)?|(-?\d+))$/);
  if (!m) return undefined;
  const flat = Number(m[2] ?? m[3] ?? 0) + amount;
  return m[1] ? `${m[1]}${flat ? (flat > 0 ? '+' : '') + flat : ''}` : String(flat);
}

const objectOr = (v) => (isObject(v) ? v : {});
const listOr = (v) => (Array.isArray(v) ? v : []);

// The numbers a level step moves, each as [pointer, table, value the column is read from]. Not one marked level_value
// (6vuhg) or level_scaling (srfy3): moveLevelValues moves it.
function levelNumbers(sb) {
  const out = [];
  const add = (pointer, table, value, by = value) => { if (Number.isFinite(value) && Number.isFinite(by)) out.push([pointer, table, by]); };
  const d = sb.defense ?? {};
  add('/stat_block/defense/ac/value', 'ac', d.ac?.value);
  for (const k of ['fort', 'ref', 'will']) add(`/stat_block/defense/saves/${k}/value`, 'save', d.saves?.[k]?.value);
  add('/stat_block/defense/hitpoints/0/hp', 'hp', d.hitpoints?.[0]?.hp);
  listOr(d.hitpoints).forEach((h, i) => {
    for (const k of ['resistances', 'weaknesses']) listOr(h?.[k]).forEach((r, j) => add(`/stat_block/defense/hitpoints/${i}/${k}/${j}/value`, 'resistance', r?.value));
  });
  add('/stat_block/senses/perception/value', 'perception', sb.senses?.perception?.value);
  listOr(sb.statistics?.skills).forEach((s, i) => add(`/stat_block/statistics/skills/${i}/value`, 'skill', s?.value));
  const dcsOf = (x, at) => DC_LISTS.forEach((list) => listOr(x?.[list])
    // A flat check's DC doesn't scale with level (h1hn.27); a GM can still change it by hand.
    .forEach((st, j) => st?.save_type !== 'Flat Check' && add(`${at}/${list}/${j}/dc`, 'spell_dc', st?.dc)));
  const abilityDcs = (ability, at) => {
    dcsOf(ability, at);
    listOr(ability?.degree_effects).forEach((d, i) => dcsOf(d, `${at}/degree_effects/${i}`));
  };
  for (const k of ['automatic_abilities', 'reactive_abilities']) listOr(d[k]).forEach((a, i) => abilityDcs(a, `/stat_block/defense/${k}/${i}`));
  listOr(sb.interaction_abilities).forEach((a, i) => abilityDcs(a, `/stat_block/interaction_abilities/${i}`));
  listOr(sb.offense?.offensive_actions).forEach((action, i) => {
    const at = `/stat_block/offense/offensive_actions/${i}`;
    abilityDcs(action?.ability, `${at}/ability`);
    add(`${at}/spells/saving_throw/dc`, 'spell_dc', action?.spells?.saving_throw?.dc);
    add(`${at}/spells/spell_attack`, 'spell_attack', action?.spells?.spell_attack);
    const strike = action?.attack;
    const bonuses = listOr(strike?.bonus?.bonuses);
    // Later attacks move with the first, so the multiple attack penalty stays as printed.
    bonuses.forEach((b, j) => add(`${at}/attack/bonus/bonuses/${j}`, 'strike_attack', b, bonuses[0]));
    const damage = Array.isArray(strike?.damage) ? strike.damage : [];
    const byTable = (c) => typeof c?.formula === 'string' && !isScaled(c);
    const main = damage.findIndex(byTable);
    const average = damage.filter((c) => byTable(c) && !c.persistent).reduce((t, c) => t + averageDamage(c.formula), 0);
    if (main >= 0) add(`${at}/attack/damage/${main}/formula`, 'strike_damage', average);
  });
  return out.filter(([pointer]) => !isMarked(pointer.split('/').slice(2, -1).reduce((v, k) => v[k], sb)));
}

function levelStep(doc, { by, mode }) {
  const fail = (reason) => ({ status: 'failed', reason });
  if (!Number.isSafeInteger(by) || by === 0) return fail(`level by must be a whole number other than 0, got ${by}`);
  if (mode !== 'keep' && mode !== 'move') return fail(`level mode must be keep or move, got ${mode}`);
  const out = copy(doc);
  const type = out.stat_block?.creature_type;
  if (!Number.isSafeInteger(type?.level)) return fail('the creature has no level to change');
  const [from, to] = [type.level, type.level + by];
  type.level = to;
  // A rune's resistance is the armor's, not the creature's level's: only the creature's own number moves.
  const lifted = liftResists(out.stat_block, listOr(out.stat_block.gear).filter((g) => isObject(g) && isArmorGear(g)).flatMap(printedResists));
  const done = () => {
    putBackResists(out.stat_block, lifted);
    return { doc: out, status: 'applied' };
  };
  moveLevelValues(out.stat_block, from, to);
  if (mode === 'keep') return done();
  for (const l of [from, to]) if (l < -1 || l > 24) return fail(`the GM Core tables run from level -1 to 24, so level ${l} can't move its numbers; keep them instead`);
  moveNumbers(out, from, to);
  moveKnowledgeDcs(out.stat_block, from, to);
  return done();
}

// A Strike's damage moved between levels where the Strike damage table prints different dice counts (or where
// moveNumbers finds only adding would print a flat part out of the table's range), as a book would print it (bd rkdr): the table's dice count at the new level and the flat part that keeps the average. A natural
// attack's die then steps up while the flat part is over the table's, so Xulgath Warrior's claw (1d4+4) moved from level 1 to 10
// reads 2d12+14, not 1d4+24; a manufactured weapon keeps its die, as striking runes add dice but never change them.
// A flat part below 0 takes a smaller die (natural attacks), then fewer dice, then is 0. Half a point left over rounds the way
// the move went. Undefined for a formula it can't read, which then just adds the flat part.
const DIE_SIZES = [4, 6, 8, 10, 12];
function reshapeDamage(formula, delta, entry, weapon) {
  const m = formula.match(/^(\d+)d(\d+)([+-]\d+)?$/);
  const t = entry.match(/^(\d+)d\d+(?:\+(\d+))?$/);
  if (!m || !t) return undefined;
  const [tableFlat, average] = [Number(t[2] ?? 0), averageDamage(formula) + delta];
  let [n, s] = [Number(t[1]), Number(m[2])];
  const flat = () => { const f = average - (n * (s + 1)) / 2; return Number.isInteger(f) ? f : f + Math.sign(delta) / 2; };
  if (!weapon && DIE_SIZES.includes(s)) {
    while (s < 12 && flat() > tableFlat) s += 2;
    while (s > 4 && flat() < 0) s -= 2;
  }
  while (n > 1 && flat() < 0) n -= 1;
  // ponytail: a Strike too weak for even one die at +0 prints that, a little over the average; no book prints 1d4-6.
  const f = Math.max(flat(), 0);
  return `${n}d${s}${f ? (f > 0 ? '+' : '') + f : ''}`;
}

// A Strike names a manufactured weapon, runes and all ('+1 striking longsword', 'keen scythe'), or a natural attack.
const isWeapon = (name) => {
  const words = typeof name === 'string' ? name.toLowerCase().split(' ') : [];
  return words.some((_, i) => WEAPONS.has(words.slice(i).join(' ')));
};

// Moves each number levelNumbers finds in doc from one level to another by the GM Core table difference, its
// column read at from, and returns each one it handled as { pointer, from, to }, from equal to to where the rule gave
// the same number. A Strike's damage also takes the dice
// the table prints at the new level (reshapeDamage).
function moveNumbers(doc, from, to) {
  const moved = [];
  const dcs = new Map(); // an ability -> its changed DCs, each entry's { dc, text } before
  for (const [pointer, table, value] of levelNumbers(doc.stat_block)) {
    const t = TABLES[table];
    const col = t.columns.indexOf(rate(table, from, value));
    const diff = t.rows[to + 1][col] - t.rows[from + 1][col];
    // Half away from zero (tables hold .5 midpoints), so a move up then back down returns the number.
    const delta = Math.sign(diff) * Math.round(Math.abs(diff));
    const keys = pointer.split('/').slice(1);
    const parent = keys.slice(0, -1).reduce((v, k) => v[k], doc);
    const key = keys.at(-1);
    const was = parent[key];
    // ponytail: a formula addFlat can't read ('2d6 plus 1d4') keeps its number; moveItem lists it as left.
    const [a, b] = [from, to].map((l) => TABLES[table].formulas?.[l + 1][col]);
    const count = (f) => f?.split('d')[0];
    // Reshaped where the table's dice count changes, where only adding would print a flat part below 0, or where a
    // Strike with fewer dice than the table would print a flat part over the table's (v7f8: Storm Hag's claw 1d6+7 moved 5 to 10 reads 2d6+10, not 1d6+13).
    const added = typeof was === 'string' ? addFlat(was, delta) ?? '' : '';
    const flatOf = (f) => Number(/d\d+([+-]\d+)$/.exec(f ?? '')?.[1] ?? 0);
    const reshape = typeof was === 'string' && (count(a) !== count(b) || flatOf(added) < 0 || (Number(count(was)) < Number(count(b)) && flatOf(added) > flatOf(b)));
    const weapon = isWeapon(keys.slice(0, -3).reduce((v, k) => v?.[k], doc)?.weapon);
    const reshaped = reshape ? reshapeDamage(was, delta, b, weapon) : undefined;
    let now = typeof was === 'string' ? reshaped ?? addFlat(was, delta) : was + delta;
    if (table === 'resistance') now = moveResistance(was, from, to);
    if (now === undefined) continue;
    if (delta === 0 && table !== 'resistance') now = was;
    // A number the rule moved to the same value is still handled: moveItem doesn't list it as left (monster-lab).
    if (now !== was) {
      const before = { dc: was, text: parent.text };
      parent[key] = now;
      follow(doc, pointer, was, { dcs: false });
      if (key === 'dc' && DC_LISTS.includes(keys.at(-3))) {
        const ability = keys.slice(0, keys.at(-5) === 'degree_effects' ? -5 : -3).reduce((v, k) => v[k], doc);
        if (ability.subtype === 'ability') dcs.set(ability, (dcs.get(ability) ?? new Map()).set(parent, before));
      }
    }
    moved.push({ pointer, from: was, to: now });
  }
  for (const [ability, was] of dcs) followDcs(ability, was);
  return moved;
}

// A resistance or weakness keeps its place between the level's minimum and maximum (GM Core p. 119), so a smaller
// value never overtakes a larger one. One printed above the maximum stays as printed going up, or rises to the new
// maximum, and shrinks in proportion going down; one under the minimum moves in proportion to it, never below 1
// (monster-lab and 521-Design, a9t6). Where the old level's minimum and maximum are the same (level -1), a value counts
// as the maximum. Halves round up, so a move up and back needn't return the printed value. Under 1 stays as it is.
function moveResistance(v, from, to) {
  if (!(v >= 1)) return v;
  const [[max, min], [max2, min2]] = [from, to].map((l) => TABLES.resistance.rows[l + 1]);
  if (v > max) return to > from ? Math.max(v, max2) : Math.round((v * max2) / max);
  if (v < min) return Math.max(1, Math.round((v * min2) / min));
  return Math.round(min2 + (max > min ? (v - min) / (max - min) : 1) * (max2 - min2));
}

// One item taken from a creature of one level to one of another (Monster Lab's borrowed item, h1hn.11): its
// numbers move as a level step moves them, the item alone in a stat block at section. Returns a new item; moved
// lists each changed number ({ path in the item, from, to }) and left each number that stays as printed, with its
// words ({ path, text }): a DC or dice in prose that didn't follow, a Strike's other damage, a number the tables
// don't cover. Out of -1..24, only a level_value number moves and every other is left; at the same level, nothing is either.
const PROSE_NUMBERS = /\bDC \d+\b|\b\d+d\d+(?:\s*[+-]\s*\d+)?\b(?: [a-z]+)?/g;
// Fields that hold ids or another entry, not words the stat block prints: an md5 game-id reads as dice ('41d69'), and so
// can a UUID entry-id ('-41d6-'). Gear entries spell theirs game_id and entry_id.
const NOT_WORDS = new Set(['game-id', 'entry-id', 'game_id', 'entry_id', 'aonid', 'links', 'universal_monster_ability', 'lab_id', 'sources', 'image', 'level_scaling']);
export function moveItem(section, item, fromLevel, toLevel) {
  if (!isObject(item)) return { item, moved: [], left: [] };
  const out = { item: untagItems(item), moved: [], left: [] };
  if (out.item.subtype === 'resistance') delete out.item.armor; // it leaves its creature's armor behind
  if (fromLevel === toLevel) return out;
  const keys = String(section).split('/').slice(1);
  if (keys[0] !== 'stat_block' || keys.some((k) => k.startsWith('@'))) return out;
  const doc = {};
  let v = doc;
  // A numeric key is a list's place, as in /stat_block/defense/hitpoints/0/resistances.
  keys.slice(0, -1).forEach((k, i) => { v = (v[k] = /^\d+$/.test(keys[i + 1]) ? [] : {}); });
  v[keys.at(-1)] = [out.item];
  const at = `${section}/0`;
  const inRange = [fromLevel, toLevel].every((l) => Number.isSafeInteger(l) && l >= -1 && l <= 24);
  const moved = inRange ? moveNumbers(doc, fromLevel, toLevel).filter((m) => m.pointer.startsWith(`${at}/`)) : [];
  for (const m of moveLevelValues(doc.stat_block, fromLevel, toLevel)) moved.push({ pointer: `/stat_block/${m.path.join('/')}`, from: m.from, to: m.to });
  const movedAt = new Set(moved.map((m) => m.pointer.slice(at.length)));
  out.moved = moved.filter((m) => m.from !== m.to).map(({ pointer, from, to }) => ({ path: pointer.slice(at.length), from, to }));
  if (!inRange) {
    for (const [pointer, , value] of levelNumbers(doc.stat_block)) {
      if (pointer.startsWith(`${at}/`)) out.left.push({ path: pointer.slice(at.length), text: String(valueAt(doc, pointer.slice(1))) });
    }
  }
  // Every other number the item states, other damage formulas and DCs and dice in its words: a span that reads the
  // same after the move as before it stayed as printed.
  const before = untagItems(item);
  const walk = (node, was, path) => {
    if (Array.isArray(node)) node.forEach((x, i) => walk(x, was?.[i], `${path}/${i}`));
    else if (isObject(node)) for (const [k, x] of Object.entries(node)) { if (!NOT_WORDS.has(k)) walk(x, was?.[k], `${path}/${k}`); }
    else if (typeof node === 'string' && !movedAt.has(path) && !out.left.some((l) => l.path === path)) {
      const [now, then] = [node, typeof was === 'string' ? was : ''].map((t) => [...t.matchAll(PROSE_NUMBERS)].map((m) => m[0]));
      const kept = now.filter((t, i) => t === then[i]);
      if (path.endsWith('/formula') && kept.length) out.left.push({ path, text: node });
      else for (const text of kept) out.left.push({ path, text });
    }
  };
  walk(out.item, before, '');
  return out;
}

const ATTRIBUTES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const section = (subtype, rest) => ({ ...rest, subtype, type: 'stat_block_section' });

// A creature from scratch: the road map's columns read at the level (GM Core pp. 112-116).
function roadmapStep(doc, { road_map, toughness, level }) {
  const fail = (reason) => ({ status: 'failed', reason });
  if (!Object.prototype.hasOwnProperty.call(ROAD_MAPS, road_map)) return fail(`unknown road map ${road_map}; one of ${Object.keys(ROAD_MAPS).join(', ')}`);
  if (!Number.isSafeInteger(level) || level < -1 || level > 24) return fail(`roadmap level must be a whole number from -1 to 24, got ${level}`);
  if (toughness !== undefined && !TABLES.hp.columns.includes(toughness)) return fail(`toughness must be one of ${TABLES.hp.columns.join(', ')}, got ${toughness}`);
  const sb = objectOr(doc?.stat_block);
  // A resistance or weakness is the GM's own pick; a road map writes neither.
  if (levelNumbers(sb).some(([, table]) => table !== 'resistance') || ATTRIBUTES.some((a) => sb.statistics?.[a] !== undefined)) return fail('the creature already has numbers; a road map starts one from scratch');
  const map = { ...ROAD_MAPS[road_map], ...(toughness && { hp: toughness }) };
  // A book range ("20-17" HP) is stored as its midpoint; round it half away from zero, as the level move does.
  const read = (table, stat) => {
    const v = TABLES[table].rows[level + 1][TABLES[table].columns.indexOf(map[stat] ?? 'moderate')];
    return Math.sign(v) * Math.round(Math.abs(v));
  };
  const out = copy(objectOr(doc));
  const s = (out.stat_block = objectOr(out.stat_block));
  s.creature_type = { ...objectOr(s.creature_type), level: level + 0 }; // -0 is a whole number too
  s.statistics = { ...objectOr(s.statistics) };
  for (const a of ATTRIBUTES) s.statistics[a] = read('attribute', a);
  s.senses = { ...objectOr(s.senses), perception: section('perception', { value: read('perception', 'perception') }) };
  const save = (k, name) => section('save', { name, value: read('save', k) });
  // Anything already there (an ability, an immunity on the pool) stays; the numbers go in beside it.
  const pools = listOr(s.defense?.hitpoints);
  s.defense = {
    ...objectOr(s.defense),
    ac: section('armor_class', { value: read('ac', 'ac') }),
    saves: section('saves', { fort: save('fort', 'Fort'), ref: save('ref', 'Ref'), will: save('will', 'Will') }),
    hitpoints: [section('hitpoints', { ...objectOr(pools[0]), hp: read('hp', 'hp') }), ...pools.slice(1)],
  };
  const hit = read('strike_attack', 'strike_attack');
  const kind = map.ranged ? 'ranged' : 'melee';
  const name = map.ranged ? 'Ranged' : 'Melee';
  const dice = TABLES.strike_damage.formulas[level + 1][TABLES.strike_damage.columns.indexOf(map.strike_damage ?? 'moderate')];
  const actions = [section('offensive_action', {
    name, offensive_action_type: 'attack',
    attack: section('attack', {
      name, weapon: 'strike', attack_type: kind,
      action_type: section('action_type', { name: 'One Action' }),
      bonus: section('attack_bonus', { bonuses: [hit, hit - 5, hit - 10] }),
      // ponytail: bludgeoning until the GM names the weapon; the road maps don't say.
      damage: [section('attack_damage', { formula: dice, damage_type: 'bludgeoning' })],
    }),
  })];
  if (map.spell_dc) {
    const dc = read('spell_dc', 'spell_dc');
    actions.push(section('offensive_action', {
      name: 'Spells', offensive_action_type: 'spells',
      spells: section('spells', { name: 'Spells', saving_throw: section('save_dc', { dc, text: `DC ${dc}` }), spell_attack: read('spell_attack', 'spell_attack'), spell_list: [] }),
    }));
  }
  s.offense = { ...objectOr(s.offense), offensive_actions: [...actions, ...listOr(s.offense?.offensive_actions)] };
  return { doc: out, status: 'applied' };
}

function trainingStep(doc, { skill, rank }) {
  const fail = (reason) => ({ status: 'failed', reason });
  if (typeof skill !== 'string' || skill.trim() === '') return fail('training needs a skill (or perception)');
  if (!RANKS.includes(rank)) return fail(`training rank must be one of ${RANKS.join(', ')}, got ${rank}`);
  const level = doc?.stat_block?.creature_type?.level;
  if (!Number.isSafeInteger(level)) return { status: 'waiting', reason: 'the creature has no level yet' };
  const name = skill.trim();
  const out = copy(doc);
  const sb = out.stat_block;
  let pointer, kind;
  if (lower(name) === 'perception') {
    if (!Number.isFinite(sb.senses?.perception?.value)) return { status: 'waiting', reason: 'the creature has no Perception yet' };
    [pointer, kind] = ['/stat_block/senses/perception', 'perception'];
  } else {
    const i = listOr(sb.statistics?.skills).findIndex((s) => lower(s?.name) === lower(name));
    if (i < 0) {
      const attribute = Object.prototype.hasOwnProperty.call(SKILL_ATTRIBUTES, lower(name)) ? SKILL_ATTRIBUTES[lower(name)] : / lore$/i.test(name) ? 'int' : undefined;
      if (!attribute) return fail(`${name} is not a skill; a Lore is named like Sailing Lore`);
      const mod = sb.statistics?.[attribute];
      if (!Number.isFinite(mod)) return { status: 'waiting', reason: `${name} needs the creature's ${attribute[0].toUpperCase()}${attribute.slice(1)} modifier` };
      // As the books list them: before the first skill that sorts after it, leaving the others where they are.
      const added = section('skill', { name: name.replace(/(^|[\s-])\w/g, (c) => c.toUpperCase()), value: mod + proficiency(rank, level), rank });
      const skills = [...listOr(sb.statistics?.skills)];
      const at = skills.findIndex((s) => lower(s?.name) > lower(added.name));
      skills.splice(at < 0 ? skills.length : at, 0, added);
      sb.statistics = { ...objectOr(sb.statistics), skills };
      return { doc: out, status: 'applied' };
    }
    if (!Number.isFinite(sb.statistics.skills[i]?.value)) return fail(`${name} has no number to train`);
    [pointer, kind] = [`/stat_block/statistics/skills/${i}`, 'skill'];
  }
  // Written in place: nothing is built on a skill or Perception, and no prose follows them.
  const entry = pointer.split('/').slice(1).reduce((v, k) => v[k], out);
  entry.value += proficiency(rank, level) - proficiency(RANKS.includes(entry.rank) ? entry.rank : defaultRank(kind, level), level);
  entry.rank = rank;
  return { doc: out, status: 'applied' };
}

// creature_type repeats its traits as fields; in all 4,563 published creatures (pfsrd2-data) size is the size trait,
// rarity the uncommon, rare or unique trait (else Common) and alignment the alignment traits joined by spaces.
// After a step changes the traits, the fields follow. With no size trait left, size stays as it was.
const TRAITS = /^\/stat_block\/creature_type\/traits(\/|$)/;
// was: the document before the step, whose types the Recall Knowledge line had (b7db9); id tags an entry it gains.
function syncCreatureType(doc, was, id) {
  const ct = doc.stat_block.creature_type;
  if (was) moveKnowledgeTypes(was.stat_block, doc.stat_block, doc.edition, (entry) => tagItems([entry], id)[0]);
  const named = (...classes) => listOr(ct.traits).filter((t) => isObject(t) && typeof t.name === 'string' && (t.classes ?? []).some((c) => classes.includes(c))).map((t) => t.name);
  const [size] = named('size');
  if (size !== undefined) ct.size = size;
  ct.rarity = named('uncommon', 'rare', 'unique')[0] ?? 'Common';
  const alignment = named('alignment').join(' ');
  if (alignment) ct.alignment = alignment;
  else delete ct.alignment;
}

// set on creature_type's alignment drives its traits, the reverse of syncCreatureType: the alignment traits go and one
// per word comes in where they were (at the front if there were none), tagged with the step's id. '' is no alignment.
const ALIGNMENTS = ['Lawful', 'Neutral', 'Chaotic'].flatMap((a) => ['Good', 'Neutral', 'Evil'].map((b) => (a === b ? a : `${a} ${b}`)));
function alignmentStep(doc, { value }, id) {
  if (value !== '' && !ALIGNMENTS.includes(value)) return { status: 'failed', reason: `alignment must be one of ${ALIGNMENTS.join(', ')}, or '' for none; got ${value}` };
  if (!isObject(doc?.stat_block?.creature_type)) return { status: 'waiting', reason: 'the creature has no creature_type yet' };
  const out = copy(doc);
  const ct = out.stat_block.creature_type;
  const isAlignment = (t) => isObject(t) && (t.classes ?? []).includes('alignment');
  const traits = listOr(ct.traits);
  const first = traits.findIndex(isAlignment);
  const kept = traits.filter((t) => !isAlignment(t));
  const added = tagItems(value.split(' ').filter(Boolean).map((name) => ({ name, type: 'trait', 'game-obj': 'Traits', classes: ['alignment'] })), id);
  kept.splice(Math.max(first, 0), 0, ...added); // nothing before `first` is an alignment trait, so it's the same index in kept
  ct.traits = kept;
  syncCreatureType(out);
  return { doc: out, status: 'applied' };
}

// A trait taken off creature_type also leaves creature_types, the plain list of names pfsrd2-display draws badges from.
function dropCreatureType(doc, pointer, gone) {
  const ct = doc.stat_block?.creature_type;
  if (/^\/stat_block\/creature_type\/traits\/\d+$/.test(pointer) && Array.isArray(ct?.creature_types)) {
    ct.creature_types = ct.creature_types.filter((n) => lower(n) !== lower(gone?.name));
  }
}

// Where a new trait goes, as the books print them (4,784 of 4,789 published creatures and NPCs): rarity, alignment
// and size in front, in that order, then the rest by name. The printed ones stay where they are.
const TRAIT_LIST = '/stat_block/creature_type/traits';
const FRONT = [['uncommon', 'rare', 'unique'], ['alignment'], ['size']];
const traitRank = (t) => {
  const r = FRONT.findIndex((cs) => (t?.classes ?? []).some((c) => cs.includes(c)));
  return r < 0 ? FRONT.length : r;
};
function traitSlot(traits, item) {
  const r = traitRank(item);
  if (r < FRONT.length) return traits.findLastIndex((t) => traitRank(t) <= r) + 1;
  const at = traits.findIndex((t) => traitRank(t) === FRONT.length && lower(t?.name ?? '') > lower(item.name ?? ''));
  return at < 0 ? traits.length : at;
}

// Languages in book order, alphabetical: 2,489 of the 2,490 published creatures and NPCs with two or more print them
// so, Common in its place ('Aklo, Common') (ly7c). A new one goes before the first that sorts after it.
const LANGUAGE_LIST = '/stat_block/statistics/languages/languages';
function languageSlot(languages, item) {
  const at = languages.findIndex((x) => lower(x?.name ?? '') > lower(item.name ?? ''));
  return at < 0 ? languages.length : at;
}

// A Strike's traits and damage (tvdz, for Monster Lab's Strike editing).
const STRIKE_LIST = /^(\/stat_block\/offense\/offensive_actions\/\d+\/attack)\/(traits|damage)$/;
const signed = (n) => (n >= 0 ? `+${n}` : String(n));
// A trait added to a Strike goes in name order, as 4,568 of 4,693 published Strikes with two or more print them.
const strikeTraitSlot = (traits, item) => {
  const i = traits.findIndex((t) => lower(t?.name) > lower(item.name));
  return i < 0 ? traits.length : i;
};
// Damage with a formula goes before the first entry that is only an effect ('plus 1d6 bleed plus Grab'), as 2,591 of
// 2,598 published Strikes with an effect print it.
const strikeDamageSlot = (damage, item) => {
  const i = item.formula === undefined ? -1 : damage.findIndex((d) => d?.formula === undefined && d?.effect !== undefined);
  return i < 0 ? damage.length : i;
};
// Agile added or taken away: the second and third attacks follow the first at the new penalty (4 apart with agile,
// 5 without), but only if they were printed at the standard spacing for the old state; 7 of 7,526 published Strikes
// aren't, and those are left as printed. The bonus link's printed text ('+22/+17') follows when it matched.
function reworkAgile(attack, had) {
  const now = hasTrait(attack?.traits, 'agile');
  const b = attack?.bonus?.bonuses;
  if (now === had || !Array.isArray(b) || !b.every(Number.isInteger) || b.length < 2) return;
  const [was, step] = had ? [4, 5] : [5, 4];
  if (b.some((x, i) => x !== b[0] - i * was)) return;
  const text = b.slice(1).map(signed).join('/');
  attack.bonus.bonuses = b.map((x, i) => b[0] - i * step);
  const link = attack.bonus.link;
  const next = attack.bonus.bonuses.slice(1).map(signed).join('/');
  if (link?.alt === text) link.alt = next;
  if (link?.name === text) link.name = next;
}

// remove: takes out the list item at target (@<lab_id>), and a trait's name from creature_types.
function removeStep(doc, { target }, id) {
  const out = copy(doc);
  const at = locate(out, target);
  if (at.status) return at;
  const { parent, key, pointer } = at;
  if (!Array.isArray(parent) || !String(target).split('/').at(-1).startsWith('@')) {
    return { status: 'failed', reason: `${target}: remove takes a list item, written @<lab_id>` };
  }
  const rank = SPELL.exec(pointer);
  if (rank) {
    removeSpell(rank[1].split('/').slice(1).reduce((v, k) => v[k], out), Number(rank[2]), key);
    return { doc: out, status: 'applied' };
  }
  const strike = STRIKE_LIST.exec(pointer.slice(0, pointer.lastIndexOf('/')));
  const had = strike && hasTrait(parent, 'agile');
  const [gone] = parent.splice(key, 1);
  if (strike?.[2] === 'traits') reworkAgile(valueAt(out, strike[1].slice(1)), had);
  dropCreatureType(out, pointer, gone);
  if (TRAITS.test(pointer)) syncCreatureType(out, doc, id);
  return { doc: out, status: 'applied' };
}

// Where a new Strike goes, in book order (melee Strikes, then ranged): after the last Strike of its kind; a ranged
// Strike with none before it goes after the last melee one; otherwise first.
const STRIKE_ORDER = ['melee', 'ranged'];
function strikeSlot(actions, kind) {
  const upTo = STRIKE_ORDER.slice(0, STRIKE_ORDER.indexOf(kind) + 1);
  for (const k of upTo.reverse()) {
    const last = actions.findLastIndex((x) => x?.attack?.attack_type === k);
    if (last >= 0) return last + 1;
  }
  return 0;
}

// Spells. A spell entry's spell_list holds ranks in book order: ranks high to low, then cantrips, then constant
// lists high to low. 'N slots' belongs to the rank and is printed on its last spell (758 of 790 lists).
const SPELL = /^(\/stat_block\/offense\/offensive_actions\/\d+\/spells\/spell_list)\/(\d+)\/spells\/\d+$/;
const SPELL_LIST = /^\/stat_block\/offense\/offensive_actions\/\d+\/spells\/spell_list$/;
// 'N slots' may share count_text with a note ('self only; 4 slots', '*, 4 slots'): only that part moves.
const SLOTS = /\d+ slots?\b/;
const rankKey = (r) => [r.constant ? 2 : r.cantrips ? 1 : 0, -(r.level ?? 0)];
const sameRank = (a, b) => a.level === b.level && !a.cantrips === !b.cantrips && !a.constant === !b.constant;
// Takes the slots off a spell, leaving any note; a spell left with none is cast once, as printed (count: 1).
function takeSlots(spell) {
  const slots = SLOTS.exec(spell?.count_text ?? '')?.[0];
  if (slots === undefined) return undefined;
  const rest = spell.count_text.replace(slots, '').replace(/^[\s;,]+|[\s;,]+$/g, '');
  if (rest) spell.count_text = rest;
  else {
    delete spell.count_text;
    spell.count = 1;
  }
  return slots;
}
// Puts slots on a spell after its note; a printed slots holder has no count.
function giveSlots(spell, slots) {
  spell.count_text = spell.count_text ? `${spell.count_text}; ${slots}` : slots;
  delete spell.count;
}
// Takes a spell out of its rank, the slots going to the new last spell; an empty rank goes too.
function removeSpell(ranks, ri, si) {
  const spells = ranks[ri].spells;
  const [gone] = spells.splice(si, 1);
  if (spells.length === 0) ranks.splice(ri, 1);
  else {
    const slots = takeSlots({ ...gone });
    if (slots !== undefined) giveSlots(spells.at(-1), slots);
  }
}
// Merges a one-spell rank into its match, alphabetically, a spell added last taking the slots; or inserts the rank
// before the first that sorts after it (58 entries print a second run of ranks; this lands in the first).
function addSpell(ranks, rank, id) {
  if (!Array.isArray(rank.spells) || rank.spells.length !== 1 || !isObject(rank.spells[0])) return 'a spell rank to add holds one spell';
  const into = ranks.find((r) => isObject(r) && sameRank(r, rank));
  if (!into) {
    const k = rankKey(rank);
    const at = ranks.findIndex((r) => { const [g, l] = rankKey(r); return g > k[0] || (g === k[0] && l > k[1]); });
    ranks.splice(at < 0 ? ranks.length : at, 0, tagItems([untagItems(rank)], id)[0]);
    return undefined;
  }
  const spells = (into.spells ??= []);
  const spell = tagItems([untagItems(rank.spells[0])], id)[0];
  const at = spells.findIndex((x) => lower(x?.name ?? '') > lower(spell.name ?? ''));
  if (at < 0 && !SLOTS.test(spell.count_text ?? '')) {
    const holder = spells.find((x) => SLOTS.test(x?.count_text ?? ''));
    if (holder) giveSlots(spell, takeSlots(holder));
  }
  spells.splice(at < 0 ? spells.length : at, 0, spell);
  return undefined;
}
// A new spell entry goes after the last spell entry, or else after the last Strike (1,941 of 1,971 casters), or first.
const spellEntrySlot = (actions) => {
  const last = [actions.findLastIndex((x) => x?.offensive_action_type === 'spells'), actions.findLastIndex((x) => x?.attack)].find((i) => i >= 0);
  return last === undefined ? 0 : last + 1;
};

const ABILITY_LISTS = ['/stat_block/offense/offensive_actions', '/stat_block/defense/automatic_abilities',
  '/stat_block/defense/reactive_abilities', '/stat_block/interaction_abilities'];

// add: appends a hand-written item to the list at section, creating the list on an existing parent. The item and
// anything nested in it get lab_ids with the step's id as origin, so every replay gives the same ids.
function addStep(doc, { section, item, replaces }, id) {
  const fail = (reason) => ({ status: 'failed', reason });
  if (!isObject(item)) return fail('add needs an item, an object');
  const out = copy(doc);
  // Many creatures have no languages at all, not an empty list of them.
  if (/^\/stat_block\/statistics\/languages\//.test(section) && isObject(out.stat_block?.statistics)) out.stat_block.statistics.languages ??= { type: 'stat_block_section', subtype: 'languages' };
  const at = locate(out, section);
  if (at.status) return at;
  const { parent, key } = at;
  if (Array.isArray(parent) || !isObject(parent)) return fail(`${section}: add takes a list, not a list item`);
  parent[key] ??= [];
  const list = parent[key];
  if (!Array.isArray(list)) return fail(`${section} is not a list`);
  if (list.some((x) => !isObject(x))) return fail(`${section} holds plain values, not items`);
  const strike = STRIKE_LIST.exec(at.pointer);
  const had = strike && hasTrait(list, 'agile');
  // replaces, outside a spell_list: the lab id of an item taken out in the same step (a borrowed claw for the
  // creature's own). For offensive_actions and the three ability lists it may be in any of the four, since one
  // creature's automatic ability is another's reactive one; for any other list, in this one. An ability put into
  // the list it came out of takes its place; anything else goes where add puts it.
  let slot;
  if (replaces !== undefined && !SPELL_LIST.test(at.pointer)) {
    if (typeof replaces !== 'string' || replaces === '') return fail('replaces names an item by its lab id');
    const lists = ABILITY_LISTS.includes(at.pointer)
      ? [list, ...ABILITY_LISTS.map((p) => locate(out, p)).filter((l) => !l.status && Array.isArray(l.parent[l.key])).map((l) => l.parent[l.key])]
      : [list];
    const from = lists.find((l) => l.some((x) => x?.lab_id === replaces));
    if (!from) return { status: 'waiting', reason: `${nameOf(replaces)}: no longer on the creature` };
    const i = from.findIndex((x) => x?.lab_id === replaces);
    const [gone] = from.splice(i, 1);
    dropCreatureType(out, `${at.pointer}/${i}`, gone);
    const placed = (at.pointer === '/stat_block/offense/offensive_actions'
      && (item.offensive_action_type === 'spells' || (item.offensive_action_type === 'attack' && STRIKE_ORDER.includes(item.attack?.attack_type))))
      || at.pointer === TRAIT_LIST || at.pointer === LANGUAGE_LIST || strike?.[2] === 'traits';
    if (from === list && !placed) slot = i;
  }
  if (SPELL_LIST.test(at.pointer)) {
    // replaces: a spell of this entry taken out first, as remove would, so a spell moves rank in one step.
    if (replaces !== undefined) {
      if (typeof replaces !== 'string' || replaces === '') return fail('replaces names a spell by its lab id');
      const ri = list.findIndex((r) => (r.spells ?? []).some((x) => x?.lab_id === replaces));
      if (ri < 0) return { status: 'waiting', reason: `${nameOf(replaces)}: no longer on the creature` };
      removeSpell(list, ri, list[ri].spells.findIndex((x) => x?.lab_id === replaces));
    }
    const reason = addSpell(list, item, id);
    return reason ? fail(reason) : { doc: out, status: 'applied' };
  }
  const added = tagItems([untagItems(item)], id)[0];
  // A Strike or spell entry added to offensive_actions goes where the book puts it, as equip's do; anything else
  // goes at the end.
  const kind = item.offensive_action_type === 'attack' ? item.attack?.attack_type : undefined;
  const actions = at.pointer === '/stat_block/offense/offensive_actions';
  if (slot !== undefined) list.splice(slot, 0, added);
  else if (actions && STRIKE_ORDER.includes(kind)) list.splice(strikeSlot(list, kind), 0, added);
  else if (actions && item.offensive_action_type === 'spells') list.splice(spellEntrySlot(list), 0, added);
  else if (at.pointer === TRAIT_LIST) list.splice(traitSlot(list, item), 0, added);
  else if (at.pointer === LANGUAGE_LIST) list.splice(languageSlot(list, item), 0, added);
  else if (strike?.[2] === 'traits') list.splice(strikeTraitSlot(list, item), 0, added);
  else if (strike?.[2] === 'damage') list.splice(strikeDamageSlot(list, item), 0, added);
  else list.push(added);
  if (strike?.[2] === 'traits') reworkAgile(valueAt(out, strike[1].slice(1)), had);
  if (TRAITS.test(at.pointer)) syncCreatureType(out, doc, id);
  return { doc: out, status: 'applied' };
}

// What a rename says of its gear line's data (mchxw, 521-Architect): params.gear on a set of the line's name. Why it isn't
// usable, or undefined. Steps come from people, so every shape is checked; a rune and a material may carry fields besides these.
const GEAR_NAME = /^\/stat_block\/gear\/\d+\/name$/;
const GEAR_IDS = ['game_id', 'entry_id', 'entry_type'];
const isGameId = (v) => typeof v === 'string' && /^[0-9a-f]{32}$/.test(v);
const isEntryId = (v) => typeof v === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);
const GEAR_TYPES = ['armor', 'equipment', 'shields', 'weapons'];
const badPart = (x, grade) => !isObject(x) || !isGameId(x.game_id) || !GEAR_TYPES.includes(x.entry_type) || (x.entry_id !== undefined && !isEntryId(x.entry_id)) || (x.grade !== undefined && !grade(x.grade)) || JSON.stringify(x).length > 1000;
// A rune's choices, as pfsrd2-data-api's ParseChoices takes them: { damage_type: 'fire' }. Sizes are in UTF-8 bytes.
const bytes = (s) => [...s].reduce((n, c) => { const p = c.codePointAt(0); return n + (p < 0x80 ? 1 : p < 0x800 ? 2 : p < 0x10000 ? 3 : 4); }, 0);
const isWord = (s) => typeof s === 'string' && s.trim() !== '' && bytes(s) <= 100;
const isAnswer = (v) => (Array.isArray(v) ? v.length >= 1 && v.length <= 20 && v.every(isWord) : isWord(v));
const isChoices = (c) => isObject(c) && Object.keys(c).length >= 1 && Object.keys(c).length <= 8 && Object.entries(c).every(([k, v]) => isWord(k) && isAnswer(v));
const badRune = (r) => {
  if (!isObject(r) || r.choices === undefined) return badPart(r, Number.isSafeInteger);
  const { choices, ...rest } = r;
  return !isChoices(choices) || badPart(rest, Number.isSafeInteger);
};
function badGear(gear) {
  if (!isObject(gear)) return 'gear must be an object';
  const { runes, material, variant, game_id, entry_id, entry_type, ...rest } = gear;
  if (Object.keys(rest).length) return `gear has unknown keys: ${Object.keys(rest).join(', ').slice(0, 100)}`;
  if (runes !== undefined && (!Array.isArray(runes) || runes.length > 20 || runes.some(badRune))) return 'gear.runes must be a list of at most 20 runes, each with a game_id, an entry_type and, if any, a whole-number grade and choices (1 to 8, each answered by text or a list of 1 to 20)';
  if (material !== undefined && material !== null && (material.choices !== undefined || badPart(material, (g) => ['low', 'standard', 'high'].includes(g)))) return 'gear.material must be null or have a game_id, an entry_type and, if any, a grade of low, standard or high';
  if (variant !== undefined && variant !== null && (typeof variant !== 'string' || variant === '' || variant.length > 200)) return 'gear.variant must be null or a name';
  if (GEAR_IDS.some((k) => gear[k] !== undefined) && !(isGameId(game_id) && isEntryId(entry_id) && GEAR_TYPES.includes(entry_type))) return 'gear.game_id, entry_id and entry_type go together, each a valid id or type';
  return undefined;
}
// A renamed line with a game_id: gear is its data now, null taking a key off. Without gear (each rune step saved before it) the
// name's runes and material are unknown, which pending says. A line with no game_id has no such data to keep true.
function renameGear(line, gear, renamed) {
  if (line.game_id === undefined || (gear === undefined && !renamed)) return;
  if (gear === undefined) {
    delete line.runes;
    delete line.material;
    line.pending = 'rune';
    return;
  }
  delete line.pending;
  for (const [k, v] of Object.entries(gear)) {
    if (v === null) delete line[k];
    else if (v !== undefined) line[k] = copy(v);
  }
}

export function applyStep(doc, step) {
  const fail = (reason) => ({ status: 'failed', reason });
  if (!isObject(step)) return fail('a step must be an object');
  if (step.v !== 1) return fail(`step version ${step.v} is not supported`);
  if (step.kind === 'equip' || step.kind === 'unequip') return gearStep(doc, step, `lab:${step.id}`);
  if (step.kind === 'level') return levelStep(doc, isObject(step.params) ? step.params : {});
  if (step.kind === 'roadmap') return roadmapStep(doc, isObject(step.params) ? step.params : {});
  if (step.kind === 'training') return trainingStep(doc, isObject(step.params) ? step.params : {});
  if (step.kind === 'set' && step.params?.target === '/stat_block/creature_type/alignment') return alignmentStep(doc, step.params, step.id);
  if (step.kind === 'remove') return removeStep(doc, isObject(step.params) ? step.params : {}, step.id);
  if (step.kind === 'add') return addStep(doc, isObject(step.params) ? step.params : {}, step.id);
  if (step.kind !== 'bonus' && step.kind !== 'set') return fail(`unknown step kind ${step.kind}`);
  const params = step.params ?? {};
  const out = copy(doc);
  const at = locate(out, params.target);
  if (at.status) return at;
  const { parent, key, pointer, holder } = at;
  const current = parent[key];
  const source = `lab:${step.id}`;
  const done = (result) => {
    follow(result, pointer, current);
    if (TRAITS.test(pointer)) syncCreatureType(result, doc, step.id);
    return { doc: result, status: 'applied' };
  };

  if (step.kind === 'bonus') {
    const { amount, on, note } = params;
    if (!Number.isFinite(amount)) return fail(`bonus amount must be a number, got ${amount}`);
    if (on !== 'value' && on !== 'roll') return fail(`bonus on must be value or roll, got ${on}`);
    if (current === undefined) return { status: 'waiting', reason: `${params.target} is not on the creature` };
    if (key === 'formula' && typeof current === 'string' && on === 'value') {
      if (!Number.isSafeInteger(amount)) return fail(`a bonus on a formula must be a whole number, got ${amount}`);
      const formula = addFlat(current, amount);
      if (formula === undefined) return fail(`${params.target}: ${current} is not dice and/or a number`);
      parent[key] = formula;
      return done(out);
    }
    if (typeof current !== 'number') return fail(`${params.target} is not a number`);
    if (on === 'roll') {
      const name = typeof note === 'string' && note !== '' ? note : `${amount < 0 ? '' : '+'}${amount}`;
      (holder.modifiers ??= []).push({ name, type: 'stat_block_section', subtype: 'modifier' });
      return { doc: out, status: 'applied' };
    }
    const moved = addToNumber(out, pointer, amount, source);
    if (moved) return done(moved);
    parent[key] = current + amount;
    return done(out);
  }

  const { value, gear } = params;
  if (value === undefined) return fail('set needs a value');
  const named = GEAR_NAME.test(pointer);
  if (named && typeof value !== 'string') return fail("a gear line's name is text");
  if (gear !== undefined) {
    const bad = named ? badGear(gear) : "gear goes with a gear line's name";
    if (bad) return fail(bad);
  }
  if (typeof current === 'number') {
    if (!Number.isFinite(value)) return fail(`${params.target} is a number; set it to a number`);
    // As a delta, so the value lands as typed and what it is built on (an attribute) still moves it later.
    const moved = addToNumber(out, pointer, value - current, source);
    if (moved) return done(moved);
  }
  if (isObject(current) && current.lab_id !== undefined) {
    if (!isObject(value)) return fail(`${params.target} is an item; set it to an object`);
    parent[key] = { ...copy(value), lab_id: current.lab_id };
  } else {
    parent[key] = copy(value);
  }
  if (named) renameGear(parent, gear, value !== current);
  return done(out);
}
