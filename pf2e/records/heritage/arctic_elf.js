// Arctic Elf (Player Core p. 47): cold resistance equal to half your level (minimum 1).
import { HALF_LEVEL_MIN_1 } from '../../modules.js';

export default {
  entry_id: 'da76f769-a655-4a4c-8bbd-423d921c2cfc',
  effects: [{ target: 'resistances.cold', compute: HALF_LEVEL_MIN_1, bonus_type: 'resistance' }],
  not_encoded: ['You treat environmental cold effects as if they were one step less extreme (incredible cold becomes extreme, extreme cold becomes severe, and so on).'],
};
