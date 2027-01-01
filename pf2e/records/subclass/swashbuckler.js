// The Swashbuckler's styles (Player Core 2 pp. 160-162): the skill feat three of them give, and the Gymnast's number. The rest, the older book's styles too, is
// read from print (styleRules in pf2e/records.js).
import { PER_DIE } from '../../modules.js';
import { STYLE_FEAT } from '../../rules.js';
import { FINISHER, precise } from '../../swashbuckler.js';

const style = (entry_id, style_name, name, entry, game_id, book, page) => ({ entry_id, encodes: [STYLE_FEAT(style_name, name)],
  grants: [{ id: 'style-feat', level: 1, feat_kind: 'skill', ref: { name, entry_id: entry, game_id, version: '1.0', book, page } }] });
const FASCINATING = ['Fascinating Performance', '292b6256-e021-4266-9c23-ab81b029502f', '0b8e528f11600135886878fdb3c24e8b', 'Player Core', 255];
const BON_MOT = ['Bon Mot', 'aff6c800-05c8-422d-b651-8c6d5ef75bdb', '5a6cffb8d8190a85c620e3858d28a4cf', 'Player Core 2', 228];
// "a circumstance bonus to the damage roll equal to double the number of weapon damage dice"
const gymnast = (entry_id) => ({ entry_id, effects: precise((where) => ({ target: 'strikes.*.*.damage.0.flat', where: { ...where, main: true }, compute: PER_DIE, args: { by: 2 }, bonus_type: 'circumstance', level: 9,
  situation: `${FINISHER}, against a grabbed, restrained, or prone foe` })) });

export default [
  style('c06c8c7c-a6fd-4596-8e1f-74312009ec81', 'Battledancer', ...FASCINATING),
  style('a660c84c-215f-46bb-93c2-5a0a7a3bbe3e', 'Battledancer', ...FASCINATING),
  style('04ba8ba1-bff4-4b47-8b4e-0c8655138c2b', 'Rascal', 'Dirty Trick', '7adccf50-0ecb-4d4e-9d8a-cbd549094bf3', '77a90f8ec25323034bcaf7b7440ac3db', 'Player Core 2', 229),
  style('6ac32a0b-887e-443f-9810-ed5ebb7e2371', 'Wit', ...BON_MOT),
  style('9f276f82-5007-43e3-93f1-0f5c6f1748c2', 'Wit', ...BON_MOT),
  gymnast('55a3f76d-69a7-4115-b6da-13af89b17b84'),
  gymnast('d9f235a4-82f5-4682-85e3-b1b5a37be5ec'),
];
