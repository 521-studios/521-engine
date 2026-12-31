// Cleric feats, levels 1 to 4 (Player Core pp. 113-116, fc82.54). Each was read in full; those that need nothing on the sheet are in
// review/no_rules.js, and Cantrip Expansion is in feat/wizard.js. Prerequisites are checked, never enforced (pf2e/prerequisites.js).
const SAVES = ['fortitude', 'reflex', 'will'];
const saves = (situation) => SAVES.map((s) => ({ target: `saves.${s}`, value: 2, bonus_type: 'circumstance', situation }));
const FONT = [['heal', 1554], ['harm', 1552]];

export default [
  // Domain Initiate. "You can select this feat multiple times, selecting a different domain each time".
  { entry_id: '9f7661f3-d2ef-4c98-acf6-b3060a6f6476',
    choices: [{ id: 'domain', level: 1, distinct: 'domain-initiate', from: { type: 'domain', on_list: { list: 'deity.domains', only: true, off: "not one of your deity's domains" } } }] },
  // Deadly Simplicity: one die step, or a d4 unarmed attack to d6, which is the same step.
  { entry_id: '12ca419e-c57c-407a-865a-5de375d1bdb3', effects: [{ target: 'favored.die_step', value: 2, bonus_type: 'die_step' }] },
  // Premonition of Avoidance, p. 114.
  { entry_id: 'd1456213-7e42-4fbb-b244-050605c8ca27', effects: saves('against a hazard, with Premonition of Avoidance') },
  // Emblazon Armament, p. 115: a weapon's Strikes, thrown and ranged too, never an unarmed attack's.
  { entry_id: 'a98aedcb-176e-474e-8502-7de98379f5eb',
    effects: ['simple', 'martial', 'advanced'].map((category) => ({ target: 'strikes.*.*.damage.0.flat', value: 1, bonus_type: 'status', where: { category, main: true }, situation: 'with the weapon you emblazoned' })),
    not_encoded: ['Emblazon Armament: "The shield gains a +1 status bonus to its Hardness." Not on the sheet'] },
  // Versatile Font, p. 115: both spells are the font's, and each day's preparations say how many of each. They go on a list of
  // the feat's own, so the font you had to pick first isn't marked already_has.
  { entry_id: 'f3daf906-4ec2-48be-8ea8-e98a2291644f',
    nodes: { 'deity.font_versatile': { list: true }, 'cleric.battle_font': { base: 0 } },
    effects: FONT.map(([id, aonid]) => ({ target: 'deity.font_versatile', op: 'add', entry: { id, name: id, aonid } })),
    choices: [{ id: 'prepare-font', level: 1, daily: true, pool: 'spellcasting.cleric.font_slots', prepares: { class: 'cleric', font: true },
      options: FONT.map(([id]) => ({ id, when: { node: 'cleric.battle_font', max: 0, off: 'a battle font holds only battle auras' } })) }] },
  // Warpriest's Armor, p. 116. The Warpriest's 13th-level feature is the only one that makes a Cleric an expert in medium armor.
  // ponytail: so expert is by level, a Cloistered Cleric's too, who shouldn't have the feat; read the rank once an effect can follow one.
  { entry_id: 'b55d3499-e687-4d00-997c-d7e2c380341b',
    effects: [{ target: 'rank.armor.heavy', op: 'rank', value: 1 }, { target: 'rank.armor.heavy', op: 'rank', value: 2, level: 13 }],
    not_encoded: ['Warpriest’s Armor: "You treat armor you wear of 2 Bulk or higher as though it were 1 Bulk lighter (to a minimum of 1 Bulk)." No Bulk on the sheet'] },
  // Divine Infusion, p. 116: "the target" can be you.
  { entry_id: '72e86793-f806-4a8b-aad9-acbd90e2a97a',
    not_encoded: ['Divine Infusion: "the target then deals an additional 1d6 damage with its melee weapons and unarmed attacks until the end of its next turn." Not on the sheet when you target yourself'] },
  // Raise Symbol, p. 116.
  { entry_id: '6663d2a8-c2ce-474f-930a-b113693a8767',
    effects: [...saves('with your religious symbol raised'), ...SAVES.map((s) => ({ target: `degrees.saves.${s}`, op: 'add', entry: { id: 'raise-symbol', from: 'success', to: 'critical_success', traits: ['vitality', 'void'],
      text: 'While your religious symbol is raised, if you roll a success at a saving throw against a vitality or void effect, you get a critical success instead.' } }))],
    not_encoded: ['Raise Symbol: "If the religious symbol you’re raising is a shield, such as with Emblazon Armaments, you gain the effects of Raise a Shield when you use this action and the effects of this action when you Raise a Shield." Its bonus to saves is a switch of its own: turn it on when you raise the shield'] },
  // Restorative Strike, p. 116.
  { entry_id: 'fc165e67-2187-4d98-a8df-74943e9d429c',
    effects: [{ target: 'strikes.*.melee.attack', value: 1, bonus_type: 'status', situation: "with Restorative Strike and your deity's favored weapon" }] },
];
