// The Investigator's class features (in its class record, Player Core 2 pp. 102-106), as the Rogue's (class_feature/rogue.js).
import { CASE, STRATAGEM, investigation, orCase } from '../../investigator.js';
import { INT_INSTEAD, UNTRAINED_LEVEL } from '../../modules.js';
import { SKILL_ATTRIBUTES } from '../../rules.js';

const INVESTIGATOR = { name: 'Investigator', entry_id: '62ce08b8-d14d-40d6-a898-954de25c44bb', game_id: '4f26352879a92297042fa5c1154a2b0f', version: '1.0', book: 'Player Core 2', page: 100 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:investigator:${id}`, name, type: 'class_feature', class: INVESTIGATOR, feature: name, ...rest });
const ranks = (value, ...names) => names.map((n) => ({ target: `rank.${n}`, op: 'rank', value }));
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const printed = (id, name) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, printed: true } });
const degree = (save, id, from, to, text) => ({ target: `degrees.saves.${save}`, op: 'add', entry: { id, from, to, text } });
const better = (save, id, text) => degree(save, id, 'success', 'critical_success', text);
const WEAPONS = ['weapons.simple', 'weapons.martial', 'weapons.unarmed'];
const LIGHT = ['armor.light', 'armor.unarmored'];
const MENTAL = ['int', 'wis', 'cha'];
const LESSON = 'This feat must be for an Intelligence-, Wisdom-, or Charisma-based skill, or for the skill you gained from your methodology.';
// Takedown Expert's clubs are in the same lines (feat/investigator.js), while you have the feat.
const reach = (line) => [line('usual'), { ...line('club'), if_on: ['31b7af2a-80ae-4064-beeb-6950fd60bf01'] }];

export default [
  feature('on-the-case', 'On the Case', { effects: [
    // "The exact checks this applies to ... are determined by the GM", so it's on every skill.
    ...['perception', 'skills.*'].flatMap((n) => investigation(n, CASE)),
    says('pursue_a_lead', 'Pursue a Lead', 'You name one detail you’ve identified that you think is part of a larger mystery, then spend 1 minute examining it. The detail is typically either obvious or something you’ve already discovered using Recall Knowledge, Sense Motive, Gather Information, or a similar action. After the minute passes, the GM either confirms there’s a larger mystery or tells you there’s nothing more to learn (the detail is inconsequential or you know all the information already). If there is in fact a larger mystery at play, you can’t Pursue a Lead again for 10 minutes, but you can choose to open an investigation. To do so, define the question at the heart of the mystery, such as “Where has the priceless work of art that was supposed to hang here been taken?” or “Who or what killed this priest?” Work with your GM to refine the question if need be. You can also give your investigation a name to better keep track of it.'),
    says('investigation_bonus', 'Investigation Bonus', 'The exact checks your investigation bonus applies to depend on the actions you use to investigate and are determined by the GM, but checks to investigate are typically Perception checks or skill checks that use Intelligence, Wisdom, or Charisma.'),
    says('active_investigations', 'Active Investigations', 'You can maintain two active investigations at a time. If you Pursue another Lead after that, the case must be different from any of your current investigations (as far as you are aware), and you give up on a current investigation of your choice. Once you’ve given up pursuit of an investigation, you can’t Pursue a Lead into it again until after the next time you make your daily preparations.'),
    says('solving_an_investigation', 'Solving an Investigation', 'If you answer the question at the heart of your investigation, the GM tells you that you’ve done so. You don’t lose the bonus or other benefits until you choose to close the investigation by Pursuing a Lead again or voluntarily Dismissing it. If what you discover points to an even larger mystery, you can work with the GM to adapt the question and name of the investigation to the new information.'),
  ] }),
  // Each Strike says in its data whether a stratagem reaches it (pf2e/strikes.js), and by which attribute it attacks now.
  feature('devise-a-stratagem', 'Devise a Stratagem', { effects: [
    ...[[['dex'], { attribute: 'dex' }], [['str'], { attribute: 'str' }], [['str', 'dex'], { traits: 'finesse', kind: 'melee' }]]
      .flatMap(([of, where]) => reach((stratagem) => ({ target: 'strikes.*.*.attack', compute: INT_INSTEAD, args: { of }, where: { ...where, stratagem }, situation: STRATAGEM }))),
    ...orCase('perception', 'with a skill stratagem'), ...MENTAL.flatMap((attribute) => orCase('skills.*', 'with a skill stratagem', { where: { attribute } })),
    says('devise_a_stratagem', 'Devise a Stratagem [one-action] or [free-action]', 'Frequency: once per round. You assess a foe’s weaknesses in combat and use them to formulate a plan of attack. Choose a creature you can see. You can Devise a Stratagem as a free action if you’re aware that creature could help answer the question at the heart of one of your active investigations. Roll a d20, then decide on an attack stratagem or skill stratagem.'),
    says('attack_stratagem', 'Attack Stratagem', 'If you Strike the chosen creature before the start of your next turn, you must use the result of the d20 roll for your Strike’s attack roll instead of rolling. You make this substitution only for the first Strike you make against the creature this round, not any subsequent ones. When you make this substitution, you can add your Intelligence modifier to your attack roll instead of your Strength or Dexterity modifier, provided you Strike with an agile or finesse melee weapon, an agile or finesse unarmed attack, a ranged weapon (which must be agile or finesse if it’s a melee weapon with the thrown trait), or a sap.'),
    says('skill_stratagem', 'Skill Stratagem', 'You can’t attempt to Strike the target until the start of your next turn. You gain a +1 circumstance bonus to your next Intelligence-, Wisdom-, or Charisma-based skill check or Perception check involving the target before the start of your next turn. If you would gain your Pursue a Lead investigation bonus to such a check, that bonus increases by 1 instead of you gaining the +1 bonus listed.'),
  ] }),
  feature('methodology', 'Methodology', { choices: [{ id: 'methodology', level: 1, from: { type: 'subclass', class: 'investigator', kind: 'methodology' } }] }),
  // "A Strike that adds your Intelligence modifier": the same switch. strategic: how each later die finds it.
  feature('strategic-strike', 'Strategic Strike', { effects: [
    ...reach((stratagem) => ({ target: 'strikes.*.*.damage', op: 'append', id: `strategic_${stratagem}`, value: { count: 1, die: 6, type: 'precision', strategic: true }, where: { stratagem }, situation: STRATAGEM })),
    ...[5, 9, 13, 17].map((level) => ({ target: 'strikes.*.*.damage.*.count', value: 1, level, where: { strategic: true } })),
  ] }),
  // On every skill, since a GM can let any of them Recall Knowledge (Player Core p. 231).
  feature('keen-recollection', 'Keen Recollection', { effects: Object.keys(SKILL_ATTRIBUTES).map((s) => ({ target: `skills.${s}`, compute: UNTRAINED_LEVEL, args: { rank: `rank.skills.${s}` }, bonus_type: 'untrained', situation: 'to Recall Knowledge' })) }),
  // Each published methodology's skill is an Intelligence, Wisdom or Charisma one, so the attributes say it all. skill_attributes is read in pf2e/prerequisites.js.
  feature('skillful-lessons', 'Skillful Lessons', { choices: [3, 5, 7, 9, 11, 13, 15, 17, 19].map((level) => ({ id: `lesson-${level}`, level, feat_kind: 'skill', skill_attributes: MENTAL, text: LESSON,
    from: { type: 'feat', traits: ['skill'], level: { max: level }, access: ['uncommon', 'rare', 'unique'] } })) }),
  feature('weapon-expertise', 'Weapon Expertise', { effects: ranks(2, ...WEAPONS) }),
  feature('vigilant-senses', 'Vigilant Senses', { effects: ranks(3, 'perception') }),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
  feature('fortitude-expertise', 'Fortitude Expertise', { effects: ranks(2, 'saves.fortitude') }),
  // The bonus's +2 is in its own lines (pf2e/investigator.js).
  feature('investigator-expertise', 'Investigator Expertise', { effects: ranks(2, 'class_dc') }),
  feature('deductive-improvisation', 'Deductive Improvisation', { effects: [printed('deductive_improvisation', 'Deductive Improvisation')] }),
  feature('dogged-will', 'Dogged Will', { effects: [...ranks(3, 'saves.will'), better('will', 'dogged-will', 'When you roll a success on a Will save, you get a critical success instead.')] }),
  feature('incredible-senses', 'Incredible Senses', { effects: ranks(4, 'perception') }),
  feature('light-armor-expertise', 'Light Armor Expertise', { effects: ranks(2, ...LIGHT) }),
  feature('weapon-mastery', 'Weapon Mastery', { effects: ranks(3, ...WEAPONS) }),
  feature('greater-weapon-specialization', 'Greater Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 2 }] }),
  feature('savvy-reflexes', 'Savvy Reflexes', { effects: [...ranks(3, 'saves.reflex'), better('reflex', 'savvy-reflexes', 'When you roll a success on a Reflex save, you get a critical success instead.')] }),
  feature('greater-dogged-will', 'Greater Dogged Will', { effects: [...ranks(4, 'saves.will'),
    degree('will', 'greater-dogged-will', 'critical_failure', 'failure', 'When you roll a critical failure on a Will save, you get a failure instead.'),
    says('greater_dogged_will', 'Greater Dogged Will', 'When you fail a Will save against a damaging effect, you take half damage.')] }),
  feature('light-armor-mastery', 'Light Armor Mastery', { effects: ranks(3, ...LIGHT) }),
  feature('master-detective', 'Master Detective', { effects: [...ranks(3, 'class_dc'),
    says('master_detective', 'Master Detective', 'If you enter a new location that includes another clue toward answering the question at the heart of one of your active investigations, the GM informs you of the existence of the clue and its type: an object, person, spell effect, or the like. When you find the clue, the GM informs you that you’ve done so. If there is more than one clue in the location, the GM chooses one to inform you about. When you find any of the clues in that location, the GM informs you that you’ve done so, even if it wasn’t the clue they’d chosen or there are other clues you haven’t found.')] }),
];
