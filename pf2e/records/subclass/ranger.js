// The Ranger's hunter's edges (Player Core p. 154, Core Rulebook p. 168, War of Immortals p. 64). Both editions of an edge say
// the same. Each has a part at 17th level, Masterful Hunter's, and part names it: a companion that has your edge (pf2e/companion.js)
// takes the lines with no part, since only Masterful Companion gives it the rest.
import { BY_RANK } from '../../modules.js';
import { RECALL_KNOWLEDGE, RECALL_PREY, WARDEN, wardenSpell } from '../../rules.js';
import { HUNTED_PREY } from '../../strikes.js';

const both = (ids, rules) => ids.map((entry_id) => ({ entry_id, ...rules(entry_id) }));
const prey = (target, value, more) => ({ target, value, bonus_type: 'circumstance', against: HUNTED_PREY, ...more });
const MASTER = { level: 17, part: 'masterful_hunter' };
const ranked = (target, rank, by, more) => ({ target, compute: BY_RANK, args: { rank, by }, bonus_type: 'circumstance', ...MASTER, ...more });
const FOILS = ['deception', 'intimidation', 'stealth'];
const RECALLS = ['arcana', 'crafting', 'occultism', 'society', 'medicine', 'nature', 'religion'];
const penalty = (id, value, more) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name: 'Vindication', text: `Your hunted prey takes a –${value} status penalty to its saving throws against divine spells you cast.` }, ...more });
const spellAttack = (target, value, more) => ({ target, value, bonus_type: 'status', against: HUNTED_PREY, ...more });

export default [
  // Flurry: -3 (-2 agile) and -6 (-4 agile) in place of -5 (-4) and -10 (-8). The change is multiple_attack, whose highest counts,
  // so it never adds to another feat's lower penalty (Agile Grace). At 17th, with a weapon you're a master in, each Strike reads
  // flurry.master with its own rank (pf2e/strikes.js).
  ...both(['2945a00b-9310-42fa-abae-d9a7636c724f', '939bb623-b314-423d-931a-9089414dd14c'], () => ({
    effects: [['map2', 2], ['map3', 4]].map(([n, value]) => ({ target: `strikes.*.*.${n}`, value, bonus_type: 'multiple_attack', against: HUNTED_PREY }))
      .concat([{ target: 'flurry.master', value: 1, ...MASTER }]),
  })),
  // Precision: on the first hit in a round only, so a switch of its own; the second (17th) and third (19th) are others.
  ...both(['9bbc3e30-b6f9-47de-950f-52447f757557', 'b7c61f4d-51bd-48bb-acff-c0e8426a8065'], (entry_id) => {
    const hit = (id, level, ...more) => [
      { target: 'strikes.*.*.damage', op: 'append', id, level, value: { count: 1, die: 8, type: 'precision' }, against: `${HUNTED_PREY}, ${id} hit in a round` },
      ...more.map((at) => ({ target: `strikes.*.*.damage.${entry_id}@{app}#${id}.count`, value: 1, level: at }))];
    return { effects: [...hit('first', 1, 11, 19), ...[...hit('second', 17, 19), ...hit('third', 19)].map((e) => ({ ...e, part: MASTER.part }))] };
  }),
  // Outwit. At 17th, +4 with a skill you're a master in, and +2 AC if you're a master in what you wear. A Lore's +4 is on the
  // root's own expansion, which knows its rank (rules/character.js).
  ...both(['7a387c5e-486b-46fa-a6c0-959b881a1410', 'd4b0934e-6bf5-4906-9962-a95f71446bc3'], () => ({
    effects: [prey('ac', 1), ranked('ac', 'armor.rank', [0, 0, 0, 2, 2], { against: HUNTED_PREY }),
      ...FOILS.flatMap((s) => [prey(`skills.${s}`, 2), ranked(`skills.${s}`, `rank.skills.${s}`, [0, 0, 0, 4, 4], { against: HUNTED_PREY })]),
      ...RECALL_KNOWLEDGE.map((x) => ({ ...x, value: 2, bonus_type: 'circumstance', situation: RECALL_PREY })),
      ...RECALLS.map((s) => ranked(`skills.${s}`, `rank.skills.${s}`, [0, 0, 0, 4, 4], { situation: RECALL_PREY })),
      { target: 'outwit.master', value: 1, ...MASTER }],
  })),
  // Vindication, for Vindicators, who "learn warden spells as divine spells instead of primal spells". The trait is ours, for the
  // choice's filter. At 17th only "divine spell attack rolls" go to +2.
  { entry_id: '6fe8a375-5e72-4104-bd38-8cfc5b855416', traits: ['vindicator'], entry: { id: 'vindication', name: 'Vindication' },
    effects: [...[...WARDEN, wardenSpell("vindicator's mark", 2148),
      { target: 'spellcasting.ranger.tradition', op: 'remove', entry: { id: 'primal' } }, { target: 'spellcasting.ranger.tradition', op: 'add', entry: { id: 'divine', name: 'Divine' } }].map((e) => ({ ...e, part: 'vindicator' })),
      spellAttack('spellcasting.*.attack', 1), spellAttack('spells.innate_attack', 1),
      spellAttack('spellcasting.ranger.attack', 2, MASTER), spellAttack('spellcasting.*.attack', 2, { ...MASTER, where: { tradition: 'divine' } }),
      penalty('vindication', 1), { target: 'abilities.automatic', op: 'remove', entry: { id: 'vindication' }, ...MASTER }, penalty('vindication_master', 2, MASTER)],
    not_encoded: ["Vindication: the Vindicator archetype's own adjustments (a deity and its sanctification, Religion instead of Nature, your deity's favored weapon) aren't on the sheet",
      'Vindication: at 17th level its bonus to "divine spell attack rolls" is +2, but divine innate spells, and those of a class whose tradition is a choice, show +1'] },
];
