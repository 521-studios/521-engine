// Swimming Animal (Howl of the Wild p. 24): "Choose if you are aquatic or water-dwelling." Each is a record of our own,
// since print gives each option its own trait, Speeds and choice.
const add = (target, id, name) => ({ target, op: 'add', entry: { id, name } });
const source = { book: 'Howl of the Wild', page: 24 };

export default [
  {
    id: 'pf2e:option:swimming-animal:aquatic', name: 'Aquatic', type: 'option', traits: ['swimming_animal'], source,
    effects: [add('traits', 'aquatic', 'Aquatic'), { target: 'speed.swim', value: 30, bonus_type: 'speed' }],
    not_encoded: ["The aquatic trait: you breathe water but not air, and your bludgeoning and slashing unarmed Strikes don't take the usual –2 penalty for being underwater."],
  },
  {
    id: 'pf2e:option:swimming-animal:water-dwelling', name: 'Water-dwelling', type: 'option', traits: ['swimming_animal'], source,
    // "if you can move on land, you have base Speed of 20 feet": the player says whether it can.
    nodes: { 'option.{app}.land.yes': { base: 20 }, 'option.{app}.land.no': { base: 0 } },
    effects: [{ target: 'speed.swim', value: 20, bonus_type: 'speed' }],
    choices: [{ id: 'land', level: 1, options: ['yes', 'no'], text: 'Can you move on land?', effects: [{ target: 'speed', from: 'option.{app}.land.{pick}', bonus_type: 'speed' }] }],
    not_encoded: ['You can hold your breath underwater for 10 minutes before needing air.'],
  },
];
