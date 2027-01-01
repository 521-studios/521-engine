// Remastered conditions (Player Core) as game objects. Effects name generic nodes, never document paths,
// so a condition works on anything with these nodes: a converted creature or a character.
import { DRAINED_HP, DRAINED_HP_CHARACTER, FINESSE_CLUMSY, FINESSE_DAMAGE_CLUMSY, FINESSE_DAMAGE_ENFEEBLED, FINESSE_ENFEEBLED, WHEN_NODE } from './modules.js';

// Effects name a role, not a node (fc82.29, 521-Architect): each role is a converted creature's nodes or a character's.
// checks: every check and DC (AC, Perception, saves, skills, each Strike's attack bonus, and a character's class DC).
// A Strike's 2nd and 3rd attacks read its first, so they take the penalty through it: never target them.
const NODES = {
  creature: { checks: ['ac', 'perception', 'saving_throws.*', 'skills.*', 'attacks.*.bonus'], ac: ['ac'], perception: ['perception'], skills: ['skills.*'],
    saves: ['saving_throws.*'], reflex: ['saving_throws.reflex'], attacks: ['attacks.*.bonus'], speeds: ['speed.*'], damage: ['attacks.*.damage.*.flat'] },
  // A character's land Speed is the node speed, its others speed.<type>. Its nodes carry data.attribute (fc82.29 part 2)
  // but for the class DC, whose key attribute is chosen, and a finesse attack, whose is the better: CHARACTER_LINES.
  character: { checks: ['ac', 'perception', 'saves.*', 'skills.*', 'strikes.*.*.attack', 'class_dc', 'spells.innate_attack', 'spells.innate_dc', 'spellcasting.*.attack', 'spellcasting.*.dc'], ac: ['ac'], perception: ['perception'], skills: ['skills.*'],
    saves: ['saves.*'], reflex: ['saves.reflex'], attacks: ['strikes.*.*.attack', 'spells.innate_attack', 'spellcasting.*.attack'], speeds: ['speed', 'speed.*'], damage: ['strikes.*.*.damage.*.flat'] },
};
export const CHECKS_AND_DCS = NODES.creature.checks;

// A character's own lines for a condition at value v (fc82.29 part 2, 521-Architect): the value finesse reads
// (condition_value.<key>, the highest counts), the class DC while its key attribute is one the condition is on, and a
// finesse attack's share (modules.js finesseClumsy and finesseEnfeebled; clumsy's own type, so encumbered's 1 and
// clumsy's count once).
const ON = { clumsy: ['dex'], enfeebled: ['str'], stupefied: ['int', 'wis', 'cha'], drained: ['con'], encumbered: ['dex'] };
// A melee finesse attack only: a thrown finesse dagger's attack is Dex, which data.attribute covers (fc82.32).
const FINESSE_ATTACK = { target: 'strikes.*.*.attack', where: { traits: 'finesse', kind: 'melee' } };
// Its main damage, Strength or (Thief) the better of the two.
const FINESSE_DAMAGE = { target: 'strikes.*.*.damage.*.flat', where: { attribute: 'finesse' } };
const STACKING = { condition_value: 'highest', finesse_clumsy: 'highest', finesse_enfeebled: 'highest' };
function characterLines(key, v) {
  const clumsy = key === 'encumbered' ? 'clumsy' : key;
  return [
    ...(['clumsy', 'enfeebled', 'frightened', 'sickened', 'stupefied'].includes(clumsy) ? [{ target: `condition_value.${clumsy}`, value: v, bonus_type: 'condition_value' }] : []),
    ...(ON[key] ?? []).map((a) => ({ target: 'class_dc', compute: WHEN_NODE, args: { node: `key_attribute.${a}`, value: -v }, bonus_type: 'status' })),
    ...(clumsy === 'clumsy' ? [{ ...FINESSE_ATTACK, compute: FINESSE_CLUMSY, args: { value: v }, bonus_type: 'finesse_clumsy' }, { ...FINESSE_DAMAGE, compute: FINESSE_DAMAGE_CLUMSY, args: { value: v }, bonus_type: 'finesse_clumsy' }] : []),
    ...(key === 'enfeebled' ? [{ ...FINESSE_ATTACK, compute: FINESSE_ENFEEBLED, args: { value: v }, bonus_type: 'finesse_enfeebled' }, { ...FINESSE_DAMAGE, compute: FINESSE_DAMAGE_ENFEEBLED, args: { value: v }, bonus_type: 'finesse_enfeebled' }] : []),
    ...(key === 'drained' ? [{ target: 'hp_max', compute: DRAINED_HP_CHARACTER, args: { value: v } }] : []),
  ];
}

