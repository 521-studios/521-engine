// The character document's character.familiar, and character.pet (kind 'pet': the Pet feat's), (bd_521Studios-jylja; Player Core pp. 212 and 259), its parts in the creature
// shapes. It isn't a stat block: it "doesn't have or use its own attribute modifiers". write() (character.js) hands over what it uses.
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function familiarSection({ result, graph, value, live, picked, spellcasting, section, title, place }, kind = 'familiar') {
  // Two sources are one familiar.
  const bases = live.filter((a) => a.record.id === `pf2e:${kind}`).sort((a, b) => a.level - b.level || cmp(a.path, b.path));
  const base = bases[0];
  if (!base) return undefined;
  const at = `/character/${kind}`;
  const held = (list) => (result.held?.[`${kind}.${list}`] ?? []).filter((e) => typeof e.id === 'string').map((e) => ({ ...e, name: typeof e.name === 'string' && e.name.trim() ? e.name : title(e.id) }));
  const level = value('level');
  // "Your spellcasting attribute modifier + your level instead of 3 + your level if it's higher": the class's that gives it.
  const byPath = new Map(result.applications.map((a) => [a.path, a]));
  let giver = base;
  while (giver && giver.record.type !== 'class') giver = byPath.get(giver.parent ?? giver.slot?.slice(0, giver.slot.lastIndexOf('/')));
  // A pet "uses 3 + your level", whatever you cast with.
  const { attribute } = kind === 'pet' ? {} : spellcasting.find((c) => c.class === giver?.record.name) ?? spellcasting[0] ?? {};
  const casting = attribute ? value(`attributes.${attribute}`) : 0;
  // Alchemical Familiar: your Intelligence modifier for these three, the Skilled ability's skills aside.
  const keen = level + Math.max(3, casting, value(`${kind}.intelligence`) > 0 ? value('attributes.int') : 0);
  // "Equal to yours before applying circumstance or status bonuses or penalties": by type, a switched-on one's too.
  const yours = (n) => graph.explain(n).modifiers.filter((m) => m.kept !== false && ['circumstance', 'status'].includes(m.bonus_type)).reduce((v, m) => v - m.value, value(n));

  const speeds = Object.fromEntries(['land', 'swim', 'climb', 'fly', 'burrow'].map((s) => [s, value(`${kind}.speed.${s}`)]));
  if (value(`${kind}.amphibious`) > 0) speeds.land = speeds.swim = Math.max(speeds.land, speeds.swim);
  const movement = Object.entries(speeds).filter(([, v]) => v > 0).map(([s, v]) => section('speed', { movement_type: s === 'land' ? 'walk' : s, name: `${s === 'land' ? '' : `${s} `}${v} feet`, value: v }));
  const senses = held('senses').filter((e, _, all) => e.id !== 'low_light_vision' || !all.some((x) => x.id === 'darkvision')).map((e) => section('ability', { name: e.name, ability_type: 'special_sense',
    ...(typeof e.acuity === 'string' ? { modifiers: [section('modifier', { name: e.acuity })] } : {}), ...(Number.isFinite(e.range) ? { range: section('range', { range: e.range, text: `${e.range} feet`, unit: 'feet' }) } : {}) }));
  const half = Math.floor(level / 2);
  const resists = Math.max(1, half, value(`${kind}.greater_resistance`) > 0 ? 3 + half : 0, value(`${kind}.major_resistance`) > 0 ? level : 0);
  // half: a resistance of its own, not by the Resistance ability (a nosoi's).
  const resistances = held('resistances').map((e) => section('resistance', { name: e.name, value: e.half ? half : resists })).filter((r, i, all) => r.value > 0 && !all.some((x, j) => x.name === r.name && (x.value > r.value || (x.value === r.value && j < i))));
  const weaknesses = held('weaknesses').map((e) => section('weakness', { name: e.name, value: level }));
  const immunities = held('immunities').map((e) => section('immunity', { name: e.name })).sort((a, b) => cmp(a.name, b.name));
  // A pipefox speaks all of yours, and one more.
  const spoken = [...(value(`${kind}.all_languages`) > 0 ? (result.held?.languages ?? []).map((e) => e.name ?? title(e.id)) : []), ...held('languages').map((e) => e.name)];
  const languages = [...new Set(spoken)].map((name) => section('language', { name }));
  const skills = [['Acrobatics', keen], ['Stealth', keen], ...held('skills').map((e) => [e.name, level + casting])].sort(([a], [b]) => cmp(a, b)).map(([name, v]) => section('skill', { name, value: v }));

  // A lasting pick (Leshy Familiar's plant or fungus) is one it always has.
  const abilities = [
    ...held('fixed').filter((e) => typeof e.text === 'string').map((e) => ({ row: { name: e.name, kind: 'fixed', text: e.text }, app: (e.sources ?? []).map((s) => s.slice(s.lastIndexOf('@') + 1)) })),
    ...(kind === 'pet' ? [] : live).filter((a) => a.record.type === 'familiar_ability').map((a) => ({ row: { name: a.record.name, kind: a.how === 'granted' || (a.how === 'picked' && a.via?.daily !== true) ? 'fixed' : a.record.kind, ...(a.record.text ? { text: a.record.text } : {}),
      ...(Number.isInteger(a.record.aonid) ? { aonid: a.record.aonid } : {}), ...(a.record.source ? { source: a.record.source } : {}), ...picked(a) }, app: [a.path] }))
      .sort((a, b) => cmp(a.row.name, b.row.name) || cmp(a.app[0], b.app[0])),
  ];
  abilities.forEach((x, i) => place(`${at}/abilities/${i}`, { app: x.app }));
  place(at, { app: [base.path] });
  if (kind === 'familiar') place(`${at}/abilities_per_day`, { node: 'familiar.abilities_per_day' });
  const specific = kind === 'familiar' ? live.find((a) => a.record.type === 'specific_familiar') : undefined;
  if (specific) place(`${at}/specific`, { app: [specific.path] });
  const said = (id) => { const p = bases.map((b) => result.picks.find((x) => x.slot === `${b.path}/${id}`)).find(Boolean); return p ? { [id]: typeof p.name === 'string' && p.name.trim() ? p.name : title(p.value) } : {}; };
  return {
    ...said('name'), ...said('animal'), ...(specific ? { specific: { name: specific.record.name, aonid: specific.record.aonid, text: specific.record.text, source: specific.record.source } } : {}), level, size: 'Tiny', traits: held('traits').map((e) => ({ name: e.name, type: 'trait' })).sort((a, b) => cmp(a.name, b.name)),
    senses: section('senses', { perception: section('perception', { value: keen }), special_senses: senses }),
    skills, other_skills: level,
    ...(languages.length ? { languages: section('languages', { languages }) } : {}),
    defense: section('defense', {
      ac: section('armor_class', { value: value(`${kind}.low_ac`) > 0 ? 10 + level : yours('ac') }),
      saves: section('saves', Object.fromEntries([['fort', 'Fort', 'fortitude'], ['ref', 'Ref', 'reflex'], ['will', 'Will', 'will']].map(([k, name, n]) => [k, section('save', { name, value: yours(`saves.${n}`) })]))),
      hitpoints: [section('hitpoints', { hp: level * value(`${kind}.hp_per_level`) + value(`${kind}.extra_hp`), ...(immunities.length ? { immunities } : {}), ...(resistances.length ? { resistances } : {}), ...(weaknesses.length ? { weaknesses } : {}) })],
    }),
    speed: section('speeds', { movement }),
    ...(kind === 'familiar' ? { abilities_per_day: Math.max(0, value('familiar.abilities_per_day')) } : {}),
    abilities: abilities.map((x) => x.row),
  };
}
