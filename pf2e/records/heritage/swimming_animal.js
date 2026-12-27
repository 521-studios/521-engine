// Swimming Animal (Howl of the Wild p. 24): "Choose if you are aquatic or water-dwelling" and "one animal attack of your choice (typically claw, jaws, or tail;
// see the sidebar)". Any of the 11 may be picked, the typical ones listed first; the pick replaces the root's Fist.
import { animalAttack } from '../../strikes.js';

export default {
  entry_id: 'c565ca75-fc27-43c5-86e1-07c70463efc5',
  choices: [
    animalAttack(['claw', 'jaws', 'tail']),
    { id: 'form', level: 1, from: { type: 'option', traits: ['swimming_animal'] } },
  ],
};
