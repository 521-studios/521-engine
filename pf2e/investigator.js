// The Investigator's shared parts (fc82.98.6; Player Core 2 pp. 102-103): its switches, and the bonuses its features and feats both give.
export const STRATAGEM = 'with an attack stratagem, on your first Strike against that creature, with the d20 you already rolled';
export const CASE = 'to investigate an active case';
// The investigation bonus, +1 and +2 from 9th level; more: what a skill stratagem or Lie Detector raises it by.
export const investigation = (target, situation, more = 0, rest = {}) => [[1, 1], [2, 9]].map(([value, level]) => ({ target, value: value + more, level, bonus_type: 'circumstance', situation, ...rest }));
// A +1 circumstance bonus that raises the investigation bonus by 1 instead, when that applies too: a switch for each.
export const orCase = (target, situation, rest = {}) => [{ target, value: 1, bonus_type: 'circumstance', situation, ...rest }, ...investigation(target, `${situation}, ${CASE}`, 1, rest)];
