// Ranger (Player Core p. 152). Its printed fields give its numbers and feat slots; this grants its named features. It has no
// spell slots: a warden spell (WARDEN, pf2e/rules.js) gives the rank in the spell attack and DC declared here.
import { PROFICIENCY } from '../../modules.js';

const own = (id, level, feature) => ({ id, level, feature, ref: { id: `pf2e:class-feature:ranger:${id}` } });

export default {
  entry_id: '6adeef88-33ae-44f3-aa02-f7228fccd372',
  // "Your warden spells are primal spells ... Your spellcasting attribute is Wisdom" (p. 153). The tradition is a list, as the
  // Witch's, since a Vindicator's are divine.
  nodes: {
    'rank.spellcasting.ranger': { base: 0, data: { fold: 'rank' } },
    'spellcasting.ranger.attack': { base: 0, data: { attribute: 'wis' } },
    'spellcasting.ranger.dc': { base: 10, data: { attribute: 'wis' } },
    'spellcasting.ranger.tradition': { list: true },
  },
  effects: [
    { target: 'class.ranger', value: 1 },
    ...['attack', 'dc'].flatMap((x) => [{ target: `spellcasting.ranger.${x}`, from: 'attributes.wis', bonus_type: 'ability' },
      { target: `spellcasting.ranger.${x}`, compute: PROFICIENCY, args: { rank: 'rank.spellcasting.ranger' } }]),
    { target: 'spells.innate_rank', from: 'rank.spellcasting.ranger', bonus_type: 'spell_rank' },
    { target: 'spellcasting.ranger.tradition', op: 'add', entry: { id: 'primal', name: 'Primal' } },
  ],
  grants: [
    own('hunt-prey', 1, 'hunt prey'),
    own('hunters-edge', 1, 'hunter’s edge'),
    own('will-expertise', 3, 'will expertise'),
    own('ranger-weapon-expertise', 5, 'ranger weapon expertise'),
    own('trackless-journey', 5, 'trackless journey'),
    own('natural-reflexes', 7, 'natural reflexes'),
    own('perception-mastery', 7, 'perception mastery'),
    own('weapon-specialization', 7, 'weapon specialization'),
    own('natures-edge', 9, 'nature’s edge'),
    own('ranger-expertise', 9, 'ranger expertise'),
    own('wardens-endurance', 11, 'warden’s endurance'),
    own('medium-armor-expertise', 11, 'medium armor expertise'),
    own('unimpeded-journey', 11, 'unimpeded journey'),
    own('martial-weapon-mastery', 13, 'martial weapon mastery'),
    own('greater-natural-reflexes', 15, 'greater natural reflexes'),
    own('greater-weapon-specialization', 15, 'greater weapon specialization'),
    own('perception-legend', 15, 'perception legend'),
    own('masterful-hunter', 17, 'masterful hunter'),
    own('medium-armor-mastery', 19, 'medium armor mastery'),
    own('swift-prey', 19, 'swift prey'),
  ],
};
