// pfsrd2-data creature (schema 1.4) -> engine game object.
// Each stat becomes a node whose base is the stored remainder and whose live attribute modifier
// is an effect that reads attributes.<attr>, so a change to an attribute reaches every stat built on it.
// Loaded into a DAG, applyTo() of the original document gives the document back unchanged.
import { SKILL_ATTRIBUTES, SAVE_ATTRIBUTES } from './rules.js';
import { HP_CON_SHARE } from './modules.js';

const ATTRIBUTES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const isInt = Number.isInteger;
// A printed situational line relative to the value it follows: '+1 status to all saves vs. magic', '–2 circumstance
// penalty on Will saves against mental effects', '+4 status vs. mental'. Absolute ones ('22 against prey') and lines
// naming more than one defense ('+1 status to AC and all saves vs. ...') stay printed text only (sfc6.3). A signed
// number with no bonus type and no scope is absolute when it is more than the value it follows ('Will +17, +21 vs.
// fear'; 'Survival +40, +44 vs. plants'): every such line printed is, but for Unicorn's 'Will +11, +2 vs. mental'.
const SITUATIONAL = /^([+\-–]\d+) (?:(circumstance|item|status) )?(?:bonus |penalty )?(?:(?:to|on) (all saves|all saving throws|saves|saving throws|fortitude saves|reflex saves|will saves|ac|perception) )?(?:vs\.?|versus|against) (\S.*)$/i;
// What follows the label: a parenthesis ('magic (+2 vs. divine magic)') or, after a comma, another ability or rule
// ('magic, iron mind'), unless the comma joins a list ('Shove, Trip, or being knocked prone'). It stays printed text.
const labelOf = (s) => {
  const [head] = s.split('(');
  const comma = head.indexOf(', ');
  return (comma < 0 || /\b(or|and)\b/.test(head.slice(comma)) ? head : head.slice(0, comma)).trim();
};
const SCOPES = { fortitude: 'saving_throws.fortitude', reflex: 'saving_throws.reflex', will: 'saving_throws.will', ac: 'ac', perception: 'perception' };
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'unnamed';

