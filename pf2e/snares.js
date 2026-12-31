// The character document's character.snares (fc82.65; Player Core 2 p. 297, Core Rulebook p. 589): the formulas, the day's
// snares, and the DC to find or disable them. Where a snare is set and which are used up is the host's, not the engine's.
const RANKS = ['untrained', 'trained', 'expert', 'master', 'legendary'];

// learnedRef: a list entry's own ref, from the pick that added it; adderOf: that pick's application. crossed: application paths crossed out whole.
export function snaresSection({ result, value, crossed, learnedRef, adderOf, skipped, place, cmp }) {
  const held = (result.held?.formulas ?? []).filter((e) => Array.isArray(e.traits) && e.traits.includes('snare'));
  const readable = (e) => typeof e.name === 'string' && e.name.trim() !== '' && Number.isInteger(e.level) && e.level >= 0;
  for (const e of held) if (!readable(e)) skipped.push({ list: 'formulas', id: e.id, why: 'no name or level' });
  const known = held.filter(readable).sort((a, b) => a.level - b.level || cmp(a.name, b.name));
  if (!known.length && !(value('snares.crafting') > 0)) return undefined;
  const at = '/character/snares';
  // Its save and damage, from the published record (PFSRD2-Parser-lit9); no snare with grades prints either.
  const vicious = value('snares.vicious');
  const row = (e, path) => {
    const a = adderOf(e, 'formulas');
    const { saving_throw: save, damage } = a?.record.json?.stat_block ?? {};
    const dc = Number.isInteger(save?.dc) ? value(`snares.${a.path}.dc`) : 0; // 0 when its line is crossed out
    if (dc > 0) place(`${path}/save/dc`, { node: `snares.${a.path}.dc` });
    const dice = (Array.isArray(damage) ? damage : []).filter((d) => typeof d?.formula === 'string')
      .map((d) => Object.fromEntries(['formula', 'damage_type', 'persistent', 'notes'].filter((k) => d[k] !== undefined).map((k) => [k, d[k]])));
    if (dice.length && vicious > 0) place(`${path}/damage/${dice.length}`, { node: 'snares.vicious' });
    return { name: e.name, level: e.level, ...learnedRef(e, 'formulas'),
      ...(dc > 0 ? { save: { dc, type: save.save_type, ...(save.basic === true ? { basic: true } : {}) } } : {}),
      ...(dice.length ? { damage: [...dice, ...(vicious > 0 ? [{ formula: `${vicious}d6`, damage_type: 'precision' }] : [])] } : {}) };
  };
  const feat = (p) => p.slot.slice(0, p.slot.lastIndexOf('/')); // the application whose choice it answers
  const picks = result.picks.filter((p) => p.choice.prepares?.snares && !crossed.has(feat(p)));
  for (const p of picks) if (!known.some((e) => e.id === p.value)) skipped.push({ list: 'formulas', id: p.value, why: 'not a snare you have the formula for' });
  const prepared = known.map((e) => [e, picks.filter((p) => p.value === e.id)]).filter(([, ps]) => ps.length);
  prepared.forEach(([, ps], i) => place(`${at}/prepared/${i}`, { app: [...new Set(ps.map(feat))] }));
  // "using the creator's Crafting DC as the snare's Stealth DC"; Survival's for a Ranger with Snarecrafter Dedication.
  const skill = ['crafting', ...(value('snares.survival') > 0 ? ['survival'] : [])].reduce((a, b) => (value(`skills.${b}`) > value(`skills.${a}`) ? b : a));
  const rank = value(`rank.skills.${skill}`);
  place(`${at}/dc`, { node: `skills.${skill}` });
  if (value('snares.dc_min') > 0) place(`${at}/save_dc_min`, { node: 'snares.dc_min' });
  return {
    dc: 10 + value(`skills.${skill}`), skill,
    // From expert: only creatures actively searching find them, and in the Core Rulebook only ones of this rank in
    // Perception; it asks the same rank in Thievery to disable them.
    ...(rank >= 2 ? { only_searching: true, legacy_rank: RANKS[rank - 1] } : {}),
    ...(value('snares.dc_min') > 0 ? { save_dc_min: value('snares.dc_min') } : {}),
    formulas: known.map((e, i) => row(e, `${at}/formulas/${i}`)),
    ...(prepared.length ? { prepared: prepared.map(([e, ps], i) => ({ ...row(e, `${at}/prepared/${i}`), count: ps.length })) } : {}),
  };
}
