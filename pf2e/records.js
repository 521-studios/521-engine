// Published records and their overlays (doc 14 §6). A host's loadRecord returns mergeOverlay(published, overlay):
// the overlay's rules, the published record as json, and the effects the published record's structured fields give
// (fc82.2), so an overlay never repeats a printed field.
import { NO_RULES, OVERLAYS } from './records/index.js';
import { FIELD_TEXT_ONLY, INCREASE_LEVELS, MYSTERY_FEAT, STYLE_FEAT, INSTINCT_TEXT_ONLY, ADVANCED_SCHOOL_SPELL, COMMON_LANGUAGES, SKILL_ATTRIBUTES, TRADITIONS, WARDEN, curriculumChoices, schoolSlots, wardenSpell } from './rules.js';
import { BY_RANK, CLASS_HP, SKILL_SLOTS, PROFICIENCY, WHEN_RANKED } from './modules.js';
import { HUNTED_PREY, OFF_GUARD, defaultStrikes, strikeRules } from './strikes.js';
import { itemRunes } from './apply.js';
import { bombMode, bombVariant, isBomb } from './bombs.js';
import { armorRules } from './armor.js';
import { FEAT_REFS } from './feat-refs.js';
import { companionType } from './companion.js';
import { bardingRecord } from './barding.js';

// The overlay for a ref: by its entry_id (a published record's), else its id (a rule's, such as pf2e:rules:character).
// null if there is none: such a record loads with no rules (§6). Indexed on first use, since goja's bundle defines
// OVERLAYS after this file.
let byKey;
export function overlayFor(ref) {
  byKey ??= new Map(OVERLAYS.flatMap((o) => [o.entry_id, o.id].filter((k) => typeof k === 'string').map((k) => [k, o])));
  return byKey.get(ref?.entry_id) ?? byKey.get(ref?.id) ?? null;
}

// An entry's id from its printed name: lower case, apostrophes dropped, any other run of punctuation or spaces one
// '_' ("D'ziriak" is dziriak, Mi-Go is mi_go). Saved picks hold these ids, so the rule is fixed: no two of the 132
// published languages or 582 traits share one. The host's lists use it too.
export const entryId = (name) => String(name).toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

// A spell's id on a list (fc82.42), by name: every published pair of one name is one spell printed twice (521-Architect). The
// prefix keeps "500 Toads" a name a pick can hold.
export const spellId = (name) => `spell_${entryId(name)}`;

// Rarity is about access to an ancestry or heritage, not a trait of the character.
export const RARITY = new Set(['common', 'uncommon', 'rare', 'unique']);

const add = (target, name) => ({ target, op: 'add', entry: { id: entryId(name), name } });

