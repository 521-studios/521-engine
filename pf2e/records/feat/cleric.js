// Cleric feats the doctrines grant (Player Core p. 113). The rest up to 5th level come next (fc82.54).
export default [
  // Domain Initiate. "You can select this feat multiple times, selecting a different domain each time".
  { entry_id: '9f7661f3-d2ef-4c98-acf6-b3060a6f6476',
    choices: [{ id: 'domain', level: 1, distinct: 'domain-initiate', from: { type: 'domain', on_list: { list: 'deity.domains', only: true, off: "not one of your deity's domains" } } }] },
  // Deadly Simplicity: one die step, or a d4 unarmed attack to d6, which is the same step.
  { entry_id: '12ca419e-c57c-407a-865a-5de375d1bdb3', effects: [{ target: 'favored.die_step', value: 2, bonus_type: 'die_step' }] },
];
