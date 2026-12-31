// The Vindicator, a Ranger's class archetype (War of Immortals p. 64, fc82.66; 521-Architect's docs/architecture/companions-snares-archetypes.md
// §3). drops are the parts of the class it replaces and fixes the answers it gives (src/build.js).
const rank = (n, value, level) => ({ target: `rank.${n}`, op: 'rank', value, ...(level ? { level } : {}) });
const ref = (name, entry_id, game_id) => ({ name, entry_id, game_id, version: '1.0', book: 'War of Immortals', page: 64 });

export default [
  { entry_id: '0c8a8f0e-36c6-449a-b26b-7cc0e80f6897', ends_with_parent: true,
    drops: [
      { name: 'Nature', effects: ['rank.skills.nature', 'skills.class_trains.nature', 'class.ranger.trains.nature'] },
      { name: 'Trackless Journey', grant: 'trackless-journey' },
    ],
    // "You must choose the vindication edge", and "You must select Vindicator Dedication as your 2nd-level class feat".
    fixes: [
      { id: 'edge', slot: 'hunters-edge/edge', ref: ref('Vindication', '6fe8a375-5e72-4104-bd38-8cfc5b855416', '29565ba8a8f489d2473127e7668ad9b1') },
      { id: 'dedication', slot: 'ranger-feat-2', ref: ref('Vindicator Dedication', '6ad801c4-a1d4-4e48-883b-6725b4708f3f', '179af9d25e45a2289b4e676a3120fa00') },
    ],
    // Its deity gives its sanctification and favored weapon, not its divine skill, which only a cleric is trained in.
    choices: [{ id: 'deity', level: 1, from: { type: 'deity' }, without: { effects: ['rank.skills.*', 'deity.trains.*'], choices: ['divine-skill'], lines: ': divine skill ' }, text: 'You must choose a deity to be a follower of.' }],
    // The class's own, declared again for a Vindicator someone puts on another class.
    nodes: { 'ranger.vindicator': { list: true }, 'spellcasting.ranger.tradition': { list: true }, 'class.ranger.trains.religion': { base: 0 } },
    effects: [
      rank('skills.religion', 1), { target: 'skills.class_trains.religion', value: 1 }, { target: 'class.ranger.trains.religion', value: 1 },
      // An advanced favored weapon's proficiency "is equal to your proficiency with martial weapons"; any other has its own category's, which
      // is the same: the Ranger's at 5th and 13th.
      rank('weapons.favored', 2, 5), rank('weapons.favored', 3, 13),
      { target: 'ranger.vindicator', op: 'add', entry: { id: 'vindication', name: 'Vindication' } },
      { target: 'spellcasting.ranger.tradition', op: 'remove', entry: { id: 'primal' } }, { target: 'spellcasting.ranger.tradition', op: 'add', entry: { id: 'divine', name: 'Divine' } },
    ],
    grants: [{ id: 'trackless-journey', level: 5, ref: { id: 'pf2e:class-feature:ranger:vindicator-trackless-journey' } }] },
  // "Vindicators can choose to gain the benefits of this class feature in either urban or natural terrain".
  { id: 'pf2e:class-feature:ranger:vindicator-trackless-journey', name: 'Trackless Journey', type: 'class_feature', feature: 'Trackless Journey',
    class: { name: 'Ranger', entry_id: '6adeef88-33ae-44f3-aa02-f7228fccd372', game_id: '638739d6ceb8195e61454a34ee0f0bbb', version: '1.0', book: 'Player Core', page: 152 },
    choices: [{ id: 'terrain', level: 5, options: ['urban', 'natural'].map((id) => ({ id, effects: [{ target: 'abilities.automatic', op: 'add', entry: { id: 'trackless_journey', name: 'Trackless Journey',
      text: `When you move through ${id} terrains, you are hard to track. You always gain the benefits of the Cover Tracks action in such terrains, without moving at half your Speed.` } }] })) }] },
];