// The choice a background's note answers, by feat (fc82.39), and the answer it gives: a core skill or a Lore by name,
// or the skill or Lore picked in the background's own one such choice. undefined when the note says anything else.
const ANSWERED = { Assurance: 'skill', 'Additional Lore': 'lore' };
function answersOf(feat, note, choices, edition) {
  const id = ANSWERED[feat?.name];
  const ref = FEAT_REFS[edition][feat?.link?.aonid];
  if (typeof note !== 'string' || !id || !ref || !overlayFor(ref)?.choices?.some((c) => c.id === id)) return undefined;
  const name = /^(?:with|for) ([A-Z].*)$/.exec(note)?.[1];
  if (name) return entryId(name) in SKILL_ATTRIBUTES || (/ Lore$/.test(name) && !/ (?:or|and) |[,(]/.test(name)) ? { [id]: { value: entryId(name), name } } : undefined;
  const lore = /^with the chosen lore$/i.test(note);
  if (!lore && !/^(?:(?:with|in) (?:your|the) chosen skill|with that skill|with the skill you chose to become trained in\b.*)$/i.test(note)) return undefined;
  // A choice of any skill has new too (fc82.45), beside its list; a Lore's has no list.
  const from = choices.filter((c) => /^skill/.test(c.id) && c.count === undefined && lore === (c.new !== undefined && c.from === undefined));
  return from.length === 1 ? { [id]: { pick: `{app}/${from[0].id}` } } : undefined;
}

// The list effects a published record's structured fields give: an ancestry's granted languages, its traits (rarity
// left out) and its senses, which go to ancestry.senses too, for a heritage's "or darkvision if your ancestry already
// has low-light vision". A heritage's printed traits are only ever a rarity, so they give nothing.
export function publishedEffects(published) {
  const a = published?.ancestry;
  if (a === null || typeof a !== 'object') return [];
  const names = (list) => (Array.isArray(list) ? list : []).map((x) => x?.name).filter((n) => typeof n === 'string' && n !== '');
  return [
    ...names(a.languages?.granted).map((n) => add('languages', n)),
    ...names(a.traits).filter((n) => !RARITY.has(n.toLowerCase())).map((n) => add('traits', n)),
    ...names(a.senses).flatMap((n) => [add('senses', n), add('ancestry.senses', n)]),
  ];
}

const ATTRIBUTES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const SIZE_AT = '/stat_block/creature_type/size'; // pf2e/character.js's
// "Dexterity" is dex: the first three letters.
const attribute = (name) => (typeof name === 'string' && ATTRIBUTES.includes(name.slice(0, 3).toLowerCase()) ? name.slice(0, 3).toLowerCase() : null);
const list = (x) => (Array.isArray(x) ? x : []);
const boost = (target, n) => ({ target: `boosts.${target}`, value: n });

// A shield's Shield Bash (fc82.35, 521-Architect): "a maneuver in which you thrust or swing your shield to hit your foe"
// (Player Core p. 278), its own weapon entry, granted from print by edition, so its Strike comes from print as any weapon's.
// An attached boss or spikes is its own weapon and Strike, the player's choice ("attack with the spikes instead of a
// shield bash"). The grant exists only once the shield is loaded, so a host calls refsOf again after loading (doc 14 §5).
const bashRef = (entry_id, game_id, book, page) => ({ name: 'Shield Bash', entry_id, game_id, version: '1.0', book, page });
const SHIELD_BASH = {
  remastered: bashRef('f3a4b34e-a8ff-4746-8a9d-f3fce388a8ec', '27cd5985211568731adc65e29c49bca2', 'Player Core', 278),
  legacy: bashRef('17dffdd8-c58c-407d-a12b-805675004697', '8ed2be82136bf57d6ebdd4ead97bbbf2', 'Core Rulebook', 281),
};
// A background's rules from print (fc82.38, 521-Architect): its boosts, skills, Lores and feats, read from the fields;
// anything else it prints is not_encoded, quoted. Boosts: the count is the text's ("Choose two", "gain one"): one
// restricted pick if attributes lists any (fixed if one), or, with none and one more than the free count, open to all six
// with the printed text (a deity's attribute); then the free ones, each "to a different attribute" than the restricted
// one (Player Core p. 26). Skills: a skill or Lore is trained, a list a choice, a note alone ("any one skill of your
// choice") a choice from the skills with the note, "Lore" a Lore the player names. Feats: by the generated table
// (pf2e/feat-refs.js), since print links only an aonid, sometimes the other edition's; a choice among them by name.
const COUNT = { one: 1, two: 2, three: 3, four: 4 };
const sentences = (t) => String(t ?? '').split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
function backgroundRules(published) {
  const b = published.background;
  const edition = published.edition === 'legacy' ? 'legacy' : 'remastered';
  const nodes = {};
  const effects = [];
  const choices = [];
  const grants = [];
  const not_encoded = [];
  const ab = b.attribute_boosts;
  if (ab && typeof ab === 'object') {
    const A = list(ab.attributes).map(attribute).filter(Boolean);
    const F = Number.isInteger(ab.free) ? ab.free : 0;
    const n = COUNT[/\b(?:choose|gain)\s+(one|two|three|four)\b/i.exec(ab.text ?? '')?.[1]?.toLowerCase()];
    const open = !A.length && n === F + 1;
    const restricted = A.length || open ? 1 : 0;
    if (n !== restricted + F) not_encoded.push(`Attribute boosts: "${ab.text ?? ''}"`);
    else {
      // A free boost goes to a different attribute than the restricted one: it sets background.{app}.boost.<attr>.
      for (const t of ATTRIBUTES) nodes[`background.{app}.boost.${t}`] = { base: 0 };
      const mark = (t) => [boost(t, 1), { target: `background.{app}.boost.${t}`, value: 1 }];
      if (A.length === 1) effects.push(...mark(A[0]));
      else if (restricted) choices.push({ id: 'boost', level: 1, options: open ? ATTRIBUTES : A, ...(open ? { text: ab.text } : {}), effects: mark('{pick}') });
      if (F) {
        choices.push({ id: 'boost-free', level: 1, count: F, distinct: true, ...(F > 1 && !restricted ? { text: ab.text } : {}),
          options: ATTRIBUTES.map((t) => (restricted ? { id: t, when: { node: `background.{app}.boost.${t}`, max: 0 } } : t)), effects: [boost('{pick}', 1)] });
      }
    }
  }
  const benefits = b.benefits;
  if (!benefits || typeof benefits !== 'object') not_encoded.push(`${published.name} prints no skill or feat benefits`);
  else {
    const training = benefits.training ?? {};
    let skill = 0;
    const answered = []; // the notes a grant's answer covers, so a sentence isn't quoted for them
    // An entry print gives only on a condition ("If you have the Underdog persona trait") isn't given; it's quoted (review of #162).
    const conditional = (e, what) => (typeof e?.condition === 'string' ? (not_encoded.push(`${published.name}: ${what} "${e.condition}": not on the sheet`), true) : false);
    const before = (s) => ({ target: `skills.before_class.${s}`, op: 'rank', value: 1 });
    // A Lore's before_class says nothing, so one trained here is noted with the class's picks, for "if you were already trained" (fc82.66).
    const noted = (s) => ({ target: `skills.class_picks.${s}`, value: 1, tally: true });
    const names_ = (e) => list(e?.choices).map((c) => c?.name).filter((x) => typeof x === 'string');
    for (const e of list(training.skills)) {
      const names = names_(e);
      if (conditional(e, names.join(' or ') || 'a skill')) continue;
      // Several of one entry (Concordance Researcher: 4 of 6 Lores) are one choice with its count.
      const many = Number.isInteger(e?.count) && e.count > 1 ? { count: e.count, distinct: true } : {};
      const text = typeof e?.note === 'string' ? e.note : benefits.text;
      // Only choices take an id, so a fixed skill doesn't move them: 'skill', 'skill-2'.
      const next = () => `skill${skill++ ? `-${skill}` : ''}`;
      const lore = (x) => /\blore$/i.test(x);
      if (!names.length) { choices.push({ id: next(), level: 1, ...many, from: { list: 'skills' }, new: 'skill', text, effects: [rankUp('skills.{pick}', 1), before('{pick}'), noted('{pick}')] }); continue; }
      // "Lore" alone is a Lore the player names.
      if (names.some((x) => x.toLowerCase() === 'lore')) { choices.push({ id: next(), level: 1, ...many, new: 'skill', text, effects: [rankUp('skills.{pick}', 1), noted('{pick}')] }); continue; }
      const ids = names.map(entryId);
      // A core skill trained here is trained before the class (fc82.38); a Lore never is a class's.
      const core = ids.every((s) => s in SKILL_ATTRIBUTES);
      if (ids.length === 1 && !many.count) effects.push({ ...rankUp(`skills.${ids[0]}`, 1), ...(lore(names[0]) ? { new: 'skill' } : {}) }, ...(core ? [before(ids[0])] : [noted(ids[0])]));
      else choices.push({ id: next(), level: 1, ...many, options: ids, ...(names.some(lore) ? { new: 'skill' } : {}), effects: [rankUp('skills.{pick}', 1), core ? before('{pick}') : noted('{pick}')] });
    }
    let feat = 0;
    for (const e of list(training.feats)) {
      const cs = list(e?.choices);
      if (conditional(e, names_(e).join(' or ') || 'a feat')) continue;
      // "with Athletics", "for Boneyard Lore", "in your chosen skill": the grant answers the feat's choice (fc82.39). Any
      // other note is quoted.
      const answers = cs.length === 1 ? answersOf(cs[0], typeof e?.note === 'string' ? e.note : cs[0]?.note, choices, edition) : undefined;
      if (answers) answered.push(typeof e?.note === 'string' ? e.note : cs[0].note);
      else for (const n of [e?.note, ...cs.map((c) => c?.note)].filter((x) => typeof x === 'string')) not_encoded.push(`${published.name}: ${names_(e).join(' or ')} "${n}": not on the sheet`);
      const id = `feat${cs.length === 1 ? '' : feat++ ? `-${feat}` : ''}`;
      if (!cs.length) { choices.push({ id, level: 1, feat_kind: 'skill', text: typeof e?.note === 'string' ? e.note : benefits.text, from: { type: 'feat', traits: ['skill'], level: { max: 1 } } }); continue; }
      const refs = cs.map((c) => [c, c?.link?.aonid !== undefined ? FEAT_REFS[edition][c.link.aonid] : undefined]);
      const lost = refs.filter(([, r]) => !r).map(([c]) => c?.name ?? 'a feat');
      if (lost.length) { not_encoded.push(...lost.map((x) => `${x}: not in the feat table (pf2e/feat-refs.js), so not granted`)); continue; }
      const kind = refs[0][1].kind;
      if (refs.length === 1) {
        const { kind: _k, ...ref } = refs[0][1];
        grants.push({ id: entryId(ref.name), level: 1, ref, feat_kind: kind, ...(answers ? { answers } : {}) });
      } else choices.push({ id, level: 1, feat_kind: kind, from: { type: 'feat', names: refs.map(([, r]) => r.name), level: { max: 1 } } });
    }
    // Every other sentence is a rule not on the sheet, quoted. What a grant's answer says isn't.
    for (const t of sentences(benefits.text)) {
      let rest = answered.reduce((x, note) => x.replace(` ${note}`, ''), t);
      if (rest !== t) rest = rest.replace(/, and gain the [^.,]+? feat(?=\.)/i, '');
      // Only a sentence that is training and nothing more: one that also gains something ("and you gain resistance…",
      // "…Assurance with that skill") is quoted (review of #162).
      const training = /^you(?:['’]re| are) trained in\b/i.test(rest) && !/\b(?:gain|resistance|language)\b/i.test(rest);
      if (training || /^you gain the [^.]+? (?:skill |general )?feats?\.$/i.test(rest)) continue;
      not_encoded.push(`${published.name}: "${t}"`);
    }
  }
  return { nodes, effects, choices, grants, not_encoded };
}

function shieldRules(published) {
  // shields.bonus (Reflexive Shield): its bonus to AC while raised, a buckler's with Elegant Buckler's 1 (shields.buckler, 0 or 1). Of several shields the best counts.
  const value = published.stat_block.defense?.ac_bonus?.bonus_value;
  const effects = Number.isFinite(value) ? [{ target: 'shields.bonus', bonus_type: 'item', ...(/buckler/i.test(published.name ?? '') ? { compute: BY_RANK, args: { rank: 'shields.buckler', by: [value, value + 1] } } : { value }) }] : [];
  return { nodes: {}, effects, choices: [], not_encoded: [], grants: [{ id: 'bash', ref: { ...SHIELD_BASH[published.edition === 'legacy' ? 'legacy' : 'remastered'] } }] };
}

// Treasure Vault's shield traits that attack (fc82.36, 521-Architect): weapon modes on the shield's own record, each with
// an id its Strike names, only its own traits (never "Integrated 1d6 S" on the Strike), its own category and its name.
// Shown beside the Shield Bash. Integrated: "a martial weapon in the shield weapon group", its damage and traits in the
// value ("1d6 S (Versatile P)"). Shield Throw: "a martial thrown ranged weapon. Its damage dice and type are the same as
// its shield bash attack… you can choose to attack with [an integrated weapon] instead", Str to damage, a bare Thrown
// and the value's range increment. Launching: the named weapon fired from the shield, no Str and not Thrown (a Wrist
// Launcher's dart isn't either), Reload 1 ("the normal number of Interact actions, to a minimum of 1 action").
const DAMAGE_TYPE = { b: 'bludgeoning', p: 'piercing', s: 'slashing' };
const shieldGroup = () => ({ name: 'Shield', text: 'You knock the target back from you 5 feet. This is forced movement.' });
// Shield Bash's 1d4 B (Player Core p. 278; Core Rulebook p. 281 prints the same).
const bashDamage = () => [{ formula: '1d4', damage_type: 'bludgeoning', dice_count: 1, die_size: 4 }];
// A launched weapon, as its entry prints it.
export const LAUNCHED = {
  // Dart, Player Core p. 280.
  dart: () => ({ category: 'simple', traits: [{ name: 'Agile' }], damage: [{ formula: '1d4', damage_type: 'piercing', dice_count: 1, die_size: 4 }], range: { range: 20, unit: 'feet' },
    weapon_group: { name: 'Dart', text: "The target takes 1d6 persistent bleed damage. You gain an item bonus to this bleed damage equal to the weapon's item bonus to attack rolls." } }),
};
function shieldAttacks(published) {
  const sb = published?.stat_block;
  if (sb?.subtype !== 'shield') return undefined;
  const trait = (n) => (sb.traits ?? []).find((t) => typeof t?.name === 'string' && t.name.toLowerCase() === n);
  const [integrated, thrown, launching] = ['integrated', 'shield throw', 'launching'].map(trait);
  if (!integrated && !thrown && !launching) return undefined;
  const modes = [];
  const strikes = {};
  const not_encoded = [];
  const mode = (id, subtype, rest) => { modes.push({ id, subtype, own_traits: true, ...rest }); strikes[id] = { mode: id }; };
  let blade;
  if (integrated) {
    const m = /^(\d+)d(\d+)\s+([bps])\s*(?:\(([^)]*)\))?$/i.exec(String(integrated.value ?? '').trim());
    if (!m) not_encoded.push(`Integrated ${integrated.value ?? ''}: its damage isn't read, so it has no Strike`);
    else {
      blade = () => ({ damage: [{ formula: `${m[1]}d${m[2]}`, damage_type: DAMAGE_TYPE[m[3].toLowerCase()], dice_count: Number(m[1]), die_size: Number(m[2]) }],
        traits: (m[4] ?? '').split(',').map((t) => t.trim()).filter(Boolean).map((t) => { const [name, ...v] = t.split(/\s+/); return { name, ...(v.length ? { value: v.join(' ') } : {}) }; }) });
      mode('integrated', 'melee', { category: 'martial', weapon_group: shieldGroup(), ...blade() });
      // The book lets runes go on it (bd fc82.37); a composed shield with any but its own reinforcing rune says so.
      if (Array.isArray(sb.runes) && sb.runes.some((r) => r?.slot !== 'reinforcing')) not_encoded.push(`Integrated: runes on ${published.name}'s integrated weapon aren't read`);
    }
  }
  if (thrown) {
    const feet = /\d+/.exec(String(thrown.value ?? ''))?.[0];
    if (!feet) not_encoded.push(`Shield Throw ${thrown.value ?? ''}: its range isn't read, so it has no Strike`);
    else {
      const ranged = () => ({ category: 'martial', weapon_group: shieldGroup(), range: { range: Number(feet), unit: 'feet' } });
      // Two thrown Strikes are told apart by name: the bash one is "razor disc (shield bash)".
      mode('thrown', 'ranged', { ...ranged(), ...(blade ? { name: `${published.name} (shield bash)` } : {}), traits: [{ name: 'Thrown' }], damage: bashDamage() });
      if (blade) { const b = blade(); mode('integrated_thrown', 'ranged', { ...ranged(), damage: b.damage, traits: [{ name: 'Thrown' }, ...b.traits] }); }
      // An integrated shield can't take an attachment; any other can, which the build doesn't track.
      else not_encoded.push(`Shield Throw: throwing ${published.name} to attack with an attached weapon instead isn't on the sheet`);
    }
  }
  if (launching) {
    const w = LAUNCHED[String(launching.value ?? '').toLowerCase()];
    if (!w) not_encoded.push(`Launching ${launching.value ?? ''}: that weapon isn't read, so it has no Strike`);
    else mode('launching', 'ranged', { ...w(), name: `launching ${String(launching.value).toLowerCase()}`, reload: { unit: 'action', value: 1 } });
  }
  return { json: { ...published, stat_block: { ...sb, offense: { ...sb.offense, weapon_modes: [...(sb.offense?.weapon_modes ?? []), ...modes] } } }, strikes, not_encoded };
}

// A Wizard's arcane school from print (fc82.42): its initial school spell, a focus spell, matched by name to its link. The
// advanced one is the Advanced School Spell feat's. A school's parts (a branch, a sin; fc82.66) are a choice, whose option has that part's
// curriculum, its initial school spell and its anathema. undefined for any other subclass, and a legacy school, which prints no sections.
// A published spell (fc82.42), without the rest of mergeOverlay: a book has up to 150, and none of its text is a rule the
// sheet reads. Its rank is its level, and its traditions are among its traits, so the same filters read a spell and a feat.
function spellRecord(published) {
  const s = published.spell;
  const traits = [...new Set([...list(s.traits).map((t) => t?.name), ...(s.spell_type === 'focus' ? ['focus'] : []),
    ...list(s.spell_access).filter((a) => a?.access_type === 'tradition').map((a) => a.name)].filter((n) => typeof n === 'string' && n !== '').map(entryId))];
  const own = { name: published.name, level: s.rank, traits };
  // alternate: the other edition's AoN id, for a list that names that one.
  const other = published.alternate_link?.aonid;
  // The elementalist's list isn't a trait, so the entry, which the sheet shows, doesn't have it (fc82.66).
  const elemental = list(s.spell_access).some((a) => a?.access_type === 'spell_list' && a.name === 'elemental') ? { traits: [...traits, 'elemental_list'] } : {};
  return { id: published['entry-id'] ?? published['game-id'], type: 'spell', ...own, ...elemental, ...(Number.isInteger(other) ? { alternate: other } : {}), entry: { id: spellId(published.name), ...own, aonid: published.aonid }, json: published, effects: [] };
}

// The spells a curriculum prints ("1st: *alarm*, *charm*"), each with its link; missing: the ones without one.
const CURRICULUM = /^\s*(?:cantrips|\d+(?:st|nd|rd|th)):(.*)$/gim;
function curriculum(section) {
  const spells = [];
  const missing = [];
  for (const [, line] of String(section?.text ?? '').matchAll(CURRICULUM)) for (const [, name] of line.matchAll(/\*([^*\\]+)\*(?:\\\*)?/g)) {
    const link = list(section.links).find((l) => l?.name === name && l['game-obj'] === 'Spells');
    if (link) spells.push({ id: spellId(name), name, aonid: link.aonid });
    else missing.push(name);
  }
  for (const x of list(section?.sections)) { const more = curriculum(x); spells.push(...more.spells); missing.push(...more.missing); }
  return { spells, missing };
}
const TAUGHT = 'spellcasting.wizard.curriculum';
// Worked out when asked for: goja's bundle loads this file before rules.js.
const schoolChoices = () => curriculumChoices({ on_list: { list: TAUGHT, off: "not in your school's curriculum" } });

// A school is all of one thing: crossed out, its branch or sin, its slots and the spells picked on it go with it (fc82.96).
function schoolRules(published) {
  const s = published?.subclass;
  if (published?.type !== 'subclass' || s?.class !== 'Wizard' || s.kind !== 'Arcane School') return undefined;
  const sections = list(s.sections).filter((x) => typeof x?.name === 'string');
  const spells = sections.find((x) => x.name === 'School Spells');
  if (!spells) return undefined;
  const effects = [];
  const not_encoded = [];
  const choices = [];
  const taught = new Map();
  const focus = (x, name) => {
    const link = name && list(x.links).find((l) => l?.name === name && l['game-obj'] === 'Spells' && Number.isInteger(l.aonid));
    return link ? [{ target: 'spells.focus', op: 'add', entry: { id: `wizard:${entryId(name)}`, name, aonid: link.aonid, class: 'wizard', block: 'Wizard School Spells' } }] : [];
  };
  const printed = (kind) => new RegExp(`^\\s*${kind}:\\s*\\*([^*]+)\\*\\s*$`, 'im').exec(spells.text ?? '')?.[1].trim();
  const [initial, advanced] = [printed('initial'), printed('advanced')];
  const [first, later] = [focus(spells, initial), focus(spells, advanced)];
  effects.push(...first, ...later.map((e) => ({ ...e, if_on: [ADVANCED_SCHOOL_SPELL] })));
  if (advanced && !later.length) not_encoded.push(`${published.name}: its advanced school spell, ${advanced}, has no link. Not on the sheet`);
  // A sin has its own initial spell.
  const own = (y) => list(y.sections).find((z) => z?.name === 'Initial School Spell');
  if (!first.length && !(initial === undefined && sections.some((x) => list(x.sections).some((y) => y && own(y))))) not_encoded.push(`${published.name}: ${initial ? `its initial school spell, ${initial}, has no link` : 'it prints no initial school spell of its own'}. Not on the sheet`);
  for (const x of sections) {
    const parts = list(x.sections).filter((y) => typeof y?.name === 'string');
    const { spells: some, missing } = curriculum(parts.length ? { ...x, sections: [] } : x);
    for (const s of some) if (!taught.has(s.id)) taught.set(s.id, s);
    const options = parts.map((y) => {
      const more = curriculum(y);
      missing.push(...more.missing);
      const spell = own(y);
      const name = /\*([^*]+)\*/.exec(spell?.text ?? '')?.[1].trim();
      const it = spell ? focus(spell, name) : [];
      if (spell && !it.length) not_encoded.push(`${published.name}: ${y.name}'s initial school spell, ${name ?? 'unnamed'}, has no link. Not on the sheet`);
      const anathema = list(y.sections).find((z) => z?.name === 'Anathema')?.text;
      return { id: entryId(y.name), name: y.name, effects: [...more.spells.map((entry) => ({ target: TAUGHT, op: 'add', entry, ...(taught.has(entry.id) ? { shared: true } : {}) })), ...it,
        ...(typeof anathema === 'string' ? [{ target: 'abilities.automatic', op: 'add', entry: { id: `${entryId(y.name)}_anathema`, name: `Anathema (${y.name})`, text: anathema } }] : [])] };
    });
    if (missing.length) not_encoded.push(`${published.name}: ${missing.join(', ')}: no link, so not in the curriculum`);
    // "Branch Curriculums", "Sin Curriculums"
    if (options.some((o) => o.effects.length)) choices.push({ id: entryId(x.name.replace(/ Curriculums$/, '')), level: 1, options });
    else if (parts.length) not_encoded.push(`${published.name}: ${x.name} (${parts.map((y) => y.name).join(', ')}): not on the sheet`);
  }
  if (!taught.size && !choices.length) return { ends_with_parent: true, nodes: {}, effects, choices, not_encoded };
  effects.push(...[...taught.values()].map((entry) => ({ target: TAUGHT, op: 'add', entry })));
  effects.push(...schoolSlots.effects);
  return { ends_with_parent: true, nodes: { [TAUGHT]: { list: true }, ...schoolSlots.nodes }, effects, choices: [...choices, ...schoolChoices()], not_encoded };
}

// A Witch's patron from print (fc82.58; Player Core pp. 182-184), all 26: its tradition (a list, spellcasting.witch.tradition,
// that the spell choices filter by), its skill, its hex cantrip, the spell the familiar learns and the familiar's ability. A
// remastered one has a "Lesson of ..." and a "Familiar of ..." section; a legacy one "Hex Cantrip" and "Granted Spell", and no
// familiar ability. The skill sets both counts, as a racket's does (subclass/rackets.js).
// Four remastered patrons link to the legacy spell, where a remastered one exists: Fear, Share Lore, Spirit Object, Pact Broker.
const REMASTERED_SPELL = { 110: 1524, 584: 2363, 810: 2437, 1180: 2436 };
// Print's *gust of wind* as the spell's own record names it, so the same spell picked again is one entry.
const spellName = (name) => name.split(' ').map((w, i) => (i && /^(?:a|an|and|for|from|in|of|on|or|the|to|with)$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
const LESSON = /\bthe \*([^*]+)\* hex(?: cantrip)?,? and your familiar learns (.+)$/is; // The Inscribed One's leaves "cantrip" out
const TAUGHT_SPELLS = /^(?:your choice of )?\*[^*]+\*(?:,? or \*[^*]+\*)*\.?$/i;
function patronRules(published) {
  const s = published?.subclass;
  if (published?.type !== 'subclass' || s?.class !== 'Witch' || s.kind !== 'Patron') return undefined;
  const sections = list(s.sections).filter((x) => typeof x?.name === 'string');
  if (!sections.length) return undefined;
  const [effects, choices, not_encoded] = [[], [], []];
  const say = (line) => not_encoded.push(`${published.name}: ${line}`);
  const linked = (x, name) => {
    const link = list(x.links).find((l) => l?.name === name && l['game-obj'] === 'Spells' && Number.isInteger(l.aonid));
    if (!link) say(`${name} has no link. Not on the sheet`);
    return link && (published.edition !== 'legacy' && REMASTERED_SPELL[link.aonid] || link.aonid);
  };
  const found = new Set();
  const hex = (x, name) => {
    const aonid = linked(x, name);
    if (aonid) effects.push({ target: 'spells.focus', op: 'add', entry: { id: `witch:${entryId(name)}`, name, aonid, class: 'witch', block: 'Witch Hexes', cantrip: true } });
  };
  // Every published one is 1st rank. "Even if it's not on your tradition's spell list", so it isn't checked against it.
  const learns = (x, text) => {
    if (!TAUGHT_SPELLS.test(text)) return say(`the spell your familiar learns: "${text}" Not on the sheet`);
    const names = [...text.matchAll(/\*([^*]+)\*/g)].map((m) => m[1]);
    const spells = names.map((name) => [name, linked(x, name)]).filter(([, aonid]) => aonid)
      .map(([name, aonid]) => ({ target: 'spellcasting.witch.learned', op: 'add', entry: { id: spellId(name), name: spellName(name), level: 1, aonid } }));
    // One of two is a pick even if the other has no link.
    if (names.length === 1) effects.push(...spells);
    else if (spells.length) choices.push({ id: 'lesson-spell', level: 1, options: spells.map((e) => ({ id: e.entry.id, name: e.entry.name, effects: [e] })) });
  };
  // What a lesson says before its "You gain the ..." is flavor in print; a sentence that gives something is quoted.
  const before = (text) => { for (const t of sentences(text).slice(0, -1)) if (/\bgains?\b|\byou can\b/i.test(t)) say(`"${t}" Not on the sheet`); };
  for (const x of list(s.sections)) if (typeof x?.name !== 'string' && typeof x?.text === 'string') say(`"${x.text.trim()}" Not on the sheet`);
  for (const x of sections) {
    const text = String(x.text ?? '').trim();
    const id = entryId(text);
    const starred = /^\*([^*]+)\*$/.exec(text)?.[1];
    const lesson = /^Lesson of /.test(x.name) ? LESSON.exec(text) : null;
    if (x.name === 'Spell List' && TRADITIONS.includes(id)) { found.add('spell list'); effects.push({ target: 'spellcasting.witch.tradition', op: 'add', entry: { id, name: spellName(id) } }, { target: `tradition.${id}`, value: 1 }); }
    else if (x.name === 'Patron Skill' && Object.hasOwn(SKILL_ATTRIBUTES, id)) { found.add('skill'); effects.push(rankUp(`skills.${id}`, 1), { target: `skills.class_trains.${id}`, value: 1 }, { target: `class.witch.trains.${id}`, value: 1 }); }
    else if (lesson) { found.add('hex cantrip').add('spell for your familiar'); before(text.slice(0, lesson.index)); hex(x, lesson[1]); learns(x, lesson[2].trim()); }
    else if (x.name === 'Hex Cantrip' && starred) { found.add('hex cantrip'); hex(x, starred); }
    else if (x.name === 'Granted Spell') { found.add('spell for your familiar'); learns(x, text); }
    else if (/^Familiar of /.test(x.name) && text) effects.push({ target: 'familiar.fixed', op: 'add', entry: { id: entryId(x.name), name: x.name, text } });
    else say(`${x.name}: "${text}" Not on the sheet`);
  }
  const none = ['spell list', 'skill', 'hex cantrip', 'spell for your familiar'].filter((k) => !found.has(k));
  if (none.length) say(`its ${none.join(', ')} can't be read. Not on the sheet`);
  // Legacy Baba Yaga's object familiar is in its description.
  for (const t of sentences(s.text)) if (/\bfamiliar\b/i.test(t)) say(`"${t}" Not on the sheet`);
  return { nodes: { 'familiar.fixed': { list: true } }, effects, choices, not_encoded };
}
// A druidic order from print (fc82.61): its skill (both counts, as a patron's), 1st-level feat, order spell and anathema. The
// remastered ones print each as a section, the legacy ones in sentences. druid.orders holds the orders you belong to, which a
// feat's prerequisite reads (pf2e/prerequisites.js). Print gives the feat by its AoN id; a grant needs its ref:
export const ORDER_FEATS = {
  311: { name: 'Animal Companion', entry_id: 'eca3dc31-8fac-4460-8abf-dcf28038a9ba', game_id: '87b776fb388839546945e2b365019ce9', version: '1.0', book: 'Core Rulebook', page: 133 },
  312: { name: 'Leshy Familiar', entry_id: '07bd1b6a-0904-4238-8c1f-c6adcea31190', game_id: '09f38760a51469ffdc91d00a6a9b8ee0', version: '1.0', book: 'Core Rulebook', page: 133 },
  314: { name: 'Storm Born', entry_id: 'db0f323b-41e8-4891-a501-721b46afcd99', game_id: '7e5cbfd8b0d77fa7d184b15feae27ba5', version: '1.0', book: 'Core Rulebook', page: 134 },
  316: { name: 'Wild Shape', entry_id: 'c1b004f7-8236-4c4d-9770-6ec1fa3a1b52', game_id: '804aff0581ab27f0ce3d033099a8ae4f', version: '1.0', book: 'Core Rulebook', page: 134 },
  2970: { name: 'Fire Lung', entry_id: 'e9c3fe90-7af3-4ac2-8ebf-c7ad5fea59f8', game_id: '650b1856824f9e26cb36cf2d5c72a73d', version: '1.0', book: 'Secrets of Magic', page: 198 },
  2971: { name: 'Shore Step', entry_id: 'b8d24f77-97ce-46d6-8721-fa725f17ea03', game_id: '2ad85273f648ca2b9221df5c09744cb6', version: '1.0', book: 'Secrets of Magic', page: 198 },
  2972: { name: 'Steadying Stone', entry_id: 'bc29644b-69c9-4866-9bfd-b8493ebbbcb0', game_id: '81b21ffef322de0e12d1517b7fafbe7e', version: '1.0', book: 'Secrets of Magic', page: 198 },
  4708: { name: 'Animal Companion', entry_id: 'e34ad671-9c0d-4164-95ab-e8a428b9eaba', game_id: '98fcff1616afb28df594a5816d095bd9', version: '1.0', book: 'Player Core', page: 127 },
  4710: { name: 'Leshy Familiar', entry_id: '1d726ecc-b3c5-4010-b3fe-9e7f37815638', game_id: '2187a4ce700a613947dfbf01861171cf', version: '1.0', book: 'Player Core', page: 127 },
  4712: { name: 'Storm Born', entry_id: '6e610651-0bda-41ef-ae1c-a950abaf52a5', game_id: 'dc411a64246d1a60042951d1e153cc61', version: '1.0', book: 'Player Core', page: 128 },
  4713: { name: 'Untamed Form', entry_id: '06a340a8-5b01-44c8-aea4-7731089c81d1', game_id: 'c283abff7c1bc52c08b29616c2612d5e', version: '1.0', book: 'Player Core', page: 128 },
};
// The remaster renamed the Wild order Untamed.
export const orderId = (name) => ((id) => (id === 'wild' ? 'untamed' : id))(entryId(String(name).replace(/ order$/i, '')));
// Secrets of Magic's orders link these spells by AoN ids no spell has any more: wildfire, crushing ground and rising surf.
const MOVED_SPELLS = { 1059: 1308, 1053: 1306, 1056: 1310 };
function orderRules(published) {
  const s = published?.subclass;
  if (published?.type !== 'subclass' || s?.class !== 'Druid' || s.kind !== 'Druidic Order' || typeof published.name !== 'string') return undefined;
  const [effects, grants, not_encoded] = [[], [], []];
  const say = (line) => not_encoded.push(`${published.name}: ${line}`);
  const sections = list(s.sections).filter((x) => typeof x?.name === 'string');
  const part = (name) => sections.find((x) => x.name === name);
  const text = String(s.text ?? '').trim();
  const said = sentences(text);
  const at = said.findIndex((t) => /\b(?:is|are) anathema to your order\b/.test(t));
  // One place for each part: { text, links }.
  const parts = sections.length ? { skill: part('Order Skill'), feat: part('Druid Feat'), spell: part('Order Spell'), anathema: part('Anathema') } : {
    skill: { text: /\btrained in ([A-Z][a-z]+)\./.exec(text)?.[1] }, feat: s, spell: s, ...(at >= 0 ? { anathema: { text: said.slice(at).join(' ') } } : {}),
  };
  const link = (x, kind) => list(x?.links).find((l) => l?.['game-obj'] === kind && Number.isInteger(l.aonid) && typeof l.name === 'string');
  const id = orderId(published.name);
  const member = (o) => effects.push({ target: 'druid.orders', op: 'add', entry: { id: o, name: spellName(o) } });
  member(id);
  for (const x of sections) {
    if (['Order Skill', 'Druid Feat', 'Order Spell', 'Anathema'].includes(x.name)) continue;
    for (const t of sentences(x.text)) {
      const of = /\byou count as a member of the (\w+) order\b/i.exec(t);
      if (of) member(orderId(of[1]));
      // Spore's familiar: the plant ability's needs (records/familiar_ability).
      else if (!/ is a variant of the \w+ order\.$/.test(t) && !(id === 'spore' && t === 'Your familiar must be a fungus leshy.')) say(`"${t}" Not on the sheet`);
    }
  }
  const missing = [];
  const skill = entryId(String(parts.skill?.text ?? '').trim());
  if (Object.hasOwn(SKILL_ATTRIBUTES, skill)) effects.push(rankUp(`skills.${skill}`, 1), { target: `skills.class_trains.${skill}`, value: 1 }, { target: `class.druid.trains.${skill}`, value: 1 });
  else missing.push('skill');
  const feat = link(parts.feat, 'Feats');
  if (feat && Object.hasOwn(ORDER_FEATS, feat.aonid)) grants.push({ id: 'feat', level: 1, ref: ORDER_FEATS[feat.aonid], feat_kind: 'class' });
  else missing.push('druid feat');
  const spell = link(parts.spell, 'Spells');
  if (spell) effects.push({ target: 'spells.focus', op: 'add', entry: { id: `druid:${entryId(spell.name)}`, name: spell.name.toLowerCase(), aonid: MOVED_SPELLS[spell.aonid] ?? spell.aonid, class: 'druid', block: 'Druid Order Spells' } });
  else missing.push('order spell');
  const anathema = String(parts.anathema?.text ?? '').trim();
  if (anathema) effects.push({ target: 'abilities.automatic', op: 'add', entry: { id: `${id}_order_anathema`, name: `Anathema (${published.name} Order)`, text: anathema } });
  else missing.push('anathema');
  if (missing.length) say(`its ${missing.join(', ')} can't be read. Not on the sheet`);
  // Legacy: the pool is one Focus Point for each focus spell now, so this has no number of its own.
  const more = /\byou increase the number of Focus Points in your focus pool by 1\b/.exec(text);
  if (more) say(`"${more[0]}" isn't added: your pool has a point for each focus spell you know`);
  // Your own order, for Order Explorer, which takes another.
  effects.push({ target: `druid.own_order.${id}`, value: 1 });
  return { nodes: { 'druid.orders': { list: true }, [`druid.own_order.${id}`]: { base: 0 } }, effects, choices: [], grants, not_encoded };
}
const RELENTLESS = 'Damage dealt by your relentless reaction gains any holy or unholy trait you have.'; // p. 91, said once for every cause
// A Champion's cause from print (fc82.98.1, Player Core 2 p. 91): its edicts and anathema, its champion's reaction (a link, whose record has the
// trigger and the numbers), and the two parts that reaction gains at later levels.
function causeRules(published) {
  const s = published?.subclass;
  if (s?.class !== 'Champion' || s.kind !== 'Cause') return undefined;
  const [effects, not_encoded] = [[], []];
  const legacy = published.edition === 'legacy';
  if (legacy) not_encoded.push(`${published.name}: it's from before the remaster, for champions of that alignment. Not checked`);
  const say = (id, name, text, level) => effects.push({ target: 'abilities.automatic', op: 'add', ...(level > 1 ? { level } : {}), entry: { id, name, text } });
  for (const x of list(s.sections)) {
    const text = typeof x?.text === 'string' ? x.text.replace(/\s+/g, ' ').trim() : '';
    const acts = list(x?.abilities);
    for (const a of acts) {
      if (typeof a?.name === 'string' && a.action_type?.name === 'Reaction' && Number.isInteger(a.link?.aonid)) effects.push({ target: 'abilities.reactive', op: 'add', entry: { id: entryId(a.name), name: a.name, aonid: a.link.aonid, game_obj: a.link['game-obj'] } });
      else not_encoded.push(`${published.name}: ${a?.name ?? 'an ability'}. Not on the sheet`);
    }
    if (text && typeof x.name === 'string') say(`cause_${entryId(x.name)}`, x.level ? x.name : `${x.name} (cause)`, x.name === 'Relentless Reaction' && !legacy ? `${text} ${RELENTLESS}` : text, x.level);
    else if (!acts.length) not_encoded.push(`${published.name}: ${x?.name ?? 'a part'} prints no text. Not on the sheet`);
  }
  return { nodes: {}, effects, choices: [], not_encoded };
}
// A Barbarian's instinct (fc82.98.3, Player Core 2 pp. 74-77): the text of each of its parts, the later ones from 7th and 9th level. Its numbers, and
// what its table gives to choose from, are its overlay's (subclass/barbarian.js); one with none says so.
const INSTINCT_LEVELS = { 'Specialization Ability': 7, Specialization: 7, 'Raging Resistance': 9 };
function instinctRules(published) {
  const s = published?.subclass;
  if (s?.class !== 'Barbarian' || s.kind !== 'Instinct' || typeof published.name !== 'string') return undefined;
  const [effects, not_encoded] = [[], [INSTINCT_TEXT_ONLY(published.name)]];
  if (published.edition === 'legacy') not_encoded.push(`${published.name.replace(/ Instinct$/, '')}: it's from before the remaster`);
  for (const x of list(s.sections)) {
    const text = typeof x?.text === 'string' ? x.text.replace(/\s+/g, ' ').replace(/\*([^*]+)\*/g, '$1').trim() : '';
    if (!text || typeof x.name !== 'string' || text.startsWith('|')) continue;
    const name = x.name.replace(/^Instinct Ability\s*[-—]\s*| \(Instinct Ability\)$/, '');
    const level = x.level ?? INSTINCT_LEVELS[name];
    effects.push({ target: 'abilities.automatic', op: 'add', ...(level > 1 ? { level } : {}), entry: { id: `instinct_${entryId(name)}`, name: name === 'Anathema' || level > 1 ? `${name} (${published.name})` : name, text } });
  }
  return { nodes: {}, effects, choices: [], not_encoded };
}
// An Alchemist's research field (fc82.98.5, Player Core 2 pp. 61-62): the text of each of its parts, the later ones from 5th, 11th and 13th level.
// Its formulas and numbers are its overlay's (subclass/alchemist.js); one with none says so.
const FIELD_LEVELS = { 'Field Discovery': 5, 'Advanced Vials': 11, 'Greater Field Discovery': 13 };
function fieldRules(published) {
  const s = published?.subclass;
  if (s?.class !== 'Alchemist' || s.kind !== 'Research Field' || typeof published.name !== 'string') return undefined;
  const effects = [];
  for (const x of list(s.sections)) {
    const text = typeof x?.text === 'string' ? x.text.replace(/\s+/g, ' ').trim() : '';
    if (!text || typeof x.name !== 'string' || x.name === 'Formulas') continue;
    const level = FIELD_LEVELS[x.name];
    effects.push({ target: 'abilities.automatic', op: 'add', ...(level ? { level } : {}), entry: { id: `field_${entryId(x.name)}`, name: `${x.name} (${published.name})`, text } });
  }
  return { nodes: {}, effects, choices: [], not_encoded: [FIELD_TEXT_ONLY(published.name), ...(published.edition === 'legacy' ? [`${published.name}: it's from before the remaster`] : [])] };
}
// An Investigator's methodology (fc82.98.6, Player Core 2 pp. 103-104): its text, and each action it gives. Its training, feats and formulas are its
// overlay's (subclass/investigator.js); one with none says so.
function methodologyRules(published) {
  const s = published?.subclass;
  if (s?.class !== 'Investigator' || s.kind !== 'Methodology' || typeof published.name !== 'string') return undefined;
  const clean = (x) => (typeof x === 'string' ? x.replace(/\*+([^*]+)\*+/g, '$1').replace(/\s+/g, ' ').trim() : '');
  const say = (name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id: `methodology_${entryId(name)}`, name, text } });
  const effects = clean(s.text) ? [say(`${published.name} (methodology)`, clean(s.text))] : [];
  for (const a of list(s.abilities)) {
    const parts = [['Frequency', a?.frequency], ['Cost', a?.cost], ['Requirements', a?.requirement], ['Trigger', a?.trigger], ['', a?.text], ['Critical Success', a?.critical_success], ['Success', a?.success], ['Failure', a?.failure], ['Critical Failure', a?.critical_failure]];
    const text = parts.filter(([, t]) => clean(t)).map(([n, t]) => `${n ? `${n}: ` : ''}${clean(t).replace(/([^.!?])$/, '$1.')}`).join(' ');
    if (typeof a?.name === 'string' && text) effects.push(say(`${a.name}${a.action_type?.name ? ` [${a.action_type.name.toLowerCase().replace(' ', '-')}]` : ''}`, text));
  }
  return { nodes: {}, effects, choices: [], not_encoded: [FIELD_TEXT_ONLY(published.name), ...(published.edition === 'legacy' ? [`${published.name}: it's from before the remaster`] : [])] };
}
// A Swashbuckler's style from print (fc82.98.8; Player Core 2 pp. 160-162): its skill, its words, and what it adds to a finisher from 9th level. The feat some give is
// its overlay's (subclass/swashbuckler.js).
function styleRules(published) {
  const s = published?.subclass;
  if (published?.type !== 'subclass' || s?.class !== 'Swashbuckler' || s.kind !== "Swashbuckler's Style" || typeof published.name !== 'string') return undefined;
  const { name } = published;
  const not_encoded = [];
  const words = String(s.text ?? '').replace(/\s+/g, ' ').trim();
  const text = (id, title, t, rest) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name: title, text: t }, ...rest });
  const effects = words ? [text('style', `${name} (style)`, words)] : [];
  const skill = entryId(/trained in (\w+)/.exec(words)?.[1] ?? '');
  if (Object.hasOwn(SKILL_ATTRIBUTES, skill)) effects.push(rankUp(`skills.${skill}`, 1), { target: `skills.class_trains.${skill}`, value: 1 }, { target: `class.swashbuckler.trains.${skill}`, value: 1 },
    { target: 'swashbuckler.skills', op: 'add', entry: { id: skill, name: spellName(skill) } });
  else not_encoded.push(`${name}: its skill isn't on the sheet`);
  const feat = /gain the (.+?) (?:skill|general) feat/.exec(words)?.[1];
  if (feat) not_encoded.push(STYLE_FEAT(name, feat));
  for (const x of list(s.sections)) if (x?.name === 'Exemplary Finisher' && typeof x.text === 'string') effects.push(text('exemplary_finisher', `Exemplary Finisher (${name})`, `If a Strike you make as part of a finisher hits a foe, you add this effect. ${x.text.trim()}`, { level: 9, if_on: ['pf2e:class-feature:swashbuckler:exemplary-finisher'] }));
  if (published.edition === 'legacy') not_encoded.push(`${name}: it's from before the remaster`);
  return { nodes: {}, effects, choices: [], not_encoded };
}
// An Oracle's mystery from print (fc82.98.7; Player Core 2 pp. 134-137): its granted spells, initial revelation spell, domains, skill and curse. What the curse
// does to a number is its overlay's (`cursebound`, subclass/oracle.js), and so is its oracle feat. The older ones print a benefit and a curse with stages.
const MYSTERY_PARTS = { 'Granted Cantrip': 'Granted Spells', 'Trained Skill': 'Mystery Skill' };
// Advanced Revelation and Gifted Power (Player Core 2 p. 140) read the mystery: its advanced spell, and the granted spells an extra slot can hold.
const [ADVANCED_REVELATION, GIFTED_POWER] = ['7deedff7-523b-46fb-815e-2d6b62d67bf7', '27caa825-25b1-4e1a-b0cb-cb18816ffcbd'];
function mysteryRules(published) {
  const s = published?.subclass;
  if (published?.type !== 'subclass' || s?.class !== 'Oracle' || s.kind !== 'Mystery' || typeof published.name !== 'string') return undefined;
  const { name } = published;
  const [effects, choices, not_encoded] = [[], [], []];
  const say = (line) => not_encoded.push(`${name}: ${line}`);
  const clean = (x) => String(x ?? '').replace(/\*+([^*]+)\*+/g, '$1').replace(/-10- foot/g, '-10-foot').replace(/\s+/g, ' ').trim();
  const text = (id, title, words) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name: title, text: words } });
  const whole = (x) => [clean(x.text), ...list(x.sections).map((y) => `${clean(y.name)}: ${whole(y)}`)].filter(Boolean).join(' ');
  for (const x of list(s.sections)) {
    if (typeof x?.name !== 'string') continue;
    const words = String(x.text ?? '').trim();
    const part = MYSTERY_PARTS[x.name] ?? x.name;
    if (part === 'Granted Spells') {
      const given = givenSpells(x, /^cantrip/.test(words) ? words : `cantrip: ${words}`, { list: 'spellcasting.oracle.learned', say, noted: (spell, note, level) => ({ ...text(`granted_${entryId(spell)}`, `Granted Spell (${spellName(spell)})`, note), level }) });
      const spells = given.filter((e) => e.target === 'spellcasting.oracle.learned' && !e.entry.traits).map((e) => ({ name: e.entry.name.toLowerCase(), aonid: e.entry.aonid, rank: e.entry.level }));
      effects.push(...given, ...(spells.length ? [{ target: 'spellcasting.oracle.extra_slots', op: 'add', if_on: [GIFTED_POWER], entry: { id: 'gifted_power', name: 'Gifted Power', slots: 1, spells } }] : []));
    }
    else if (part === 'Revelation Spells') {
      const first = /^initial: \*([^*]+)\*/.exec(words)?.[1];
      const linked = (spell) => list(x.links).find((l) => l?.name === spell)?.aonid;
      const aonid = linked(first);
      const next = /advanced: \*([^*]+)\*/.exec(words)?.[1];
      if (Number.isInteger(linked(next))) effects.push({ target: 'spells.focus', op: 'add', if_on: [ADVANCED_REVELATION], entry: { id: `oracle:${entryId(next)}`, name: next, aonid: linked(next), class: 'oracle', block: 'Oracle Revelation Spells' } });
      if (Number.isInteger(aonid)) effects.push({ target: 'spells.focus', op: 'add', entry: { id: `oracle:${entryId(first)}`, name: first, aonid, class: 'oracle', block: 'Oracle Revelation Spells' } });
      else say('its initial revelation spell has no link. Not on the sheet');
    } else if (part === 'Related Domains') {
      const names = clean(words).split(/,\s*/).map((n) => n.replace(/[^a-z ]/gi, '').trim()).filter(Boolean);
      effects.push(...names.map((n) => ({ target: 'oracle.domains', op: 'add', entry: { id: entryId(n), name: spellName(n) } })));
    } else if (part === 'Mystery Skill') {
      for (const one of clean(words).replace(/\.$/, '').split(/,| and /).map((n) => n.trim())) {
        const id = entryId(one);
        if (Object.hasOwn(SKILL_ATTRIBUTES, id)) effects.push(rankUp(`skills.${id}`, 1), { target: `skills.class_trains.${id}`, value: 1 }, { target: `class.oracle.trains.${id}`, value: 1 });
        else if (/^one Lore skill/i.test(one)) choices.push({ id: 'lore', level: 1, new: 'skill', text: 'One Lore skill of your choice.', effects: [rankUp('skills.{pick}', 1)] });
        else say(`its skill: "${one}". Not on the sheet`);
      }
    } else if (part === 'Oracle Feat') not_encoded.push(MYSTERY_FEAT(name));
    else if (whole(x)) {
      effects.push(text(`mystery_${entryId(x.name)}`, /^curse/i.test(x.name) ? clean(x.name).replace(/^Curse Of/, 'Curse of') : `${clean(x.name)} (${name})`, whole(x)));
      if (published.edition === 'legacy') say(`${clean(x.name)}: what it does to a number isn't on the sheet, only its text`);
    }
  }
  if (published.edition === 'legacy') say("it's from before the remaster; ask your GM if you can use it");
  return { nodes: { 'spellcasting.oracle.extra_slots': { list: true } }, effects, choices, not_encoded };
}
// A subclass whose rules are read from print.
// A Sorcerer's bloodline from print (fc82.98.4; Player Core 2 pp. 149-152): its tradition (a list, as a patron's), its skills, its sorcerous
// gifts (a spell of each rank, as you get it), its initial bloodline spell and its blood magic. Draconic and elemental print a table of what
// you choose between; what one gives is that option's. The older bloodlines print the same parts under other names.
const GIFT = /(cantrip|\d+(?:st|nd|rd|th))\s*:?\s*(.*?)\s*(?=[,;]\s*(?:cantrip|\d+(?:st|nd|rd|th))\b|$)/gs;
// What a list of given spells gives, on a repertoire as you get each rank. "see ... below" is a choice's; a note in parentheses is text.
function givenSpells(x, words, { list: target, say, noted }) {
  return [...words.matchAll(GIFT)].flatMap(([, at, what]) => {
    const [, spell, note] = /^\*([^*]+)\*(?:\\\*)?\s*(?:\(([^)]*)\))?$/.exec(what) ?? [];
    if (!spell) { if (!/^see .* below$/.test(what)) say(`its ${at} spell: "${what}". Not on the sheet`); return []; }
    const aonid = list(x.links).find((l) => l?.name === spell && l['game-obj'] === 'Spells' && Number.isInteger(l.aonid))?.aonid;
    if (!aonid) { say(`${spell} has no link. Not on the sheet`); return []; }
    const rank = at === 'cantrip' ? 0 : parseInt(at, 10);
    const level = Math.max(1, 2 * rank - 1);
    return [{ target, op: 'add', level, entry: { id: `${spellId(spell)}${rank ? `_${rank}` : ''}`, name: spellName(spell), level: rank || 1, aonid, ...(rank ? {} : { traits: ['cantrip'] }) } },
      ...(note ? [noted(spell, `${note[0].toUpperCase()}${note.slice(1)}.`, level)] : [])];
  });
}
const BLOOD_BONUS = /\+(\d) status bonus to (AC|(?:(?:Fortitude|Reflex|Will) )?(?:saving throws|saves)|skill checks|[A-Z][a-z]+(?= checks|,| or ))/g;
const BLOODLINE_PARTS = { 'Spell List': 'Tradition', 'Granted Spells': 'Sorcerous Gifts' };
function bloodlineRules(published) {
  const s = published?.subclass;
  if (published?.type !== 'subclass' || s?.class !== 'Sorcerer' || s.kind !== 'Bloodline') return undefined;
  const sections = list(s.sections).filter((x) => typeof x?.name === 'string');
  if (!sections.length) return undefined;
  const { name } = published;
  const [effects, choices, not_encoded, found] = [[], [], [], new Set()];
  const say = (line) => not_encoded.push(`${name}: ${line}`);
  const text = (id, title, words) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name: title, text: words } });
  const tradition = (t) => { const id = entryId(t); return TRADITIONS.includes(id) ? [{ target: 'spellcasting.sorcerer.tradition', op: 'add', entry: { id, name: spellName(id) } }, { target: `tradition.${id}`, value: 1 }] : []; };
  const skill = (t) => { const id = entryId(t); return Object.hasOwn(SKILL_ATTRIBUTES, id) ? [rankUp(`skills.${id}`, 1), { target: `skills.class_trains.${id}`, value: 1 }, { target: `class.sorcerer.trains.${id}`, value: 1 }] : []; };
  const gifts = (x, words, whose) => givenSpells(x, words, { list: 'spellcasting.sorcerer.learned', say, noted: (spell, note, level) => ({ ...text(`gift_${entryId(whose)}_${entryId(spell)}`, `Sorcerous Gift (${spellName(spell)})`, note), level }) });
  // A table's rows as options: | Name | Tradition | Bloodline Skill | Sorcerous Gifts | or | Name | Sorcerous Gifts | Blood Magic Damage |.
  const options = (x) => {
    const [head, , ...rows] = String(x.text ?? '').split('\n').filter((l) => l.trim().startsWith('|')).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
    return rows.map((cells) => {
      const row = Object.fromEntries(head.map((h, i) => [h, cells[i]]));
      return { id: entryId(cells[0]), name: cells[0], effects: [...(row.Tradition ? tradition(row.Tradition) : []), ...(row['Bloodline Skill'] ? skill(row['Bloodline Skill']) : []), ...gifts(x, row['Sorcerous Gifts'] ?? '', cells[0]),
        ...(row['Blood Magic Damage'] ? [text('blood_magic_damage', 'Blood Magic Damage', `Your blood magic's damage is ${row['Blood Magic Damage']}.`)] : [])] };
    });
  };
  for (const x of sections) {
    const words = String(x.text ?? '').trim();
    const part = BLOODLINE_PARTS[x.name] ?? x.name;
    const magic = /^Blood Magic(?:—(.+))?$/.exec(x.name);
    if (part === 'Tradition') { found.add('tradition'); effects.push(...tradition(words)); }
    else if (part === 'Bloodline Skills') { found.add('skills'); effects.push(...words.split(/,| and /).flatMap(skill)); }
    else if (part === 'Sorcerous Gifts') { found.add('spells'); effects.push(...gifts(x, words, name)); }
    else if (part === 'Bloodline Spells') {
      const first = /^initial: \*([^*]+)\*/.exec(words)?.[1];
      const aonid = list(x.links).find((l) => l?.name === first)?.aonid;
      if (Number.isInteger(aonid)) { found.add('bloodline spell'); effects.push({ target: 'spells.focus', op: 'add', entry: { id: `sorcerer:${entryId(first)}`, name: first, aonid, class: 'sorcerer', block: 'Sorcerer Bloodline Spells' } }); }
    } else if (magic) {
      found.add('blood magic');
      const own = magic[1] ?? `${name} blood magic`;
      effects.push(text(`blood_magic_${entryId(own)}`, magic[1] ? `Blood Magic (${own})` : `Blood Magic (${name})`, words));
      // A bonus it can give you is a switch. Two (Imperious Defense) are one or the other, so each has its own.
      const bonuses = [...words.matchAll(BLOOD_BONUS)];
      for (const [, value, to] of bonuses) {
        const save = /^(?:(Fortitude|Reflex|Will) )?sav/.exec(to);
        const targets = to === 'AC' ? ['ac'] : to === 'skill checks' ? ['skills.*'] : save ? (save[1] ? [save[1]] : ['fortitude', 'reflex', 'will']).map((n) => `saves.${n.toLowerCase()}`) : Object.hasOwn(SKILL_ATTRIBUTES, entryId(to)) ? [`skills.${entryId(to)}`] : [];
        effects.push(...targets.map((target) => ({ target, value: Number(value), bonus_type: 'status', situation: `with ${own}${bonuses.length > 1 ? `, for ${to}` : ''}` })));
      }
    } else if (part === 'Draconic Exemplars' || part === 'Elemental Influences') {
      const specific = list(x.sections).find((y) => y?.name === 'Specific Draconic Exemplars');
      const all = [x, ...(specific ? [specific] : [])].flatMap((y) => options({ ...y, links: [...list(y.links), ...list(x.links)] }));
      choices.push({ id: part === 'Draconic Exemplars' ? 'exemplar' : 'influence', level: 1, options: all,
        text: `${sentences(words)[0]}${specific ? ' A tradition is the usual choice. "If you want choose a specific type of dragon as your draconic exemplar instead of a category, you can work with your GM".' : ''}` });
    } else if (words) {
      effects.push(text(`bloodline_${entryId(x.name)}`, `${x.name} (${name})`, words));
      if (/ Type$/.test(x.name)) say(`${x.name}: there is no choice for it on the sheet, only its text`);
    }
    if (!choices.length) for (const y of list(x.sections)) if (typeof y?.name === 'string') say(`${x.name}: what ${y.name} gives isn't on the sheet`);
  }
  const none = ['tradition', 'skills', 'spells', 'bloodline spell', 'blood magic'].filter((k) => !found.has(k));
  if (none.length) say(`its ${none.join(', ')} can't be read. Not on the sheet`);
  if (published.edition === 'legacy') say("it's from before the remaster; ask your GM if you can use it");
  return { nodes: {}, effects, choices, not_encoded };
}
const subclassRules = (published) => schoolRules(published) ?? patronRules(published) ?? orderRules(published) ?? causeRules(published) ?? instinctRules(published) ?? bloodlineRules(published) ?? fieldRules(published) ?? methodologyRules(published) ?? mysteryRules(published) ?? styleRules(published);

