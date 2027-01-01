// PF2e rules as data. The engine core knows none of these words.

// Status, circumstance and item bonuses don't stack with their own type; neither do their penalties.
// Every other type (untyped, ability) sums.
export const PF2E_STACKING = {
  id: 'pf2e:rules:stacking',
  name: 'PF2e bonus stacking',
  type: 'rule',
  stacking: { status: 'highest', circumstance: 'highest', item: 'highest' },
};

// Lore skills use Int.
export const SKILL_ATTRIBUTES = {
  acrobatics: 'dex', arcana: 'int', athletics: 'str', crafting: 'int', deception: 'cha',
  diplomacy: 'cha', intimidation: 'cha', medicine: 'wis', nature: 'wis', occultism: 'int',
  performance: 'cha', religion: 'wis', society: 'int', stealth: 'dex', survival: 'wis', thievery: 'dex',
};

export const SAVE_ATTRIBUTES = { fort: ['fortitude', 'con'], ref: ['reflex', 'dex'], will: ['will', 'wis'] };

// The extra damage a weapon property rune adds to each Strike, as printed creatures carry it (pfsrd2-data, remastered).
// A greater or major rune deals the same; its upgrade is a critical effect. Runes not here add no damage.
export const PROPERTY_RUNE_DAMAGE = {
  corrosive: { formula: '1d6', damage_type: 'acid' },
  flaming: { formula: '1d6', damage_type: 'fire' },
  frost: { formula: '1d6', damage_type: 'cold' },
  holy: { formula: '1d4', damage_type: 'spirit' },
  shock: { formula: '1d6', damage_type: 'electricity' },
  thundering: { formula: '1d6', damage_type: 'sonic' },
  unholy: { formula: '1d4', damage_type: 'spirit' },
  wounding: { formula: '1d6', damage_type: 'bleed', persistent: true },
};

// A character's property runes (fc82.23): each its extra damage component, by edition, as printed. A rune whose damage
// is only against some targets carries the switch (against), so it counts only while that switch is on; holy's "or an
// extra 2d4 against an unholy target" is a count line (more). A grade that changes the damage says so (grades).
// whole: the damage is all the rune does. Printed creatures keep PROPERTY_RUNE_DAMAGE, shown always.
const rune = (count, die, type, rest = {}) => ({ count, die, type, ...rest });
export const CHARACTER_RUNE_DAMAGE = {
  remastered: {
    corrosive: rune(1, 6, 'acid'), // GM Core p. 237
    flaming: rune(1, 6, 'fire'), // GM Core p. 237
    frost: rune(1, 6, 'cold'), // GM Core p. 237
    shock: rune(1, 6, 'electricity'), // GM Core p. 238
    thundering: rune(1, 6, 'sonic'), // GM Core p. 239
    wounding: rune(1, 6, 'bleed', { persistent: true, whole: true }), // GM Core p. 239
    holy: rune(1, 4, 'spirit', { more: { count: 1, against: 'unholy' } }), // GM Core p. 238
    unholy: rune(1, 4, 'spirit', { more: { count: 1, against: 'holy' } }), // GM Core p. 239
    vitalizing: rune(1, 6, 'vitality', { persistent: true, against: 'undead', grades: { greater: { count: 2 } } }), // GM Core p. 239
  },
  legacy: {
    corrosive: rune(1, 6, 'acid'), // Core Rulebook p. 583
    flaming: rune(1, 6, 'fire'), // Core Rulebook p. 584
    frost: rune(1, 6, 'cold'), // Core Rulebook p. 584
    shock: rune(1, 6, 'electricity'), // Core Rulebook p. 585
    thundering: rune(1, 6, 'sonic'), // Core Rulebook p. 585
    wounding: rune(1, 6, 'bleed', { persistent: true, whole: true }), // Core Rulebook p. 585
    holy: rune(1, 6, 'good', { against: 'evil' }), // Core Rulebook p. 584
    unholy: rune(1, 6, 'evil', { against: 'good' }), // Core Rulebook p. 585
    anarchic: rune(1, 6, 'chaotic', { against: 'lawful' }), // Core Rulebook p. 583
    axiomatic: rune(1, 6, 'lawful', { against: 'chaotic' }), // Core Rulebook p. 583
    disrupting: rune(1, 6, 'positive', { against: 'undead', grades: { greater: { count: 2 } } }), // Core Rulebook p. 584
  },
};

