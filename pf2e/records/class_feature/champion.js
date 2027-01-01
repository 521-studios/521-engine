// The Champion's class features (in its class record, Player Core 2 pp. 88-91), as the Cleric's (class_feature/cleric.js).
import { SKILL_ATTRIBUTES } from '../../rules.js';

const CHAMPION = { name: 'Champion', entry_id: 'c404899a-8b83-4177-9ba8-3fa413e809d0', game_id: '5c75417b9738900bf3a8ae5914a397f9', version: '1.0', book: 'Player Core 2', page: 86 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:champion:${id}`, name, type: 'class_feature', class: CHAMPION, feature: name, ...rest });
const ranks = (value, ...names) => names.map((n) => ({ target: `rank.${n}`, op: 'rank', value }));
const ARMOR = ['armor.light', 'armor.medium', 'armor.heavy', 'armor.unarmored'];
// The deity's favored weapon goes up with them: an advanced one counts as martial.
const WEAPONS = ['weapons.simple', 'weapons.martial', 'weapons.unarmed', 'weapons.favored'];
const CASTING = ['class_dc', 'spellcasting.champion'];
const says = (id, name, text, rest) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text }, ...rest });
const devotion = (name, aonid) => ({ target: 'spells.focus', op: 'add', entry: { id: `champion:${name.replace('’', '').replaceAll(' ', '_')}`, name, aonid, class: 'champion', block: 'Champion Devotion Spells' } });
const better = (save, id, text) => ({ target: `degrees.saves.${save}`, op: 'add', entry: { id, from: 'success', to: 'critical_success', text } });
const CAN_BE = (font, other) => ({ node: `deity.allows.${font}`, min: 1, off: `your deity's divine font doesn't allow ${other}` });
const BLESSED = 'with your blessed armament';

export default [
  // The deity's own record gives the skill, the weapon, its anathema and the holy or unholy trait (deityRules). Deific Weapon's bigger die is
  // the same step as Deadly Simplicity's, which a simple weapon or an unarmed attack gets; the highest counts, so they don't add up.
  feature('deity', 'Deity', {
    choices: [{ id: 'deity', level: 1, from: { type: 'deity' } }],
    effects: [...Object.keys(SKILL_ATTRIBUTES).flatMap((s) => ['skills.class_trains', 'class.champion.trains'].map((n) => ({ target: `${n}.${s}`, from: `deity.trains.${s}` }))),
      { target: 'favored.deific_step', value: 2, bonus_type: 'die_step' },
      says('champions_aura', "Champion's Aura", "You're surrounded by an aura in a 15-foot emanation. It has the aura and divine traits. Any follower of your deity within the aura immediately knows you're a champion of your deity. This aura is used as the range for your champion's reaction and for various other effects. You can suppress or resume the aura as a single action, which has the concentrate trait, and it ends if you fall unconscious.")],
    not_encoded: ["Deity: if you're holy or unholy, that trait isn't added to your Strikes' traits on the sheet, nor to your sanctified actions and spells",
      'Deity: "If the weapon is uncommon, you gain access to it". Not checked',
      'Deity: "If you perform enough acts that are anathema to your deity, you lose the magical abilities that come from your connection to your deity." Not on the sheet'],
  }),
  feature('cause', 'Cause', {
    // "Some causes are limited to certain sanctifications": the deity's own holy or unholy, picked or given, lists them (deityRules).
    choices: [{ id: 'cause', level: 1, from: { type: 'subclass', class: 'champion', kind: 'cause', any: [{ on_list: { list: 'champion.causes', only: true, off: 'limited to a sanctification you don\'t have' } }, { not_traits: ['holy', 'unholy'] }] } }],
  }),
  feature('devotion-spells', 'Devotion Spells', {
    choices: [{ id: 'spell', level: 1, options: [{ id: 'shields_of_the_spirit', name: 'Shields of the Spirit', effects: [devotion('shields of the spirit', 2049)] },
      { id: 'lay_on_hands', name: 'Lay on Hands', when: CAN_BE('heal', 'heal'), effects: [devotion('lay on hands', 2047)] },
      { id: 'touch_of_the_void', name: 'Touch of the Void', when: CAN_BE('harm', 'harm'), effects: [devotion('touch of the void', 2048)] }] }],
  }),
  feature('blessing-of-the-devoted', 'Blessing of the Devoted', {
    // How many: one, and Second Blessing's.
    nodes: { 'champion.blessings': { base: 0 } }, effects: [{ target: 'champion.blessings', value: 1 }],
    choices: [{ id: 'blessing', level: 1, count: { node: 'champion.blessings' }, distinct: true, options: [
      { id: 'armament', name: 'Blessed Armament', effects: [{ target: 'strikes.*.*.critical_specialization', value: 1, bonus_type: 'critical_specialization', situation: BLESSED },
        says('blessed_armament', 'Blessed Armament', "Select one weapon or handwraps of mighty blows. You gain that armament's critical specialization effect, and you grant the armament a property rune of your choice from the following list: fearsome, ghost touch, returning, shifting, or vitalizing. During your daily preparations, you can change the spirit to inhabit a different armament, grant a different rune, or both.")] },
      { id: 'shield', name: 'Blessed Shield', effects: [says('blessed_shield', 'Blessed Shield', "In your hands, a shield gains the minor reinforcing rune. As you go up in level, the shield gains the reinforcing rune of your level (lesser at 7th level, moderate at 10th level, greater at 13th level, major at 16th level, and supreme at 19th level). If your shield already has the appropriate reinforcing rune for your level, or if it's a sturdy shield of the same level as the appropriate reinforcing rune, the shield's Hardness instead increases by 1.")] },
      { id: 'swiftness', name: 'Blessed Swiftness', effects: [{ target: 'speed', value: 5, bonus_type: 'status' },
        says('blessed_swiftness', 'Blessed Swiftness', "If you're mounted, your mount gains the bonus to Speed instead. In addition, when the movement of one of your allies triggers an enemy's reaction while the ally is in your champion's aura, the ally gains a +2 status bonus to all defenses against that reaction.")] }] }],
    not_encoded: ['Blessing of the Devoted: "or any other to which you have access". Only these three are offered', "Blessing of the Devoted: a blessed weapon's rune and a blessed shield's Hardness, Hit Points and Broken Threshold aren't in the sheet's numbers"],
  }),
  feature('weapon-expertise', 'Weapon Expertise', { effects: ranks(2, ...WEAPONS) }),
  feature('armor-expertise', 'Armor Expertise', { effects: [...ranks(2, ...ARMOR), ...['medium', 'heavy'].map((c) => ({ target: `armor_specialization.${c}`, op: 'rank', value: 1 }))] }),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
  feature('champion-expertise', 'Champion Expertise', { effects: ranks(2, ...CASTING) }),
  feature('reflex-expertise', 'Reflex Expertise', { effects: ranks(2, 'saves.reflex') }),
  feature('sacred-body', 'Sacred Body', { effects: [...ranks(3, 'saves.fortitude'), better('fortitude', 'sacred-body', 'When you roll a success on a Fortitude save, you get a critical success instead.')] }),
  feature('divine-will', 'Divine Will', { effects: [...ranks(3, 'saves.will'), better('will', 'divine-will', 'When you roll a success on a Will save, you get a critical success instead.')] }),
  feature('perception-expertise', 'Perception Expertise', { effects: ranks(2, 'perception') }),
  feature('armor-mastery', 'Armor Mastery', { effects: ranks(3, ...ARMOR) }),
  feature('weapon-mastery', 'Weapon Mastery', { effects: ranks(3, ...WEAPONS) }),
  feature('greater-weapon-specialization', 'Greater Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 2 }] }),
  feature('champion-mastery', 'Champion Mastery', { effects: ranks(3, ...CASTING) }),
  feature('legendary-armor', 'Legendary Armor', { effects: ranks(4, ...ARMOR) }),
  feature('heros-defiance', "Hero's Defiance", { effects: [devotion('hero’s defiance', 2051)] }),
];
