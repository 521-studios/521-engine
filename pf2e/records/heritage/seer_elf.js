// Seer Elf (Player Core p. 47): a character has no spells yet.
export default {
  entry_id: '505e29f9-9b79-4fa2-b21b-60c7720c3cac',
  not_encoded: [
    'You can cast the detect magic cantrip as an arcane innate spell at will, heightened to half your level rounded up.',
  ],
  // "a +1 circumstance bonus to checks to Identify Magic and to Decipher Writing of a magical nature. These skill actions
  // typically use the Arcana, Nature, Occultism, or Religion skill" (its own text): a switch on those four (fc82.12).
  effects: ['arcana', 'nature', 'occultism', 'religion'].map((s) => ({ target: `skills.${s}`, value: 1, bonus_type: 'circumstance', situation: 'to Identify Magic or Decipher Writing of a magical nature' })),
};