// A deity from print (fc82.54), picked on a class's Deity feature: its sanctification, divine skill, favored weapon and
// anathema, on nodes any class with a deity reads (deity.trains.<skill>, rank.weapons.favored), and its granted spells,
// font and domains, on lists (deity.spells, deity.font, deity.domains, deity.alternate_domains). An animal's natural attack ("jaws") links to the Fist, so a weapon goes by its
// printed name, and an unarmed one's Strike may be named either way (jaw, jaws). Printed names a weapon no longer has:
const FAVORED_AS = { light_crossbow: 'crossbow', heavy_mace: 'mace' };
// The font's spell, remastered: every deity links to the legacy one.
const FONTS = Object.fromEntries([['heal', 1554], ['harm', 1552]].map(([id, aonid]) => [id, { target: 'deity.font', op: 'add', entry: { id, name: id, aonid } }]));
// Favored weapons with a damage die under d6, martial ones too (pfsrd2-data, 2026-12-31).
const SMALL_DIE = new Set(['bladed_gauntlet', 'dagger', 'dart', 'fighting_fan', 'frying_pan', 'gauntlet', 'katar', 'kris', 'light_mace', 'light_pick', 'main_gauche', 'shears', 'shuriken', 'sickle', 'spiked_gauntlet', 'staff', 'starknife', 'tekko_kagi', 'war_razor', 'whip', 'wish_knife']);
const FISTS = [1, 356]; // the Fist's AoN ids, Core Rulebook and Player Core
const ATONE = 'If you gain the opposing trait in some way, you lose the previous trait until you complete an atone ritual.';
const BENEFITS = { cleric_spells: 'granted spells', divine_font: 'divine font', divine_skill: 'divine skill', domains: 'domains', favored_weapon: 'favored weapon', divine_sanctification: 'divine sanctification' };
const ORACLE_ID = 'db0ee9fa-2bac-4072-83f5-e2d912ded957';
const CHAMPION_ID = 'c404899a-8b83-4177-9ba8-3fa413e809d0';
// What being holy or unholy is for a Champion, Player Core 2 p. 89.
const SANCTIFIED_CAUSES = { holy: ['Grandeur', 'Redemption'], unholy: ['Desecration', 'Iniquity'] };
const SANCTIFIED = {
  holy: 'You gain the holy trait and add that trait to any Strikes you make. You gain the edict, “Do not knowingly harm innocents or fail to prevent harm to an innocent if your direct intervention could save them” and the anathema “Commit murder.” Even if your game includes behavior outside the Pathfinder baseline (Player Core 397), the acts listed there are anathema to you.',
  unholy: 'You gain the unholy trait and add that trait to any Strikes you make. You gain the edict, “Do not put another\'s needs before your own or those of your deity” and the anathema “Commit an entirely altruistic act, such as giving something away in charity” and “Put anyone\'s needs before those of your deity.” None of these prevents you from performing acts others might consider helpful, but these acts must be done with the expectation that they ultimately further your own goals or those of your deity. Unholy sanctification and causes are uncommon options.',
};
function deityRules(published) {
  const d = published.deity;
  const b = d.devotee_benefits ?? {};
  const [effects, choices, not_encoded, breaks, grants] = [[], [], [], [], []];
  const absent = Object.keys(BENEFITS).filter((k) => (k === 'divine_sanctification' ? !b[k] : !list(b[k]).length));
  // No spells, font, domains or weapon: a philosophy or Atheism, which gives a cleric nothing to be one with.
  const none = ['cleric_spells', 'divine_font', 'domains', 'favored_weapon'].every((k) => absent.includes(k));
  if (none) breaks.push({ id: 'no-benefits', node: 'rank.weapons.favored', text: `${published.name} prints no granted spells, divine font, domains or favored weapon` });
  else if (absent.length) not_encoded.push(`${published.name}: it prints no ${absent.map((k) => BENEFITS[k]).join(', ')}`);
  if (typeof b.special === 'string') not_encoded.push(`${published.name}: "${b.special}" Not checked`);

  const holy = b.divine_sanctification;
  const allowed = list(holy?.options).filter((o) => o === 'holy' || o === 'unholy');
  const sanctify = (o) => [add('traits', o === 'holy' ? 'Holy' : 'Unholy'), { target: 'abilities.automatic', op: 'add', entry: { id: 'sanctification', name: 'Sanctification', text: ATONE } },
    { target: 'abilities.automatic', op: 'add', if_on: [CHAMPION_ID], entry: { id: `${o}_champion`, name: o === 'holy' ? 'Holy' : 'Unholy', text: SANCTIFIED[o] } },
    ...SANCTIFIED_CAUSES[o].map((name) => ({ target: 'champion.causes', op: 'add', if_on: [CHAMPION_ID], entry: { id: entryId(`${name} (${o})`), name } }))];
  if (holy?.choice === 'must' && allowed.length === 1) effects.push(...sanctify(allowed[0]));
  else if (allowed.length) choices.push({ id: 'sanctification', level: 1, ...(holy.choice === 'must' ? {} : { optional: true }), options: allowed.map((o) => ({ id: o, effects: sanctify(o) })) });
  if (typeof holy?.note === 'string') not_encoded.push(`${published.name}: its divine sanctification: "${holy.note}"`); // a legacy deity prints none

  // One skill; a deity that lists two (Shelyn) gives a pick of one.
  const isSkill = (x) => Object.hasOwn(SKILL_ATTRIBUTES, entryId(x?.name ?? ''));
  const unknown = list(b.divine_skill).filter((x) => !isSkill(x));
  if (unknown.length) not_encoded.push(`${published.name}: divine skill ${unknown.map((x) => x?.name).join(', ')}: ask your GM which. Not on the sheet`);
  const known = list(b.divine_skill).filter(isSkill).map((x) => entryId(x.name));
  const trains = (x) => [rankUp(`skills.${x}`, 1), { target: `deity.trains.${x}`, value: 1 }];
  if (known.length === 1 && !unknown.length) effects.push(...trains(known[0]));
  else if (known.length) choices.push({ id: 'divine-skill', level: 1, options: known, effects: trains('{pick}') });

  // Lists of what it offers, by name; a font of one spell is yours at once, two are the class's choice.
  const named = (key) => list(b[key]).map((x) => x?.spell ?? x).filter((x) => typeof x?.name === 'string' && x.name.trim());
  const onto = (target, x, id) => effects.push({ target, op: 'add', entry: { id, name: x.name, ...(Number.isInteger(x.aonid) ? { aonid: x.aonid } : {}) } });
  for (const x of named('cleric_spells')) onto('deity.spells', x, spellId(x.name));
  for (const x of named('domains')) onto('deity.domains', x, entryId(x.name));
  for (const x of named('alternate_domains')) onto('deity.alternate_domains', x, entryId(x.name));
  const fonts = [...new Set(named('divine_font').map((x) => entryId(x.name)))].filter((x) => Object.hasOwn(FONTS, x));
  for (const f of fonts) effects.push({ target: `deity.allows.${f}`, value: 1 }); // a Champion's devotion spell
  if (fonts.length === 1) effects.push(FONTS[fonts[0]]);
  else if (fonts.length) effects.push({ target: 'deity.font_choices', value: 1 });

  const weapons = list(b.favored_weapon).filter((x) => typeof x?.name === 'string');
  if (weapons.length) effects.push(rankUp('weapons.favored', 1));
  for (const w of weapons) {
    const id = entryId(w.name);
    const unarmed = FISTS.includes(w.aonid);
    const ids = unarmed ? [id, id.endsWith('s') ? id.slice(0, -1) : `${id}s`] : [Object.hasOwn(FAVORED_AS, id) ? FAVORED_AS[id] : id];
    effects.push(...ids.flatMap((weapon) => [{ target: 'strikes.*.*.rank', from: 'rank.weapons.favored', bonus_type: 'strike_rank', where: { weapon } },
      { target: 'strikes.*.*.critical_specialization', from: 'favored.critical', bonus_type: 'critical_specialization', where: { weapon } },
      // Deadly Simplicity's bigger die: a simple weapon or an unarmed attack only. Deific Weapon's: a simple weapon or "an unarmed attack with a d4
      // damage die" (Player Core 2 p. 89), so not a d6 jaws.
      { target: 'strikes.*.*.damage.0.die', from: 'favored.die_step', bonus_type: 'die_step', where: { weapon, category: unarmed ? 'unarmed' : 'simple' } },
      { target: 'strikes.*.*.damage.0.die', from: 'favored.deific_step', bonus_type: 'die_step', where: { weapon, ...(unarmed ? { category: 'unarmed', printed_die: 4 } : { category: 'simple' }) } }]));
    // The Avenger racket's: a critical hit's specialization while the target is off-guard, and sneak attack against your prey with one that
    // sneak attack doesn't already reach.
    effects.push(...ids.flatMap((weapon) => [{ target: 'strikes.*.*.critical_specialization', value: 1, bonus_type: 'critical_specialization', where: { weapon }, against: OFF_GUARD },
      ...[{ from: 'sneak_attack.dice' }, { compute: WHEN_RANKED, args: { node: 'sneak_attack.dice', rank: 'sneak_attack.dice', min: 1, value: 'sneak_attack.more' } }].map((e) => ({ target: 'strikes.*.*.sneak_attack', ...e, where: { weapon, sneaks: false }, against: HUNTED_PREY }))].map((e) => ({ ...e, if_on: [AVENGER_RACKET] }))));
    // Whether one is simple or unarmed: the deity prints no category, so the host's weapons list gives it.
    effects.push({ target: 'favored.simple', value: 1, ...(unarmed ? {} : { if_listed: { list: 'weapons', id: ids[0], category: ['simple', 'unarmed'] } }) });
  }
  // The Vindicator's, War of Immortals p. 64: "If your deity's favored weapon is a simple weapon or unarmed attack with a damage die smaller
  // than d6, you gain the Deadly Simplicity feat." Shown only if the host's list has it as simple.
  if (weapons.some((w) => FISTS.includes(w.aonid) || SMALL_DIE.has(entryId(w.name)))) grants.push({ id: 'deadly-simplicity', level: 1, under: VINDICATOR_ID, feat_kind: 'class', shown_while: 'favored.simple',
    ref: { name: 'Deadly Simplicity', entry_id: '12ca419e-c57c-407a-865a-5de375d1bdb3', game_id: 'd1c4c7a82771fff9f2e1f7097bcf6998', version: '1.0', book: 'Player Core', page: 113 } });
  if (weapons.length > 1) not_encoded.push(`${published.name}: print names two favored weapons (${weapons.map((w) => w.name).join(', ')}); both count here. Ask your GM if both do`);
  if (typeof b.favored_weapon_note === 'string') not_encoded.push(`${published.name}: "${b.favored_weapon_note}". Not checked`);
  if (typeof d.anathema === 'string' && d.anathema.trim() && d.anathema.trim().toLowerCase() !== 'none') effects.push({ target: 'abilities.automatic', op: 'add', entry: { id: 'anathema', name: 'Anathema', text: d.anathema.trim() } });
  return { nodes: {}, effects, choices, not_encoded, breaks, grants };
}

