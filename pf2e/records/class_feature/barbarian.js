// The Barbarian's class features (in its class record, Player Core 2 pp. 72-73), as the Monk's (class_feature/monk.js). What lasts while you rage is one
// switch, "while raging" (RAGING).
import { HALF } from '../../modules.js';
import { RAGE_NODES, RAGING } from '../../rules.js';

const BARBARIAN = { name: 'Barbarian', entry_id: '8fcf76ee-340b-4947-9ef8-870a34fe12fd', game_id: 'cbbcaf23965512eb89a00d6838159a98', version: '1.0', book: 'Player Core 2', page: 70 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:barbarian:${id}`, name, type: 'class_feature', class: BARBARIAN, feature: name, ...rest });
const ranks = (value, ...names) => names.map((n) => ({ target: `rank.${n}`, op: 'rank', value }));
const says = (id, name, text, more) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text, ...more } });
const better = (save, id, from, to, text) => ({ target: `degrees.saves.${save}`, op: 'add', entry: { id, from, to, text } });
const WEAPONS = ['weapons.simple', 'weapons.martial', 'weapons.unarmed'];
const ARMOR = ['armor.light', 'armor.medium', 'armor.unarmored'];
const damage = (agile) => ({ target: 'strikes.*.*.damage.0.flat', from: agile ? 'rage.damage_agile' : 'rage.damage', situation: RAGING, where: { main: true, kind: 'melee', agile } });

export default [
  feature('rage', 'Rage', { nodes: RAGE_NODES, effects: [
    { target: 'rage.damage', value: 2 }, { target: 'rage.damage_agile', compute: HALF, args: { node: 'rage.damage' } }, damage(false), damage(true),
    says('rage', 'Rage', "You tap into your inner fury and begin raging. You gain a number of temporary Hit Points equal to your level plus your Constitution modifier. While you are raging: You deal 2 additional damage on melee Strikes. This additional damage is halved if your weapon or unarmed attack is agile. You can't use actions with the concentrate trait unless they also have the rage trait. You can Seek while raging. Rage lasts for 1 minute, until you fall unconscious, or until the encounter ends, whichever comes first. You can't voluntarily stop raging. When you stop raging, you lose any remaining temporary Hit Points from Rage, and can't gain temporary Hit Points from using the Rage action again for 1 minute.", { aonid: 2802, game_obj: 'Actions' })] }),
  feature('quick-tempered', 'Quick-Tempered', { effects: [{ target: 'abilities.reactive', op: 'add', entry: { id: 'quick_tempered', name: 'Quick-Tempered', aonid: 2803, game_obj: 'Actions' } }] }),
  feature('instinct', 'Instinct', { choices: [{ id: 'instinct', level: 1, from: { type: 'subclass', class: 'barbarian', kind: 'instinct' } }] }),
  feature('furious-footfalls', 'Furious Footfalls', { effects: [{ target: 'speed', value: 5, bonus_type: 'status' }, { target: 'speed', value: 10, bonus_type: 'status', situation: RAGING }] }),
  feature('brutality', 'Brutality', { effects: [...ranks(2, ...WEAPONS),
    ...[{ kind: 'melee' }, { category: 'unarmed' }].map((where) => ({ target: 'strikes.*.*.critical_specialization', value: 1, bonus_type: 'critical_specialization', situation: RAGING, where })),
    // A melee weapon you throw is still one; a javelin isn't.
    { target: 'strikes.*.thrown.critical_specialization', value: 1, bonus_type: 'critical_specialization', situation: RAGING }] }),
  feature('juggernaut', 'Juggernaut', { effects: [...ranks(3, 'saves.fortitude'), better('fortitude', 'juggernaut', 'success', 'critical_success', 'When you roll a success on a Fortitude save, you get a critical success instead.')] }),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
  // The types are the instinct's.
  feature('raging-resistance', 'Raging Resistance', { effects: [says('raging_resistance', 'Raging Resistance', 'While raging, you gain resistance equal to 3 + your Constitution modifier to damage types based on your instinct.')] }),
  feature('reflex-expertise', 'Reflex Expertise', { effects: ranks(2, 'saves.reflex') }),
  feature('mighty-rage', 'Mighty Rage', { effects: [...ranks(2, 'class_dc'), says('mighty_rage', 'Mighty Rage', 'When you use Quick-Tempered, the first Strike you make during your first turn deals additional damage equal to your Rage damage.')] }),
  feature('greater-juggernaut', 'Greater Juggernaut', { effects: [...ranks(4, 'saves.fortitude'), better('fortitude', 'greater-juggernaut', 'critical_failure', 'failure', 'When you roll a critical failure on a Fortitude save, you get a failure instead.'),
    says('greater_juggernaut', 'Greater Juggernaut', 'When you roll a failure on a Fortitude save against an effect that deals damage, you halve the damage you take.')] }),
  feature('medium-armor-expertise', 'Medium Armor Expertise', { effects: ranks(2, ...ARMOR) }),
  feature('weapon-mastery', 'Weapon Mastery', { effects: ranks(3, ...WEAPONS) }),
  feature('greater-weapon-specialization', 'Greater Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 2 }] }),
  feature('indomitable-will', 'Indomitable Will', { effects: [...ranks(3, 'saves.will'), better('will', 'indomitable-will', 'success', 'critical_success', 'When you roll a success on a Will save, you get a critical success instead.')] }),
  feature('perception-mastery', 'Perception Mastery', { effects: ranks(3, 'perception') }),
  feature('revitalizing-rage', 'Revitalizing Rage', { effects: [says('revitalizing_rage', 'Revitalizing Rage', 'Instead of needing to wait 1 minute before you can gain temporary Hit Points from Rage again, you need only to spend at least one full turn not in a Rage.')] }),
  feature('armor-mastery', 'Armor Mastery', { effects: ranks(3, ...ARMOR) }),
  feature('devastator', 'Devastator', { effects: [...ranks(3, 'class_dc'), says('devastator', 'Devastator', 'Your melee Strikes ignore up to 10 resistance to the physical damage they deal.')] }),
];
