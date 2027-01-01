// The Oracle's remastered mysteries (Player Core 2 pp. 134-137; Ash, Blight and Time, Divine Mysteries): the oracle feat each gives, and what its curse does
// to a number at a cursebound value, which play() applies (curse() in pf2e/conditions.js has the lines' shape). The rest is read from print
// (mysteryRules in pf2e/records.js), the curse's words included.
import { MYSTERY_FEAT } from '../../rules.js';

const FEATS = {
  harm: ['Foretell Harm', '5bdf4af7-2125-40ce-bbd3-591eb094cac2', '14a9c21cd938adcdbd3349d948c7038d'],
  scales: ['Nudge the Scales', '19287b70-28c8-407f-9097-d496a07ef6c1', 'c44850bdcce516d45597ac7aa0c6af0c'],
  warning: ['Oracular Warning', 'b2e7df22-f7ff-4487-9fa0-41820b9e40a9', 'abaa9fa9823f6df2392f5279557e6781'],
  whispers: ['Whispers of Weakness', '15144565-e490-4408-af07-940034122ae6', '1b712443f985feeaa43bdd610a84fec0'],
};
const weak = (type, ...at) => ({ target: `weaknesses.${type}`, at, bonus_type: 'resistance' });
const immune = (type) => ({ target: `resistances.${type}`, suppress: true });
const saves = (against, line, names = ['fortitude', 'reflex', 'will']) => names.map((s) => ({ target: `saves.${s}`, bonus_type: 'status', ...(against ? { against } : {}), ...line }));
const worse = { at: [[2, -1], [4, -2]] }; // "a –1 status penalty ... increases to –2"
const equal = { times: -1 }; // "a status penalty equal to your cursebound value"
const slow = ['speed', 'speed.*'].map((target) => ({ target, at: [[4, -10]], bonus_type: 'status' }));
// A ranged Strike always; one number covers every spell attack, so a ranged one is a switch.
const wind = [{ target: 'strikes.*.*.attack', where: { kind: 'ranged' }, at: [[2, -2]], bonus_type: 'circumstance' },
  ...['spellcasting.*.attack', 'spells.innate_attack'].map((target) => ({ target, at: [[2, -2]], bonus_type: 'circumstance', situation: 'with a ranged spell attack' }))];
const mystery = (entry_id, name, feat, cursebound, rest = {}) => ({ entry_id, encodes: [MYSTERY_FEAT(name)], cursebound,
  nodes: Object.fromEntries(cursebound.filter((l) => l.target?.startsWith('weaknesses.')).map((l) => [l.target, { base: 0 }])),
  grants: [{ id: 'oracle-feat', level: 1, feat_kind: 'class', ref: { name: FEATS[feat][0], entry_id: FEATS[feat][1], game_id: FEATS[feat][2], version: '1.0', book: 'Player Core 2', page: 138 } }], ...rest });

// Life's healing penalty for the sheet at each level, the last level's taken off.
const healing = Array.from({ length: 20 }, (_, i) => i + 1).flatMap((l) => [
  { target: 'abilities.automatic', op: 'add', level: l, entry: { id: `outpouring_life_${l}`, name: 'Healing while cursebound', text: `At level ${l}, a magical effect that restores Hit Points to you restores ${l} fewer for each point of your cursebound value.` } },
  ...(l > 1 ? [{ target: 'abilities.automatic', op: 'remove', level: l, entry: { id: `outpouring_life_${l - 1}` } }] : [])]);

export default [
  mystery('ed54b9b4-d150-43f6-a6cf-9ae9eea3a694', 'Ancestors', 'whispers', [{ as: 'clumsy', times: 1 }]),
  mystery('9efd271c-24cb-4151-a092-8a7032abd3b5', 'Battle', 'warning', [weak('spells', [1, 2], [3, 0, 1]), ...saves('spells', worse)]),
  mystery('f2074d88-cdda-49cf-8a0d-e3a8dcef980c', 'Bones', 'scales', [...['vitality', 'void'].flatMap((t) => [weak(t, [1, 2], [3, 5, 1]), immune(t)]), ...saves(undefined, worse, ['fortitude'])]),
  // "saves and DCs against all forms of forced movement": a save's DC is its number.
  mystery('bcd96831-9b73-4d6b-84d2-469b5c7ad5bb', 'Cosmos', 'warning', [{ as: 'enfeebled', times: 1 }, ...saves('forced movement', equal)]),
  mystery('5d6222c3-8f28-4cf0-b224-88705ff9fd6e', 'Flames', 'harm', [immune('fire')]),
  mystery('7f941c7c-596e-4e81-8232-97cc51dee051', 'Life', 'scales', [], { effects: healing }),
  mystery('c78edba6-7e96-4590-9626-ffee4d5a1457', 'Lore', 'whispers', [{ target: 'perception', bonus_type: 'status', ...equal }, ...saves(undefined, equal, ['will']), { as: 'stupefied', at: [[4, 1]] }]),
  // Its immunities and resistances are suppressed only against some electricity effects, so they stay and the curse's text says it.
  mystery('d70343ee-687c-45f0-96b9-2f6c6a54c01a', 'Tempest', 'harm', [weak('electricity', [1, 2], [3, 5, 1]), ...wind, ...slow]),
  mystery('b857e654-cbb0-4ba0-9182-4abdcc7afc6c', 'Ash', 'whispers', [weak('fire', [1, 2], [3, 5, 1]), immune('fire'), ...wind, ...slow]),
  mystery('fd9e849c-6b67-4bc2-9fe8-1117be7db1a6', 'Blight', 'whispers', [...['acid', 'poison'].map((t) => weak(t, [1, 2], [3, 0, 2])), ...saves('diseases and poisons', worse)]),
  mystery('76db15dc-f9bf-4c2f-9ad2-929b7225e29c', 'Time', 'warning', [{ target: 'ac', bonus_type: 'status', against: 'attacks from reactions or free actions', ...equal }, ...saves('effects that would make you fatigued or slowed', equal)]),
];
