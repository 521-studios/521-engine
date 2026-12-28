// Dhampir (Player Core 2 p. 42), a versatile heritage: the dhampir trait; "low-light vision, or you gain darkvision if
// your ancestry already has low-light vision" (doc 14 §11's instead); dhampir feats as ancestry feats.
const add = (target, id, name, extra = {}) => ({ target, op: 'add', entry: { id, name }, ...extra });

export default {
  entry_id: 'ce272ec7-4dfe-484e-a132-c07aad052346',
  effects: [
    add('traits', 'dhampir', 'Dhampir'),
    add('senses', 'low_light_vision', 'Low-Light Vision', { instead: { has: 'low_light_vision', in: 'ancestry.senses', entry: { id: 'darkvision', name: 'Darkvision' } } }),
    add('ancestry.feat_traits', 'dhampir', 'Dhampir'),
    // "You have the void healing ability": on the Hit Points line, linked, as Monster Core's undead have it (fc82.14).
    { target: 'abilities.automatic', op: 'add', entry: { id: 'void_healing', name: 'void healing', aonid: 83, game_obj: 'MonsterAbilities', on: 'hitpoints' } },
  ],
};
