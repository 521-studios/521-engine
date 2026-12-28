// Whisper Elf (Player Core p. 47): the Seek bonus is a switch (fc82.12); its closing limit covers it and the flat checks.
export default {
  entry_id: 'e4b25327-329d-4d2e-b62d-19e862bdffa7',
  effects: [{ target: 'perception', value: 2, bonus_type: 'circumstance', situation: 'to Seek hidden or undetected creatures within 30 feet' }],
  not_encoded: [
    'When you target an opponent that is concealed from you or hidden from you, the flat check DC is 3 for a concealed target or 9 for a hidden one.',
    'Neither the Seek bonus nor the flat checks apply if you can\'t hear or if the creature is incapable of making sound.',
  ],
};
