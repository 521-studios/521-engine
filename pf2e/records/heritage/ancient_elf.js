// Ancient Elf (Player Core p. 47): a multiclass dedication feat at any level. "Other than your own" and its other
// prerequisites are shown as printed, never enforced (doc 14 §6).
export default {
  entry_id: 'e807decf-e047-424c-92b9-6b5ccb07cc8b',
  choices: [{
    id: 'dedication', level: 1, from: { type: 'feat', traits: ['multiclass', 'dedication'] },
    text: "Choose a class other than your own. You gain the multiclass dedication feat for that class, even though you don't meet its level prerequisite. You must still meet its other prerequisites to gain the feat.",
  }],
};
