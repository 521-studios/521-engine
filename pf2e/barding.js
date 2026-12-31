// Barding on an animal companion (fc82.75; Player Core p. 206 and Table 6-18): "Barding uses the same rules as armor", so its
// numbers go through armorRules. pfsrd2-data has them only inside a markdown table, so they're here until it has fields;
// a test compares the two. Strength is printed as a modifier.
import { armorRules } from './armor.js';

export const BARDING = {
  light: { ac: 1, cap: 5, check: -1, speed: -5, strength: 3 },
  heavy: { ac: 3, cap: 3, check: -3, speed: -10, strength: 5 },
};

// A barding's rules, for the companion: weight is light or heavy.
export function bardingRules(weight) {
  const b = BARDING[weight];
  const { effects, not_encoded } = armorRules({ stat_block: { statistics: { category: 'Barding', strength_requirement: { remastered_value: b.strength } },
    defense: { ac_bonus: { bonus_value: b.ac }, dex_cap: { bonus_cap: b.cap }, check_penalty: { bonus_value: b.check }, speed_penalty: { bonus_value: b.speed } } } });
  return { effects, not_encoded };
}

// What an overlay's barding field gives the record. { weight }, or { by_grade }: a grade's name to its { weight?, effects? }, or
// 'printed', whose grades name their weight and size, "Barding (Light; Small or Medium)". effects: the item's own.
// folds: worn as a saddle until its form is picked. Its companion block is what the companion gets; companion.js reads armor
// (counted for one barding only), fits (the sizes it's for) and folds. Its own effects count on the owner's side, for the companion {for} names.
export function bardingRecord(b, variant) {
  const printed = b.by_grade === 'printed' ? /\((light|heavy); ([^)]+)\)$/i.exec(variant ?? '') : undefined;
  const grade = b.by_grade === undefined ? {} : printed ? { weight: printed[1].toLowerCase() } : b.by_grade[variant];
  const weight = b.weight ?? grade?.weight;
  const { effects, not_encoded } = grade && weight ? bardingRules(weight) : { effects: [], not_encoded: [] };
  return {
    companion: { armor: effects, effects: [...(b.effects ?? []), ...(grade?.effects ?? [])], ...(printed ? { fits: printed[2].split(' or ').map((s) => s.trim()) } : {}), ...(b.folds ? { folds: true } : {}) },
    effects: [...(b.folds ? [] : [{ target: 'companions.{for}.barding', value: 1 }]), ...(b.invested ? [{ target: 'companions.{for}.invested', value: 1 }] : [])],
    not_encoded: grade ? not_encoded : ['Choose a grade: no numbers until one is named'],
  };
}
