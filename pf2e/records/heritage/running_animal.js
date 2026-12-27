// Running Animal (Howl of the Wild p. 24): "You have a land Speed of 30 feet" and "one animal attack of your choice (typically claw, jaws, or tail;
// see the sidebar)". Any of the 11 may be picked, the typical ones listed first; the pick replaces the root's Fist.
import { animalAttack } from '../../strikes.js';

export default {
  entry_id: 'd2484cce-1320-41c7-b2aa-4ca8523a12ef',
  effects: [
    { target: 'speed', value: 30, bonus_type: 'speed' },
  ],
  choices: [
    animalAttack(['claw', 'jaws', 'tail']),
  ],
};
