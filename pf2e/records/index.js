// Every overlay in pf2e/records (doc 14 §6), one default export per file. A record is added here by hand, since
// nothing loads code at runtime (test/no-eval.test.js), and goja's bundle reads this list to find the files.
import character from './rules/character.js';
import skilledHuman from './heritage/skilled_human.js';
import versatileHuman from './heritage/versatile_human.js';
import ancientElf from './heritage/ancient_elf.js';
import arcticElf from './heritage/arctic_elf.js';
import cavernElf from './heritage/cavern_elf.js';
import seerElf from './heritage/seer_elf.js';
import whisperElf from './heritage/whisper_elf.js';
import woodlandElf from './heritage/woodland_elf.js';
import aiuvarin from './heritage/aiuvarin.js';
import dhampir from './heritage/dhampir.js';

export const OVERLAYS = [character, skilledHuman, versatileHuman, ancientElf, arcticElf, cavernElf, seerElf, whisperElf, woodlandElf, aiuvarin, dhampir];
