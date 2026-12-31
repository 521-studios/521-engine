// An elementalist wizard's school, one for each element (Rage of Elements p. 58, fc82.66), records of our own since print has only this:
// "your curriculum spells can be any spells that you have access to and that have your chosen element's trait. Your school spells are the
// elemental focus spells of your chosen element, with the 1st-rank spell as your initial school spell and the 3rd-rank spell as the advanced school spell."
import { ADVANCED_SCHOOL_SPELL, curriculumChoices, schoolSlots, spellList } from '../../rules.js';

const focus = (name, aonid) => ({ target: 'spells.focus', op: 'add', entry: { id: `wizard:${name.replaceAll(' ', '_')}`, name, aonid, class: 'wizard', block: 'Wizard School Spells' } });

// "that you have access to": a common spell on your list. Any other is the GM's call: it is never an entry of spells.elements, so the last branch asks.
const ACCESS = { any: [...spellList({}), { on_list: { list: 'spells.elements', off: 'not on the elemental spell list, for your philosophy' } }], access: ['uncommon', 'rare', 'unique'] };

export default [
  ['air', 'Air', 'updraft', 1304, 'powerful inhalation', 1305],
  ['earth', 'Earth', 'crushing ground', 1306, 'stone lance', 1307],
  ['fire', 'Fire', 'wildfire', 1308, 'combustion', 1309],
  ['metal', 'Metal', 'serrate', 1380, 'repel metal', 1381],
  ['water', 'Water', 'rising surf', 1310, 'pulverizing cascade', 1311],
  ['wood', 'Wood', 'arms of nature', 1418, 'wood walk', 1419],
].map(([element, name, initial, one, advanced, two]) => ({ id: `pf2e:elemental-school:${element}`, name: `Elemental School (${name})`, type: 'subclass', class: 'wizard', kind: 'arcane_school', ends_with_parent: true,
  source: { book: 'Rage of Elements', page: 58 }, traits: ['elemental_school', element], nodes: schoolSlots.nodes,
  effects: [focus(initial, one), { ...focus(advanced, two), if_on: [ADVANCED_SCHOOL_SPELL] }, ...schoolSlots.effects],
  choices: curriculumChoices({ traits: [element] }, ACCESS) }));
