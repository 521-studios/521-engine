// Flying Animal (Howl of the Wild p. 24): "You have a land Speed of 20 feet" and "one animal attack of your choice (typically beak, claw, jaws, talon, or wing;
// see the sidebar)". Any of the 11 may be picked, the typical ones listed first; the pick replaces the root's Fist.
import { animalAttack } from '../../strikes.js';

export default {
  entry_id: 'd93ea507-e165-4afc-b0d3-143d8d5826cd',
  effects: [
    { target: 'speed', value: 20, bonus_type: 'speed' },
  ],
  choices: [
    animalAttack(['beak', 'claw', 'jaws', 'talon', 'wing']),
  ],
  not_encoded: ['You can still slow your descent, so you take no damage from falling, regardless of the distance you fall.'],
};