// A domain (fc82.54), picked by Domain Initiate: its initial spell is a focus spell. The advanced one is a feat's.
// The Cleric's, unless the character is a Champion, whose Deity's Domain makes it a devotion spell.
// ponytail: by the character's class, so a Champion with the Cleric archetype's Domain Initiate has it as a devotion spell too.
const ADVANCED_DEITYS_DOMAIN = '91d00f58-58ed-44c6-9893-1a01a50dc0e9';
function domainRules(published) {
  const x = published.domain.domain_spell;
  const ok = typeof x?.name === 'string' && Number.isInteger(x.aonid);
  // A Vindicator's are warden spells (War of Immortals p. 64).
  const vindicator = ok ? [{ target: 'spells.focus', op: 'remove', entry: { id: `cleric:${entryId(x.name)}` } }, wardenSpell(x.name.toLowerCase(), x.aonid), ...WARDEN].map((e) => ({ ...e, if_on: [VINDICATOR_ID, RANGER_ID] })) : [];
  const theirs = (cls, block, entry_id) => (ok ? [{ target: 'spells.focus', op: 'remove', entry: { id: `cleric:${entryId(x.name)}` } },
    { target: 'spells.focus', op: 'add', entry: { id: `${cls}:${entryId(x.name)}`, name: x.name.toLowerCase(), aonid: x.aonid, class: cls, block } }].map((e) => ({ ...e, if_on: [entry_id] })) : []);
  const champion = [...theirs('champion', 'Champion Devotion Spells', CHAMPION_ID), ...theirs('oracle', 'Oracle Revelation Spells', ORACLE_ID)];
  // Advanced Deity's Domain (Player Core 2 p. 96): "an advanced domain spell from the domain you chose with Deity's Domain".
  // ponytail: every domain the character has, so a Champion with Domain Initiate from an archetype would get that one's too.
  const y = published.domain.advanced_domain_spell;
  if (typeof y?.name === 'string' && Number.isInteger(y.aonid)) champion.push({ target: 'spells.focus', op: 'add', if_on: [ADVANCED_DEITYS_DOMAIN], entry: { id: `champion:${entryId(y.name)}`, name: y.name.toLowerCase(), aonid: y.aonid, class: 'champion', block: 'Champion Devotion Spells' } });
  // What the Cleric's Advanced Domain (Player Core p. 117) picks from: "one of your domains for which you have an initial domain spell".
  const offered = typeof y?.name === 'string' ? [{ target: 'cleric.advanced_domain_spells', op: 'add', entry: { id: spellId(y.name), name: y.name, aonid: y.aonid } }] : [];
  return { nodes: { 'cleric.advanced_domain_spells': { list: true } }, choices: [], effects: ok ? [...offered, { target: 'spells.focus', op: 'add', entry: { id: `cleric:${entryId(x.name)}`, name: x.name.toLowerCase(), aonid: x.aonid, class: 'cleric', block: 'Cleric Domain Spells' } }, ...champion, ...vindicator] : [],
    not_encoded: ok ? [] : [`${published.name}: it prints no domain spell with a link. Not on the sheet`] };
}

