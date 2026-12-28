// Seer Elf (Player Core p. 47).
export default {
  entry_id: '505e29f9-9b79-4fa2-b21b-60c7720c3cac',
  effects: [
    // "You can cast the detect magic cantrip as an arcane innate spell at will" (its own text; the spell is Player Core p. 323):
    // fc82.10.
    { target: 'spells.innate', op: 'add', entry: { id: 'arcane:detect_magic', name: 'detect magic', tradition: 'arcane', cantrip: true, aonid: 1485,
      ref: { game_id: 'fffe93b42ee63fd14eb6c0a2741c77b4', entry_id: 'f99ef092-b18b-4ff5-b1d4-81971060e436', version: '1.0' } } },
    // "a +1 circumstance bonus to checks to Identify Magic and to Decipher Writing of a magical nature. These skill actions
    // typically use the Arcana, Nature, Occultism, or Religion skill" (its own text): a switch on those four (fc82.12).
    ...['arcana', 'nature', 'occultism', 'religion'].map((s) => ({ target: `skills.${s}`, value: 1, bonus_type: 'circumstance', situation: 'to Identify Magic or Decipher Writing of a magical nature' })),
  ],
};
