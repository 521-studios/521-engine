// Vetted compute modules, keyed by cmp:<first 12 hex of the sha256 of the function's source>
// (test/pf2e-modules.test.js checks the ids).

// HP follows Con: a creature's HP holds Con x level.
const conTimesLevel = ({ graph }) => graph.resolve('attributes.con') * graph.resolve('rules_level');

// Drained (Player Core p. 443): max HP down by level (minimum 1) times the drained value.
const drainedHp = ({ graph }) => -Math.max(1, graph.resolve('rules_level')) * graph.resolve('conditions.drained');

// A character's proficiency bonus (Player Core p. 13): 2 per rank plus level when trained, else 0. One module serves
// every ranked number: the effect names its rank node in args (doc 14 §2).
const proficiency = ({ graph, args }) => {
  const r = graph.resolve(args.rank);
  return r > 0 ? 2 * r + graph.resolve('level') : 0;
};

export const MODULES = { 'cmp:082031233884': conTimesLevel, 'cmp:fa8096a61188': drainedHp, 'cmp:19c6dca4defd': proficiency };
export const HP_CON_SHARE = 'cmp:082031233884';
export const DRAINED_HP = 'cmp:fa8096a61188';
export const PROFICIENCY = 'cmp:19c6dca4defd';
