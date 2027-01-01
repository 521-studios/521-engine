// A familiar (Player Core p. 212): "You gain the Pet general feat, except that your pet has special abilities." What gives one
// grants this record; pf2e/familiar.js writes character.familiar from it. The Pet feat's own (p. 259) is made from it below, with nodes
// of its own under pet., since you can have both.
import { asPet, FAMILIAR, FAMILIAR_ABILITIES, FAMILIAR_FORMS, PET, SPECIFIC_FEWER } from '../../rules.js';

const add = (list, id, name) => ({ target: `familiar.${list}`, op: 'add', entry: { id, name } });
const familiar = {
  id: FAMILIAR.id, name: 'Familiar', type: 'familiar', ends_with_parent: true, source: { book: 'Player Core', page: 212 },
  nodes: {
    ...FAMILIAR_ABILITIES, ...SPECIFIC_FEWER, ...FAMILIAR_FORMS,
    // Those (once, however many sources: root stacking) and any a feat adds beside the pool (Leshy Familiar Secrets).
    'familiar.abilities_per_day': { base: 0 },
    // Abilities it always has, beside the picks (a patron's).
    'familiar.fixed': { list: true },
    ...Object.fromEntries(['traits', 'senses', 'languages', 'skills', 'resistances', 'immunities', 'weaknesses', 'specific'].map((l) => [`familiar.${l}`, { list: true }])),
    'familiar.hp_per_level': { base: 5 }, 'familiar.extra_hp': { base: 0 }, 'familiar.intelligence': { base: 0 }, 'familiar.low_ac': { base: 0 }, 'familiar.all_languages': { base: 0 }, 'familiar.resistance_types': { base: 2 }, 'familiar.greater_resistance': { base: 0 }, 'familiar.major_resistance': { base: 0 }, 'familiar.trait_changes': { base: 0 }, 'familiar.amphibious': { base: 0 }, 'familiar.aquatic': { base: 0 },
    'familiar.speed.land': { base: 25 }, ...Object.fromEntries(['swim', 'climb', 'fly', 'burrow'].map((s) => [`familiar.speed.${s}`, { base: 0 }])),
  },
  effects: [{ target: 'familiar.abilities_per_day', from: 'familiar.abilities', bonus_type: 'familiar_abilities' }, add('traits', 'minion', 'Minion'), add('traits', 'animal', 'Animal'), add('senses', 'low_light_vision', 'Low-Light Vision'),
    { target: 'familiar.fixed', op: 'add', entry: { id: 'pet', name: 'Pet', text: "It has the minion trait, meaning it gains 2 actions during your turn if you use the Command an Animal action to command it; this replaces the usual effects of Command an Animal, and you don't need to attempt a Nature check. A pet can't make Strikes. It doesn't have or use its own attribute modifiers and can never benefit from item bonuses." } },
    { target: 'familiar.fixed', op: 'add', entry: { id: 'communication', name: 'Communication', text: "Your familiar can communicate empathically with you as long as it's within 1 mile of you, sharing emotions. It doesn't understand or speak languages normally, but it can gain speech from a familiar ability." } }],
  choices: [
    // What you call it and what it is, in your words: a pick's name.
    { id: 'name', level: 1, optional: true, effects: [] },
    { id: 'animal', level: 1, optional: true, effects: [] },
    { id: 'form', level: 1, optional: true, text: 'You can choose to instead have an aquatic pet, which breathes in water instead of air and has the aquatic trait, no land Speed, and a swim Speed of 25 feet.',
      options: [{ id: 'land', name: 'Land' }, { id: 'aquatic', name: 'Aquatic', effects: [add('traits', 'aquatic', 'Aquatic'), { target: 'familiar.speed.land', value: -25 }, { target: 'familiar.speed.swim', value: 25, bonus_type: 'speed' }, { target: 'familiar.aquatic', value: 1 }] }] },
    { id: 'specific', level: 1, optional: true, from: { type: 'specific_familiar', access: ['uncommon', 'rare'] },
      text: "Any character can gain a specific familiar so long as they already have a familiar with at least the required number of abilities. Once you've selected a specific familiar, you can't change it without losing your familiar. You can never swap out any of its granted or unique abilities. If your familiar gains more abilities than are necessary for that specific familiar, you can use the remaining abilities to select familiar and master abilities as normal." },
    { id: 'abilities', level: 1, daily: true, pool: 'familiar.abilities', from: { type: 'familiar_ability', not_traits: ['leshy_familiar', 'leshy_familiar_older', 'elemental_familiar'] },
      text: "If your pet is an animal that naturally has one of these abilities (for instance, an owl has a fly Speed), you must select that ability. Your pet can't be an animal that naturally has more pet abilities than the maximum. You can't swap out abilities that are innate to your familiar. For example, you couldn't choose not to give a raven familiar flying." },
  ],
};

const pet = asPet(familiar);
const familiarOnly = (e) => e.target === 'pet.abilities_per_day' || e.entry?.id === 'communication';
export default [familiar, { ...pet, id: PET.id, name: 'Pet', source: { book: 'Player Core', page: 259 }, effects: pet.effects.filter((e) => !familiarOnly(e)), choices: pet.choices.filter((c) => !['abilities', 'specific'].includes(c.id)) }];
