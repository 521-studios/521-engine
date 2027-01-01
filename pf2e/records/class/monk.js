// Monk (Player Core 2 p. 114). Its printed fields give its numbers and feat slots; this grants its named features. It has no spell
// slots: a qi spell (QI, pf2e/rules.js) gives the rank in the spell attack and DC declared here, as the Ranger's warden spells do.
import { PROFICIENCY } from '../../modules.js';

const own = (id, level, feature) => ({ id, level, feature, ref: { id: `pf2e:class-feature:monk:${id}` } });

export default {
  entry_id: '145e5bbf-5b4a-4f19-8965-22c8c0ff95c4',
  // Incredible Movement grows by itself (class_feature/monk.js).
  encodes: [[15, 7], [20, 11], [25, 15], [30, 19]].map(([feet, level]) => `incredible movement +${feet} feet (level ${level})`),
  // "you decide whether your qi spells are divine or occult spells ... your key spellcasting attribute is Wisdom" (p. 119). Qi Spells has the choice.
  nodes: {
    'rank.spellcasting.monk': { base: 0, data: { fold: 'rank' } },
    'spellcasting.monk.attack': { base: 0, data: { attribute: 'wis' } },
    'spellcasting.monk.dc': { base: 10, data: { attribute: 'wis' } },
  },
  effects: [
    ...['attack', 'dc'].flatMap((x) => [{ target: `spellcasting.monk.${x}`, from: 'attributes.wis', bonus_type: 'ability' },
      { target: `spellcasting.monk.${x}`, compute: PROFICIENCY, args: { rank: 'rank.spellcasting.monk' } }]),
    { target: 'spells.innate_rank', from: 'rank.spellcasting.monk', bonus_type: 'spell_rank' },
  ],
  grants: [
    own('flurry-of-blows', 1, 'flurry of blows'),
    own('powerful-fist', 1, 'powerful fist'),
    own('incredible-movement', 3, 'incredible movement +10 feet'),
    own('mystic-strikes', 3, 'mystic strikes'),
    own('expert-strikes', 5, 'expert strikes'),
    own('perception-expertise', 5, 'perception expertise'),
    own('path-to-perfection', 7, 'path to perfection'),
    own('weapon-specialization', 7, 'weapon specialization'),
    own('metal-strikes', 9, 'metal strikes'),
    own('monk-expertise', 9, 'monk expertise'),
    own('second-path-to-perfection', 11, 'second path to perfection'),
    own('graceful-mastery', 13, 'graceful mastery'),
    own('master-strikes', 13, 'master strikes'),
    own('greater-weapon-specialization', 15, 'greater weapon specialization'),
    own('third-path-to-perfection', 15, 'third path to perfection'),
    own('adamantine-strikes', 17, 'adamantine strikes'),
    own('graceful-legend', 17, 'graceful legend'),
    own('perfected-form', 19, 'perfected form'),
  ],
};