// The checks and DCs built on these attributes, read from each node's data.attribute.
const basedOn = (...attributes) => attributes.map((attribute) => ({ role: 'checks', where: { attribute } }));
// Each effect's role as the set's nodes, in order.
const expand = (effects, nodes) => effects.flatMap(({ role, ...e }) => (role === undefined ? [{ ...e }] : NODES[nodes][role].map((target) => ({ target, ...e }))));

// Player Core pp. 442-446: each puts a status penalty equal to its value on these.
const VALUED = {
  frightened: { name: 'Frightened', targets: [{ role: 'checks' }] },
  sickened: { name: 'Sickened', targets: [{ role: 'checks' }] },
  clumsy: { name: 'Clumsy', targets: basedOn('dex') },
  // Strength-based damage too: a Strike's main damage, the component built on Str.
  enfeebled: { name: 'Enfeebled', targets: [...basedOn('str'), { role: 'damage', where: { attribute: 'str' } }] },
  stupefied: { name: 'Stupefied', targets: basedOn('int', 'wis', 'cha') },
  drained: { name: 'Drained', targets: basedOn('con') },
  // Dying puts no penalty of its own: it is unconscious. Its value is the node conditions.dying.
  dying: { name: 'Dying', targets: [] },
};

// Player Core pp. 442-445: conditions without a value. Each is the node conditions.<key> (base 1) plus its
// penalties. The node's data.note gives the rules that change no number: explain() reports them, nothing applies them.
const OFF_GUARD_AC = { role: 'ac', value: -2, bonus_type: 'circumstance' };
// Unconscious: -4 status to AC, Perception and Reflex, and it is blinded and off-guard. Blinded's -4 status to
// Perception is the same penalty, so it is already here. Dying carries these too.
const UNCONSCIOUS = [
  { role: 'ac', value: -4, bonus_type: 'status' }, { role: 'perception', value: -4, bonus_type: 'status' },
  { role: 'reflex', value: -4, bonus_type: 'status' }, OFF_GUARD_AC,
];
const UNCONSCIOUS_NOTE = 'Blinded and off-guard. Can\'t act. On gaining it, falls prone and drops what it holds unless the GM rules otherwise. '
  + 'Prone\'s penalties are not applied: its attack penalty is moot and its AC penalty is the same as off-guard\'s.';
const BINARY = {
  'off-guard': {
    name: 'Off-Guard', effects: [OFF_GUARD_AC],
    note: 'Applies against everything, unless given { against } for the creatures or attacks it is off-guard to.',
  },
  prone: {
    name: 'Prone', effects: [OFF_GUARD_AC, { role: 'attacks', value: -2, bonus_type: 'circumstance' }],
    note: 'Off-guard. Can move only by Crawl and Stand. Can Take Cover for greater cover against ranged attacks (+4 circumstance to AC against them; { takingCover: true }).',
  },
  fatigued: {
    name: 'Fatigued', effects: [{ role: 'ac', value: -1, bonus_type: 'status' }, { role: 'saves', value: -1, bonus_type: 'status' }],
    note: 'Can\'t use exploration activities performed while traveling.',
  },
  // The -4 assumes vision is the only precise sense. The engine doesn't read a creature's senses: the host (the GM,
  // or a caller that knows them) passes { otherPreciseSense: true } to condition() to drop it.
  blinded: {
    name: 'Blinded', effects: [{ role: 'perception', value: -4, bonus_type: 'status' }],
    note: 'The -4 to Perception applies only if vision is the only precise sense. Critically fails Perception checks that need sight. '
      + 'All normal terrain is difficult terrain. Immune to visual effects. Overrides dazzled.',
  },
  dazzled: {
    name: 'Dazzled', effects: [],
    note: 'If vision is the only precise sense, everything is concealed from it: a DC 5 flat check to target a creature with an attack, spell or other effect (not an area).',
  },
  // Conditions that imply others carry the implied effects under their own source: a shared penalty still counts
  // once (stacking), and taking either one off leaves the other's.
  unconscious: { name: 'Unconscious', effects: UNCONSCIOUS, note: UNCONSCIOUS_NOTE },
  encumbered: {
    name: 'Encumbered', effects: [...basedOn('dex').map((t) => ({ ...t, value: -1, bonus_type: 'status' })), { role: 'speeds', value: -10 }],
    note: 'Clumsy 1, and a 10-foot penalty to every Speed. The speed nodes\' data.min keeps a Speed from going below 5 feet.',
  },
  fascinated: {
    name: 'Fascinated', effects: ['perception', 'skills'].map((role) => ({ role, value: -2, bonus_type: 'status' })),
    note: 'No concentrate actions unless they relate to the subject of the fascination (the GM decides). Ends if a creature uses hostile actions against it or its allies.',
  },
  // Its -2 is only to initiative and sound-based Perception checks, which the engine has no node for.
  deafened: {
    name: 'Deafened', effects: [],
    note: '-2 status to Perception for initiative and to checks that involve sound but also rely on other senses. Critically fails Perception checks that need hearing. '
      + 'An auditory action needs a DC 5 flat check or it is lost. Immune to auditory effects.',
  },
  immobilized: {
    name: 'Immobilized', effects: [],
    note: 'Can\'t use actions with the move trait. A force moving it out of its space must beat the DC of what holds it.',
  },
  grabbed: {
    name: 'Grabbed', effects: [OFF_GUARD_AC],
    note: 'Off-guard and immobilized. A manipulate action needs a DC 5 flat check or it is lost.',
  },
  restrained: {
    name: 'Restrained', effects: [OFF_GUARD_AC],
    note: 'Off-guard and immobilized. No attack or manipulate actions except to Escape or Force Open. Overrides grabbed.',
  },
  paralyzed: {
    name: 'Paralyzed', effects: [OFF_GUARD_AC],
    note: 'Off-guard. Can\'t act except to Recall Knowledge and actions that use only the mind. Can\'t Seek.',
  },
  confused: {
    name: 'Confused', effects: [OFF_GUARD_AC],
    note: 'Off-guard. Treats no one as an ally; can\'t Delay, Ready or use reactions. Strikes or casts offensive cantrips at random targets; '
      + 'with no other target, it hits itself (no critical). Each time an attack or spell damages it, a DC 11 flat check ends the condition.',
  },
};
const ALIASES = { 'flat-footed': 'off-guard' };

