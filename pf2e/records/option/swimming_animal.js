// Swimming Animal (Howl of the Wild p. 24): "Choose if you are aquatic or water-dwelling." Each is a record of our own,
// since print gives each option its own trait, Speeds and choice.
const add = (target, id, name) => ({ target, op: 'add', entry: { id, name } });
const source = { book: 'Howl of the Wild', page: 24 };

export default [
  {
    id: 'pf2e:option:swimming-animal:aquatic', name: 'Aquatic', type: 'option', traits: ['swimming_animal'], source,
    // The trait is the rule, so it carries its link (Player Core's aquatic trait, fc82.14).
    effects: [{ target: 'traits', op: 'add', entry: { id: 'aquatic', name: 'Aquatic', aonid: 533, game_id: '978beb291b7b1c2b3bd65e46fa769e12', entry_id: '39079c38-3252-4884-b6fd-ca734419be16' } },
      { target: 'speed.swim', value: 30, bonus_type: 'speed' }],
  },
  {
    id: 'pf2e:option:swimming-animal:water-dwelling', name: 'Water-dwelling', type: 'option', traits: ['swimming_animal'], source,
    // "if you can move on land, you have base Speed of 20 feet": the player says whether it can.
    nodes: { 'option.{app}.land.yes': { base: 20 }, 'option.{app}.land.no': { base: 0 } },
    effects: [{ target: 'speed.swim', value: 20, bonus_type: 'speed' },
      { target: 'abilities.automatic', op: 'add', entry: { id: 'water_dwelling', name: 'Water-dwelling', text: 'You can hold your breath underwater for 10 minutes before needing air.' } }],
    choices: [{ id: 'land', level: 1, options: ['yes', 'no'], text: 'Can you move on land?', effects: [{ target: 'speed', from: 'option.{app}.land.{pick}', bonus_type: 'speed' }] }],
  },
];
