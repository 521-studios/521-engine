// Alchemy's shared parts (fc82.98.5; Player Core 2 pp. 58-59): the choices that fill a formula book and the day's items.
const RARITY = ['uncommon', 'rare', 'unique'];
const ALCHEMICAL = { type: 'equipment', traits: ['alchemical'] };

// Common 1st-level items; more: a research field's own traits.
export const FORMULAS = (id, count, text, more = []) => ({ id, level: 1, count, optional: true, adds: 'formulas', entry_only: true, text,
  from: { ...ALCHEMICAL, traits: ['alchemical', ...more], not_traits: RARITY, level: { min: 1, max: 1 } } });
// "Each time you gain a level ... two common alchemical items ... any level of item you can create."
export const LATER_FORMULAS = { id: 'later-formulas', level: 2, count: { node: 'feat.{app}.formulas' }, optional: true, adds: 'formulas', entry_only: true, text: 'Two common alchemical items for each level after 1st, of any level you can create.',
  from: { ...ALCHEMICAL, not_traits: RARITY, level: { max: { node: 'level' } } } };
export const LEARNED_FORMULAS = { id: 'learned', level: 1, count: null, optional: true, adds: 'formulas', entry_only: true, text: 'Alchemical formulas you bought, found or invented.', from: { type: 'equipment', traits: ['alchemical'], access: ['uncommon', 'rare', 'unique'] } };
// The day's items, each the item itself at a grade: "in your formula book, have an item level equal to or lower than your level, and have the consumable trait".
export const PREPARED = { id: 'prepared', level: 1, daily: true, optional: true, default_variant: 'highest', count: { node: 'alchemy.items' }, prepares: { alchemy: true }, text: 'The alchemical items you create today with advanced alchemy, from your formula book.',
  from: { type: 'equipment', traits: ['alchemical', 'consumable'], level: { max: { node: 'level' } }, on_list: { list: 'formulas', off: 'not in your formula book', only: true } } };

// What an Alchemist and the Alchemical Sciences methodology both have: the feat, and the vial.
export const ALCHEMICAL_CRAFTING = { id: 'alchemical-crafting', level: 1, feat_kind: 'bonus', ref: { name: 'Alchemical Crafting', entry_id: '29922731-ff7e-4c83-9d7d-b728b0930133', game_id: '0f312a1121612b3eedb3421d5edb942f', version: '1.0', book: 'Player Core', page: 252 } };
// The vial as a bomb. The Toxicologist's deals poison instead, so its field grants its own and turns this one off.
export const VIAL = { id: 'versatile-vial', level: 1, shown_while: 'alchemy.acid_vial', ref: { id: 'pf2e:alchemy:versatile-vial' } };

// An item's own save, where its record has one: a poison's or drug's affliction, its grade's own if grades print it. Any other item's DC is in its text.
function ownSave({ json, name } = {}) {
  const sb = json?.stat_block;
  const grade = (Array.isArray(sb?.variants) ? sb.variants : []).find((v) => v?.name === name);
  const { dc, save_type: type, modifiers } = (grade?.affliction ?? sb?.affliction)?.saving_throw ?? {};
  return Number.isInteger(dc) && dc > 0 && ['Fort', 'Ref', 'Will'].includes(type) ? { save: { dc, type, ...(Array.isArray(modifiers) && modifiers.some((m) => m?.name === 'secret') ? { secret: true } : {}) } } : {};
}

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
    ...(prepared.length ? { prepared: prepared.map((apps) => ({ name: name(apps[0]), level: apps[0].record.level, count: apps.length, ref: refOf(apps[0]), ...(Number.isInteger(apps[0].record.json?.aonid) ? { aonid: apps[0].record.json.aonid } : {}), ...ownSave({ json: apps[0].record.json, name: name(apps[0]) }) })) } : {}),
    ...(vials > 0 ? { vials: { max: number('vials/max', 'alchemy.vials'), regained: number('vials/regained', 'alchemy.vials_regained') } } : {}),
    ...(value('alchemy.save_dc') > 0 ? { save_dc: number('save_dc', 'alchemy.save_dc') } : {}),
    ...(value('alchemy.mutagen_hp') > 0 ? { mutagen_temp_hp: number('mutagen_temp_hp', 'alchemy.mutagen_hp') } : {}),
  };
}
