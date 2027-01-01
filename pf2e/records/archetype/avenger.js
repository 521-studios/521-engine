// The Avenger, a Rogue's class archetype (War of Immortals p. 58, fc82.66), as the Vindicator (vindicator.js). What its racket gives is on
// the racket (subclass/rackets.js), and what the deity's favored weapon does is with the deity's (pf2e/records.js).
const ref = (name, entry_id, game_id, page) => ({ name, entry_id, game_id, version: '1.0', book: 'War of Immortals', page });
const TRAINS = ['intimidation', 'religion']; // with Stealth, which the Rogue has

export default [{
  entry_id: 'f0294fd5-d3cd-47ea-8fad-16078c02feaa', ends_with_parent: true,
  drops: [{ name: 'Surprise Attack', grant: 'surprise-attack' }],
  // "You must choose the avenger racket", and "You must select Avenger Dedication as your 2nd-level class feat".
  fixes: [
    { id: 'racket', slot: 'rogues-racket/racket', ref: ref('Avenger', '943f24e2-1d20-452b-8355-5ce0eb32f043', '3eb004698973c8bf1a9e0c8f4a741901', 58) },
    { id: 'dedication', slot: 'rogue-feat-2', ref: ref('Avenger Dedication', 'd8d65127-99c8-4378-81f5-6b271164dbbe', '27132a9cebe6b5bb3af6bffe4867b662', 58) },
  ],
  // "a deity to be a follower of": print gives no sanctification, as it does the Vindicator.
  choices: [{ id: 'deity', level: 1, from: { type: 'deity' }, without: { effects: ['traits', 'abilities.automatic:sanctification'], choices: ['sanctification'], lines: ': its divine sanctification: ' }, text: 'You must choose a deity to be a follower of.' }],
  // The class's own, declared again for an Avenger someone puts on another class.
  nodes: { 'rogue.avenger': { list: true }, ...Object.fromEntries(TRAINS.map((s) => [`class.rogue.trains.${s}`, { base: 0 }])) },
  effects: [
    ...TRAINS.flatMap((s) => [{ target: `rank.skills.${s}`, op: 'rank', value: 1 }, { target: `skills.class_trains.${s}`, value: 1 }, { target: `class.rogue.trains.${s}`, value: 1 }]),
    // "3 plus your Intelligence modifier, instead of" the Rogue's 7.
    { target: 'class.*.skill_slots', value: -4, where: { class: 'rogue' } },
    { target: 'rogue.avenger', op: 'add', entry: { id: 'avenger', name: 'Avenger' } },
  ],
  grants: [{ id: 'hunt-prey', level: 1, ref: { id: 'pf2e:class-feature:ranger:hunt-prey' } }],
},
  // Shadow of Death, p. 59 (fc82.93); its other later feats are in review/no_rules.js.
  { entry_id: '58b18b4d-d574-4d4f-94df-13f2221ff96c', not_encoded: ['Shadow of Death: "Strikes you make with your deity’s favored weapon against a creature with the doomed condition have the death trait, causing the target to be instantly killed when reduced to 0 Hit Points. When killed in this way, attempts to communicate with it, return it to life, turn it into an undead, or otherwise disturb its afterlife fail unless the effect’s counteract rank is higher than half your level when you killed the creature (rounded up), or originates from an artifact or a deity." Not on the sheet'] },
];