const idOf = (key) => `pf2e:condition:${key}`;
const keyOf = (key) => ALIASES[key] ?? key;

// The condition as a game object, for DAG.load() with the pf2e registry. `name` may be an alias (flat-footed).
// Binary: no value. Valued: value 0 is no condition (no effects); to change a value, removeCondition() and load
// the new one. Drained carries its value as the node conditions.drained, for its max HP loss.
// Blinded takes { otherPreciseSense: true } for a creature with a precise sense other than vision: no -4 to Perception.
// Situational (sfc6.3): Off-Guard takes { against: 'the flanker' }, off-guard only to them, so its -2 shows in
// explain()'s situational values, not in AC. It adds no conditions.off-guard node, as it isn't off-guard to all, so
// several load together, and with plain Off-Guard; removeCondition takes off every one. Prone takes { takingCover: true }: +4 circumstance to AC against
// ranged attacks (Take Cover, as Prone's text gives it).
const OPTIONS = { blinded: ['otherPreciseSense'], 'off-guard': ['against'], prone: ['takingCover'] };
// { nodes: 'character' } writes it for a character's nodes, with its own lines (fc82.29). It needs the pf2e registry.
export function condition(name, value, options = {}, { nodes = 'creature' } = {}) {
  const key = keyOf(name);
  if (!NODES[nodes]) throw new Error(`nodes is creature or character, got ${JSON.stringify(nodes)}`);
  const unknown = Object.keys(options).filter((o) => !(OPTIONS[key] ?? []).includes(o));
  if (unknown.length) throw new Error(`${key} takes no option ${unknown.join(', ')}`);
  if (options.against !== undefined && (typeof options.against !== 'string' || options.against.trim() === '')) {
    throw new Error(`${key}'s against names who or what it applies against, got ${JSON.stringify(options.against)}`);
  }
  if (options.takingCover !== undefined && typeof options.takingCover !== 'boolean') throw new Error(`${key}'s takingCover is true or false, got ${JSON.stringify(options.takingCover)}`);
  if (key === 'blinded' && options.otherPreciseSense) {
    const { name: label, note } = BINARY.blinded;
    if (value !== undefined) throw new Error(`${label} takes no value, got ${value}`);
    return { id: idOf(key), name: label, type: 'condition', effects: [],
      nodes: { 'conditions.blinded': { base: 1, data: { note: `Has another precise sense, so no -4 to Perception. ${note.replace(/^The -4[^.]*\. /, '')}` } } } };
  }
  if (BINARY[key]) {
    const { name: label, effects, note } = BINARY[key];
    if (value !== undefined) throw new Error(`${label} takes no value, got ${value}`);
    const obj = { id: idOf(key), name: label, type: 'condition', nodes: { [`conditions.${key}`]: { base: 1, data: { note } } }, effects: expand(effects, nodes) };
    if (options.against !== undefined) {
      const against = options.against.trim();
      obj.name = `${label} to ${against}`;
      obj.effects = obj.effects.map((e) => ({ ...e, against }));
      delete obj.nodes;
    }
    if (options.takingCover) {
      obj.name = `${label}, taking cover`;
      obj.effects.push({ target: 'ac', value: 4, bonus_type: 'circumstance', against: 'ranged attacks' });
    }
    if (nodes === 'character' && key === 'encumbered') Object.assign(obj, { effects: [...obj.effects, ...characterLines(key, 1)], stacking: STACKING });
    return obj;
  }
  const def = VALUED[key];
  if (!def) throw new Error(`unknown condition: ${key}`);
  if (!Number.isInteger(value) || value < 0) throw new Error(`${def.name} needs a whole number value of 0 or more, got ${value}`);
  const obj = { id: idOf(key), name: `${def.name} ${value}`, type: 'condition', effects: [] };
  if (value === 0) return obj;
  obj.effects = expand(def.targets.map((t) => ({ ...t, value: -value, bonus_type: 'status' })), nodes);
  if (nodes === 'character') {
    const own = characterLines(key, value);
    if (own.length) Object.assign(obj, { effects: [...obj.effects, ...own], stacking: STACKING });
  } else if (key === 'drained') {
    obj.nodes = { 'conditions.drained': { base: value } };
    obj.effects.push({ target: 'hp_max', compute: DRAINED_HP });
  }
  if (key === 'dying') {
    obj.nodes = { 'conditions.dying': { base: value, data: { note: `Unconscious. Dies at dying 4, less its doomed value. ${UNCONSCIOUS_NOTE}` } } };
    obj.effects = expand(UNCONSCIOUS, nodes);
  }
  return obj;
}

