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

// "low-light vision, or you gain darkvision if your ancestry already has low-light vision"
const LOW_LIGHT_OR_DARK = { target: 'senses', op: 'add', entry: { id: 'low_light_vision', name: 'Low-Light Vision' }, instead: { has: 'low_light_vision', in: 'ancestry.senses', entry: { id: 'darkvision', name: 'Darkvision' } } };
// The Dragonblood's (Player Core 2 pp. 44-47). Each exemplar's tradition, damage type and breath's save; every breath in the table is a cone.
const DRAGONS = [['Adamantine', 'primal', 'bludgeoning', 'Reflex'], ['Conspirator', 'occult', 'poison', 'Fortitude'], ['Diabolic', 'divine', 'fire', 'Reflex'], ['Empyreal', 'divine', 'spirit', 'Reflex'], ['Fortune', 'arcane', 'force', 'Reflex'],
  ['Horned', 'primal', 'poison', 'Fortitude'], ['Mirage', 'arcane', 'mental', 'Will'], ['Omen', 'occult', 'mental', 'Will']];
const LINEAGES = { arcane: '7bb23d1d-c36e-45f5-8365-810accf638a4', divine: '6533ec77-77ea-4e2c-a008-8c8292c4e5ba', occult: 'f9af50b7-6077-4d29-bf9a-b970e129907c', primal: '22296a57-83b3-4151-9bec-17689a63c148' };
// A lineage's feat takes 1 from the other traditions' nodes, so an exemplar of theirs no longer fits.
const EXEMPLAR_NODES = { ...Object.fromEntries(Object.keys(LINEAGES).map((t) => [`dragonblood.fits.${t}`, { base: 1 }])), 'dragonblood.other_resistance': { base: 0 } };
const DRAGONBLOOD = { DRAGONS, LINEAGES, NODES: EXEMPLAR_NODES, BREATH: '4b1e4ecf-1824-4be7-ab0b-92f4803305b2', FORMIDABLE: 'e8b0d86c-8d7c-4ae7-9401-1514f8268fb2', RESISTANCE: 'e9ed0ee9-ec5a-4596-b0cb-df1e47057038', DEADLY: '7820e4b6-28dc-4dfc-aa6c-1dc842778757' };

export const ANCESTRY_RULES = { SAVES, circumstance, resistance, saves, says, trained, instead, better, afflictions, betterAfflictions, SCENT, DARKVISION, innateSpell, COLD, ADDITIONAL_LORE, replaced, lore, COMBAT_CLIMBER, TERRAIN_STALKER, KHOLO, LIZARDFOLK, RATFOLK, IMPROVED, improves, inPlaceOf, LOW_LIGHT_OR_DARK, DRAGONBLOOD };
