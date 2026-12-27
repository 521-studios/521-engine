// Every overlay in pf2e/records (doc 14 §6), one default export per file. A record is added here by hand, since
// nothing loads code at runtime (test/no-eval.test.js), and goja's bundle reads this list to find the files.
import character from './rules/character.js';

export const OVERLAYS = [character];
