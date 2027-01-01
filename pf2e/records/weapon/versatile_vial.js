// The versatile vial as a bomb (the sidebar on Player Core 2 p. 59, which no published item has), at the highest type you could Craft: lesser,
// moderate from 4th level, greater from 12th, major from 18th. The Toxicologist's deals poison (p. 62).
const vial = (id, type) => ({
  id, repeatable: true,
  effects: [4, 12, 18].flatMap((level, i) => [{ target: 'strikes.{app}.ranged.attack', value: i + 1, bonus_type: 'item', level },
    { target: 'strikes.{app}.ranged.damage.0.count', value: 1, level }, { target: 'strikes.{app}.ranged.damage.1.flat', value: 1, level }, { target: 'strikes.{app}.ranged.splash', value: 1, level }]),
  json: { name: 'Versatile Vial', type: 'weapon', sources: [{ name: 'Player Core 2', page: 59, type: 'source' }], stat_block: {
    traits: [type, 'Alchemical', 'Bomb', 'Consumable', 'Infused', 'Splash'].map((name) => ({ name, type: 'trait' })),
    // Read as any bomb's text is (pf2e/bombs.js).
    text: `The bomb deals 1d6 ${type.toLowerCase()} damage and 1 ${type.toLowerCase()} splash damage.` } },
});

export default [vial('pf2e:alchemy:versatile-vial', 'Acid'), vial('pf2e:alchemy:versatile-vial-poison', 'Poison')];
