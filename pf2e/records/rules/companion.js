// An animal companion (Player Core p. 206, Core Rulebook p. 214), fc82.56. What gives one grants pf2e:companion; its choices are
// the owner's steps. The creature is a second build (pf2e/companion.js), on the character's root and pf2e:rules:companion, since it
// "calculates its modifiers and DCs just as you do" with numbers of its own.

const rank = (target, value) => ({ target: `rank.${target}`, op: 'rank', value });

const source = { book: 'Player Core', page: 206 };
export default [
  { id: 'pf2e:rules:companion', name: 'Animal companion rules', type: 'rule', source, stacking: { companion_stage: 'highest' },
    // stage: 1 young, and mature adds 1 (the highest counts, so a later stage's adds more). grows: how many times it "grows by
    // one size" if Medium or smaller.
    nodes: { 'companion.stage': { base: 1 }, 'companion.grows': { base: 0 } },
    // "It's trained in its unarmed attacks, unarmored defense, barding, all saving throws, Perception, Acrobatics, and Athletics."
    effects: ['weapons.unarmed', 'armor.unarmored', 'saves.fortitude', 'saves.reflex', 'saves.will', 'perception', 'skills.acrobatics', 'skills.athletics'].map((n) => rank(n, 1)) },
  { id: 'pf2e:companion', name: 'Animal Companion', type: 'companion', source, choices: [
    { id: 'type', level: 1, from: { type: 'animal_companion',
      // "You are a member of the leaf order" (the arboreal sapling): companionType's entry names the order.
      any: [{ on_list: { list: 'druid.orders', only: true } }, { access: ['uncommon', 'rare', 'unique'] }] }, text: 'The species of animal you choose is called your companion\'s type.' },
    // What you call it, in your words: a pick's name.
    { id: 'name', level: 1, optional: true, effects: [] },
  ] },
  // "Increase its proficiency ranks in Intimidation, Stealth, and Survival to trained, and if it was already trained in one of
  // those skills from its type, increase its proficiency rank in that skill to expert": one step up either way.
  { id: 'pf2e:companion:mature', name: 'Mature Animal Companion', type: 'companion', source: { ...source, page: 211 }, companion: { effects: [
    { target: 'companion.stage', value: 1, bonus_type: 'companion_stage' }, { target: 'companion.grows', value: 1 },
    ...['str', 'dex', 'con', 'wis'].map((a) => ({ target: `attributes.${a}`, value: 1 })),
    { target: 'strikes.*.*.damage.0.count', where: { main: true }, value: 1 },
    ...['perception', 'saves.fortitude', 'saves.reflex', 'saves.will'].map((n) => rank(n, 2)),
    ...['intimidation', 'stealth', 'survival'].map((s) => ({ target: `rank.skills.${s}`, op: 'increase' })),
  ] } },
];
