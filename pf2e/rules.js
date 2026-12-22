// PF2e rules as data. The engine core knows none of these words.

// Status, circumstance and item bonuses don't stack with their own type; neither do their penalties.
// Every other type (untyped, ability) sums.
export const PF2E_STACKING = {
  id: 'pf2e:rules:stacking',
  name: 'PF2e bonus stacking',
  type: 'rule',
  stacking: { status: 'highest', circumstance: 'highest', item: 'highest' },
};

// Lore skills use Int.
export const SKILL_ATTRIBUTES = {
  acrobatics: 'dex', arcana: 'int', athletics: 'str', crafting: 'int', deception: 'cha',
  diplomacy: 'cha', intimidation: 'cha', medicine: 'wis', nature: 'wis', occultism: 'int',
  performance: 'cha', religion: 'wis', society: 'int', stealth: 'dex', survival: 'wis', thievery: 'dex',
};

export const SAVE_ATTRIBUTES = { fort: ['fortitude', 'con'], ref: ['reflex', 'dex'], will: ['will', 'wis'] };
