// How a mature companion goes on (Player Core p. 211, Core Rulebook p. 217, the same numbers), fc82.74: nimble or savage, then the
// specializations. The records print them as text only, so their numbers are here. What isn't a number (Sneak while observed,
// deny advantage, attacks that count as magical) is the record's own text, in the companion's advancements.
const rank = (target, value) => ({ target: `rank.${target}`, op: 'rank', value });

const attributes = (by) => Object.entries(by).map(([a, value]) => ({ target: `attributes.${a}`, value }));
const up = (skill) => ({ target: `rank.skills.${skill}`, op: 'increase' });
// "either a nimble or savage companion": having both marks the two picks. One of them from two feats counts once.
const advanced = (entry_id, id, stage, added, effects) => ({ entry_id, stacking: { [`companion_${id}`]: 'highest' },
  nodes: { 'companions.advanced': { base: 0, data: { max: 1 } } }, effects: [{ target: 'companions.advanced', value: 1, bonus_type: `companion_${id}` }],
  companion: { effects: [{ target: 'companion.stage', value: stage, bonus_type: 'companion_stage' }, { target: 'companion.added_damage', value: added },
    { target: 'strikes.*.*.damage.0.flat', where: { main: true }, from: 'companion.added_damage' }, ...effects] } });
const special = (entry_id, effects, more = {}) => ({ entry_id, ...more, companion: { effects, ...more.companion } });

export default [
  advanced('c5341848-1480-4039-90a9-87d3f6f70555', 'nimble', 2, 2, [...attributes({ dex: 2, str: 1, con: 1, wis: 1 }), rank('skills.acrobatics', 2)]),
  advanced('99ad114e-7ce4-4d67-9842-b6572376c7c2', 'savage', 3, 3, [{ target: 'companion.grows', value: 1 }, ...attributes({ str: 2, dex: 1, con: 1, wis: 1 }), rank('skills.athletics', 2)]),
  // "expert (or master if it was already an expert from its type)": mature made it trained, or expert if its type trains it, so one step up.
  special('72158991-f1c6-4632-ba63-742228128be7', [up('stealth'), ...attributes({ dex: 1 }), rank('armor.unarmored', 2)]),
  // Athletics can't be expert from a type, only from Savage, so Bully makes it expert and no more.
  special('eadfed0e-7200-4f98-ba3e-cf4108e3b7d5', [rank('skills.athletics', 2), up('intimidation'), ...attributes({ str: 1, cha: 3 })]),
  special('b5b8d707-70b6-42ad-8742-2380588facb0', [rank('skills.acrobatics', 3), ...attributes({ dex: 1 }), rank('armor.unarmored', 2)]),
  special('905ba05d-910a-421e-88ba-5921997f6340', [rank('saves.fortitude', 4), ...attributes({ con: 1 })], {
    choices: [{ id: 'speed', level: 1, options: ['speed', 'swim', 'fly'], text: 'It gains a +10-foot status bonus to its Speed, swim Speed, or fly Speed (your choice).' }],
    companion: { picks: { speed: Object.fromEntries(['speed', 'swim', 'fly'].map((s) => [s, [{ target: s === 'speed' ? s : `speed.${s}`, value: 10, bonus_type: 'status' }]])) } } }),
  special('bf5a26a8-a981-46ca-aaec-177fafa468c1', [up('survival'), ...attributes({ wis: 1 })]),
  special('5856ba3f-dd5e-49c9-a903-665039fe7267', [rank('skills.athletics', 3), ...attributes({ str: 1 })]),
];
