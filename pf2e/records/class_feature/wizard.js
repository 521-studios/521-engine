// The Wizard's class features (in its class record, Player Core p. 192), as the Fighter's (class_feature/fighter.js).
const WIZARD = { name: 'Wizard', entry_id: '94e5a738-8fdf-490d-9fa2-b5b381132730', game_id: '3751b83a465a39c13fc790ab2063a8b3', version: '1.0', book: 'Player Core', page: 192 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:wizard:${id}`, name, type: 'class_feature', class: WIZARD, feature: name, ...rest });
const rank = (n, value) => ({ target: `rank.${n}`, op: 'rank', value });
const ability = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const subclass = (id, kind) => ({ choices: [{ id, level: 1, from: { type: 'subclass', class: 'wizard', kind } }] });

export default [
  // The numbers and slots are print's (pf2e/records.js, spellRules).
  feature('wizard-spellcasting', 'Wizard Spellcasting', { not_encoded: ["Wizard Spellcasting: your spellbook and the spells you prepare aren't on the sheet yet"] }),
  feature('arcane-thesis', 'Arcane Thesis', subclass('thesis', 'arcane_thesis')),
  feature('arcane-school', 'Arcane School', subclass('school', 'arcane_school')),
  feature('arcane-bond', 'Arcane Bond', {
    effects: [ability('drain_bonded_item', 'Drain Bonded Item', "Free action, once per day. Requirements: Your bonded item is on your person. You expend the magical power stored in your bonded item. During the current turn, you can cast one spell you prepared today and already cast, without spending a spell slot. You must still Cast the Spell and meet the spell's other requirements.")],
  }),
  feature('reflex-expertise', 'Reflex Expertise', { effects: [rank('saves.reflex', 2)] }),
  feature('expert-spellcaster', 'Expert Spellcaster', { effects: [rank('spellcasting.wizard', 2)] }),
  feature('magical-fortitude', 'Magical Fortitude', { effects: [rank('saves.fortitude', 2)] }),
  feature('perception-expertise', 'Perception Expertise', { effects: [rank('perception', 2)] }),
  feature('weapon-expertise', 'Weapon Expertise', { effects: [rank('weapons.simple', 2), rank('weapons.unarmed', 2)] }),
  feature('defensive-robes', 'Defensive Robes', { effects: [rank('armor.unarmored', 2)] }),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
  feature('master-spellcaster', 'Master Spellcaster', { effects: [rank('spellcasting.wizard', 3)] }),
  feature('prodigious-will', 'Prodigious Will', {
    effects: [rank('saves.will', 3), { target: 'degrees.saves.will', op: 'add', entry: { id: 'prodigious-will', from: 'success', to: 'critical_success', text: 'When you roll a success at a Will save, you get a critical success instead.' } }],
  }),
  // The slot is the table's; the text has its limits.
  feature('archwizards-spellcraft', "Archwizard's Spellcraft", { effects: [{ target: 'abilities.automatic', op: 'add', entry: { id: 'archwizards_spellcraft', name: "Archwizard's Spellcraft", printed: true } }] }),
  feature('legendary-spellcaster', 'Legendary Spellcaster', { effects: [rank('spellcasting.wizard', 4)] }),
];