// A legacy creature's runes (edition 'legacy'), from the Core Rulebook: alignment damage where the
// remaster deals spirit, and the two runes the remaster dropped. As printed legacy creatures carry it
// ("holy warhammer ... plus 1d6 good").
export const LEGACY_PROPERTY_RUNE_DAMAGE = {
  ...PROPERTY_RUNE_DAMAGE,
  anarchic: { formula: '1d6', damage_type: 'chaotic' },
  axiomatic: { formula: '1d6', damage_type: 'lawful' },
  holy: { formula: '1d6', damage_type: 'good' },
  unholy: { formula: '1d6', damage_type: 'evil' },
};

// GM Core p. 116, Base Road Maps: the column each core statistic takes. Anything not listed is moderate,
// as the book says. Where the book offers a choice ("high or extreme", "low Reflex or Will"), this is
// the first one it names; the GM moves numbers from there. Speed, skills and special abilities are left to the GM.
export const ROAD_MAPS = {
  brute: { perception: 'low', str: 'high', con: 'high', dex: 'low', int: 'low', wis: 'low', cha: 'low', ac: 'moderate', fort: 'high', ref: 'low', hp: 'high', strike_attack: 'high', strike_damage: 'high' },
  magical_striker: { strike_attack: 'high', strike_damage: 'high', spell_dc: 'moderate', spell_attack: 'moderate' },
  skill_paragon: { fort: 'low', ref: 'high' },
  skirmisher: { dex: 'high', fort: 'low', ref: 'high' },
  sniper: { perception: 'high', dex: 'high', fort: 'low', ref: 'high', hp: 'moderate', strike_attack: 'high', strike_damage: 'high', ranged: true },
  soldier: { str: 'high', ac: 'high', fort: 'high', strike_attack: 'high', strike_damage: 'high' },
  spellcaster: { fort: 'low', will: 'high', hp: 'low', strike_attack: 'low', strike_damage: 'moderate', spell_dc: 'high', spell_attack: 'high' },
};

// Proficiency ranks, in order.
// Player Core p. 89, Common Languages. No published language record says whether it is common, so the list is here.
export const COMMON_LANGUAGES = ['common', 'draconic', 'dwarven', 'elven', 'fey', 'gnomish', 'goblin', 'halfling', 'jotun', 'orcish', 'sakvroth'];
// Player Core p. 89, Uncommon Languages. Regional languages are uncommon too, but need access (its next table).
export const UNCOMMON_LANGUAGES = ['aklo', 'chthonian', 'diabolic', 'empyrean', 'kholo', 'muan', 'necril', 'petran', 'pyric', 'shadowtongue', 'sussuran', 'talican', 'thalassic'];

// A character's Speeds other than walking (fc82.6: a Climbing Animal's climb Speed); 0 is none.
// A user effect on one of these with no bonus_type gets a hint (checkUserRecord's typed): an untyped Speed or
// resistance stacks with everything (fc82.19).
export const TYPED_TARGETS = ['speed', 'resistances.'];
export const SPEEDS = ['climb', 'swim', 'fly', 'burrow'];
// The damage types a character's resistance may name (Player Core p. 409). Two that apply to one instance of damage
// don't add: "use only the highest applicable resistance value" (p. 408).
// Armor property runes that grant a resistance to a damage type the crafter chooses (fc82.28, 521-Architect): its value by
// grade, and the types the book lists. "You gain resistance 5 to acid, cold, electricity, or fire. The crafter chooses the
// damage type when creating the rune" (GM Core p. 226; Core Rulebook p. 582); greater "resistance 10". Energy-absorbing
// (Kingmaker Companion Guide p. 104): 5, greater 10, and a reaction. Each kind's runes must give different types.
export const ARMOR_RESISTANCE_RUNES = {
  'energy-resistant': { value: 5, greater: 10, types: ['acid', 'cold', 'electricity', 'fire'] },
  'energy-absorbing': { value: 5, greater: 10, types: ['acid', 'cold', 'electricity', 'fire'],
    text: 'its reaction, which deals damage of its type when it resists damage from a foe (4d6 at greater), isn\'t encoded' },
};
// Which runes ask the crafter for something, for a picker (ipu6q): by the rune's name in lower case without its grade, the key its
// answer goes under in the rune's choices, and what the book lists. A list is one option of several traits. Bane is Secrets of Magic's.
export const RUNE_CHOICES = {
  ...Object.fromEntries(Object.entries(ARMOR_RESISTANCE_RUNES).map(([rune, { types }]) => [rune, { key: 'damage_type', options: types }])),
  bane: { key: 'creature_trait', options: ['aberration', 'animal', 'beast', 'celestial', 'construct', 'dragon', 'elemental', 'fey', 'fiend', 'giant', 'monitor', 'ooze', ['fungus', 'plant']] },
};
export const RESISTANCES = ['acid', 'bleed', 'bludgeoning', 'cold', 'electricity', 'energy', 'fire', 'force', 'mental', 'physical', 'piercing',
  'poison', 'precision', 'slashing', 'sonic', 'spirit', 'vitality', 'void', 'all',
  'air', 'earth', 'metal', 'water', 'wood']; // to effects with that trait: an elementalist's attunement

