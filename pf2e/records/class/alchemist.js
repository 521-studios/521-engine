// Alchemist (Player Core 2 p. 58). Its printed fields give its numbers and feat slots; this grants its named features
// (class_feature/alchemist.js).
const own = (id, level) => ({ id, level, feature: id.replaceAll('-', ' '), ref: { id: `pf2e:class-feature:alchemist:${id}` } });

export default {
  entry_id: '8728b6a5-9dd3-4fa2-ba51-c47fa49bc23c',
  grants: [
    own('alchemy', 1),
    own('research-field', 1),
    own('field-discovery', 5),
    own('powerful-alchemy', 5),
    own('alchemical-weapon-expertise', 7),
    own('will-expertise', 7),
    own('alchemical-expertise', 9),
    own('double-brew', 9),
    own('perception-expertise', 9),
    own('advanced-vials', 11),
    own('chemical-hardiness', 11),
    own('greater-field-discovery', 13),
    own('medium-armor-expertise', 13),
    own('weapon-specialization', 13),
    own('alchemical-weapon-mastery', 15),
    own('explosion-dodger', 15),
    own('abundant-vials', 17),
    own('alchemical-mastery', 17),
    own('medium-armor-mastery', 19),
  ],
};
