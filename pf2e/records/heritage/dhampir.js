// Dhampir (Player Core 2 p. 42), a versatile heritage: the dhampir trait; "low-light vision, or you gain darkvision if
// your ancestry already has low-light vision" (doc 14 §11's instead); dhampir feats as ancestry feats.
const add = (target, id, name, extra = {}) => ({ target, op: 'add', entry: { id, name }, ...extra });

export default {
  entry_id: 'ce272ec7-4dfe-484e-a132-c07aad052346',
  effects: [
    add('traits', 'dhampir', 'Dhampir'),
    add('senses', 'low_light_vision', 'Low-Light Vision', { instead: { has: 'low_light_vision', in: 'ancestry.senses', entry: { id: 'darkvision', name: 'Darkvision' } } }),
    add('ancestry.feat_traits', 'dhampir', 'Dhampir'),
  ],
  not_encoded: ['You have the void healing ability: you are harmed by vitality damage and healed by void effects as if you were undead.'],
};
