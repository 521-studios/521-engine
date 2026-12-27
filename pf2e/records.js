// Published records and their overlays (doc 14 §6). A host's loadRecord returns mergeOverlay(published, overlay):
// the overlay's rules, the published record as json, and the effects the published record's structured fields give
// (fc82.2), so an overlay never repeats a printed field.
import { OVERLAYS } from './records/index.js';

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

// Rarity is about access to an ancestry or heritage, not a trait of the character.
export const RARITY = new Set(['common', 'uncommon', 'rare', 'unique']);

const add = (target, name) => ({ target, op: 'add', entry: { id: entryId(name), name } });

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

// The overlay's own effects come first, so a mark's effect index into them stays right. An overlay that adds an entry
// the published record already gives that list is a mistake.
// The record's own fields come from print: its id (the entry id, the primary key, which survives a corrected book or page; else the game id), name, type, level and trait ids (as filters
// read them, rarity kept). A feat keeps its level and traits under feat, an ancestry under ancestry, an item under
// stat_block. The overlay's own fields win; null or no overlay is a record with no rules (§6).
export function mergeOverlay(published, overlay) {
  overlay ??= {};
  const body = published?.[published?.type] ?? published?.stat_block;
  const traits = (Array.isArray(body?.traits) ? body.traits : []).map((t) => t?.name).filter((n) => typeof n === 'string' && n !== '').map(entryId);
  const own = {
    ...((published?.['entry-id'] ?? published?.['game-id']) !== undefined ? { id: published['entry-id'] ?? published['game-id'] } : {}),
    ...(typeof published?.name === 'string' ? { name: published.name } : {}),
    ...(typeof published?.type === 'string' ? { type: published.type } : {}),
    ...(Number.isInteger(body?.level) ? { level: body.level } : {}),
    ...(traits.length ? { traits } : {}),
  };
  overlay = { ...own, ...overlay };
  const given = publishedEffects(published);
  const keys = new Set(given.map((e) => `${e.target}\u0000${e.entry.id}`));
  const again = (overlay.effects ?? []).find((e) => e?.entry && keys.has(`${e.target}\u0000${e.entry.id}`));
  if (again) throw new Error(`${overlay.id}: the overlay adds ${again.entry.id} to ${again.target}, which the published record gives`);
  return { ...overlay, json: published, effects: [...(overlay.effects ?? []), ...given] };
}
