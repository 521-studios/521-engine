// What a companion's support benefit adds to its owner's Strikes, and a few types' to its owner's attack rolls, saves or AC (fc82.76; Player Core pp. 207-211, Core Rulebook pp. 215-217, and the other books' types, fc82.83), behind one
// switch. When it counts (in its reach, while riding it) is in the printed benefit, character.companions' support_benefit. The other
// types' benefits change only the foe, an ally or where you stand, or give damage of no type (the zombies') or a die that grows (the gray
// bladeling), so they're that text alone.
import { PER_DIE, WHEN_NODE } from '../../modules.js';

const situation = 'while your companion supports you';
// "If your bear is nimble or savage, the slashing damage increases to 2d8": one die more, however many of the two it is.
// ponytail: with two companions (marked), an advanced one's extra die goes to both; Beastmaster needs a node for each.
const dice = (entry_id, ...values) => ({ entry_id, ends_with_parent: true, nodes: { 'companions.advanced': { base: 0, data: { max: 1 } } }, effects: [
  ...values.flatMap((value, i) => [{ target: 'strikes.*.*.damage', op: 'append', ...(i ? { id: value.type } : {}), value: { count: 1, ...value }, situation },
    { target: `strikes.*.*.damage.${entry_id}@{app}${i ? `#${value.type}` : ''}.count`, compute: WHEN_NODE, args: { node: 'companions.advanced', value: 1 } }]),
] });
const charge = (by, more) => ({ target: 'strikes.*.*.damage.0.flat', where: { kind: 'melee', main: true, ...more }, compute: PER_DIE, args: { by }, bonus_type: 'circumstance', situation });

const you = (entry_id, ...effects) => ({ entry_id, ends_with_parent: true, ...(effects.some((e) => e.args) ? { nodes: { 'companions.advanced': { base: 0, data: { max: 1 } } } } : {}), effects: effects.map((e) => ({ bonus_type: 'circumstance', situation, ...e })) });

export default [
  // A bonus of your own: the capybara's and the draft lizard's on your next attack roll, the griffon's, and the cragstone bear's while it's
  // adjacent, +2 "if your bear is nimble or savage".
  ...['14385514-989f-4507-a123-0498d9beb1fb', 'fca9dce1-ccfe-4d23-ab77-69b994212047'].map((entry_id) => you(entry_id, { target: 'strikes.*.*.attack', value: 1 })),
  you('0152a968-906d-4845-85eb-8ddd8571cb17', ...['fortitude', 'reflex', 'will'].map((s) => ({ target: `saves.${s}`, value: 2, situation: `${situation}, against emotion effects` }))),
  you('31aa2335-af7d-4b04-9389-0a56721da2b8', { target: 'ac', value: 1 }, { target: 'ac', compute: WHEN_NODE, args: { node: 'companions.advanced', value: 2 } }),
  dice('d61c0579-1a16-4800-a738-620439ac9f46', { die: 8, type: 'slashing', notes: 'from your bear' }),
  dice('702730d2-44d2-4078-989e-2eb9d0611cd3', { die: 4, type: 'bleed', persistent: true }),
  dice('1158745a-4a67-4abd-86c9-96b1985cc773', { die: 6, type: 'bleed', persistent: true }),
  dice('07655871-ac3d-4ca5-9349-c3471e475cb3', { die: 4, type: 'fire', notes: 'from your drake' }),
  dice('fd9854fb-0e7f-40b4-89d1-b31c428ca15e', { die: 6, type: 'poison', persistent: true }),
  dice('394d9d7e-c5b8-4317-919c-1be70624a71a', { die: 8, type: 'slashing', notes: 'from your shark, if the Strike deals slashing or piercing damage' }),
  // The other books'.
  dice('0f2a4ac1-fe7b-4fc0-b7e3-d96104383b82', { die: 6, type: 'bleed', persistent: true }), // boar
  dice('80992825-4b01-4cb5-8369-ab8e6d3c0515', { die: 4, type: 'fire', notes: 'from your drake' }), // riding drake
  dice('25e1c220-d1ac-42f1-ae3c-8f656272937d', { die: 6, type: 'poison', persistent: true }), // scorpion
  dice('c642eace-ccec-4f75-9254-2cf830adc950', { die: 8, type: 'slashing', notes: 'from your shark, if the Strike deals slashing or piercing damage' }), // shark
  dice('5a340f8b-bb04-4916-b808-ceaea0d7c43d', { die: 8, type: 'slashing', notes: 'from your bear' }), // bear
  dice('ee91107b-1ac4-4b0b-8324-330ada81b88a', { die: 4, type: 'bleed', persistent: true }), // bird
  dice('663a2fb1-13bc-4326-a06c-2093bc2cc93b', { die: 6, type: 'bleed', persistent: true }), // vampiric animal
  dice('8bda711d-e300-4b6e-a333-95a67ca15137', { die: 4, type: 'bludgeoning', notes: 'from your dragonet' }), // riding dragonet
  dice('e3aef964-f30a-489e-a820-0be315567be7', { die: 6, type: 'bleed', persistent: true }), // pangolin
  dice('7c0ab752-561a-4218-b997-5d7a96cdd16e', { die: 6, type: 'bleed', persistent: true }), // antelope
  dice('dc088b7f-5d19-43e2-930b-4b723436aa17', { die: 6, type: 'mental', notes: 'from your shotalashu' }), // shotalashu
  dice('35b44378-d68c-4893-a3c8-0aada7687b5f', { die: 8, type: 'bleed', persistent: true, notes: 'if the creature is prone' }), // triceratops
  dice('e727b38a-a676-43f2-8257-fd50168566b7', { die: 6, type: 'bludgeoning', notes: 'from your undead hand' }), // undead hand
  dice('ecc4420e-1233-423b-bddc-a22efd1a7eb3', { die: 4, type: 'bludgeoning', notes: 'from your zombie mount' }), // zombie mount
  dice('b243d530-11bf-4efb-9b16-9e12c7a12c9c', { die: 6, type: 'poison', persistent: true }), // wyvern
  dice('9a258c02-bf1b-4820-9013-44b3cc24ea3c', { die: 6, type: 'fire', persistent: true }), // fire elemental
  dice('e846bcb4-4586-481e-a144-b7bdd837bbf2', { die: 6, type: 'bleed', persistent: true }), // metal elemental
  dice('c882e529-d4bd-4509-a256-9b5f6cd61378', { die: 8, type: 'bludgeoning', notes: 'from your keulia, if the Strike deals physical damage' }), // keulia
  dice('c33750e3-dbee-4657-8435-f3dfdba1a361', { die: 6, type: 'poison', persistent: true }), // hermit krait
  dice('68384f2b-6bf9-4b7d-a602-998f5b264db2', { die: 4, type: 'piercing', notes: 'from your Ulgrem-Lurann' }, { die: 4, type: 'electricity', notes: 'from your Ulgrem-Lurann' }),
  // The horse: "a circumstance bonus to damage for that Strike equal to twice the number of weapon damage dice. If your weapon already
  // has the jousting weapon trait, increase the trait's damage bonus by 2 per die instead": 1 a die with the trait, so 3.
  // The older horse, the hippocampus and the hippogriff have it too.
  ...['65182e45-6bd3-47f4-9df0-a10f315d835a', '170c268a-b933-405d-b765-7c119418869d', 'e7234d00-d847-4ae2-ad30-c5e6afcc8e82', 'caa49a26-c899-445d-a90a-2c9e39e58095'].map((entry_id) => ({ entry_id, ends_with_parent: true, effects: [charge(2), charge(3, { traits: 'jousting' })] })),
];
