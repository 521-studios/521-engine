// Vetted compute modules, keyed by cmp:<first 12 hex of the sha256 of the function's source>
// (test/pf2e-modules.test.js checks the ids).

// HP follows Con: a creature's HP holds Con x level (Devon, 2026-12-22).
const conTimesLevel = ({ graph }) => graph.resolve('attributes.con') * graph.resolve('rules_level');

export const MODULES = { 'cmp:082031233884': conTimesLevel };
export const HP_CON_SHARE = 'cmp:082031233884';
