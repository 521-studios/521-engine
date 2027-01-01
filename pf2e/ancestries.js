// What the heritage and ancestry feat records share (records/heritage, records/feat/ancestry*.js). One export, since every export is a global in goja.
import { ALREADY_TRAINED, HALF_LEVEL_MIN_1 } from './modules.js';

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
// A cantrip print names, as an innate spell at will.
const innateSpell = (name, tradition, aonid, entry_id, game_id) => ({ target: 'spells.innate', op: 'add', entry: { id: `${tradition}:${name.replaceAll(' ', '_')}`, name, tradition, cantrip: true, aonid, ref: { game_id, entry_id, version: '1.0' } } });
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
const lore = (entry_id, skills, value, name) => ({ entry_id, ...replaced(skills),
  grants: [{ id: 'additional-lore', level: 1, feat_kind: 'bonus', answers: { lore: { value, name } }, ref: ADDITIONAL_LORE }] });

export const ANCESTRY_RULES = { SAVES, circumstance, resistance, saves, says, trained, instead, better, innateSpell, COLD, ADDITIONAL_LORE, replaced, lore };
