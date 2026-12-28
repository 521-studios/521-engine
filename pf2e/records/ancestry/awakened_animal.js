// Awakened Animal (Howl of the Wild p. 23): its Hit Points by size, boosts, flaw, languages and size come from print
// (mergeOverlay). Its abilities change no numbers: on the sheet, their text read from the printed record (fc82.14).
const printed = (id, name) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, printed: true } });

export default {
  entry_id: '54557095-0c79-4259-a509-b091c6104178',
  effects: [printed('awakened_form', 'Awakened Form'), printed('awakened_mind', 'Awakened Mind')],
};
