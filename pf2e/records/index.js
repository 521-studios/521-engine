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
import playerCoreHeritages from './heritage/player_core.js';
import climbingAnimal from './heritage/climbing_animal.js';
import flyingAnimal from './heritage/flying_animal.js';
import runningAnimal from './heritage/running_animal.js';
import swimmingAnimal from './heritage/swimming_animal.js';
import awakenedAnimal from './ancestry/awakened_animal.js';
import playerCoreAncestries from './ancestry/player_core.js';
import fist from './weapon/fist.js';
import fistLegacy from './weapon/fist_legacy.js';
import shieldBash from './weapon/shield_bash.js';
import animalAttacks from './weapon/animal_attacks.js';
import heritageAttacks from './weapon/heritage_attacks.js';
import witchsArmaments from './weapon/witchs_armaments.js';
import swimmingAnimalForms from './option/swimming_animal.js';
import fighter from './class/fighter.js';
import fighterFeatures from './class_feature/fighter.js';
import rogue from './class/rogue.js';
import rogueFeatures from './class_feature/rogue.js';
import rackets from './subclass/rackets.js';
import wizard from './class/wizard.js';
import wizardFeatures from './class_feature/wizard.js';
import wizardSubclasses from './subclass/wizard.js';
import bard from './class/bard.js';
import bardFeatures from './class_feature/bard.js';
import muses from './subclass/bard.js';
import cleric from './class/cleric.js';
import clericFeatures from './class_feature/cleric.js';
import doctrines from './subclass/cleric.js';
import clericFeats from './feat/cleric.js';
import witch from './class/witch.js';
import witchFeatures from './class_feature/witch.js';
import witchFeats from './feat/witch.js';
import druid from './class/druid.js';
import druidFeatures from './class_feature/druid.js';
import druidFeats from './feat/druid.js';
import ranger from './class/ranger.js';
import rangerFeatures from './class_feature/ranger.js';
import edges from './subclass/ranger.js';
import rangerFeats from './feat/ranger.js';
import snareFeats from './feat/snares.js';
import familiar from './rules/familiar.js';
import familiarAbilities from './familiar_ability/player_core.js';
import toughness from './feat/toughness.js';
import naturalAmbition from './feat/natural_ambition.js';
import generalAndSkill from './feat/general_and_skill.js';
import fighterHumanElf from './feat/fighter_human_elf.js';
import rogueFeats from './feat/rogue.js';
import wizardFeats from './feat/wizard.js';
import bardFeats from './feat/bard.js';
import noRules from './review/no_rules.js';

export const OVERLAYS = [character, skilledHuman, versatileHuman, ancientElf, arcticElf, cavernElf, seerElf, whisperElf, woodlandElf, aiuvarin, dhampir, ...playerCoreHeritages, ...playerCoreAncestries, ...heritageAttacks, ...witchsArmaments,
  climbingAnimal, flyingAnimal, runningAnimal, swimmingAnimal, awakenedAnimal, fist, fistLegacy, ...shieldBash, ...animalAttacks, ...swimmingAnimalForms,
  fighter, ...fighterFeatures, rogue, ...rogueFeatures, ...rackets, wizard, ...wizardFeatures, ...wizardSubclasses, bard, ...bardFeatures, ...muses, cleric, ...clericFeatures, ...doctrines, ...clericFeats, witch, ...witchFeatures, ...witchFeats, druid, ...druidFeatures, ...druidFeats, ranger, ...rangerFeatures, ...edges, ...rangerFeats, ...snareFeats, familiar, ...familiarAbilities, toughness, naturalAmbition, ...generalAndSkill, ...fighterHumanElf, ...rogueFeats, ...bardFeats, ...wizardFeats];
// Published feats, heritages and subclasses reviewed as needing nothing on the sheet (fc82.39).
export const NO_RULES = noRules;