// The elementalist's spell list (Rage of Elements p. 58, fc82.66) takes the place of its class's. A spell on the list for every elementalist has the
// trait elemental_list (records.js, spellRecord); others need an element of the philosophy, and none outside it.
export const ELEMENTS = ['air', 'earth', 'fire', 'metal', 'water', 'wood'];
export const WHEN_ELEMENTALIST = { node: 'spells.elementalist', min: 1 };
export const UNLESS_ELEMENTALIST = { node: 'spells.elementalist', max: 0 };
// A filter's any: a spell on this tradition's list, or the elementalist's.
export const spellList = (tradition) => [{ when: { ...UNLESS_ELEMENTALIST, off: 'not on the elemental spell list, for your philosophy' }, ...tradition }, { when: WHEN_ELEMENTALIST, traits: ['elemental_list'] },
  { when: WHEN_ELEMENTALIST, any_trait: { list: 'spells.elements' }, no_trait: { list: 'spells.other_elements' } }];

// A school's book and prepared spells (Player Core pp. 194-198): at 1st level a curriculum cantrip and two 1st-rank
// spells, then one spell of each new rank; and one more cantrip and spell of each rank prepared, from any of the
// curriculum's in the book. ours is the filter for a curriculum spell, and learn what else one needs to go in the book.
export const CURRICULUM_SLOTS = (r) => `spellcasting.wizard.curriculum_slots.${r}`;
export const ADVANCED_SCHOOL_SPELL = 'aea0a596-dd95-4501-b077-ec7f62bbf92f';
const SCHOOL_RANKS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const schoolSlots = { nodes: Object.fromEntries(SCHOOL_RANKS.map((r) => [CURRICULUM_SLOTS(r), { base: 0 }])), effects: SCHOOL_RANKS.map((r) => ({ target: CURRICULUM_SLOTS(r), value: 1, level: 2 * r - 1 })) };
export const curriculumChoices = ({ traits = [], ...ours }, learn = {}) => {
  const LEARNED = 'spellcasting.wizard.learned';
  const spell = { ...(traits.length ? { traits } : {}), not_traits: ['cantrip'], ...ours };
  const cantrip = { traits: ['cantrip', ...traits], ...ours };
  return [
    { id: 'curriculum-cantrip', level: 1, adds: LEARNED, from: { type: 'spell', ...cantrip, ...learn } },
    ...SCHOOL_RANKS.map((r) => ({ id: `curriculum-${r}`, level: 2 * r - 1, ...(r === 1 ? { count: 2 } : {}), adds: LEARNED, from: { type: 'spell', level: { min: r, max: r }, ...spell, ...learn } })),
    { id: 'prepare-curriculum-cantrip', level: 1, daily: true, prepares: { class: 'wizard', cantrips: true }, from: { list: LEARNED, ...cantrip } },
    ...SCHOOL_RANKS.map((r) => ({ id: `prepare-curriculum-${r}`, level: 2 * r - 1, daily: true, count: { node: CURRICULUM_SLOTS(r) }, prepares: { class: 'wizard', rank: r }, from: { list: LEARNED, level: { max: r }, ...spell } })),
  ];
};

// A flexible spellcaster's day (Secrets of Magic p. 209, fc82.66): in place of a spell for each slot, a collection as big as the number of slots below
// 10th rank, of any ranks the class casts, at least one of them 1st. from: what the class's own choices prepare from, less the rank.
export const FLEXIBLE_SPELLCASTER = '97327284-c303-42d0-ba90-108ae775b836';
export const spellCollection = (cls, from) => {
  const n = `spellcasting.${cls}.collection`;
  const choice = (id, count, max) => ({ id, level: 1, daily: true, count: { node: count }, distinct: n, prepares: { class: cls, collection: true }, from: { ...from, level: { max } } });
  const mine = (target, rest) => ({ target, ...rest, if_on: [FLEXIBLE_SPELLCASTER] });
  return {
    nodes: Object.fromEntries([n, `${n}_first`, `${n}_others`, `${n}_rank`].map((x) => [x, { base: 0 }])),
    effects: [...SCHOOL_RANKS.flatMap((r) => [mine(n, { from: `spellcasting.${cls}.slots.${r}` }), mine(`${n}_rank`, { value: 1, level: 2 * r - 1 })]),
      mine(`${n}_first`, { value: 1 }), mine(`${n}_others`, { from: n }), mine(`${n}_others`, { value: -1 })],
    choices: [{ ...choice('collection-1', `${n}_first`, 1), text: 'You must select at least one 1st-level spell for your collection each time you prepare.' },
      { ...choice('collection', `${n}_others`, { node: `${n}_rank` }), text: 'The number of spells in your spell collection each day equals the total number of spell slots you get each day from your class spells.' }],
  };
};

