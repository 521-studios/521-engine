// The Investigator's methodologies (Player Core 2 pp. 103-104): what each trains and gives. Their text and actions are read from print (methodologyRules in pf2e/records.js).
import { ALCHEMICAL_CRAFTING, FORMULAS, LATER_FORMULAS, LEARNED_FORMULAS, VIAL } from '../../alchemy.js';
import { FIELD_TEXT_ONLY } from '../../rules.js';

const trains = (s) => [{ target: `rank.skills.${s}`, op: 'rank', value: 1 }, { target: `skills.class_trains.${s}`, value: 1 }, { target: `class.investigator.trains.${s}`, value: 1 }];
const methodology = (entry_id, name, rest) => ({ entry_id, encodes: [FIELD_TEXT_ONLY(name)], ...rest });
const feat = (id, feat_kind, name, entry_id, game_id, book, page) => ({ id, level: 1, feat_kind, ref: { name, entry_id, game_id, version: '1.0', book, page } });
// An elixir has the trait (Egg Cream Fizz is listed as food) or is listed as one (Hydra Mutagen's data lacks the trait).
const ELIXIR_OR_TOOL = [{ traits: ['elixir'] }, { kind: 'alchemical_elixirs' }, { kind: 'alchemical_tools' }];
const narrowed = (choice, text) => ({ ...choice, text, from: { ...choice.from, any: ELIXIR_OR_TOOL } });

export default [
  // Each level's formula is one; Alchemical Discoveries (feat/investigator.js) makes it two.
  methodology('5e42eed5-3899-4420-ab1d-359d7ee02a52', 'Alchemical Sciences', {
    nodes: { 'feat.{app}.formulas': { base: 0 }, 'investigator.more_formulas': { base: 0 } },
    effects: [...trains('crafting'), { target: 'alchemy.vials', from: 'attributes.int' },
      ...Array.from({ length: 19 }, (_, i) => ({ target: 'feat.{app}.formulas', value: 1, level: i + 2 })), { target: 'feat.{app}.formulas', from: 'investigator.more_formulas' }],
    grants: [ALCHEMICAL_CRAFTING, VIAL],
    choices: [narrowed(FORMULAS('formulas', 2), 'Two common 1st-level alchemical items, which must be elixirs or tools.'),
      narrowed(LATER_FORMULAS, 'One common alchemical elixir or alchemical tool for each level after 1st, of any level you can create.'), LEARNED_FORMULAS] }),
  methodology('87febfc6-1906-4f5b-8ff1-21264099523c', 'Empiricism', {
    // Every Lore is an Intelligence-based skill too.
    choices: [{ id: 'skill', level: 1, options: ['arcana', 'crafting', 'occultism', 'society'].map((s) => ({ id: s, effects: trains(s).slice(1) })), new: 'skill', made: 'skill', effects: trains('{pick}').slice(0, 1), text: 'You are trained in one Intelligence-based skill of your choice.' }],
    grants: [feat('thats-odd', 'class', "That's Odd", '59c9220a-e47c-4dfe-8eea-ddc3178d9ff1', '30e35053315daa6eb5cc938973ac2adf', 'Player Core 2', 107)] }),
  methodology('e16917fd-e0ff-442d-aea4-70c3aaf2023c', 'Forensic Medicine', { effects: trains('medicine'),
    grants: [feat('forensic-acumen', 'skill', 'Forensic Acumen', 'a48fc61d-d6e1-4a4a-bfee-26b0c754bb91', '32af8612c51415a0be6d4b947f285ca6', 'Player Core 2', 230),
      feat('battle-medicine', 'skill', 'Battle Medicine', '8c22c741-a4d8-42f0-93d3-2cc5f179295b', 'd12ec0bbc08f5d2f399bfc49b992c989', 'Player Core', 253)] }),
  methodology('7c9f66c7-a227-4f7c-8e8b-d413327abbc8', 'Interrogation', { effects: trains('diplomacy'),
    grants: [feat('no-cause-for-alarm', 'skill', 'No Cause for Alarm', '05ef042b-4d41-4ba4-be88-ff1c882a6eef', 'f38491aa17fdf10023563a448a1eb48a', 'Player Core', 259)] }),
];
