// The Bard's muses (Player Core p. 98; Zoophonia, Howl of the Wild): each gives a 1st-level bard feat and adds a spell to the
// repertoire. The spell is one of "your old spells" from 2nd level, so it can be swapped for another of its rank; a picked spell
// is swapped by changing its pick.
const LEARNED = 'spellcasting.bard.learned';
const muse = (entry_id, spell, aonid, [name, feat_id, game_id, book, page]) => ({ entry_id,
  grants: [{ id: 'muse-feat', level: 1, feat_kind: 'class', ref: { name, entry_id: feat_id, game_id, version: '1.0', book, page } }],
  effects: [{ target: LEARNED, op: 'add', unless: 'swap-spell', entry: { id: `spell_${spell.toLowerCase().replaceAll(' ', '_')}_1`, name: spell, level: 1, aonid } }],
  choices: [{ id: 'swap-spell', level: 2, optional: true, adds: { list: LEARNED, rank: 1 }, from: { type: 'spell', traits: ['occult'], not_traits: ['cantrip', 'focus'], level: { min: 1, max: 1 }, access: ['uncommon', 'rare', 'unique'] } }] });

export default [
  muse('8502963a-7f75-4238-b07f-7e6b61767ed8', 'Sure Strike', 1709, ['Bardic Lore', '0870295e-c5d7-4a46-ad2e-9cbe5bbe05fe', '28fcba6749efd2c18accb28e62ba67b1', 'Player Core', 100]),
  muse('ec52597b-c317-41c8-93b4-d2c293bf2e19', 'Soothe', 1678, ['Lingering Composition', 'f1f2cf2e-7d71-4af1-99a8-83f203cdd030', 'e7ff43088d91f007b29dd82d1103ce61', 'Player Core', 101]),
  muse('387588cc-4338-4a45-babe-291fd3ceb44d', 'Phantasmal Minion', 1631, ['Versatile Performance', 'cf703e0d-8bef-43b4-98dd-6ebddf475a0c', '4c3fddb21562affe0fd0105ee0995844', 'Player Core', 101]),
  muse('4487a899-bb77-472d-a284-43366018ad33', 'Fear', 1524, ['Martial Performance', 'c1e3deee-9583-4ac8-9258-68f7c3765899', 'c7d5ae52032bd4af5cf94f495f25bce8', 'Player Core', 101]),
  muse('a72d89b5-6eb5-40b8-8a45-a36736c6d879', 'Summon Animal', 1694, ['Zoophonic Communication', 'ea77df61-a512-4a7e-82fc-b6194ef5f8dd', '3b4dee9bc0b780e64626db68125c5e5b', 'Howl of the Wild', 65]),
];