// The rules an ancestry's printed fields give (doc 14 §6, fc82.6), so its overlay never repeats a number: Hit Points
// (or Hit Points by size, through the size choice), Speeds, its boosts and flaws with Player Core's alternate boosts
// and voluntary flaws (p. 24), its additional languages, its size choice, and its name as ancestry.trait.
export function printedRules(published) {
  if (published?.stat_block?.subtype === 'armor') return armorRules(published);
  if (published?.stat_block?.subtype === 'shield') return shieldRules(published);
  if (published?.background !== null && typeof published?.background === 'object' && !Array.isArray(published.background)) return backgroundRules(published);
  if (published?.class !== null && typeof published?.class === 'object' && !Array.isArray(published.class)) return classRules(published);
  if (published?.deity !== null && typeof published?.deity === 'object' && !Array.isArray(published.deity)) return deityRules(published);
  if (published?.type === 'domain' && published.domain !== null && typeof published.domain === 'object') return domainRules(published);
  const subclass = subclassRules(published);
  if (subclass) return subclass;
  if (published?.type === 'animal_companion') return companionType(published);
  const a = published?.ancestry;
  if (a === null || typeof a !== 'object') return { nodes: {}, effects: [], choices: [], not_encoded: [] };
  const nodes = {};
  const effects = [];
  const choices = [];
  if (typeof published.name === 'string') {
    nodes['ancestry.trait'] = { base: 0, data: { value: entryId(published.name) } };
    effects.push(add('ancestry.feat_traits', published.name));
  }
  if (Number.isFinite(a.hit_points)) effects.push({ target: 'hp_max', value: a.hit_points });
  for (const m of list(a.speed?.movement)) {
    if (Number.isFinite(m?.value) && typeof m.movement_type === 'string') effects.push({ target: m.movement_type === 'walk' ? 'speed' : `speed.${m.movement_type}`, value: m.value, bonus_type: 'speed' });
  }

  // Boosts (Player Core p. 19, 24): the printed boosts and flaws read nodes that the alternate pick moves, so its two
  // free boosts replace them with no record of their own.
  const fixed = list(a.attribute_boosts?.attributes).map(attribute).filter(Boolean);
  const flaws = list(a.attribute_flaws).map(attribute).filter(Boolean);
  const free = Number.isInteger(a.attribute_boosts?.free) ? a.attribute_boosts.free : 0;
  Object.assign(nodes, { 'ancestry.boosts.fixed': { base: 1 }, 'ancestry.boosts.flaw': { base: -1 }, 'ancestry.boosts.free': { base: free }, 'ancestry.boosts.alternate': { base: 0 } });
  effects.push(...fixed.map((t) => ({ target: `boosts.${t}`, from: 'ancestry.boosts.fixed' })), ...flaws.map((t) => ({ target: `boosts.${t}`, from: 'ancestry.boosts.flaw' })));
  choices.push(
    // A free boost goes to an attribute the ancestry doesn't already boost (one source's boosts differ, p. 19).
    { id: 'boosts', level: 1, count: { node: 'ancestry.boosts.free' }, distinct: true, options: ATTRIBUTES.filter((t) => !fixed.includes(t)), effects: [boost('{pick}', 1)] },
    { id: 'alternate', level: 1, optional: true, options: ['alternate'], effects: [
      { target: 'ancestry.boosts.fixed', value: -1 }, { target: 'ancestry.boosts.flaw', value: 1 },
      { target: 'ancestry.boosts.free', value: -free }, { target: 'ancestry.boosts.alternate', value: 2 }] },
    { id: 'alternate_boosts', level: 1, count: { node: 'ancestry.boosts.alternate' }, distinct: true, options: ATTRIBUTES, effects: [boost('{pick}', 1)] },
    // "You can't apply more than one flaw to any single attribute modifier" (p. 24): a printed flaw's attribute is an
    // option only while the alternate boosts have taken that flaw away (ancestry.boosts.flaw 0).
    { id: 'voluntary_flaws', level: 1, optional: true, count: ATTRIBUTES.length, distinct: true,
      options: ATTRIBUTES.map((t) => (flaws.includes(t) ? { id: t, when: { node: 'ancestry.boosts.flaw', min: 0 } } : t)), effects: [boost('{pick}', -1)] },
  );

  // Additional languages (p. 89): Intelligence plus the printed base, at least the base, from the printed choices and
  // the common languages; any other needs access, so it applies and is marked for the GM.
  const extra = a.languages?.additional;
  if (Number.isInteger(extra?.base)) {
    const printed = list(extra.choices).map((c) => c?.name).filter((n) => typeof n === 'string').map(entryId);
    choices.push({ id: 'languages', level: 1, at: '/stat_block/statistics/languages', count: { node: 'attributes.int', plus: extra.base, min: extra.base },
      distinct: true, from: { list: 'languages' }, options: [...new Set([...printed, ...COMMON_LANGUAGES])], access: true,
      effects: [{ target: 'languages', op: 'add', entry: { id: '{pick}' } }] });
  }

  // Size (Devon, #98): several printed sizes are a choice. Hit Points by size go through it: a node per size, 0 for
  // the sizes print doesn't give (fc82.3).
  const sizes = list(a.sizes).filter((s) => typeof s === 'string').map((s) => s.toLowerCase());
  if (sizes.length > 1) {
    const bySize = list(a.hit_points_by_size);
    if (bySize.length) {
      for (const s of ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan']) nodes[`ancestry.{app}.hp.${s}`] = { base: 0 };
      for (const r of bySize) for (const s of list(r?.sizes)) if (Number.isFinite(r.hit_points)) nodes[`ancestry.{app}.hp.${String(s).toLowerCase()}`] = { base: r.hit_points };
    }
    choices.push({ id: 'size', level: 1, at: SIZE_AT, options: sizes, ...(bySize.length ? { effects: [{ target: 'hp_max', from: 'ancestry.{app}.hp.{pick}' }] } : {}) });
  }
  return { nodes, effects, choices, not_encoded: [] };
}

const RANK = { trained: 1, expert: 2, master: 3, legendary: 4 };
// A class's printed proficiencies by their words (fc82.7); anything else is not_encoded, never a throw (labs.md §6).
const PROFICIENCY_TARGETS = {
  perception: ['perception'], fortitude: ['saves.fortitude'], reflex: ['saves.reflex'], will: ['saves.will'],
  'all armor': ['armor.light', 'armor.medium', 'armor.heavy'], 'light armor': ['armor.light'], 'medium armor': ['armor.medium'],
  'heavy armor': ['armor.heavy'], 'unarmored defense': ['armor.unarmored'],
  'simple weapons': ['weapons.simple'], 'martial weapons': ['weapons.martial'], 'advanced weapons': ['weapons.advanced'], 'unarmed attacks': ['weapons.unarmed'],
  'simple and martial weapons': ['weapons.simple', 'weapons.martial'], 'unarmed attack': ['weapons.unarmed'], // as the Investigator's data has them
  // Bombs are martial weapons (GM Core p. 244), so the rank is their group's.
  'alchemical bombs': ['weapon_groups.bomb'],
};
// Every class prints it under Skill Increases: a master in a skill from 7th level, legendary from 15th (fc82.48).
// Features every class lists that the root or the class's slots already give.
const GIVEN = new Set(['ancestry and background', 'attribute boosts', 'initial proficiencies', 'ancestry feat', 'skill feat', 'general feat', 'skill increase']);
const feat = (id, level, traits, kind) => ({ id, level, feat_kind: kind, from: { type: 'feat', traits, level: { max: level }, ...(kind === 'class' ? { not_on_list: { list: 'feats.disallowed', off: 'not available with your class archetype' } } : {}) } });
const rankUp = (n, value) => ({ target: `rank.${n}`, op: 'rank', value });

// A class's spellcasting from print (fc82.42): the rank of its spell attack and DC (one node, as every class raises both
// together), the two numbers from its casting attribute, and its cantrips and slots, each row's change from the row above
// (a Magus loses its low slots). By proficiencies.spells, not the table: a Champion casts and has none. The rank node's
// data has the tradition and type (prepared or spontaneous) where print gives one for the whole class.
const SLOT_RANKS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
function spellRules(c, cls) {
  const [nodes, effects, not_encoded] = [{}, [], []];
  const printed = list(c.proficiencies?.spells);
  const rows = list(c.spell_slots?.rows).filter((r) => r && typeof r === 'object');
  if (!printed.length && !rows.length) return { nodes, effects, not_encoded };
  const n = `spellcasting.${cls}`;
  const ranks = [...new Set(printed.map((e) => String(e?.rank ?? '').toLowerCase()))];
  // "3", "—", or either with footnote marks ("2*", "1* †"). Any other cell ("2+1", the Animist's two kinds of slot) leaves
  // the whole table quoted: some of its slots would read as all of them.
  const cell = (v) => /^(\d+|—|)[*†\s]*$/.exec(String(v ?? '').trim());
  // So does a row with no whole-number level.
  const odd = [...new Set(rows.flatMap((r) => [...[r.cantrips, ...SLOT_RANKS.map((k) => r.slots?.[k])].filter((v) => !cell(v)), ...(Number.isInteger(r.level) && r.level >= 1 ? [] : [`level ${r.level}`])]))];
  // Every text of the class's features, a line each: the printed sentences below are in one of them.
  const texts = [];
  JSON.stringify(list(c.features), (k, v) => { if (k === 'text' && typeof v === 'string') texts.push(v); return v; });
  const text = texts.join('\n');
  if (ranks.length === 1 && RANK[ranks[0]]) {
    const tradition = [...new Set([...printed.map((e) => /^(\w+) spell/i.exec(e.name ?? '')?.[1]), ...[...text.matchAll(/spells of the (\w+) tradition|\bspells are (\w+) spells/gi)].map((m) => m[1] ?? m[2])]
      .map((t) => t?.toLowerCase()).filter((t) => TRADITIONS.includes(t)))];
    const type = !rows.length || odd.length ? undefined : list(c.features).some((f) => f?.name === 'Spell Repertoire') ? 'spontaneous' : 'prepared';
    nodes[`rank.${n}`] = { base: 0, data: { fold: 'rank', ...(tradition.length === 1 ? { tradition: tradition[0] } : {}), ...(type ? { type } : {}) } };
    effects.push(rankUp(n, RANK[ranks[0]]), { target: 'spells.innate_rank', from: `rank.${n}`, bonus_type: 'spell_rank' });
    if (tradition.length === 1) effects.push({ target: `tradition.${tradition[0]}`, value: 1 });
    // "your spell attack modifier and spell DC use your Intelligence modifier", or a Champion's "Your spellcasting attribute is Charisma".
    const said = /spell attack (?:rolls?|modifiers?) and (?:your )?spell DCs? use your (\w+) modifier/i.exec(text) ?? /spellcasting (?:ability|attribute) is (\w+)/i.exec(text);
    const by = attribute(said?.[1]);
    if (by) {
      nodes[`${n}.attack`] = { base: 0, data: { attribute: by, ...(tradition.length === 1 ? { tradition: tradition[0] } : {}) } }; // tradition: for Vindication's where
      nodes[`${n}.dc`] = { base: 10, data: { attribute: by } };
      for (const x of ['attack', 'dc']) effects.push({ target: `${n}.${x}`, from: `attributes.${by}`, bonus_type: 'ability' }, { target: `${n}.${x}`, compute: PROFICIENCY, args: { rank: `rank.${n}` } });
    } else {
      const quote = /[^.\n]*spell attack[^.\n]*spell DCs?[^.\n]*\buse\b[^.\n]*\./i.exec(text)?.[0].trim();
      not_encoded.push(`Spell attack and spell DC: ${quote ? `"${quote}"` : 'their attribute isn\'t printed.'} Not on the sheet`);
    }
  } else not_encoded.push(`Spell attack and spell DC: ${ranks.length ? ranks.join(', ') : 'their proficiency isn\'t printed'}. Not on the sheet`);

  if (!rows.length) return { nodes, effects, not_encoded };
  const footnote = typeof c.spell_slots.footnote === 'string' ? c.spell_slots.footnote.trim() : '';
  if (odd.length) {
    not_encoded.push(`Spell slots: ${odd.map((v) => `"${v}"`).join(', ')} in the class's table can't be read, so its cantrips and slots aren't on the sheet.${footnote ? ` "${footnote}"` : ''}`);
    return { nodes, effects, not_encoded };
  }
  const number = (v) => Number(cell(v)[1]) || 0;
  for (const [node, at] of [[`${n}.cantrips`, (r) => r.cantrips], ...SLOT_RANKS.map((k) => [`${n}.slots.${k}`, (r) => r.slots?.[k]])]) {
    nodes[node] = { base: 0 };
    let had = 0;
    for (const r of [...rows].sort((a, b) => a.level - b.level)) {
      const now = number(at(r));
      if (now !== had) effects.push({ target: node, value: now - had, level: r.level });
      had = now;
    }
  }
  if (footnote) not_encoded.push(`Spell slots: "${footnote}"`);
  return { nodes, effects, not_encoded };
}

// The rules a class's printed fields give (doc 14 §6, fc82.7): its Hit Points, key attribute, initial proficiencies,
// class skills, and its feat and skill-increase slots at every level. Its other named features are the overlay's to
// grant: `features` lists them (with their levels) for a test to check. What it can't read goes to not_encoded.
const UNREAD_PREREQUISITE = 'its prerequisite';
// "You must be a ranger."
const classOf = (a) => /^You must be an? (\w+)/.exec(a?.prerequisite ?? '')?.[1];
const AVENGER_RACKET = '943f24e2-1d20-452b-8355-5ce0eb32f043';
const VINDICATOR_ID = '0c8a8f0e-36c6-449a-b26b-7cc0e80f6897';
const RANGER_ID = '6adeef88-33ae-44f3-aa02-f7228fccd372';
function classRules(published) {
  const c = published.class;
  if (typeof published.name !== 'string' || !published.name) return { nodes: {}, effects: [], choices: [], not_encoded: ['A class with no name'], features: [] };
  const cls = entryId(published.name);
  const nodes = { 'class.trait': { base: 0, data: { value: cls } } };
  const effects = [];
  const choices = [];
  const not_encoded = [];
  if (Number.isFinite(c.hit_points?.value)) effects.push({ target: 'hp_max', compute: CLASS_HP, args: { hp: c.hit_points.value } });

  // Key attribute: one is fixed, several a choice; or_other (the Rogue's racket) is the overlay's.
  const keys = list(c.key_attribute?.attributes).map(attribute).filter(Boolean);
  const keyEffects = (t) => [boost(t, 1), { target: 'class_dc', from: `attributes.${t}`, bonus_type: 'ability' }, { target: `key_attribute.${t}`, value: 1 }];
  if (c.key_attribute?.or_other || !keys.length) not_encoded.push(`Key attribute: ${c.key_attribute?.text ?? 'not printed'}`);
  else if (keys.length === 1) effects.push(...keyEffects(keys[0]));
  else choices.push({ id: 'key-attribute', level: 1, options: keys, effects: keyEffects('{pick}') });
  // "Dexterity or an option from rogue's racket": the printed ones, and any other while class.<slug>.key.<attribute> is
  // above 0, which the subclass sets (fc82.41). The line above stays until an overlay says it encodes it.
  if (c.key_attribute?.or_other && keys.length) {
    for (const t of ATTRIBUTES.filter((x) => !keys.includes(x))) nodes[`class.${cls}.key.${t}`] = { base: 0 };
    choices.push({ id: 'key-attribute', level: 1, options: ATTRIBUTES.map((t) => (keys.includes(t) ? t : { id: t, when: { node: `class.${cls}.key.${t}`, min: 1 } })), effects: keyEffects('{pick}'),
      ...(typeof c.key_attribute.text === 'string' ? { text: c.key_attribute.text } : {}) });
  }

  const p = c.proficiencies ?? {};
  for (const group of ['perception', 'saving_throws', 'class_dc', 'defenses', 'attacks']) {
    for (const e of list(p[group])) {
      const name = String(e?.name ?? '').toLowerCase();
      const rank = RANK[String(e?.rank ?? '').toLowerCase()];
      const targets = group === 'class_dc' && /class dc$/.test(name) ? ['class_dc'] : PROFICIENCY_TARGETS[name];
      if (String(e?.rank ?? '').toLowerCase() === 'untrained' && targets) continue; // the default
      if (rank && targets) effects.push(...targets.map((t) => rankUp(t, rank)));
      else not_encoded.push(`${e?.rank ?? ''} in ${e?.name ?? ''}`.trim());
    }
  }
  // Skills by their words: "your choice of X or Y" is a choice, a plain skill name a fixed rank. Each sets
  // skills.class_trains.<skill>, shared by every class (Elven Lore reads it), and class.<slug>.trains.<skill>, this class's
  // own, so a skill trained before the class gives another pick (fc82.38). A subclass that trains a skill sets both.
  for (const s of Object.keys(SKILL_ATTRIBUTES)) nodes[`class.${cls}.trains.${s}`] = { base: 0 };
  const trains = (s) => [{ target: `skills.class_trains.${s}`, value: 1 }, { target: `class.${cls}.trains.${s}`, value: 1 }];
  let n = 0;
  for (const e of list(p.skills)) {
    const name = String(e?.name ?? '').toLowerCase();
    const rank = RANK[String(e?.rank ?? '').toLowerCase()];
    const either = name.match(/^your choice of ([a-z]+) or ([a-z]+)$/);
    if (rank && either && either.slice(1).every((s) => s in SKILL_ATTRIBUTES)) {
      choices.push({ id: n++ ? `class-skill-${n}` : 'class-skill', level: 1, options: either.slice(1), effects: [rankUp('skills.{pick}', rank), ...trains('{pick}')] });
    } else if (rank && name in SKILL_ATTRIBUTES) effects.push(rankUp(`skills.${name}`, rank), ...trains(name));
    else if (!(Number.isInteger(p.additional_skills) && /^a number of (additional )?skills equal to/.test(name))) not_encoded.push(`${e?.rank ?? ''} in ${e?.name ?? ''}`.trim());
  }
  if (Number.isInteger(p.additional_skills)) {
    // Intelligence plus the class's number, at least 0, plus one per skill the class trains that was already trained.
    nodes['class.{app}.skill_slots'] = { base: 0, data: { class: cls } };
    effects.push({ target: 'class.{app}.skill_slots', compute: SKILL_SLOTS, args: { min: 0, plus: p.additional_skills, trains: `class.${cls}.trains`, skills: Object.keys(SKILL_ATTRIBUTES) } });
    choices.push({ id: 'skills', level: 1, count: { node: 'class.{app}.skill_slots' }, distinct: true, from: { list: 'skills' }, new: 'skill',
      text: "If your class would make you trained in a skill you're already trained in (typically due to your background), you can select another skill to become trained in. (Player Core p. 92)",
      effects: [rankUp('skills.{pick}', 1), { target: 'skills.class_picks.{pick}', value: 1, tally: true }] });
  }

  // A class archetype (fc82.66): one, at 1st level, whose prerequisite is this class. One whose prerequisite isn't a class by name is the GM's call.
  choices.push({ id: 'class-archetype', level: 1, optional: true, from: { type: 'archetype', any: [{ class: cls }, { traits: [`for_${cls}`] }, { traits: [UNREAD_PREREQUISITE], access: [UNREAD_PREREQUISITE] }] } });

  const spells = spellRules(c, cls);
  Object.assign(nodes, spells.nodes);
  effects.push(...spells.effects);
  not_encoded.push(...spells.not_encoded);

  // Slots at every level print gives (Player Core p. 37's table, the class's advancement).
  const features = [];
  for (const { level, features: names } of list(c.advancement?.levels).filter((e) => e && typeof e === 'object')) {
    for (const raw of list(names)) {
      const f = String(raw).toLowerCase();
      if (f === `${published.name.toLowerCase()} feat`) choices.push(feat(`${cls}-feat-${level}`, level, [cls], 'class'));
      else if (f === 'skill feat') choices.push(feat(`skill-feat-${level}`, level, ['skill'], 'skill'));
      else if (f === 'general feat') choices.push(feat(`general-feat-${level}`, level, ['general'], 'general'));
      else if (f === 'skill increase') choices.push({ id: `skill-increase-${level}`, level, from: { list: 'skills' }, new: 'skill', rank_levels: INCREASE_LEVELS, effects: [{ target: 'rank.skills.{pick}', op: 'increase' }] });
      // "2nd-rank spells" is the slot table's.
      else if (/^\d+(?:st|nd|rd|th)-(?:rank|level) spells$/.test(f) && list(c.spell_slots?.rows).length) continue;
      else if (!GIVEN.has(f)) features.push({ level, name: String(raw) });
    }
  }
  return { nodes, effects, choices, not_encoded, features };
}

// The overlay's own effects come first, so a mark's effect index into them stays right. An overlay that adds an entry
// the published record already gives that list is a mistake.
// The record's own fields come from print: its id (the entry id, the primary key, which survives a corrected book or page; else the game id), name, type, level and trait ids (as filters
// read them, rarity kept). A feat keeps its level and traits under feat, an ancestry under ancestry, an item under
// stat_block. The overlay's own fields win; null or no overlay is a record with no rules (§6).
// The grade an equip names (fc82.34, 521-Architect): the variant's exact printed name ("Alchemist's Fire (Moderate)"),
// passed on the ref; the gear entry and Strike take its name. An unknown one makes the step wait (waits). A bomb's grade
// is read into a ranged weapon mode (pf2e/bombs.js); several grades and none named: no Strike, and a line to choose.
// "Items with type entries that have widely varied functions require separate formulas" (Player Core 2 p. 58): Colorful Coating's colors and
// Sprite Apple's. Every other alchemical item's types are grades, or amounts, of one thing.
const OWN_FORMULAS = new Set(['8a86447e-a2ed-4255-ae74-36a0b8867cfb', '37ae218b-33c1-4ba8-97fd-3950961b93c3']);
function graded(published, variant) {
  const names = list(published?.stat_block?.variants).map((v) => v?.name).filter((x) => typeof x === 'string');
  if (variant !== undefined && !names.includes(variant)) return { json: published, waits: `${published?.name} has no grade ${JSON.stringify(variant)}` };
  const named = variant !== undefined ? { ...published, name: variant } : published;
  if (!isBomb(published)) return { json: named };
  const g = bombVariant(published, variant);
  if (g.choose) return { json: named, repeatable: true, not_encoded: [`Choose a grade (${g.choose.join(', ')}): no Strike until one is named`] };
  // A bomb that prints its own use, "can be thrown up to 30 feet" then a save in a burst (Blindpepper Bomb), has no attack
  // roll and no range increment: no Strike, the sentence quoted (521-Architect, fc82.34).
  const own = /[^.]*\bthrown up to \d+ feet[^.]*\./i.exec(`${g.variant.text ?? ''} ${published.stat_block.text ?? ''}`);
  if (own) return { json: named, repeatable: true, not_encoded: [`${g.variant.name ?? published.name}: "${own[0].trim()}" No attack roll, so no Strike`] };
  const { mode, not_encoded } = bombMode(published, g.variant);
  const sb = published.stat_block;
  return {
    json: { ...published, name: g.variant.name ?? published.name, stat_block: { ...sb, statistics: { ...sb.statistics, category: 'Martial' }, offense: { ...sb.offense, weapon_modes: [mode] } } },
    // Bombs are consumables: two grades, or two of one, are both carried.
    repeatable: true, strikes: { ranged: { mode: 'ranged' } }, not_encoded,
  };
}

// A feat printed as one you can take more than once (fc82.39; 185 of 7,838 in pfsrd2-data). The 6 other "this feat
// again" sentences are about using it again, and "You gain the Multilingual skill feat twice" grants another feat.
// A printed limit is a number: "a second time" or "twice" 2, "a third time" 3, "up to five times" 5. A level the
// later copies need ("a second time if you're 14th level or higher") isn't read.
const REPEATABLE = /\byou can (?:select|take|choose) this (?:ancestry )?feat (?:more than once|multiple times|again|a second time|twice|up to (\w+) times)\b|\b(?:if|when) you (?:select|take|choose) this feat (?:again|more than once|multiple times)\b|\beach time you (?:select|take|choose) this feat\b/i;
// Haft Striker Stance (War of Immortals p. 59, fc82.64): a two-handed hammer, spear or polearm has one more mode, its haft, "a
// simple weapon dealing 1d4 bludgeoning damage ... in the club group and has the agile and finesse traits". It "shares any
// fundamental runes": potency is on the mode and striking is its number of dice (every such weapon prints one). It's a
// weapon of its own, so what names the weapon (a deity's favored one) doesn't reach it. Listed only with the feat.
const CLUB = { name: 'Club', text: 'You knock the target away from you up to 10 feet (you choose the distance). This is forced movement.' };
export const HAFT_STANCE = 'stance.haft_striker';
function withHaft(published) {
  const modes = published?.stat_block?.offense?.weapon_modes;
  // A combination weapon has its hands in its statistics, not on the mode.
  const main = published?.type === 'weapon' && Array.isArray(modes) ? modes.find((m) => m?.subtype === 'melee' && String(m.hands ?? published.stat_block.statistics?.hands) === '2' && ['Hammer', 'Spear', 'Polearm'].includes(m.weapon_group?.name)) : undefined;
  if (!main) return undefined;
  const { potency, dice } = itemRunes({ stat_block: { offense: { weapon_modes: [main] } } });
  const haft = { id: 'haft', subtype: 'melee', own_traits: true, name: `${published.name} (haft)`, weapon: 'haft', category: 'simple', weapon_group: { ...CLUB },
    traits: ['Agile', 'Finesse', ...(potency ? ['Magical'] : [])].map((name) => ({ name })),
    damage: [{ formula: `${dice}d4`, damage_type: 'bludgeoning', dice_count: dice, die_size: 4 }],
    ...(potency ? { modifiers: [{ bonus_type: 'item', subtype: 'attack', bonus_value: potency }] } : {}) };
  return { ...published, stat_block: { ...published.stat_block, offense: { ...published.stat_block.offense, weapon_modes: [...modes, haft] } } };
}
const TIMES = { two: 2, three: 3, four: 4, five: 5 };
const repeatable = (text) => {
  const m = REPEATABLE.exec(text);
  if (!m) return undefined;
  if (m[1]) return TIMES[m[1].toLowerCase()] ?? true;
  if (/this (?:ancestry )?feat (?:a second time|twice)/i.test(m[0])) return /\ba third time\b/i.test(text) ? 3 : 2;
  return true;
};

// The version of an item its overlay's versions gives (fc82.101, records/item/bonuses.js): the one named, or with none named the one with the
// item's own name, or its only one. Its lines and its printed activations, the version's own too, are quoted, with activations' { name: fields }
// for what the book prints and the data lacks (and switched, when its bonus is on the sheet); a version the overlay doesn't have is quoted whole, and a name print doesn't have says so.
function itemVersion(published, { versions, activations, ...overlay }, variant) {
  const sb = published?.stat_block;
  const printed = list(sb?.variants).filter((v) => typeof v?.name === 'string');
  const names = printed.map((v) => v.name).join(', ');
  const name = variant ?? (!printed.length ? Object.keys(versions)[0] : printed.find((v) => v.name === published.name)?.name);
  const mine = printed.find((v) => v.name === name);
  const only = (line) => ({ ...overlay, not_encoded: [...(overlay.not_encoded ?? []), line] });
  if (printed.length && !mine) return only(name === undefined ? `Choose a version (${names}): nothing of it is on the sheet until one is named` : `${published.name}: it prints no version "${name}" (${names}). Nothing of it is on the sheet`);
  if (!printed.length && variant !== undefined && variant !== published.name) return only(`${published.name}: it prints no version "${variant}". Nothing of it is on the sheet`);
  const print = (t) => t.replace(/(\w)- (?!(?:and|or) )(?=[a-z])/g, '$1-').replace(/\s+/g, ' ').trim(); // a hyphen the data splits at a line's end: "non- human"
  const say = (x, where = 'Not on the sheet') => `${variant ?? published.name}: ${x} ${where}`;
  const v = Object.hasOwn(versions, name ?? '') ? versions[name] : { effects: [], lines: [sb?.text, mine?.text].filter((t) => typeof t === 'string' && t.trim()).map(print) };
  const base = printed[0]?.name;
  // A better version prints only what changes, so the base's activation has the base's numbers.
  const acts = [sb, mine].flatMap((x) => list(x?.statistics?.abilities).filter((a) => a?.name === 'Activate' && typeof a.effect === 'string')
    .map((a) => ({ ...a, ...activations?.[a.activation_name], of: x === sb && mine && name !== base ? base : undefined })));
  const how = (a) => [a.action_type?.name ?? a.activation_time ?? (list(a.activation_types).map((t) => t?.value).filter(Boolean).join(', ') || undefined), list(a.traits).map((t) => t?.name?.toLowerCase()).filter(Boolean).join(', '),
    a.frequency, a.cost && `Cost ${a.cost}`, a.trigger && `Trigger ${a.trigger}`, a.requirement && `Requirements ${a.requirement}`].filter(Boolean).join('; ');
  const invested = list(sb?.traits).some((t) => t?.name === 'Invested') ? [`${variant ?? published.name}: its magic works only while it's invested, and you can invest 10 items a day. The sheet doesn't check it`] : [];
  return { ...overlay, effects: [...(overlay.effects ?? []), ...v.effects], not_encoded: [...invested, ...(overlay.not_encoded ?? []), ...v.lines.map((l) => say(`"${l}"`)),
    ...acts.map((a) => say(`Activate${a.activation_name ? ` ${a.activation_name}` : ''}${how(a) ? ` (${how(a)})` : ''}${a.of ? `, as ${a.of} has it; where this version says otherwise, it counts` : ''}: "${print(a.effect)}"`, a.switched ? "Its bonus is a switch on the sheet, at this version's size" : undefined))] };
}

// AoN links the older Wild Empathy, a Ranger's, with Animal Empathy (Druid): two classes' feats, not one feat's versions.
const TWO_FEATS = [499, 4709];
const MAGIC = ['magical', 'alchemical', 'arcane', 'divine', 'occult', 'primal'];
export function mergeOverlay(published, overlay, { variant } = {}) {
  if (published?.type === 'spell' && published.spell && Object.keys(overlay ?? {}).every((k) => ['entry_id', 'active'].includes(k))) return { ...spellRecord(published), ...(overlay?.active ? { active: overlay.active } : {}) };
  // A published feat or heritage with no overlay and not reviewed as needing nothing says so (fc82.39), so a sheet
  // never looks complete when it isn't.
  const unread = overlay == null && !subclassRules(published) && ['feat', 'heritage', 'subclass', 'archetype'].includes(published?.type) && !NO_RULES.some((r) => r.entry_id === published?.['entry-id']);
  overlay ??= {};
  const grade = graded(published, variant);
  const ungraded = published?.name;
  if (overlay.versions) overlay = itemVersion(published, overlay, variant);
  const armed = shieldAttacks(grade.json);
  const hafted = withHaft(grade.json);
  published = armed?.json ?? hafted ?? grade.json;
  const body = published?.[published?.type] ?? published?.stat_block;
  const traits = (Array.isArray(body?.traits) ? body.traits : []).map((t) => t?.name).filter((n) => typeof n === 'string' && n !== '').map(entryId);
  // A snare's entry on the formulas list (fc82.65), by name, so both editions are one formula; a grade is a formula of its own.
  const snare = published?.type === 'equipment' && traits.includes('snare');
  const level = (published?.type === 'equipment' ? list(body?.variants).find((v) => v?.name === variant)?.level : undefined) ?? body?.level;
  const own = {
    ...((published?.['entry-id'] ?? published?.['game-id']) !== undefined ? { id: published['entry-id'] ?? published['game-id'] } : {}),
    ...(typeof published?.name === 'string' ? { name: published.name } : {}),
    ...(typeof published?.type === 'string' ? { type: published.type } : {}),
    ...(Number.isInteger(level) ? { level } : {}),
    ...(snare ? { entry: { id: `item_${entryId(published.name)}`, name: published.name, level, traits, aonid: published.aonid } } : {}),
    // An alchemical item's formula (fc82.98.5): one for every grade, except where each type does something else.
    ...(published?.type === 'equipment' && traits.includes('alchemical') ? ((name) => ({ entry: { id: `item_${entryId(name)}`, name, level, traits, aonid: published.aonid } }))(OWN_FORMULAS.has(published['entry-id']) ? variant ?? ungraded : ungraded) : {}),
    ...(published?.type === 'equipment' && traits.includes('alchemical') && !OWN_FORMULAS.has(published['entry-id']) && list(body?.variants).length
      ? { grades: body.variants.filter((v) => typeof v?.name === 'string' && Number.isInteger(v.level)).map(({ name, level: l }) => ({ name, level: l })).sort((a, b) => a.level - b.level) } : {}),
    // "These must be elixirs or tools" (fc82.98.6): a tool has no trait that says so.
    ...(published?.type === 'equipment' && traits.includes('alchemical') && typeof body?.item_subcategory === 'string' ? { kind: entryId(body.item_subcategory) } : {}),
    ...(traits.length ? { traits } : {}),
    // A heritage's ancestry, by name (fc82.6): the remastered and legacy Elf are different records.
    ...(typeof published?.heritage?.ancestry?.name === 'string' ? { ancestry: entryId(published.heritage.ancestry.name) } : {}),
    // A domain's entry has the id its deity's list gives it, its name (fc82.54).
    ...(published?.type === 'domain' && typeof published.name === 'string' ? { entry: { id: entryId(published.name), name: published.name } } : {}),
    // A deity's domains, for a choice's filter (fc82.98.7: one of your mystery's).
    ...(published?.type === 'deity' ? { domains: list(published.deity?.devotee_benefits?.domains).map((d) => entryId(d?.name ?? '')) } : {}),
    // A subclass's class and kind, for a choice's filter (fc82.41): rogue, racket.
    ...(published?.type === 'subclass' ? Object.fromEntries(['class', 'kind'].filter((k) => typeof body?.[k] === 'string').map((k) => [k, entryId(body[k])])) : {}),
    // A Champion's cause that only a holy or an unholy one can have, "Grandeur (Holy)" (fc82.98.1).
    ...((t) => (t && body?.kind === 'Cause' ? { traits: [t.toLowerCase()], entry: { id: entryId(published.name), name: published.name } } : {}))(/\((Holy|Unholy)\)$/.exec(published?.name ?? '')?.[1]),
    ...(published?.type === 'archetype' ? (classOf(published.archetype) ? { class: classOf(published.archetype) } : { traits: [UNREAD_PREREQUISITE] }) : {}),
    // nimble and savage are advanced, Ambusher and the rest specialization (fc82.74).
    ...(published?.type === 'companion_advancement' && typeof published.companion_advancement?.kind === 'string' ? { kind: published.companion_advancement.kind } : {}),
    // A feat's older and newer version are one feat (fc82.63): each has the other's AoN id, so both get one key. Eldritch Nails links
    // Witch's Armaments, which links Living Hair, so it shares its key with nothing.
    ...(published?.type === 'feat' && Number.isInteger(published.aonid) && !TWO_FEATS.includes(published.aonid) && published.alternate_link?.['game-obj'] === 'Feats' && Number.isInteger(published.alternate_link.aonid)
      ? { same_as: `feat:${[published.aonid, published.alternate_link.aonid].sort((a, b) => a - b).join('-')}` } : {}),
    ...((r) => (r ? { repeatable: r } : {}))(published?.type === 'feat' ? repeatable(JSON.stringify(body ?? null)) : undefined),
  };
  overlay = { ...own, ...overlay };
  const given = publishedEffects(published);
  const keys = new Set(given.map((e) => `${e.target}\u0000${e.entry.id}`));
  const again = (overlay.effects ?? []).find((e) => e?.entry && keys.has(`${e.target}\u0000${e.entry.id}`));
  if (again) throw new Error(`${overlay.id}: the overlay adds ${again.entry.id} to ${again.target}, which the published record gives`);
  const rules = printedRules(published);
  // A snare's save DC (fc82.65): its own, or your class DC where a feat says the higher counts.
  if (snare && Number.isInteger(body.saving_throw?.dc)) {
    rules.nodes['snares.{app}.dc'] = { base: 0 };
    rules.effects.push({ target: 'snares.{app}.dc', value: body.saving_throw.dc, bonus_type: 'snares' }, { target: 'snares.{app}.dc', from: 'snares.dc_min', bonus_type: 'snares' });
  }
  if (overlay.barding) {
    const b = bardingRecord(overlay.barding, variant);
    rules.companion = b.companion;
    rules.effects.push(...b.effects);
    rules.not_encoded.push(...b.not_encoded);
  }
  // A DC that's "your class DC or spell DC, whichever is higher", or "the higher of", or "class DC or your spell DC"
  // (about 200 records in pfsrd2-data), has no node yet (fc82.32).
  if (/class DC or (?:your )?spell DC/i.test(JSON.stringify(published ?? null))) rules.not_encoded.push('A DC of your class DC or spell DC, whichever is higher: not on the sheet');
  // A named class feature print lists ("sneak attack 2d6" is sneak attack's, "precise strike 3 (3d6)" precise strike's) and the overlay doesn't grant is not_encoded, so nothing goes missing silently.
  const granted = new Set((overlay.grants ?? []).map((g) => g?.feature));
  for (const f of rules.features ?? []) if (!granted.has(f.name.toLowerCase().replace(/ \d+d\d+$| \d+ \(\d+d\d+\)$/, ''))) rules.not_encoded.push(`${f.name} (level ${f.level})`);
  // encodes: lines print leaves unread that the overlay's own rules cover (fc82.41: the Rogue's racket gives its key attribute
  // and skills).
  if (overlay.encodes) rules.not_encoded = rules.not_encoded.filter((line) => !overlay.encodes.includes(line));
  // An overlay that lists Strikes and writes none of their nodes gets them from the printed mode (fc82.6: the Fist).
  // A published weapon whose overlay lists none gets its Strikes from print (fc82.33); an overlay's own win whole.
  let strikes = overlay.strikes ?? grade.strikes ?? armed?.strikes ?? (published?.type === 'weapon' ? defaultStrikes(published) : undefined);
  if (hafted && strikes) strikes = { ...strikes, haft: { mode: 'haft', shown_while: HAFT_STANCE } };
  rules.not_encoded.push(...(grade.not_encoded ?? []), ...(armed?.not_encoded ?? []));
  if (unread) rules.not_encoded.push(`${published.name ?? 'This record'}: its rules aren't read yet`);
  let built;
  if (strikes && !Object.keys(overlay.nodes ?? {}).some((k) => k.startsWith('strikes.'))) {
    const strike = strikeRules(published, strikes);
    built = strike.strikes;
    Object.assign(rules.nodes, strike.nodes);
    rules.effects.push(...strike.effects);
    rules.not_encoded.push(...strike.not_encoded);
    rules.damage = strike.damage;
  }
  for (const [kind, ids] of [['node', Object.keys(rules.nodes)], ['choice', rules.choices.map((c) => c.id)]]) {
    const mine = kind === 'node' ? Object.keys(overlay.nodes ?? {}) : (overlay.choices ?? []).map((c) => c?.id);
    const both = ids.find((id) => mine.includes(id));
    if (both) throw new Error(`${overlay.id}: the overlay declares ${kind} ${both}, which the published record gives`);
  }
  // The Strikes built replace the listed ones: one whose mode prints no damage is never listed (review of #153).
  const { strikes: _listed, encodes: _encodes, barding: _barding, ...rest } = overlay;
  // So does equipment with a level, a magical or alchemical trait or a printed bonus that gives nothing here (fc82.100); plain gear such as a
  // rope doesn't. A rune or a material goes on another item; an adamantine armor equipped as an item of its own gives no AC, so it says so.
  if (published?.type === 'equipment' && !['Runes', 'Materials'].includes(body?.item_category) && !NO_RULES.some((n) => n.entry_id === published['entry-id'])
    && (level > 0 || traits.some((t) => MAGIC.includes(t)) || /(?:item|circumstance|status) bonus/i.test(JSON.stringify(body)))
    && ![overlay, rules].some((o) => o.effects?.length || o.not_encoded?.length || o.choices?.length || o.grants?.length || o.strikes || o.companion) && !built) {
    rules.not_encoded.push(overlay.active ? `${published.name}: what it does isn't counted until it's used (an active effect)` : `${published.name}: its rules aren't read yet`);
  }
  return {
    ...rest, json: published,
    ...(grade.waits ? { waits: grade.waits } : {}), ...(grade.repeatable && rest.repeatable === undefined ? { repeatable: true } : {}),
    ...(built ? (Object.keys(built).length ? { strikes: built } : {}) : overlay.strikes ? { strikes: overlay.strikes } : {}),
    ...(Object.keys(rules.nodes).length ? { nodes: { ...rules.nodes, ...overlay.nodes } } : {}),
    ...(rules.damage ? { damage: { ...rules.damage, ...overlay.damage } } : {}),
    effects: [...(overlay.effects ?? []), ...given, ...rules.effects],
    ...(rules.choices.length ? { choices: [...rules.choices, ...(overlay.choices ?? [])] } : {}),
    // Grants from print (a shield's Shield Bash, fc82.35) after the overlay's; one the overlay grants already, by id, isn't added.
    ...(rules.grants?.length ? { grants: [...(overlay.grants ?? []), ...rules.grants.filter((g) => !(overlay.grants ?? []).some((o) => o?.id === g.id))] } : {}),
    ...(rules.not_encoded.length ? { not_encoded: [...(overlay.not_encoded ?? []), ...rules.not_encoded] } : {}),
    // For the companion's own build (fc82.56, pf2e/companion.js).
    ...(rules.companion ? { companion: rules.companion } : {}), ...(rules.entry ? { entry: rules.entry } : {}), ...(rules.ends_with_parent ? { ends_with_parent: true } : {}),
    // Rule breaks the printed record carries (fc82.28): { id, node, text }, each an off_book mark on its own node.
    ...(rules.breaks?.length ? { breaks: [...(overlay.breaks ?? []), ...rules.breaks] } : {}),
  };
}

// Every record of our own a host can offer a player (doc 14 §6), for it to filter as it filters the data API's records:
// its ref (format 0.1's shipped ref, which a pick saves) and the fields a filter reads. The rules root isn't one.
export function shippedRecords() {
  return OVERLAYS.filter((o) => o.id && !o.entry_id && !['rule', 'familiar', 'companion'].includes(o.type)).map((o) => {
    const src = o.json?.sources?.[0];
    const { book, page } = src ? { book: src.name, page: src.page } : (o.source ?? o.class ?? {});
    const name = o.name ?? o.json?.name;
    return { ref: { id: o.id, name, book, page }, id: o.id, name, type: o.type ?? o.json?.type, traits: ownRecord({ id: o.id }).traits ?? [], book, page };
  });
}

// A record of our own that carries its printed form as json (fc82.6: the animal attacks Howl of the Wild prints only
// as a table) loads as a published one would; any other overlay loads as it is.
export function ownRecord(ref) {
  const o = overlayFor(ref);
  if (!o?.json) return o;
  const { json, ...overlay } = o;
  return mergeOverlay(json, overlay);
}
