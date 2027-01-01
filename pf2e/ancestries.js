// What the heritage and ancestry feat records share (records/heritage, records/feat/ancestry*.js). One export, since every export is a global in goja.
import { ALREADY_TRAINED, HALF_LEVEL_MIN_1, WHEN_NODE } from './modules.js';

const SAVES = ['fortitude', 'reflex', 'will'];
const circumstance = (target, value, when) => ({ target, value, bonus_type: 'circumstance', ...when });
const resistance = (type) => ({ target: `resistances.${type}`, compute: HALF_LEVEL_MIN_1, bonus_type: 'resistance' });
const saves = (value, when) => SAVES.map((s) => circumstance(`saves.${s}`, value, when));
// A benefit with no number, in print's words, among the sheet's abilities.
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const trained = (skill) => ({ target: `rank.skills.${skill}`, op: 'rank', value: 1 });
const instead = (skills, picks) => ({ target: 'feat.{app}.replaced', compute: ALREADY_TRAINED, args: { skills, ...(picks ? { picks } : {}) } });
// "If you roll a success ..., you get a critical success instead", on each of these saves.
const better = (saves, id, text, limit) => saves.map((s) => ({ target: `degrees.saves.${s}`, op: 'add', entry: { id, from: 'success', to: 'critical_success', ...limit, text } }));
const COLD = 'You treat environmental cold effects as if they were one step less extreme (incredible cold becomes extreme, extreme cold becomes severe, and so on).';
// +1 on saves against diseases and poisons, and a success against either that is a critical success: three ancestries' feats and heritages have one or both.
const afflictions = () => ['diseases', 'poisons'].flatMap((against) => saves(1, { against }));
const betterAfflictions = (id, text = 'If you roll a success on a saving throw against a disease or poison, you get a critical success instead.') => ['disease', 'poison'].flatMap((trait) => better(SAVES, `${id}-${trait}`, text, { traits: [trait] }));
const SCENT = { target: 'senses', op: 'add', entry: { id: 'scent', name: 'Scent', acuity: 'imprecise', range: 30 } };
const DARKVISION = { target: 'senses', op: 'add', entry: { id: 'darkvision', name: 'Darkvision' } };
// A cantrip print names, as an innate spell at will; more: { rank } for a spell once a day.
const innateSpell = (name, tradition, aonid, entry_id, game_id, more = { cantrip: true }) => ({ target: 'spells.innate', op: 'add', entry: { id: `${tradition}:${name.replaceAll(' ', '_')}`, name, tradition, ...more, aonid, ref: { game_id, entry_id, version: '1.0' } } });
const ADDITIONAL_LORE = { name: 'Additional Lore', entry_id: '63c799b2-0e41-44e5-b6e1-59fcb03c5e6f', game_id: '6af843f7788d851183d91f86ac158532', version: '1.0', book: 'Player Core', page: 252 };

// "You gain the trained proficiency rank in … If you would automatically become trained in one of those skills …, you instead
// become trained in a skill of your choice": Elven Lore's rule, which takes the place of the class's (Player Core p. 92).
// already: "if you were already trained" counts the class's free picks too, as Ranger Dedication's does.
const replaced = (skills, { already = false, text } = {}) => ({
  nodes: { 'feat.{app}.replaced': { base: 0 } },
  effects: [...skills.map(trained), instead(skills, already)],
  choices: [{ id: 'skill', level: 1, count: { node: 'feat.{app}.replaced' }, distinct: true, from: { list: 'skills' }, new: 'skill',
    text: text ?? `If you ${already ? 'were already' : 'would automatically become'} trained in ${skills.length > 1 ? 'one of those skills' : 'that skill'} (from your background or class, for example), you instead become trained in a skill of your choice.`,
    effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1 }] }],
});
const lore = (entry_id, skills, value, name, text) => ({ entry_id, ...replaced(skills, { text }),
  grants: [{ id: 'additional-lore', level: 1, feat_kind: 'bonus', answers: { lore: { value, name } }, ref: ADDITIONAL_LORE }] });

const COMBAT_CLIMBER = { id: 'combat-climber', level: 1, feat_kind: 'bonus', ref: { name: 'Combat Climber', entry_id: '688af897-6419-462a-9f05-5ea5f5d7ca93', game_id: '4edd4477c372dc0091e2a47b7a62489d', version: '1.0', book: 'Player Core', page: 253 } };
const TERRAIN_STALKER = { id: 'terrain-stalker', level: 1, feat_kind: 'bonus', ref: { name: 'Terrain Stalker', entry_id: '84c914c1-11c9-448f-b0a2-a49188e14750', game_id: '679d2596d7bd5a7351d162b7fc26a887', version: '1.0', book: 'Player Core', page: 263 } };
// The ancestries whose own attack a feat of theirs improves, so it does nothing for someone who has the feat another way (Adopted Ancestry).
const KHOLO = 'c981d36c-9576-4c12-824e-3553a53bdc73';
const LIZARDFOLK = 'fd09fc29-400e-4819-b902-7eff87ace699';
const RATFOLK = '83c95d6c-ac8b-4167-ba62-c5656eb91e53';
// A feat whose attack takes the place of its ancestry's own. The marker is on no {app} node, so crossing out the feat drops it; the attack's own line
// (inPlaceOf) hides the ancestry's, so crossing out the attack gives that one back.
const IMPROVED = 'ancestry.improved_attack';
const improves = (ancestry) => ({ target: IMPROVED, value: 1, if_on: [ancestry] });
const inPlaceOf = (node) => ({ effects: [{ target: node, compute: WHEN_NODE, args: { node: IMPROVED, value: -1 } }] });

export const ANCESTRY_RULES = { SAVES, circumstance, resistance, saves, says, trained, instead, better, afflictions, betterAfflictions, SCENT, DARKVISION, innateSpell, COLD, ADDITIONAL_LORE, replaced, lore, COMBAT_CLIMBER, TERRAIN_STALKER, KHOLO, LIZARDFOLK, RATFOLK, IMPROVED, improves, inPlaceOf };
