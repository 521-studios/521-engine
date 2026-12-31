// The Wellspring Mage (Secrets of Magic p. 248, fc82.66), a class archetype for "a class that casts spells with a spell repertoire": of the classes read
// so far, the Bard. A legacy one with no remastered version (legacy: true), as the Flexible Spellcaster is (flexible_spellcaster.js).
const DEDICATION = 'faa1ddc3-3cf3-43b3-836d-f8b1fe5b271c';
const RANKS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const ability = (id, name, rest) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, ...rest } });

export default [
  { entry_id: '048ae4ae-17b5-4c0b-9818-31d9f01eb6a1', legacy: true, ends_with_parent: true, traits: ['for_bard', 'its prerequisite'],
    // "You must select Wellspring Mage Dedication as your 2nd-level class feat."
    fixes: [{ id: 'dedication', slot: 'bard-feat-2', ref: { name: 'Wellspring Mage Dedication', entry_id: DEDICATION, game_id: '4ea87c399206febd895510b4458de961', version: '1.0', book: 'Secrets of Magic', page: 249 } }],
    effects: [
      // "Reduce your number of spell slots of each spell level by 1. Reduce the number of cantrips you gain from your class by 1." Each spell level, so
      // Magnum Opus's one 10th-rank slot too. The repertoire is the class's table's: "You learn spells as normal for your class".
      ...RANKS.map((r) => ({ target: `spellcasting.*.slots.${r}`, value: -1, level: 2 * r - 1 })), { target: 'spellcasting.*.cantrips', value: -1 },
      ability('wellspring_magic', 'Wellspring Magic', { text: "You learn spells as normal for your class, but change your spontaneous spellcasting in the following ways.\n\nYou can cast fewer spells each day unless you gain more spells thanks to your wellspring. Reduce your number of spell slots of each spell level by 1. Reduce the number of cantrips you gain from your class by 1.\n\nWhen you roll initiative for a non-trivial combat encounter, as well as in other high-stress situations of the GM's choice, magic wells up within you. Attempt a DC 6 flat check.\n\n**Critical Success** You temporarily recover an expended spell slot of any level of your choice. The temporary spell slot lasts for 1 minute, and if you don't use it by then, you experience an immediate wellspring surge.\n\n**Success** As critical success, except you randomly determine the level of spell slot from among your top three spell levels (or all your levels of spell slots if you have fewer than three). The slot lasts 3 rounds instead of 1 minute.\n\n**Failure** You generate a wellspring surge, with a spell level chosen randomly among your top three levels of spell slots (or all your levels if you have fewer than three).\n\nIf you would gain a temporary spell slot for a level that has no expended spell slots, there's no effect. If you use a temporary slot to cast a spell with a duration, the spell ends whenever you would have lost the slot if its duration hasn't yet elapsed. If you roll for wellspring magic while you currently have a temporary spell slot, you automatically fail the flat check." }),
      // Ours, so nobody takes the missing slot for a fault (the PM, 2026-12-31).
      { ...ability('wellspring_tenth', 'Wellspring Magic (10th Rank)', { text: 'The book reduces "your number of spell slots of each spell level by 1" and makes no exception for 10th, so your one 10th-rank slot is gone. This is the printed rule, not an error; your GM can give the slot back.' }), level: 19 },
      // Until the dedication lifts it.
      { ...ability('wellspring_limit', 'Wellspring Magic Limit', { text: 'You can gain a temporary spell slot no more than twice per day.' }), if_off: [DEDICATION] },
      // As printed, with the legacy schools and damage types the remaster dropped or renamed.
      ability('wellspring_surges', 'Wellspring Surges', { printed: true }), ability('wellspring_surge_table', 'Table 5-2: Wellspring Surges', { printed: true }),
    ] },
  // Wellspring Mage Dedication, p. 249.
  { entry_id: DEDICATION, legacy: true,
    effects: [ability('wellspring_mage_dedication', 'Wellspring Mage Dedication', { text: "There's no longer a limit on how many temporary spell slots you can gain per day from wellspring magic." })] },
  // Wellspring Control, p. 249.
  { entry_id: 'c643b10a-49aa-43cb-ba78-1d427625b75d', legacy: true,
    effects: [ability('wellspring_control', 'Wellspring Control', { text: "When you generate a wellspring surge, roll twice on the Wellspring Surges Table and take the result of your choice. This doesn't apply when you cause another creature to generate a wellspring surge." })] },
];
