// pfsrd2-data creature (schema 1.4) -> engine game object.
// Each stat becomes a node whose base is the stored remainder and whose live attribute modifier
// is an effect that reads attributes.<attr>, so a change to an attribute reaches every stat built on it.
// Loaded into a DAG, applyTo() of the original document gives the document back unchanged.
import { SKILL_ATTRIBUTES, SAVE_ATTRIBUTES } from './rules.js';
import { HP_CON_SHARE } from './modules.js';

const ATTRIBUTES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const isInt = Number.isInteger;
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
  split('ac', d.ac?.value, 'dex', '/stat_block/defense/ac/value');
  for (const [key, [name, attr]] of Object.entries(SAVE_ATTRIBUTES)) {
    split(`saving_throws.${name}`, d.saves?.[key]?.value, attr, `/stat_block/defense/saves/${key}/value`);
  }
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
  (attrs.skills ?? []).forEach((skill, i) => {
    const key = slug(skill.name);
    split(unique('skills', skill.name), skill.value, SKILL_ATTRIBUTES[key] ?? (key.endsWith('_lore') ? 'int' : undefined),
      `/stat_block/statistics/skills/${i}/value`);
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
