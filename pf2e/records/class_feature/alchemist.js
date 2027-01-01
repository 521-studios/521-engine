// The Alchemist's class features (in its class record, Player Core 2 pp. 58-60), as the Barbarian's (class_feature/barbarian.js). Its formulas
// are on the list snares use, formulas; an item for the day is a pick of the item itself at a grade, so a bomb brings its Strike.
import { FORMULAS, LATER_FORMULAS, PREPARED } from '../../alchemy.js';

const ALCHEMIST = { name: 'Alchemist', entry_id: '8728b6a5-9dd3-4fa2-ba51-c47fa49bc23c', game_id: '85a4dfb2b6fb93e917c501e8bf24910d', version: '1.0', book: 'Player Core 2', page: 58 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:alchemist:${id}`, name, type: 'class_feature', class: ALCHEMIST, feature: name, ...rest });
const ranks = (value, ...names) => names.map((n) => ({ target: `rank.${n}`, op: 'rank', value }));
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const better = (save, id, text) => ({ target: `degrees.saves.${save}`, op: 'add', entry: { id, from: 'success', to: 'critical_success', text } });
const WEAPONS = ['weapons.simple', 'weapon_groups.bomb', 'weapons.unarmed'];
const ARMOR = ['armor.light', 'armor.medium', 'armor.unarmored'];
const ALCHEMICAL_CRAFTING = { id: 'alchemical-crafting', level: 1, feat_kind: 'bonus', ref: { name: 'Alchemical Crafting', entry_id: '29922731-ff7e-4c83-9d7d-b728b0930133', game_id: '0f312a1121612b3eedb3421d5edb942f', version: '1.0', book: 'Player Core', page: 252 } };
// The vial as a bomb. The Toxicologist's deals poison instead, so its field grants its own and turns this one off.
const VIAL = { id: 'versatile-vial', level: 1, shown_while: 'alchemy.acid_vial', ref: { id: 'pf2e:alchemy:versatile-vial' } };

export default [
  feature('alchemy', 'Alchemy', {
    grants: [ALCHEMICAL_CRAFTING, VIAL],
    nodes: { 'feat.{app}.formulas': { base: 0 } },
    effects: [
      ...Array.from({ length: 19 }, (_, i) => ({ target: 'feat.{app}.formulas', value: 2, level: i + 2 })),
      { target: 'alchemy.items', value: 4 }, { target: 'alchemy.items', from: 'attributes.int' },
      { target: 'alchemy.vials', value: 2 }, { target: 'alchemy.vials', from: 'attributes.int' }, { target: 'alchemy.vials_regained', value: 2 },
      says('advanced_alchemy', 'Advanced Alchemy', 'During your daily preparations, you can create alchemical consumables from your formula book without a Crafting check, using an alchemist’s toolkit instead of an alchemist’s lab. You ignore both the number of days typically required to create the items and any alchemical raw materials requirements. They have the infused trait and remain potent for 24 hours or until your next daily preparations, whichever comes first.'),
      says('versatile_vials', 'Versatile Vials', 'During your daily preparations, you can create versatile vials up to your maximum. A vial you create is always the highest type you could Craft. For every 10 minutes you spend in exploration mode, you can gather reagents to regain some if you’re below your maximum; this doesn’t prevent you from participating in other exploration activities. Vials are infused, and are destroyed if not used by the next time you make your daily preparations. You can store them all within your alchemist’s toolkit, with no increase to its Bulk. They can’t be duplicated or preserved in any way.'),
      says('quick_alchemy', 'Quick Alchemy [one-action]', 'Requirements You’re either holding or wearing an alchemist’s toolkit and you have a free hand. Any effect created by an item made with Quick Alchemy that would have a duration longer than 10 minutes lasts for 10 minutes instead. Create Consumable: You expend one of your versatile vials to create a single alchemical consumable item of your level or lower that’s in your formula book. You don’t have to spend the normal monetary cost in alchemical raw materials or need to attempt a Crafting check. It has the infused trait, but remains potent only until the start of your next turn. Quick Vial: You create a versatile vial that can be used only as a bomb or for the versatile vial option from your research field (it can’t be used to create a consumable, for example). It has the infused trait, but remains potent only until the end of your current turn.'),
      says('identify_formulas', 'Alchemy', 'You start with a standard formula book for free. You can automatically identify alchemical items that you have the formula for.'),
    ],
    choices: [
      FORMULAS('formulas', 2, 'Two common 1st-level alchemical items.'),
      LATER_FORMULAS,
      { id: 'learned', level: 1, count: null, optional: true, adds: 'formulas', entry_only: true, text: 'Alchemical formulas you bought, found or invented.', from: { type: 'equipment', traits: ['alchemical'], access: ['uncommon', 'rare', 'unique'] } },
      PREPARED,
    ],
  }),
  feature('research-field', 'Research Field', { choices: [{ id: 'field', level: 1, from: { type: 'subclass', class: 'alchemist', kind: 'research_field' } }] }),
  // The three parts a field gives later are the field's own, by level.
  ...[['field-discovery', 'Field Discovery'], ['advanced-vials', 'Advanced Vials'], ['greater-field-discovery', 'Greater Field Discovery']].map(([id, name]) => feature(id, name)),
  feature('powerful-alchemy', 'Powerful Alchemy', { effects: [{ target: 'alchemy.save_dc', from: 'class_dc' }, says('powerful_alchemy', 'Powerful Alchemy', 'When you create an infused alchemical item that allows a saving throw, you can change its DC to your class DC.')] }),
  feature('alchemical-weapon-expertise', 'Alchemical Weapon Expertise', { effects: ranks(2, ...WEAPONS) }),
  feature('will-expertise', 'Will Expertise', { effects: ranks(2, 'saves.will') }),
  feature('alchemical-expertise', 'Alchemical Expertise', { effects: [...ranks(2, 'class_dc'), { target: 'alchemy.vials_regained', value: 1 }] }),
  feature('double-brew', 'Double Brew', { effects: [says('double_brew', 'Double Brew', 'When using the Quick Alchemy action, you can create two items. These items don’t have to be the same. If you create two consumables, you have to expend a versatile vial for each one.')] }),
  feature('perception-expertise', 'Perception Expertise', { effects: ranks(2, 'perception') }),
  feature('chemical-hardiness', 'Chemical Hardiness', { effects: [...ranks(3, 'saves.fortitude'), better('fortitude', 'chemical-hardiness', 'When you roll a success on a Fortitude save, you get a critical success instead.')] }),
  feature('medium-armor-expertise', 'Medium Armor Expertise', { effects: ranks(2, ...ARMOR) }),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
  feature('alchemical-weapon-mastery', 'Alchemical Weapon Mastery', { effects: ranks(3, ...WEAPONS) }),
  feature('explosion-dodger', 'Explosion Dodger', { effects: [...ranks(3, 'saves.reflex'), better('reflex', 'explosion-dodger', 'When you roll a success on a Reflex save, you get a critical success instead.')] }),
  feature('abundant-vials', 'Abundant Vials', { effects: [says('abundant_vials', 'Abundant Vials', 'You’re permanently quickened, and can use the extra action only to use Quick Alchemy to create a quick vial. You can create only one vial with this action, even if you have double brew or a similar ability.')] }),
  feature('alchemical-mastery', 'Alchemical Mastery', { effects: ranks(3, 'class_dc') }),
  feature('medium-armor-mastery', 'Medium Armor Mastery', { effects: ranks(3, ...ARMOR) }),
];
