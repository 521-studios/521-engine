// Oracle (Player Core 2 p. 128). Its printed fields give its numbers, feat slots and spell slots; this grants its named features. The
// mystery is a subclass read from print (mysteryRules in pf2e/records.js).
const own = (id, level) => ({ id, level, feature: id.replaceAll('-', ' '), ref: { id: `pf2e:class-feature:oracle:${id}` } });

export default {
  entry_id: 'db0ee9fa-2bac-4072-83f5-e2d912ded957',
  // The mystery trains the skills, and Oracular Clarity says how its slot differs (class_feature/oracle.js).
  encodes: ['trained in one or more skills determined by your mystery',
    'Spell slots: "* The oracular clarity class feature gives you a 10th-level spell slot that works differently from other spell slots."'],
  grants: [
    own('oracle-spellcasting', 1),
    own('spell-repertoire', 1),
    own('mystery', 1),
    own('signature-spells', 3),
    own('expert-spellcaster', 7),
    own('mysterious-resolve', 7),
    own('magical-fortitude', 9),
    own('divine-access', 11),
    own('major-curse', 11),
    own('oracular-senses', 11),
    own('weapon-expertise', 11),
    own('light-armor-expertise', 13),
    { ...own('premonitions-reflexes', 13), feature: 'premonition’s reflexes' },
    own('weapon-specialization', 13),
    own('master-spellcaster', 15),
    own('extreme-curse', 17),
    own('greater-mysterious-resolve', 17),
    own('legendary-spellcaster', 19),
    own('oracular-clarity', 19),
  ],
};
