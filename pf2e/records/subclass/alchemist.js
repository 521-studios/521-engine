// The Alchemist's research fields (Player Core 2 pp. 61-62): their formulas and numbers. Their text is read from print (fieldRules in pf2e/records.js).
import { FORMULAS } from '../../alchemy.js';
import { HALF } from '../../modules.js';
import { FIELD_TEXT_ONLY } from '../../rules.js';

const field = (entry_id, name, text, traits, rest = {}) => ({ entry_id, encodes: [FIELD_TEXT_ONLY(name)], choices: [FORMULAS('formulas', 2, text, traits)], ...rest });

export default [
  // "splash damage equal to your Intelligence modifier (minimum 1) instead of the normal amount", on any bomb with the splash trait.
  field('4e22b5a4-453e-4a35-b939-0956e872ceb6', 'Bomber', 'Two common 1st-level alchemical bombs.', ['bomb'], {
    grants: ['cold', 'electricity', 'fire'].map((type) => ({ id: `versatile-vial-${type}`, level: 1, shown_while: 'alchemy.bomber_vials', ref: { id: `pf2e:alchemy:versatile-vial-${type}` } })), effects: [{ target: 'alchemy.bomber_vials', value: 1 }, { target: 'alchemy.splash', value: 1, level: 5 }] }),
  field('914a6a2e-4ebf-426a-bdb7-5f8127c5c997', 'Chirurgeon', 'Two common 1st-level alchemical elixirs with the healing trait.', ['elixir', 'healing'], { effects: [{ target: 'alchemy.crafting_for_medicine', value: 1 },
    // "use your Crafting modifier in place of your Medicine modifier for all Medicine checks": you can, so the higher of the two. Paizo's clarification, on Archives of Nethys 2027-01-01: "You can apply any
    // bonus that would affect either your Crafting modifier or Medicine modifier to the check", and the same for penalties.
    { target: 'skills.medicine', stands_in: 'skills.crafting', swaps: ['ability', 'proficiency', 'untrained'] }] }),
  field('7bcf7f09-50f5-4c1c-870d-3ba42764b61c', 'Mutagenist', 'Two common 1st-level alchemical mutagens.', ['mutagen'], { nodes: { 'alchemy.int_floor': { base: 0, data: { min: 0 } } }, effects: [{ target: 'alchemy.int_floor', from: 'attributes.int' },
    { target: 'alchemy.mutagen_hp', from: 'alchemy.int_floor' }, { target: 'alchemy.mutagen_hp', compute: HALF, args: { node: 'level' } }, { target: 'alchemy.two_mutagens', value: 1, level: 13 }] }),
  field('254c6063-036a-4275-aa60-6134004ea1fc', 'Toxicologist', 'Two common 1st-level alchemical poisons.', ['poison'], {
    grants: [{ id: 'versatile-vial', level: 1, shown_while: 'alchemy.poison_vial', ref: { id: 'pf2e:alchemy:versatile-vial-poison' } }],
    effects: [{ target: 'alchemy.acid_vial', value: -1 }, { target: 'alchemy.poison_vial', value: 1 }, { target: 'resistances.poison', compute: HALF, args: { node: 'level' }, bonus_type: 'resistance', level: 5 }] }),
];
