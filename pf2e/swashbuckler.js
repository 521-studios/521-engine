// What the Swashbuckler's records share (fc82.98.8, Player Core 2 pp. 158-166): its switches, and which Strikes precise strike reaches.
export const PANACHE = 'while you have panache';
export const FINISHER = 'as part of a finisher';
export const BRAVADO = 'with the bravado trait, in a combat encounter';
export const EXPLORING = 'with the bravado trait, in exploration';
const FLYING_BLADE = '2977cc94-c564-4534-bcb6-f020fd90af34';
// A line for an agile or finesse melee weapon or unarmed attack, and with Flying Blade a thrown weapon that's agile or finesse (a Strike's data.precise, pf2e/strikes.js).
export const precise = (line) => [line({ precise: 'melee' }), { ...line({ precise: 'thrown' }), if_on: [FLYING_BLADE] }];
