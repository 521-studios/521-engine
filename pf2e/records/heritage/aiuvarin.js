// Aiuvarin (Player Core p. 82), a versatile heritage: "You gain the elf trait, the aiuvarin trait, and low-light
// vision. In addition, when you gain an ancestry feat, you can choose from aiuvarin and elf feats in addition to those
// from your ancestry."
const add = (target, id, name) => ({ target, op: 'add', entry: { id, name } });

export default {
  entry_id: 'f809e629-fa42-4fe3-b0d0-3eec54536c0d',
  effects: [
    add('traits', 'elf', 'Elf'), add('traits', 'aiuvarin', 'Aiuvarin'),
    add('senses', 'low_light_vision', 'Low-Light Vision'),
    add('ancestry.feat_traits', 'aiuvarin', 'Aiuvarin'), add('ancestry.feat_traits', 'elf', 'Elf'),
  ],
};
