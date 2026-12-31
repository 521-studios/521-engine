// An animal companion (Player Core p. 206, Core Rulebook p. 214), fc82.56. What gives one grants pf2e:companion; its choices are
// the owner's steps. The creature is a second build (pf2e/companion.js), on the character's root and pf2e:rules:companion, since it
// "calculates its modifiers and DCs just as you do" with numbers of its own.

const rank = (target, value) => ({ target: `rank.${target}`, op: 'rank', value });

const source = { book: 'Player Core', page: 206 };
export default [
  { id: 'pf2e:rules:companion', name: 'Animal companion rules', type: 'rule', source, stacking: { companion_stage: 'highest' },
    // "The only item bonuses an animal companion can benefit from are to Speed and AC (their maximum item bonus to AC is +3)", every Speed.
    limits: { item: { on: ['ac', 'speed', 'speed.*'], max: { ac: 3 }, reason: 'a companion benefits from item bonuses only to Speed and AC, at most +3 to AC' } },
    // stage: 1 young, and mature adds 1, nimble 2, savage 3, unseen 4, genie-touched 5, indomitable 6, specialized 7 (the highest counts; pf2e/companion.js STAGES). added_damage: nimble's or savage's. grows: how many times it "grows by
    // one size" if Medium or smaller.
    nodes: { 'companion.stage': { base: 1 }, 'companion.grows': { base: 0 }, 'companion.added_damage': { base: 0 }, 'companion.specialized': { base: 0 }, 'companion.advanced': { base: 0 },
      // Barding has a rank of its own: Ambusher and Daredevil raise only unarmored defense. swims: its type has a swim Speed.
      'rank.armor.barding': { base: 0, data: { fold: 'rank' } }, 'companion.swims': { base: 0 }, 'companion.no_swim': { base: 1 } },
    // "It's trained in its unarmed attacks, unarmored defense, barding, all saving throws, Perception, Acrobatics, and Athletics."
    effects: ['weapons.unarmed', 'armor.unarmored', 'armor.barding', 'saves.fortitude', 'saves.reflex', 'saves.will', 'perception', 'skills.acrobatics', 'skills.athletics'].map((n) => rank(n, 1)) },
  { id: 'pf2e:companion', name: 'Animal Companion', type: 'companion', source, wears: true, ends_with_parent: true,
    // What it wears (pf2e/barding.js): one suit, as armor, and "A companion can have up to two items invested."
    nodes: { 'companions.megafauna': { base: 0 }, 'companions.{app}.barding': { base: 0, data: { max: 1 } }, 'companions.{app}.invested': { base: 0, data: { max: 2 } } }, choices: [
    { id: 'type', level: 1, from: { type: 'animal_companion', level: { max: { node: 'level' } },
      // "You are a member of the leaf order" (the arboreal sapling): companionType's entry names the order.
      any: [{ on_list: { list: 'druid.orders', only: true } }, { access: ['uncommon', 'rare', 'unique'] }] }, text: 'The species of animal you choose is called your companion\'s type.' },
    // What you call it, in your words: a pick's name.
    { id: 'name', level: 1, optional: true, effects: [] },
    // World Guide p. 117: "When you pick your animal companion, you can choose to have it be a megafauna animal companion."
    { id: 'megafauna', level: 1, optional: true, text: 'Megafauna look different, and become savage or indomitable, not nimble.', options: [{ id: 'megafauna', name: 'Megafauna', effects: [{ target: 'companions.megafauna', value: 1 }] }] },
  ] },
  // "Increase its proficiency ranks in Intimidation, Stealth, and Survival to trained, and if it was already trained in one of
  // those skills from its type, increase its proficiency rank in that skill to expert": one step up either way.
  { id: 'pf2e:companion:mature', name: 'Mature Animal Companion', type: 'companion', ends_with_parent: true, source: { ...source, page: 211 }, companion: { effects: [
    { target: 'companion.stage', value: 1, bonus_type: 'companion_stage' }, { target: 'companion.grows', value: 1 },
    ...['str', 'dex', 'con', 'wis'].map((a) => ({ target: `attributes.${a}`, value: 1 })),
    { target: 'strikes.*.*.damage.0.count', where: { main: true }, value: 1 },
    ...['perception', 'saves.fortitude', 'saves.reflex', 'saves.will'].map((n) => rank(n, 2)),
    ...['intimidation', 'stealth', 'survival'].map((s) => ({ target: `rank.skills.${s}`, op: 'increase' })),
  ] } },
  // "The first time an animal gains a specialization, it also gains the following": every Specialized Companion feat grants this, and it counts once.
  { id: 'pf2e:companion:specialized', name: 'Specialized Animal Companion', type: 'companion', ends_with_parent: true, source: { ...source, page: 211 }, repeatable: true, companion: { effects: [
    { target: 'companion.stage', value: 7, bonus_type: 'companion_stage' }, { target: 'companion.specialized', value: 1 },
    { target: 'attributes.dex', value: 1 }, { target: 'attributes.int', value: 2 }, rank('weapons.unarmed', 2),
    ...['perception', 'saves.fortitude', 'saves.reflex', 'saves.will'].map((n) => rank(n, 3)),
    { target: 'strikes.*.*.damage.0.count', where: { main: true }, value: 1 },
    // "from 2 to 4 or from 3 to 6": the same again.
    { target: 'strikes.*.*.damage.0.flat', where: { main: true }, from: 'companion.added_damage' },
  ] } },
];
