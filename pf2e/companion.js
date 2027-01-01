// Animal companions (fc82.56; 521-Architect's docs/architecture/companions-snares-archetypes.md §2). A record's companion block
// ({ nodes, effects, damage, grants }) is for the companion, not its owner: the owner's build carries it, and a second build
// here applies the blocks, each under its owner application's path, so a part keeps the place it came from. What's wrong with
// a part (red, blue, crossed out) is the owner's to say: this build's own marks aren't used.
import { Registry } from '../src/registry.js';
import { build } from '../src/build.js';
import { CLASS_HP, LEVEL_VALUE, MODULES, WHEN_NODE } from './modules.js';
import { badMark, isMarked, levelValueAt } from './level.js';
import { OFF_GUARD, strikeRules } from './strikes.js';
import { RESISTANCES, SKILL_ATTRIBUTES } from './rules.js';
import { gearEntry } from './apply.js';
import { OVERLAYS } from './records/index.js';

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const list = (x) => (Array.isArray(x) ? x : []);
const id = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const SIZES = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'];
// The abilities a feat prints beside its text (Primal Howl's): "Primal Howl (Two Actions, once per hour): Your animal companion ...".
const printedAbilities = (feat) => (feat.abilities ?? []).filter((x) => typeof x?.name === 'string' && typeof x.effect === 'string')
  .map((x) => { const when = [x.action_type?.name, x.frequency].filter((w) => typeof w === 'string').join(', '); return `${x.name}${when && ` (${when})`}: ${x.effect}`; });
export const STAGES = [undefined, 'young', 'mature', 'nimble', 'savage', 'unseen', 'genie-touched', 'indomitable', 'specialized'];

// Its type's words at its stage (521-Architect §2): of two values printed, the one that applies. The type's record has the full text.
const AT_STAGE = [
  // "1d8 slashing damage (2d8 for a mature shark or 3d8 for a specialized companion)"
  [/(\d+d\d+)( \w+ damage) \((\d+d\d+) for a mature [\w -]+ or (\d+d\d+) for a specialized companion\)/g, (o) => (_, a, words, b, c) => `${o.specialized ? c : o.mature ? b : a}${words}`],
  // "2d6 bludgeoning (3d6 for a specialized companion) damage"
  [/(\d+d\d+)([^().]*?) \((\d+d\d+) for a specialized companion\)/g, (o) => (_, a, words, b) => `${o.specialized ? b : a}${words}`],
  // "1d4 poison damage or 2d4 poison damage if the scorpion is a specialized companion"
  [/(\d+d\d+ \w+ damage) or (\d+d\d+ \w+ damage) if the [\w ]+ is a specialized companion/g, (o) => (_, a, b) => (o.specialized ? b : a)],
  // "takes 1d8 slashing damage from the bear. If your bear is nimble or savage, the slashing damage increases to 2d8."
  [/\d+d\d+( (?:persistent )?\w+ damage)\b([^]*?) If your [\w ]+ is nimble or savage, the\1 increases to (\d+d\d+)\./g, (o) => (all, kind, words, b) => (o.advanced ? `${b}${kind}${words}` : all.replace(/ If your [\w ]+ is nimble or savage, [^.]*\.$/, ''))],
  // "deals 12 bludgeoning damage … If the snake is a specialized animal companion, increase this damage to 20."
  [/\b\d+( \w+ damage)\b([^]*?) If the [\w ]+ is a specialized animal companion, increase this damage to (\d+)\./g, (o) => (all, kind, words, b) => (o.specialized ? `${b}${kind}${words}` : all.replace(/ If the [\w ]+ is a specialized [^.]*\.$/, ''))],
];
export const atStage = (text, o) => (typeof text !== 'string' ? text : AT_STAGE.reduce((t, [re, to]) => t.replace(re, to(o)), text));

