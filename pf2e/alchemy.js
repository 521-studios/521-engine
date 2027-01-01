// Alchemy's shared parts (fc82.98.5; Player Core 2 pp. 58-59): the choices that fill a formula book and the day's items.
const RARITY = ['uncommon', 'rare', 'unique'];
const ALCHEMICAL = { type: 'equipment', traits: ['alchemical'] };

// Common 1st-level items; more: a research field's own traits.
export const FORMULAS = (id, count, text, more = []) => ({ id, level: 1, count, optional: true, adds: 'formulas', entry_only: true, text,
  from: { ...ALCHEMICAL, traits: ['alchemical', ...more], not_traits: RARITY, level: { min: 1, max: 1 } } });
// "Each time you gain a level ... two common alchemical items ... any level of item you can create."
export const LATER_FORMULAS = { id: 'later-formulas', level: 2, count: { node: 'feat.{app}.formulas' }, optional: true, adds: 'formulas', entry_only: true, text: 'Two common alchemical items for each level after 1st, of any level you can create.',
  from: { ...ALCHEMICAL, not_traits: RARITY, level: { max: { node: 'level' } } } };
// The day's items, each the item itself at a grade: "in your formula book, have an item level equal to or lower than your level, and have the consumable trait".
export const PREPARED = { id: 'prepared', level: 1, daily: true, optional: true, default_variant: 'highest', count: { node: 'alchemy.items' }, prepares: { alchemy: true }, text: 'The alchemical items you create today with advanced alchemy, from your formula book.',
  from: { type: 'equipment', traits: ['alchemical', 'consumable'], level: { max: { node: 'level' } }, on_list: { list: 'formulas', off: 'not in your formula book', only: true } } };

// The character document's character.alchemy. How many vials are left, and which items are used, is the host's to keep.
export function alchemySection({ result, value, applications, crossed, learnedRef, refOf, skipped, place, cmp }) {
  const held = (result.held?.formulas ?? []).filter((e) => Array.isArray(e.traits) && e.traits.includes('alchemical'));
  const readable = (e) => typeof e.name === 'string' && e.name.trim() !== '' && Number.isInteger(e.level) && e.level >= 0;
  for (const e of held) if (!readable(e)) skipped.push({ list: 'formulas', id: e.id, why: 'no name or level' });
  const known = held.filter(readable).sort((a, b) => a.level - b.level || cmp(a.name, b.name));
  const vials = value('alchemy.vials');
  if (!known.length && !(vials > 0) && !(value('alchemy.items') > 0)) return undefined; // a Herbalist has items, and neither a book nor vials
  const at = '/character/alchemy';
  const groups = new Map(); // an item at a grade -> the picks of it
  for (const a of applications.filter((x) => x.via?.prepares?.alchemy && !x.ended && !crossed.has(x.path))) {
    const key = JSON.stringify([a.record.id, a.record.json?.name]);
    groups.set(key, [...(groups.get(key) ?? []), a]);
  }
  const name = (a) => a.ref?.variant ?? a.record.json?.name ?? a.record.name;
  const prepared = [...groups.values()].sort(([a], [b]) => (a.record.level ?? 0) - (b.record.level ?? 0) || cmp(name(a), name(b)));
  prepared.forEach((apps, i) => place(`${at}/prepared/${i}`, { app: apps.map((a) => a.path) }));
  const number = (key, node) => { place(`${at}/${key}`, { node }); return value(node); };
  return {
    formulas: known.map((e) => ({ name: e.name, level: e.level, ...learnedRef(e, 'formulas') })),
    ...(value('alchemy.items') > 0 ? { items_per_day: number('items_per_day', 'alchemy.items') } : {}),
    ...(prepared.length ? { prepared: prepared.map((apps) => ({ name: name(apps[0]), level: apps[0].record.level, count: apps.length, ref: refOf(apps[0]), ...(Number.isInteger(apps[0].record.json?.aonid) ? { aonid: apps[0].record.json.aonid } : {}) })) } : {}),
    ...(vials > 0 ? { vials: { max: number('vials/max', 'alchemy.vials'), regained: number('vials/regained', 'alchemy.vials_regained') } } : {}),
    ...(value('alchemy.save_dc') > 0 ? { save_dc: number('save_dc', 'alchemy.save_dc') } : {}),
    ...(value('alchemy.mutagen_hp') > 0 ? { mutagen_temp_hp: number('mutagen_temp_hp', 'alchemy.mutagen_hp') } : {}),
  };
}
