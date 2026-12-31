// The Druid's class features (in its class record, Player Core p. 122), as the Cleric's (class_feature/cleric.js).
import { spellCollection, spellList } from '../../rules.js';

const DRUID = { name: 'Druid', entry_id: '823fe315-d9ee-4184-9705-e940a65cbe7c', game_id: 'c5bd4346c8ae2315aabf04d81719cba6', version: '1.0', book: 'Player Core', page: 122 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:druid:${id}`, name, type: 'class_feature', class: DRUID, feature: name, ...rest });
const rank = (n, value) => ({ target: `rank.${n}`, op: 'rank', value });
const LEARNED = 'spellcasting.druid.learned';
const ASK = ['uncommon', 'rare', 'unique'];
// "from the common spells on the primal spell list, or from other primal spells to which you gain access and learn via Learn a Spell".
const PRIMAL = [{ any: spellList({ traits: ['primal'] }), access: ASK }, { on_list: { list: LEARNED, only: true } }];
const SPELLS = { type: 'spell', not_traits: ['cantrip', 'focus'], any: PRIMAL };
const COLLECTION = spellCollection('druid', SPELLS);
const prepare = (r) => ({ id: `prepare-${r}`, level: 2 * r - 1, daily: true, count: { node: `spellcasting.druid.slots.${r}` }, prepares: { class: 'druid', rank: r },
  from: { ...SPELLS, level: { max: r } } });
const text = (id, name) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, printed: true } });

export default [
  // No spellbook: the whole primal list. The numbers and slots are print's (pf2e/records.js, spellRules).
  feature('druid-spellcasting', 'Druid Spellcasting', {
    nodes: { [LEARNED]: { list: true }, ...COLLECTION.nodes }, effects: COLLECTION.effects,
    choices: [
      { id: 'learned', level: 1, count: null, optional: true, adds: LEARNED, from: { type: 'spell', any: spellList({ traits: ['primal'] }), not_traits: ['focus'] } },
      { id: 'prepare-cantrips', level: 1, daily: true, count: { node: 'spellcasting.druid.cantrips' }, prepares: { class: 'druid', cantrips: true },
        from: { type: 'spell', traits: ['cantrip'], not_traits: ['focus'], any: PRIMAL } },
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(prepare), ...COLLECTION.choices,
    ],
  }),
  feature('anathema', 'Anathema', {
    // Its list is a section of its own in print.
    effects: [{ target: 'abilities.automatic', op: 'add', entry: { id: 'druid_anathema', name: 'Anathema', text: 'The following acts are anathema to all druids: despoil natural places, consume more natural resources than you require to live comfortably, teach the Wildsong to non-druids. If you repeatedly perform these acts, you lose your magical abilities from the druid class, including your druid spellcasting and the benefits of your order. These abilities can be regained only if you demonstrate your repentance with an atone ritual.' } }],
  }),
  feature('druidic-order', 'Druidic Order', { choices: [{ id: 'order', level: 1, from: { type: 'subclass', class: 'druid', kind: 'druidic_order' } }] }),
  // "You gain your choice of the Animal Empathy or Plant Empathy druid feat."
  feature('voice-of-nature', 'Voice of Nature', { choices: [{ id: 'feat', level: 1, feat_kind: 'class', from: { type: 'feat', traits: ['druid'], level: { max: 1 }, names: ['Animal Empathy (Druid)', 'Plant Empathy'] } }] }),
  feature('wildsong', 'Wildsong', { effects: [{ target: 'languages', op: 'add', entry: { id: 'wildsong', name: 'Wildsong' } }] }),
  feature('fortitude-expertise', 'Fortitude Expertise', { effects: [rank('saves.fortitude', 2)] }),
  feature('perception-expertise', 'Perception Expertise', { effects: [rank('perception', 2)] }),
  feature('reflex-expertise', 'Reflex Expertise', { effects: [rank('saves.reflex', 2)] }),
  feature('expert-spellcaster', 'Expert Spellcaster', { effects: [rank('spellcasting.druid', 2)] }),
  feature('weapon-expertise', 'Weapon Expertise', { effects: [rank('weapons.simple', 2), rank('weapons.unarmed', 2)] }),
  feature('wild-willpower', 'Wild Willpower', {
    effects: [rank('saves.will', 3), { target: 'degrees.saves.will', op: 'add', entry: { id: 'wild-willpower', from: 'success', to: 'critical_success', text: 'When you roll a success at a Will save, you get a critical success instead.' } }],
  }),
  feature('medium-armor-expertise', 'Medium Armor Expertise', { effects: [rank('armor.light', 2), rank('armor.medium', 2), rank('armor.unarmored', 2)] }),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
  feature('master-spellcaster', 'Master Spellcaster', { effects: [rank('spellcasting.druid', 3)] }),
  feature('legendary-spellcaster', 'Legendary Spellcaster', { effects: [rank('spellcasting.druid', 4)] }),
  // The slot is the table's; the text has its limits.
  feature('primal-hierophant', 'Primal Hierophant', { effects: [text('primal_hierophant', 'Primal Hierophant')] }),
];