// Every weapon group a published weapon names.
export const WEAPON_GROUPS = ['axe', 'bomb', 'bow', 'brawling', 'club', 'crossbow', 'dart', 'firearm', 'flail', 'hammer', 'knife', 'pick', 'polearm',
  'shield', 'sling', 'spear', 'sword'];

export const RANKS = ['untrained', 'trained', 'expert', 'master', 'legendary'];

// DCs by level, -1 to 25: LEVEL_DCS[level + 1]. GM Core p. 53's table starts at 0; the books print 13 for -1.
// A creature's Recall Knowledge DC is its level's, adjusted for rarity.
export const LEVEL_DCS = [13, 14, 15, 16, 18, 19, 20, 22, 23, 24, 26, 27, 28, 30, 31, 32, 34, 35, 36, 38, 39, 40, 42, 44, 46, 48, 50];

// Monster Core p. 7: the usual rank for a listed skill or Perception, from the level it is reached
// ("around 5th level"). An unlisted skill is untrained.
export const DEFAULT_RANKS = {
  skill: [[-1, 'trained'], [5, 'expert'], [9, 'master'], [17, 'legendary']],
  perception: [[-1, 'expert'], [7, 'master'], [13, 'legendary']],
};

// The four magical traditions (Player Core p. 297).
export const TRADITIONS = ['arcane', 'divine', 'occult', 'primal'];

// What print calls each class's focus spells: the ones pfsrd2's creature schema has as a spell_type.
export const FOCUS_BLOCKS = ['Bard Composition Spells', 'Champion Devotion Spells', 'Cleric Domain Spells', 'Druid Order Spells', 'Magus Conflux Spells', 'Monk Ki Spells', 'Monk Qi Spells',
  'Oracle Revelation Spells', 'Ranger Warden Spells', 'Sorcerer Bloodline Spells', 'Summoner Conduit Spells', 'Witch Hexes', 'Wizard School Spells'];
// The familiar's record (records/rules/familiar.js), and how many abilities it can have each day: two. Each record that
// raises that has the node too, since its own can come first.
// A cantrip a player picks as an innate spell (Player Core p. 298; fc82.97): from a tradition's list, or from the one tradition on a list node.
// as: the tradition it's cast as, if not the list's own.
export const innateCantrip = (tradition, text, as = tradition) => ({ id: 'cantrip', level: 1,
  adds: { list: 'spells.innate', entry: { id: `${typeof tradition === 'string' ? tradition : 'chosen'}:{id}`, tradition: as, cantrip: true } },
  from: { type: 'spell', traits: ['cantrip', ...(typeof tradition === 'string' ? [tradition] : [])], not_traits: ['focus'],
    ...(typeof tradition === 'string' ? {} : { any_trait: { ...tradition, empty: 'choose a tradition first' } }), access: ['uncommon', 'rare', 'unique'] }, text });