// An Oracle's curse at a cursebound value (fc82.98.7, 521-Architect; Player Core 2 pp. 132-137), as the conditions play() loads on a character: only
// play() has the mystery, whose record holds the lines (`cursebound`, records/subclass/oracle.js). A line's number is times × the value, or the
// last tier reached, at: [[from, flat, per level]], since a later tier replaces an earlier one. as: another condition at that value, under a source of its
// own, so it and the same one the host passed count once, the higher. suppress: that resistance counts for nothing.
export const CURSEBOUND = 'cursebound';
export function curse(lines, value, graph) {
  if (!Number.isInteger(value) || value < 0) throw new Error(`Cursebound needs a whole number value of 0 or more, got ${value}`);
  const level = graph.resolve('level');
  const amount = ({ times, at = [] }) => { const [, flat, per = 0] = at.findLast(([from]) => from <= value) ?? [0, 0]; return times !== undefined ? times * value : flat + per * level; };
  const own = { id: idOf(CURSEBOUND), name: `Cursebound ${value}`, type: 'condition', effects: [] };
  const others = [];
  for (const { as, suppress, times, at, ...line } of value ? lines : []) {
    const n = amount({ times, at });
    if (as) { if (n) others.push({ ...condition(as, n, {}, { nodes: 'character' }), id: `${idOf(CURSEBOUND)}:${as}` }); }
    else if (suppress) { const had = graph.resolve(line.target); if (had) own.effects.push({ target: line.target, value: -had }); }
    else if (n) own.effects.push({ ...line, value: n });
  }
  return [own, ...others];
}

// A condition's key (an alias's too) and whether it has a value; an unknown name throws.
export function conditionInfo(name) {
  const key = keyOf(name);
  if (key === CURSEBOUND) return { key, valued: true }; // never in VALUED_CONDITIONS: only an Oracle has it
  if (!VALUED[key] && !BINARY[key]) throw new Error(`unknown condition: ${key}`);
  return { key, valued: !!VALUED[key] };
}
export const VALUED_CONDITIONS = Object.keys(VALUED);

// Takes the condition's effects, and its conditions.<key> node if it has one, out of the DAG. Takes an alias too.
export function removeCondition(dag, name) {
  const key = keyOf(name);
  if (!VALUED[key] && !BINARY[key]) throw new Error(`unknown condition: ${key}`);
  dag.removeModifiersBySource(idOf(key));
  if (dag.hasNode(`conditions.${key}`)) dag.removeNode(`conditions.${key}`);
}
