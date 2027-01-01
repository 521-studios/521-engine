// Cleric feats, levels 1 to 10 (Player Core pp. 113-118, fc82.54, fc82.99). Each was read in full; those that need nothing on the sheet are in
// review/no_rules.js, and Cantrip Expansion is in feat/wizard.js. Prerequisites are checked, never enforced (pf2e/prerequisites.js).
const SAVES = ['fortitude', 'reflex', 'will'];
const saves = (situation) => SAVES.map((s) => ({ target: `saves.${s}`, value: 2, bonus_type: 'circumstance', situation }));
const FONT = [['heal', 1554], ['harm', 1552]];
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const TYPES = ['acid', 'cold', 'electricity', 'fire', 'sonic'];
// Extra damage with one weapon, never an unarmed attack.
const extra = (id, value, situation) => ['simple', 'martial', 'advanced'].map((category) => ({ target: 'strikes.*.*.damage', op: 'append', id: `${id}_${category}`, value, where: { category }, situation }));
const TRAIT = (name) => `${name}: your Strikes gain your holy or unholy trait. Not on the sheet`;
const ENERGY = "with the weapon you emblazoned with Emblazon Energy, in place of Emblazon Armament's +1";
const HEROIC = 'with Heroic Recovery, cast on yourself';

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
  // Levels 6 to 10 (fc82.99). Divine Weapon, p. 117: 1d4, 2d4 against the opposing trait, so the second switch is the other 1d4.
  { entry_id: '0772ab99-f02c-4aa7-92cb-cfd94e9560f4',
    effects: [...extra('divine_weapon', { count: 1, die: 4, type: 'spirit' }, 'with Divine Weapon'), ...extra('divine_weapon_opposed', { count: 1, die: 4, type: 'spirit' }, 'with Divine Weapon, 1d4 more against the trait opposing yours')],
    not_encoded: [TRAIT('Divine Weapon')] },
  // Advanced Domain, p. 117: the advanced spell of a domain you have (domainRules in pf2e/records.js lists them).
  { entry_id: '4f9a0c01-0fd5-4766-a4d8-aa4d00e4af6c', nodes: { 'cleric.advanced_domain_spells': { list: true } },
    choices: [{ id: 'spell', level: 1, distinct: 'advanced-domain', adds: { list: 'spells.focus', entry: { id: 'cleric:{id}', class: 'cleric', block: 'Cleric Domain Spells' } },
      text: 'You gain an advanced domain spell from one of your domains for which you have an initial domain spell.',
      from: { type: 'spell', on_list: { list: 'cleric.advanced_domain_spells', only: true, off: "not an advanced spell of a domain you have" } } }] },
  // Emblazon Energy, p. 117, instead of Emblazon Armament's +1.
  { entry_id: 'da8e1b2b-89c4-4b12-9bf5-7f5bb511ef1e',
    choices: [{ id: 'weapon', level: 1, optional: true, text: 'The weapon deals an extra 1d4 damage of that type. Increase this extra damage to 1d6 if you have a domain spell with a trait matching that type (such as fire ray).',
      options: TYPES.flatMap((type) => [[4, type, type], [6, `${type}_domain`, `${type}, with a domain spell that has the ${type} trait`]].map(([die, id, name]) => ({ id, name, effects: extra('emblazon_energy', { count: 1, die, type }, ENERGY) }))) }],
    not_encoded: ['Emblazon Energy: on a shield, "The wielder gains the shield’s circumstance bonus to saving throws against that damage type and can use Shield Block against damage of that type." Not on the sheet, nor is the shield\'s resistance'] },
  // Restorative Channel, p. 117.
  { entry_id: 'cccb7aff-15cb-4de9-ae9f-e126638d8b73', effects: [says('restorative_channel', 'Restorative Channel', "You can sacrifice one heal spell you've prepared in your extra slots from your healing font to cast one of the following spells instead: cleanse affliction, clear mind, sound body, or sure footing. The spell is heightened to the same rank as the spell you sacrificed.")] },
  // Sanctify Armament, p. 117.
  { entry_id: 'e2ac028a-69c0-4e51-b4e3-d277ac62eda3', effects: extra('sanctify_armament', { count: 2, die: 6, type: 'spirit' }, 'with Sanctify Armament, against the trait opposing yours'), not_encoded: [TRAIT('Sanctify Armament')] },
  // Castigating Weapon, p. 118: by the rank of a spell you just cast.
  { entry_id: '116fa2b3-8241-4ba2-af88-78b77c9bf5b7',
    not_encoded: ['Castigating Weapon: "The spirit damage is equal to the rank of harm or heal you dealt spirit damage with". Not on the sheet: add it to your Strikes\' damage until the end of your turn', TRAIT('Castigating Weapon')] },
  // Heroic Recovery, p. 118: "a single living creature" can be you.
  { entry_id: 'a6268ec8-abaf-4810-a307-1fcdcd782de8',
    effects: [['speed', 5], ...['strikes.*.*.attack', 'spellcasting.*.attack', 'spells.innate_attack', 'strikes.*.*.damage.0.flat'].map((n) => [n, 1])]
      .map(([target, value]) => ({ target, value, bonus_type: 'status', situation: HEROIC, ...(target.endsWith('flat') ? { where: { main: true } } : {}) })),
    not_encoded: ['Heroic Recovery: its +1 is on your Strikes\' damage only, not on a spell\'s. "In addition, if the target is prone, it can immediately Stand as a free action that doesn’t trigger reactions." Not on the sheet'] },
  // Replenishment of War, p. 118.
  { entry_id: '18ac040a-1d9f-4b08-9ecc-9517322060e5', effects: [says('replenishment_of_war', 'Replenishment of War', 'When you damage a creature with a Strike using your deity’s favored weapon, you gain a number of temporary Hit Points equal to half your level, or equal to your level if the Strike was a critical hit. These temporary Hit Points last until the start of your next turn.')] },
  // Shield of Faith, p. 118.
  { entry_id: '049580c1-1d1d-49b7-ac53-7edafbbe4ea3', effects: [{ target: 'ac', value: 1, bonus_type: 'status', situation: 'after you spend a Focus Point on a domain spell, with Shield of Faith' }] },
];