// An ancestry's weapon familiarity feat: "for the purposes of proficiency, you treat any of these that are martial weapons as simple weapons …", and
// critical specialization at 5th. Access has no number: it's in print's words. named: what it's to besides the trait's uncommon weapons.
export const familiarity = (entry_id, name, trait, weapons = [], named = '') => ({ entry_id, effects: [...[...(trait ? [{ traits: trait }] : []), ...weapons.map((weapon) => ({ weapon }))]
  .flatMap((where) => [{ target: 'strikes.*.*.familiar', value: 1, where }, { target: 'strikes.*.*.critical_specialization', value: 1, level: 5, where }]),
...(trait ? [{ target: 'abilities.automatic', op: 'add', entry: { id: `${trait}_weapon_access`, name, text: `You gain access to ${named}all uncommon weapons with the ${trait} trait.` } }] : [])] });
// The tradition a Wellspring Gnome chose, which a gnome feat's primal innate spells change to (Player Core p. 51).
export const WELLSPRING_TRADITION = 'heritage.wellspring_gnome.tradition';
export const WELLSPRING_GNOME = '978d0095-81ab-4641-bec1-ea6ccbf470f8';
export const FAMILIAR = { id: 'pf2e:familiar' };
// The Pet feat's, whose nodes are the familiar's under pet. (records/rules/familiar.js); asPet renames them in a rule.
export const PET = { id: 'pf2e:pet' };
export const asPet = (rule) => JSON.parse(JSON.stringify(rule).replaceAll('"familiar.', '"pet.'));
export const FAMILIAR_ABILITIES = { 'familiar.abilities': { base: 2 } };
// Above 0, a specific familiar needs two abilities fewer (Improved Familiar, Advanced Player's Guide p. 102).
export const SPECIFIC_FEWER = { 'familiar.specific_fewer': { base: 0 } };
// What makes the familiar another creature: a specific familiar, or Wortwitch's leshy, which "replaces your previous familiar". Both is over_max.
export const FAMILIAR_FORMS = { 'familiar.forms': { base: 0, data: { max: 1 } } };

// The skills Recall Knowledge uses, as effects' targets (Player Core p. 231): every Intelligence skill, so every Lore, and three more.
export const RECALL_KNOWLEDGE = [{ target: 'skills.*', where: { attribute: 'int' } }, ...['medicine', 'nature', 'religion'].map((s) => ({ target: `skills.${s}` }))];
// The Ranger's Outwit's switch for it (fc82.64).
export const RECALL_PREY = 'to Recall Knowledge about your hunted prey';

// What a Ranger's warden spell gives beside its entry on spells.focus (Player Core p. 153): "When you first gain a warden spell,
// you become trained in spell attacks and spell DCs", expert with Ranger Expertise and master with Masterful Hunter, each only
// "If you have warden spells", so whatever gives one has all three.
export const WARDEN = [[1, 1], [2, 9], [3, 17]].map(([value, level]) => ({ target: 'rank.spellcasting.ranger', op: 'rank', value, level }));
const WARDEN_BLOCK = { class: 'ranger', block: 'Ranger Warden Spells' };
// The id is the one a pick of the same spell has, so a spell from two feats is one entry.
export const wardenSpell = (name, aonid) => ({ target: 'spells.focus', op: 'add', entry: { id: `ranger:spell_${name.replaceAll("'", '').replaceAll(' ', '_')}`, name, aonid, ...WARDEN_BLOCK } });
// A Monk's qi spells, the same way (Player Core 2 p. 119): "you become trained in spell attack modifiers and spell DCs", Monk Expertise and Graceful Legend after.
export const QI = [[1, 1], [2, 9], [3, 17]].map(([value, level]) => ({ target: 'rank.spellcasting.monk', op: 'rank', value, level }));
const QI_BLOCK = { class: 'monk', block: 'Monk Qi Spells' };
export const qiSpell = (name, aonid) => ({ target: 'spells.focus', op: 'add', entry: { id: `monk:spell_${name.replaceAll(' ', '_')}`, name, aonid, ...QI_BLOCK } });
export const PICKED_QI = { list: 'spells.focus', entry: { id: 'monk:{id}', ...QI_BLOCK } };
export const PICKED_WARDEN = { list: 'spells.focus', entry: { id: 'ranger:{id}', ...WARDEN_BLOCK } };

// Rage (Player Core 2 p. 72, fc82.98.3): the switch for everything that lasts while you rage, and the nodes a Barbarian's records share, which each that
// uses them declares: the extra damage, half of it for an agile attack, and above 0, thrown weapons get it too (Raging Thrower).
export const RAGING = 'while raging';
export const RAGE_NODES = { 'rage.damage': { base: 0 }, 'rage.damage_agile': { base: 0 }, 'rage.thrown': { base: 0 } };
// The line an instinct has until an overlay gives its numbers (subclass/barbarian.js), which encodes it.
export const INSTINCT_TEXT_ONLY = (name) => `${name.replace(/ Instinct$/, '')}: only its text is on the sheet, its rules aren't read yet`;
// The lowest level a skill increase may reach master and legendary at.
export const INCREASE_LEVELS = { 3: 7, 4: 15 };
export const STYLE_FEAT = (style, feat) => `${style}: it gives ${feat}, which isn't on the sheet`;
export const MYSTERY_FEAT = (name) => `${name}: its oracle feat isn't on the sheet`;
export const FIELD_TEXT_ONLY = (name) => `${name}: only its text is on the sheet, its rules aren't read yet`;