// A printed attack as a weapon record of its own, so its Strike is built as every other's. ponytail: print gives a companion's
// attack no weapon group; brawling, as other unarmed attacks, until something reads it.
// more: dice its Special gives this attack, and how many more once it's specialized (the scorpion's stinger, fc82.77).
const MORE_DICE = /^(?:The|Your) [\w ]+['’]s ([\w ]+) attack deals an additional (\d+)d(\d+) (\w+) damage or (\d+)d\3 \4 damage if the [\w ]+ is a specialized companion\.?$/i;
// "The wyvern's stinger attack deals additional poison damage equal to 1 + 1 per weapon damage die."
const PER_WEAPON_DIE = /^The [\w ]+['’]s ([\w ]+) attack deals additional (\w+) damage equal to (\d+) \+ 1 per weapon damage die\.$/;
// "The fiery leopard's natural attacks deal 1 fire damage (...). This damage increases to 1d4 when the fiery leopard becomes a nimble or savage animal companion."
const ALL_ATTACKS = /natural attacks deal (\d+) (\w+) damage\b[^.]*\. This damage increases to (\d+)d(\d+) when the [\w ]+ becomes a nimble or savage animal companion\.$/;
// "Your cat deals 1d4 extra precision damage against off-guard targets."
const PRECISION = /^Your [\w ]+ deals (\d+)d(\d+) extra precision damage against (?:off-guard|flat-footed) targets\.$/;
// An attack's printed "plus" with no number of its own (the roc's Grab, the giant wasp's poison), which its Strike's damage keeps.
const plusOf = (c, a) => (list(c.special).some((s) => [MORE_DICE, PER_WEAPON_DIE].some((re) => re.exec(s?.text ?? '')?.[1] === a.weapon)) ? [] : list(a.damage).filter((d) => typeof d?.effect === 'string'));
function attackRecord(a, i, more, perDie) {
  const mode = { name: a.weapon, subtype: a.attack_type, traits: list(a.traits), weapon_group: { name: 'Brawling' }, ...(a.range ? { range: a.range } : {}),
    // "doesn't apply the ghost's Strength modifier"
    ...(list(a.damage).some((d) => /doesn['’]t apply [^.]*Strength modifier/.test(d?.notes ?? '')) ? { no_strength: true } : {}),
    damage: list(a.damage).map((d) => { const m = /^(\d+)d(\d+)$/.exec(d?.formula ?? ''); return m ? { ...d, dice_count: Number(m[1]), die_size: Number(m[2]) } : d; }) };
  if (more) mode.damage = [...mode.damage.filter((d) => d.dice_count), { damage_type: more[4], formula: `${more[2]}d${more[3]}`, dice_count: Number(more[2]), die_size: Number(more[3]) }];
  if (perDie) mode.damage = [...mode.damage.filter((d) => d.dice_count), { damage_type: perDie[2], formula: perDie[3] }];
  const json = { name: a.weapon, type: 'weapon', stat_block: { traits: [], statistics: { category: 'Unarmed' }, offense: { weapon_modes: [mode] } } };
  const { not_encoded: _, ...rules } = strikeRules(json, { [a.attack_type]: { mode: a.attack_type } });
  if (more) rules.effects.push({ target: `strikes.{app}.${a.attack_type}.damage.${mode.damage.length - 1}.count`, compute: WHEN_NODE, args: { node: 'companion.specialized', value: more[5] - more[2] } });
  if (perDie) rules.effects.push({ target: `strikes.{app}.${a.attack_type}.damage.${mode.damage.length - 1}.flat`, from: `strikes.{app}.${a.attack_type}.damage.0.count` });
  return { id: `pf2e:companion:attack-${i}`, name: a.weapon, type: 'weapon', json, ...rules };
}

// Focus spells of the owner's that act on the companion (fc82.79; Player Core p. 383), by name, whatever gave them: { text,
// effects? } at the spell's rank, "half your level rounded up".
const status = (target, value, name, more = {}) => ({ target, value, bonus_type: 'status', situation: `with ${name}`, ...more });
const SPELLS = {
  'heal companion': (rank) => ({ text: `1 action, touch: ${rank}d10 Hit Points. 2 actions, 30 feet: ${rank}d10+${8 * rank} Hit Points.` }),
  'magic hide': () => ({ text: '+1 status bonus to AC for 1 minute.', effects: [status('ac', 1, 'Magic Hide')] }),
  // The Advanced Player's Guide's (aonid 768) always makes it Huge. No switch if every size it could be is too big already.
  'enlarge companion': (rank, { aonid, sizes }) => {
    const [size, damage, reach] = rank >= 4 || aonid === 768 ? ['Huge', 4, '10 feet (15 feet if it started out Tiny)'] : ['Large', 2, '5 feet (10 feet if it started out Tiny)'];
    return { text: `For 1 minute it's ${size}: clumsy 1, its reach increases by ${reach}, and +${damage} status bonus to melee damage. No effect if it's already ${size} or larger.`,
      effects: sizes.every((s) => SIZES.indexOf(s) >= SIZES.indexOf(size)) ? [] : [status('strikes.*.*.damage.0.flat', damage, 'Enlarge Companion', { where: { kind: 'melee', main: true } })] };
  },
};

// The sizes a companion of this type could be: the one picked, or each printed. "If your companion is Medium or smaller, it grows by one size."
const sizesOf = (c, chosen, grows) => list(c.sizes).filter((s, _, all) => chosen === undefined || !all.some((x) => x.toLowerCase() === chosen) || s.toLowerCase() === chosen).map((s) => {
  let n = SIZES.indexOf(s);
  for (let k = grows; k > 0 && n >= 0 && n <= 2; k--) n++;
  return SIZES[n] ?? s;
});

// The companion a unique one is based on (the Fiery Leopard), by the link's AoN id: the type grants it, and what the type doesn't print is its base's.
const BASES = { 4: { name: 'Cat', entry_id: 'de7e3332-909a-404c-b3ad-7ac8a7962483', game_id: 'd3be0e1ee6871e9df71ceb47a29ae823', version: '1.0', book: 'Core Rulebook', page: 215 } };
const NUMBERS = ['str', 'dex', 'con', 'int', 'wis', 'cha', 'hit_points'];

// What its traits give (Book of the Dead p. 37, Rage of Elements p. 39): immunities, beside the record's own, each once.
const TRAIT_IMMUNITIES = { undead: ['death effects', 'disease', 'poison'], mindless: ['mental'], elemental: ['bleed', 'paralyzed', 'poison', 'sleep'] };
const hasTrait = (c, t) => list(c.traits).some((x) => id(x?.name) === t);
const each = (rows) => rows.filter((x, i) => rows.findIndex((y) => id(y.name) === id(x.name)) === i);
const immunitiesOf = (c) => each([...list(c.immunities), ...Object.entries(TRAIT_IMMUNITIES).flatMap(([t, names]) => (hasTrait(c, t) ? names.map((name) => ({ type: 'stat_block_section', subtype: 'immunity', name })) : []))]);
// "The only skills in which a mindless companion is trained are Acrobatics and Athletics, and it can't become trained in other skills", whatever
// would train it; nor does a specialization raise its Intelligence.
const mindful = (e) => !/^rank\.skills\.(?!acrobatics$|athletics$)/.test(e.target) && e.target !== 'attributes.int';
// A record's lists with only entries that can be read: one with no words or number is left out, not shown as undefined.
const ROWS = { immunities: (x) => typeof x.name === 'string', weaknesses: (x) => typeof x.name === 'string' && (isMarked(x) ? !badMark(x) : Number.isFinite(x.value)), special: (x) => typeof x.text === 'string', skills: (x) => typeof x.name === 'string' };
ROWS.resistances = ROWS.weaknesses;
const tidy = (c) => ({ ...c, ...Object.fromEntries(Object.entries(ROWS).filter(([k]) => c[k] !== undefined).map(([k, ok]) => [k, list(c[k]).filter((x) => x !== null && typeof x === 'object' && ok(x))])) });
// The Fiery Leopard is its base and what it prints itself: { json's animal_companion, joined }.
const joined = (own, base) => (!base ? own : { ...base, ...own, traits: each([...list(base.traits), ...list(own.traits)]), special: [...list(base.special), ...list(own.special)] });

// A published animal_companion's rules (PFSRD2-Parser-remx): its sizes a choice of the owner's, the rest for the companion.
export function companionType(published) {
  const c = tidy(published.animal_companion ?? {});
  const add = (target, name, more = {}) => ({ target, op: 'add', entry: { id: id(name), name, ...more } });
  const skills = list(c.skills).map((s) => id(s?.name));
  const sizes = list(c.sizes).map((s) => s.toLowerCase());
  const base = c.base_companion ? BASES[c.base_companion.aonid] : undefined;
  const mindless = hasTrait(c, 'mindless');
  const all = list(c.special).map((s) => ALL_ATTACKS.exec(s?.text ?? '')).find(Boolean);
  const precision = list(c.special).map((s) => PRECISION.exec(s?.text ?? '')).find(Boolean);
  const order = /^You are a member of the (\w+) order\.?$/i.exec(c.access ?? '')?.[1];
  return {
    // Its owner's picks read it: an Ambusher can't be mindless.
    nodes: mindless ? { 'companions.mindless': { base: 0 } } : {}, effects: mindless ? [{ target: 'companions.mindless', value: 1 }] : [],
    ...(base ? { grants: [{ id: 'base', level: 1, ref: base }] } : {}),
    choices: sizes.length > 1 ? [{ id: 'size', level: 1, options: sizes }] : [],
    not_encoded: [...skills.filter((s) => !Object.hasOwn(SKILL_ATTRIBUTES, s)).map((s) => `Its skill ${s} isn't on the sheet`),
      ...(!base && !NUMBERS.every((k) => Number.isInteger(c[k])) ? [`${published.name}: its attributes and Hit Points aren't printed, so it has no sheet`] : [])],
    ...(order ? { entry: { id: id(order), name: order } } : {}),
    companion: {
      effects: [
        ...['str', 'dex', 'con', 'int', 'wis', 'cha'].filter((a) => Number.isInteger(c[a])).map((a) => ({ target: `attributes.${a}`, value: c[a] })),
        // "Ancestry Hit Points from its type, plus 6 plus its Constitution modifier for each level you have."
        ...(Number.isInteger(c.hit_points) ? [{ target: 'hp_max', value: c.hit_points }, { target: 'hp_max', compute: CLASS_HP, args: { hp: 6 } }] : []),
        ...list(c.speed?.movement).filter((m) => Number.isFinite(m?.value)).map((m) => ({ target: m.movement_type === 'walk' ? 'speed' : `speed.${m.movement_type}`, value: m.value, bonus_type: 'speed' })),
        ...(list(c.speed?.movement).some((m) => m?.movement_type === 'swim' && m.value > 0) ? [{ target: 'companion.swims', value: 1 }, { target: 'companion.no_swim', value: -1 }] : []),
        ...skills.filter((s) => Object.hasOwn(SKILL_ATTRIBUTES, s)).map((s) => ({ target: `rank.skills.${s}`, op: 'rank', value: 1 })),
        ...list(c.traits).map((t) => add('traits', t.name)),
        // "The companion has negative healing": the ability's name in its own edition, once.
        ...(hasTrait(c, 'undead') || list(c.automatic_abilities).some((a) => /^(void|negative) healing$/i.test(a?.name)) ? [{ target: 'abilities.automatic', op: 'add',
          entry: { id: 'void_healing', ...(published.edition === 'legacy' ? { name: 'negative healing', aonid: 42 } : { name: 'void healing', aonid: 83 }), game_obj: 'MonsterAbilities', on: 'hitpoints' } }] : []),
        // "Resistances fire (equal to the water elemental's level)".
        ...list(c.resistances).filter((x) => RESISTANCES.includes(id(x?.name))).map((x) => ({ target: `resistances.${id(x.name)}`, ...(isMarked(x) ? { compute: LEVEL_VALUE, args: x.level_value } : { value: x.value }), bonus_type: 'resistance' })),
        ...(precision ? [{ target: 'strikes.*.*.damage', op: 'append', value: { count: Number(precision[1]), die: Number(precision[2]), type: 'precision' }, against: OFF_GUARD }] : []),
        ...(all ? [{ target: 'strikes.*.*.damage', op: 'append', value: { count: 0, die: Number(all[4]), flat: Number(all[1]), type: all[2] } },
          { target: `strikes.*.*.damage.${published['entry-id']}@{app}.count`, compute: WHEN_NODE, args: { node: 'companion.advanced', value: Number(all[3]) } },
          { target: `strikes.*.*.damage.${published['entry-id']}@{app}.flat`, compute: WHEN_NODE, args: { node: 'companion.advanced', value: -all[1] } }] : []),
        // The bat's: "the bat can use hearing as a precise sense within this range", on the range, with precise its link.
        ...list(c.senses).map((s) => [s, s.modifiers?.[0]?.name ?? s.range?.modifiers?.[0]?.links?.[0]?.name]).map(([s, acuity]) => add('senses', s.name, { ...(acuity ? { acuity } : {}), ...(Number.isFinite(s.range?.range) ? { range: s.range.range } : {}) })),
      ],
      grants: list(c.attacks).map((a, i) => attackRecord(a, i, ...[MORE_DICE, PER_WEAPON_DIE].map((re) => list(c.special).map((s) => re.exec(s?.text ?? '')).find((m) => m?.[1] === a.weapon)))).map((part, i) => ({ id: `attack-${i}`, ref: { id: part.id, part } })),
    },
  };
}

// Made on first use: the goja bundle loads the records after this file.
let registry, root;
const start = () => {
  if (root) return;
  registry = new Registry();
  for (const [hash, fn] of Object.entries(MODULES)) registry.addModule(hash, fn);
  const [character, own] = ['character', 'companion'].map((r) => OVERLAYS.find((o) => o.id === `pf2e:rules:${r}`));
  root = { ...character, ...own, stacking: { ...character.stacking, ...own.stacking }, nodes: { ...character.nodes, ...own.nodes }, effects: [...character.effects, ...own.effects],
    choices: character.choices.filter((c) => c.id === 'level'), grants: [] };
};
const built = new WeakMap();
// The companions of a build, each { base, type (applications of the owner's), advancements (nimble, Ambusher: theirs too), abilities ({ app, name, text }: what your feats and spells do for it), lacks (lines for its notes), hunts (it shares Hunt Prey and the edge), worn (its barding), result (its own build) }: result.graph explains
// a companion's numbers. One with no type picked yet isn't listed. Kept with the owner's result, so a second call costs nothing.
export function companionBuilds(result) {
  if (!built.has(result)) built.set(result, make(result));
  return built.get(result);
}
const pickOf = (result, slot) => result.picks.filter((p) => p.slot === slot).sort((a, b) => cmp(a.step ?? '', b.step ?? ''))[0];
// Nimble is one stage in either edition.
const sameAs = (a) => (a.record.type === 'companion_advancement' ? a.record.name : a.record.id);
const isEdge = (a) => /^hunter.?s edge$/i.test(a.record.json?.subclass?.kind ?? '');
function make(result) {
  const crossed = new Set((result.crossed ?? []).filter((c) => c.line === undefined).map((c) => c.app));
  const live = result.applications.filter((a) => !crossed.has(a.path) && !a.ended);
  const bases = live.filter((a) => a.record.id === 'pf2e:companion').sort((a, b) => a.level - b.level || cmp(a.path, b.path));
  const under = (a, base) => a.path.startsWith(`${base.path}/`) || a.slot?.startsWith(`${base.path}/`);
  // A homemade type has no companion block (checkUserRecord refuses one), so nothing to build.
  // What a rule mark names, and what came from it: as character.js colors a number.
  const marked = (result.marks ?? []).filter((m) => m.kind === 'rule' && m.code !== 'crossed_out' && m.code !== 'off_book').flatMap((m) => [m.app, m.step, ...(m.apps ?? [])]).filter((x) => x !== undefined);
  const parentOf = new Map(result.applications.map((a) => [a.path, a.parent]));
  const ruled = new Set(live.map((a) => a.path).filter((p) => { for (let at = p, n = 0; at !== undefined && n < 64; at = parentOf.get(at), n++) if (marked.includes(at)) return true; return false; }));
  const typed = bases.map((base) => ({ base, type: live.filter((a) => a.slot === `${base.path}/type` && !a.user && a.record.companion && a.record.json?.animal_companion).sort((a, b) => cmp(a.path, b.path))[0] })).filter((x) => x.type)
    // The Fiery Leopard's Cat, which its type grants.
    .map((x) => ({ ...x, from: live.find((a) => a.parent === x.type.path && a.record.type === 'animal_companion' && a.record.json?.animal_companion) }))
    .map((x) => ({ ...x, c: joined(tidy(x.type.record.json.animal_companion), x.from && tidy(x.from.record.json.animal_companion)) }))
    .filter((x) => NUMBERS.every((k) => Number.isInteger(x.c[k])));
  return typed.map(({ base, type, from, c }, i) => {
    // ponytail: a stage goes to the first companion. A second is marked today; Beastmaster needs a choice of which.
    // Two feats that give one stage give it once: the one with no red mark, if there is one.
    const parts = live.filter((a) => a.record.companion && a.how !== 'equipped' && (a === type || a === from || (a.record.type !== 'animal_companion' && (under(a, base) || (i === 0 && !bases.some((b) => under(a, b)))))))
      .map((a, n) => [a, n]).sort(([a, m], [b, n]) => ruled.has(a.path) - ruled.has(b.path) || m - n)
      .filter(([a], n, all) => all.findIndex(([b]) => sameAs(b) === sameAs(a)) === n).sort(([, m], [, n]) => m - n).map(([a]) => a);
    // says: the feat's own words are for the companion too, on its sheet.
    const abilities = parts.filter((a) => a.record.companion.says && typeof a.record.json?.feat?.text === 'string' && a.record.json.feat.text)
      .map((a) => ({ app: a.path, name: a.record.json.feat.name ?? a.record.json.name, text: [a.record.json.feat.text, ...printedAbilities(a.record.json.feat)].join(' ') }));
    const sizes = sizesOf(c, pickOf(result, `${(from ?? type).path}/size`)?.value, parts.flatMap((a) => a.record.companion.effects).filter((e) => e.target === 'companion.grows').reduce((n, e) => n + e.value, 0));
    // One with no aonid is a person's own, which only shares the name.
    for (const e of result.graph.lists().includes('spells.focus') ? result.graph.resolve('spells.focus') : []) {
      const spell = Number.isInteger(e.aonid) && Object.hasOwn(SPELLS, String(e.name).toLowerCase()) ? SPELLS[String(e.name).toLowerCase()](Math.ceil(result.level / 2), { aonid: e.aonid, sizes }) : undefined;
      if (!spell) continue;
      const a = live.find((x) => e.sources.some((s) => s === `${x.record.id}@${x.path}`));
      abilities.push({ ...(a ? { app: a.path } : {}), name: e.name.replace(/(^| )[a-z]/g, (c) => c.toUpperCase()), text: spell.text });
      if (a && spell.effects?.length) parts.push({ ...a, path: `${a.path}/${id(e.name)}`, record: { id: a.record.id, name: e.name, companion: { effects: spell.effects } } });
    }
    const advancements = parts.filter((a) => a.record.type === 'companion_advancement');
    // A pick's own part for the companion (the Racer's Speed). A Speed it doesn't have gains nothing, and a line says so.
    const has = new Set([type, from].flatMap((a) => list(a?.record.companion.effects)).map((e) => e.target));
    const lacks = [];
    parts.forEach((a, n) => {
      const more = Object.entries(a.record.companion.picks ?? {}).flatMap(([slot, by]) => list(by[pickOf(result, `${a.path}/${slot}`)?.value]));
      more.push(...advancements.flatMap((x) => list(a.record.companion.beside?.[String(x.record.name).toLowerCase()])));
      const fits = (e) => !/^speed(\.|$)/.test(e.target) || has.has(e.target);
      const [ok, no] = [more.filter(fits), more.filter((e) => !fits(e))];
      lacks.push(...no.map((e) => `${a.record.name ?? a.record.json?.name}: your companion has no ${e.target.split('.')[1] ?? 'land'} Speed`));
      if (ok.length) parts[n] = { ...a, record: { ...a.record, companion: { ...a.record.companion, effects: [...a.record.companion.effects, ...ok] } } };
    });
    // Animal Companion's Ranger line: Hunt Prey and the edge themselves, less what only Masterful Hunter or the Vindicator gives.
    const hunts = live.find((a) => a.path === base.parent)?.record.companion_hunts === true;
    if (hunts) {
      parts.push(...live.filter((a) => !a.user && (a.record.id === 'pf2e:class-feature:ranger:hunt-prey' || isEdge(a)))
        .map((a) => ({ ...a, record: { ...a.record, companion: { effects: list(a.record.effects).filter((e) => e.part === undefined) } } })));
    }
    // The barding it wears (pf2e/barding.js). One that folds counts only unfolded, and "If the mount is already wearing barding,
    // this has no effect."
    const worn = live.filter((a) => a.for === base.path).sort((a, b) => cmp(a.path, b.path));
    // Only one is its armor: the first, and a second is marked (over_max). What magic ones do besides still counts.
    const solid = worn.filter((a) => !a.record.companion.folds && a.record.companion.armor.length);
    const armor = solid[0] ?? worn.find((a) => a.record.companion.folds && pickOf(result, `${a.path}/form`)?.value === 'barding');
    parts.push(...worn.map((a) => ({ ...a, record: { ...a.record, companion: { effects: [...(a === armor ? a.record.companion.armor : []), ...a.record.companion.effects] } } })));
    if (hasTrait(c, 'mindless')) parts.forEach((a, n) => { parts[n] = { ...a, record: { ...a.record, companion: { ...a.record.companion, effects: a.record.companion.effects.filter((e) => mindful(e) || ((a === type || a === from) && e.target === 'attributes.int')) } } }; });
    start();
    // "Increase its proficiency rank in Stealth to expert": counted after Mature's step up, even if both came at one level.
    const isMature = (a) => a.record.id === 'pf2e:companion:mature';
    const before = (a) => Math.max(1, Math.min(a.level, result.level - 1));
    const grew = parts.filter(isMature).map(before)[0] ?? 0;
    const levelOf = (a) => (isMature(a) ? before(a) : Math.max(1, a.level, a.record.type === 'companion_advancement' ? Math.min(grew + 1, result.level) : 0));
    const steps = [{ kind: 'choice', id: 'level', v: 1, params: { slot: 'root/level', pick: { number: result.level } } },
      ...parts.map((a) => ({ kind: 'give', id: a.path, v: 1, params: { level: levelOf(a), record: { id: a.record.id, part: { ...a.record.companion, id: a.record.id, name: a.record.name ?? a.record.json?.name, type: 'companion' } } } }))];
    return { base, type, c, sizeAt: `${(from ?? type).path}/size`, hunts, worn, advancements, abilities, lacks, result: build(root, steps, (ref) => ref.part ?? null, { registry }) };
  });
}

// character.companions. write(its build, { name }, its index) gives { json, paths }: characterDocument, or play()'s.
export function companionSection(result, write, place, skipped) {
  const dressed = new Set(companionBuilds(result).flatMap((c) => c.worn.map((a) => a.path)));
  for (const a of result.applications) if (a.for !== undefined && !dressed.has(a.path)) skipped.push({ list: 'companions', id: a.path, why: 'barding for a companion that has no type yet, or is crossed out' });
  for (const a of result.applications) if (a.user && a.record.type === 'animal_companion') skipped.push({ list: 'companions', id: a.path, why: 'a homemade companion type' });
  for (const a of result.applications) if (!a.user && a.slot?.endsWith('/type') && a.record.type === 'animal_companion' && !companionBuilds(result).some((c) => c.type === a) && !(result.crossed ?? []).some((c) => a.path === c.app || a.path.startsWith(`${c.app}/`)) && list(a.record.not_encoded).some((l) => l.endsWith('so it has no sheet'))) skipped.push({ list: 'companions', id: a.path, why: "a type whose attributes and Hit Points aren't printed" });
  for (const a of result.applications) if (a.user && a.via?.from?.type === 'companion_advancement') skipped.push({ list: 'companions', id: a.path, why: 'a homemade companion advancement' });
  // ponytail: a homemade edge is the owner's only, until a homemade record can say what its companion gets.
  for (const a of result.applications) if (a.user && a.slot?.endsWith('/hunters-edge/edge') && companionBuilds(result).some((c) => c.hunts)) skipped.push({ list: 'companions', id: a.path, why: "a homemade hunter's edge, for the companion" });
  const rows = companionBuilds(result).map(({ base, type, c, sizeAt, worn, advancements, abilities, lacks, result: own }, i) => {
    const at = `/character/companions/${i}`;
    const pick = (slot) => pickOf(result, slot);
    const said = pick(`${base.path}/name`)?.name;
    const name = typeof said === 'string' && said.trim() ? said : c.name;
    const { json: { stat_block }, paths, form } = write(own, { name }, i); // form: play()'s, a battle form it's in
    const chosen = pick(sizeAt)?.value;
    const grown = sizesOf(c, chosen, own.graph.resolve('companion.grows'));
    stat_block.creature_type.size = form?.size ?? [...new Set(grown)].join(' or ');
    stat_block.creature_type.rarity = list(c.traits).map((t) => t.name).find((t) => ['Uncommon', 'Rare', 'Unique'].includes(t)) ?? 'Common';
    stat_block.sources = type.record.json.sources ?? [];
    stat_block.gear = worn.map((a) => gearEntry(a.record.json));
    worn.forEach((a, j) => place(`${at}/stat_block/gear/${j}`, { app: a.path }));
    // Print gives no rule for barding of another size: its numbers stay, and a line says so.
    const misfits = worn.filter((a) => a.record.companion.fits && !grown.some((s) => a.record.companion.fits.includes(s))).map((a) => `${a.record.name}: your companion is ${[...new Set(grown)].join(' or ')}`);
    const stage = own.graph.resolve('companion.stage');
    const o = { mature: stage >= STAGES.indexOf('mature'), advanced: stage > STAGES.indexOf('mature'), specialized: stage === STAGES.indexOf('specialized') };
    // "It learns the advanced maneuver for its type", nimble or savage.
    const learned = advancements.filter((a) => a.record.kind === 'advanced');
    if (learned.length && typeof c.advanced_maneuver?.name === 'string') {
      const { text, name: maneuver } = c.advanced_maneuver;
      place(`${at}/stat_block/offense/offensive_actions/${stat_block.offense.offensive_actions.length}`, { app: learned.map((a) => a.path) });
      stat_block.offense.offensive_actions.push({ type: 'stat_block_section', subtype: 'offensive_action', offensive_action_type: 'ability', name: maneuver,
        ability: { ...c.advanced_maneuver, ability_type: 'offensive', ...(typeof text === 'string' ? { text: atStage(text, o) } : {}) } });
    }
    // What the type and its advancement print that has no number of its own in the graph.
    const hp = stat_block.defense.hitpoints[0];
    const immunities = immunitiesOf(c);
    if (immunities.length) hp.immunities = immunities;
    if (list(c.weaknesses).length) hp.weaknesses = [...list(hp.weaknesses), ...c.weaknesses.map(({ level_value, ...w }) => ({ ...w, ...(level_value ? { value: levelValueAt(level_value, result.level) } : {}) }))];
    const more = advancements.flatMap((a) => list(a.record.companion.resistances));
    if (more.length) hp.resistances = [...list(hp.resistances), ...more];
    for (const s of list(c.skills).filter((x) => list(x.modifiers).length)) {
      const row = stat_block.statistics.skills.find((x) => x.name === s.name);
      if (row) row.modifiers = [...list(row.modifiers), ...s.modifiers];
    }
    const strikes = stat_block.offense.offensive_actions.filter((x) => x.attack);
    for (const a of list(c.attacks)) for (const x of strikes) if (x.attack.weapon === String(a.weapon).toLowerCase()) x.attack.damage.push(...plusOf(c, a));
    // Genie-Touched's "attacks ... gain the genie's elemental trait".
    for (const a of advancements) {
      const kind = list(a.record.json.companion_advancement.choices).find((x) => x.name === pick(`${a.path}/genie`)?.value);
      for (const t of list(kind?.traits)) for (const x of strikes) if (!list(x.attack.traits).some((y) => y.name === t.name)) x.attack.traits = [...list(x.attack.traits), t];
    }
    abilities.forEach((a, j) => { if (a.app !== undefined) place(`${at}/abilities/${j}`, { app: [a.app] }); });
    advancements.forEach((a, j) => place(`${at}/advancements/${j}`, { app: [a.path] }));
    const notes = [...misfits, ...lacks,
      ...(hasTrait(c, 'undead') ? ['At 0 Hit Points it falls unconscious and is dying, unlike most undead'] : []),
      ...(hasTrait(c, 'mindless') && o.mature ? ["It's mindless: without a command it can only repeat its last one, and what trains it in a skill other than Acrobatics or Athletics, or raises its Intelligence, doesn't count"] : [])];
    // node is in the companion's graph, companionBuilds(result)[companion].result.graph.
    for (const [p, x] of Object.entries(paths)) if (p.startsWith('/stat_block')) place(`${at}${p}`, { ...x, companion: i });
    place(at, { app: [base.path] });
    place(`${at}/type`, { app: [type.path] });
    // "At 14th level, a wyvern replaces this with the mount ability".
    const special = list(c.special).filter((s) => !(Number(/\bAt (\d+)th level, an? [\w ]+ replaces this with the mount ability/.exec(s.text)?.[1]) <= result.level))
      .map((s) => `${s.name ? `${s.name}${list(s.traits).length ? ` (${s.traits.map((t) => t.name.toLowerCase()).join(', ')})` : ''}: ` : ''}${atStage(s.text, o)}`);
    return {
      name, type: type.ref, stage: STAGES[stage],
      ...(advancements.length ? { advancements: advancements.map((a) => ({ ref: a.ref, name: a.record.json.name, kind: a.record.kind, text: a.record.json.companion_advancement.text })) } : {}),
      ...(abilities.length ? { abilities: abilities.map(({ app, ...x }) => x) } : {}),
      ...(c.mount && result.level >= (c.mount.level ?? 0) ? { mount: true } : {}),
      ...(typeof c.support_benefit?.text === 'string' ? { support_benefit: atStage(c.support_benefit.text, o) } : {}),
      ...(special.length ? { special } : {}),
      ...(notes.length ? { notes } : {}),
      ...(form ? { form: (({ size: _, ...x }) => x)(form) } : {}),
      stat_block,
    };
  });
  return rows.length ? rows : undefined;
}
