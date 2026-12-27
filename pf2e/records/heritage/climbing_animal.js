// Climbing Animal (Howl of the Wild p. 24): "You have a land Speed of 20 feet, a climb Speed of 20 feet" and "one animal attack of your choice (typically claw, fist, or jaws;
// see the sidebar)". Any of the 11 may be picked, the typical ones listed first; the pick replaces the root's Fist.
import { animalAttack } from '../../strikes.js';

export default {
  entry_id: 'f6f2c69a-394f-4846-a2d1-fac38b0a4c36',
  effects: [
    { target: 'speed', value: 20, bonus_type: 'speed' },
    { target: 'speed.climb', value: 20, bonus_type: 'speed' },
  ],
  choices: [
    animalAttack(['claw', 'fist', 'jaws']),
  ],
};
