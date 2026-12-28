// Toughness (Player Core p. 263): "Increase your maximum Hit Points by your level. You reduce the DC of recovery
// checks by 1."
export default {
  entry_id: 'abb4f413-cb7f-44e6-ad11-5bff25f2354b',
  effects: [{ target: 'hp_max', from: 'level' }],
  not_encoded: ['Toughness: "You reduce the DC of recovery checks by 1." No recovery check DC on the sheet'],
};