export function convertCreature(doc) {
  const sb = doc.stat_block ?? {};
  const nodes = {};
  const damage = {};
  const effects = [];
  const attrs = sb.statistics ?? {};

  const node = (name, base, pointer, data) => { nodes[name] = data ? { base, pointer, data } : { base, pointer }; };
  const unique = (prefix, s) => {
    let name = `${prefix}.${slug(s)}`;
    for (let i = 2; Object.keys(nodes).some((n) => n === name || n.startsWith(`${name}.`)); i++) name = `${prefix}.${slug(s)}_${i}`;
    return name;
  };
  // A published value split into its attribute modifier (live) and a remainder (stored).
  // data.attribute names the attribute even without a score, so a selector such as enfeebled's still finds it.
  const split = (name, value, attr, pointer) => {
    if (!isInt(value)) return;
    const data = attr ? { attribute: attr } : undefined;
    if (!isInt(attrs[attr])) return node(name, value, pointer, data);
    node(name, value - attrs[attr], pointer, data);
    effects.push({ target: name, from: `attributes.${attr}`, bonus_type: 'ability' });
  };

  const level = sb.creature_type?.level;
  if (isInt(level)) node('rules_level', level, '/stat_block/creature_type/level');
  for (const a of ATTRIBUTES) if (isInt(attrs[a])) node(`attributes.${a}`, attrs[a], `/stat_block/statistics/${a}`);

  const d = sb.defense ?? {};
  // Each relative situational line under a printed value becomes an effect with against: it never changes the value,
  // and explain() lists the value in that situation. Only on a node that exists.
  const situational = (target, modifiers, printed) => {
    for (const m of Array.isArray(modifiers) ? modifiers : []) {
      const [, n, type, scope, against] = (typeof m?.name === 'string' && m.name.match(SITUATIONAL)) || [];
      if (!n) continue;
      const value = Number(n.replace('–', '-'));
      if (!type && !scope && isInt(printed) && value > printed) continue;
      const general = !scope || /^(all )?sav/i.test(scope);
      const t = general ? (scope && !target.startsWith('saving_throws') ? 'saving_throws.*' : target) : SCOPES[scope.toLowerCase().split(' ')[0]];
      const names = t.endsWith('.*') ? Object.keys(nodes).filter((k) => k.startsWith(t.slice(0, -1))) : [t].filter((k) => nodes[k]);
      if (!names.length) continue;
      effects.push({ target: t, value, ...(type ? { bonus_type: type.toLowerCase() } : {}), against: labelOf(against) });
    }
  };

  split('ac', d.ac?.value, 'dex', '/stat_block/defense/ac/value');
  for (const [key, [name, attr]] of Object.entries(SAVE_ATTRIBUTES)) {
    split(`saving_throws.${name}`, d.saves?.[key]?.value, attr, `/stat_block/defense/saves/${key}/value`);
  }
  situational('ac', d.ac?.modifiers, d.ac?.value);
  situational('saving_throws.*', d.saves?.modifiers);
  for (const [key, [name]] of Object.entries(SAVE_ATTRIBUTES)) situational(`saving_throws.${name}`, d.saves?.[key]?.modifiers, d.saves?.[key]?.value);
  (d.hitpoints ?? []).forEach((pool, i) => {
    const name = i === 0 ? 'hp_max' : `hp_max.${i}`;
    if (!isInt(pool.hp)) return;
    const pointer = `/stat_block/defense/hitpoints/${i}/hp`;
    // Only the main pool holds Con x level; extra pools (a hydra's heads) are stored whole.
    if (i > 0 || !isInt(level) || !isInt(attrs.con)) return node(name, pool.hp, pointer);
    node(name, pool.hp - attrs.con * level, pointer);
    effects.push({ target: name, compute: HP_CON_SHARE });
  });

  split('perception', sb.senses?.perception?.value, 'wis', '/stat_block/senses/perception/value');
  situational('perception', sb.senses?.perception?.modifiers, sb.senses?.perception?.value);
  (attrs.skills ?? []).forEach((skill, i) => {
    const key = slug(skill.name);
    const name = unique('skills', skill.name);
    split(name, skill.value, SKILL_ATTRIBUTES[key] ?? (key.endsWith('_lore') ? 'int' : undefined), `/stat_block/statistics/skills/${i}/value`);
    situational(name, skill?.modifiers, skill.value);
  });

  // Player Core: no penalty takes a Speed below 5 feet. A character's speed nodes will need the same data.min.
  (sb.offense?.speed?.movement ?? []).forEach((m, i) => {
    if (isInt(m.value)) node(unique('speed', m.movement_type ?? 'other'), m.value, `/stat_block/offense/speed/movement/${i}/value`, { min: 5 });
  });

  (sb.offense?.offensive_actions ?? []).forEach((action, i) => {
    const at = action.attack;
    const [first, ...rest] = at?.bonus?.bonuses ?? [];
    if (!isInt(first)) return;
    const name = unique('attacks', at.weapon ?? at.name ?? 'attack');
    const finesse = (at.traits ?? []).some((t) => slug(t?.name) === 'finesse');
    const attr = at.attack_type === 'ranged' || (finesse && (attrs.dex ?? -Infinity) > (attrs.str ?? -Infinity)) ? 'dex' : 'str';
    const pointer = `/stat_block/offense/offensive_actions/${i}/attack/bonus/bonuses`;
    split(`${name}.bonus`, first, attr, `${pointer}/0`);
    // Later attacks follow the first: base is the printed multiple attack penalty.
    rest.slice(0, 2).forEach((b, j) => {
      if (!isInt(b)) return;
      const n = `${name}.${['bonus_2nd', 'bonus_3rd'][j]}`;
      node(n, b - first, `${pointer}/${j + 1}`);
      effects.push({ target: n, from: `${name}.bonus` });
    });
    if (Array.isArray(at.damage)) {
      const thrown = (at.traits ?? []).some((t) => slug(t?.name).startsWith('thrown'));
      strikeDamage(`${name}.damage`, at.damage, at.attack_type === 'melee' || thrown,
        `/stat_block/offense/offensive_actions/${i}/attack/damage`);
    }
  });

  // NdN, NdN+N, NdN-N or N; any other formula, or one with no damage type, stays a passthrough.
  function strikeDamage(name, list, readsStr, pointer) {
    const main = list.findIndex((c) => typeof c.formula === 'string');
    const components = list.map((c, j) => {
      if (typeof c.formula !== 'string' || typeof c.damage_type !== 'string') return { passthrough: true };
      const dice = c.formula.match(/^(\d+)d(\d+)([+-]\d+)?$/);
      if (!dice && !/^\d+$/.test(c.formula)) return { passthrough: true };
      const out = dice ? { count: +dice[1], die: +dice[2], flat: +(dice[3] ?? 0) } : { count: 0, die: 0, flat: +c.formula };
      out.type = c.damage_type;
      // Str goes to the Strike's main damage, its first formula; added damage gets none.
      if (j === main && readsStr) {
        out.attribute = 'str';
        if (isInt(attrs.str)) {
          out.flat -= attrs.str;
          effects.push({ target: `${name}.${j}.flat`, from: 'attributes.str', bonus_type: 'ability' });
        }
      }
      for (const k of ['persistent', 'splash']) if (c[k] === true) out[k] = true;
      return out;
    });
    damage[name] = { pointer, components };
  }

  return {
    id: `pf2e:creature:${doc['game-id']}`,
    name: doc.name,
    type: 'creature',
    source: { game_id: doc['game-id'], ...(doc['entry-id'] ? { entry_id: doc['entry-id'] } : {}), aonid: doc.aonid },
    nodes,
    damage,
    effects,
  };
}
