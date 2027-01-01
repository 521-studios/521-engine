// Sorcerer feats, levels 1 to 10 (Player Core 2 pp. 152-155). Each was read in full; those that are an action or reaction of their own are in
// review/no_rules.js, and Familiar, Cantrip Expansion, Enhanced Familiar and Bespell Strikes are in feat/wizard.js.
import { bloodMagic } from '../../sorcerer.js';

const LEARNED = 'spellcasting.sorcerer.learned';
const BOOK = 'spellcasting.sorcerer.book';
const TOP = { nodes: { 'feat.{app}.daily': { base: 1 }, 'feat.{app}.top_rank': { base: 1 } }, effects: [3, 5, 7, 9, 11, 13, 15, 17, 19].map((level) => ({ target: 'feat.{app}.top_rank', value: 1, level })) };
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const SKILL = { id: 'skill', level: 1, from: { list: 'skills' }, new: 'skill', text: 'You become trained in one skill of your choice.', effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1 }] };
// A spell for the day that isn't in the repertoire.
const today = (id, from) => ({ id, level: 1, optional: true, daily: true, pool: 'feat.{app}.daily', adds: { list: LEARNED, rank: 'own', unranked: 'cantrip' },
  from: { type: 'spell', level: { max: { node: 'feat.{app}.top_rank' } }, ...from } });
// An additional slot, on the sheet under the feat's name.
const slot = (name, spells, holds) => ({ nodes: { 'spellcasting.sorcerer.extra_slots': { list: true } },
  effects: [{ target: 'spellcasting.sorcerer.extra_slots', op: 'add', entry: { id: name.toLowerCase().replace(' ', '_'), name, slots: 1, spells: holds.map(([spell, aonid, entry_id]) => ({ name: spell, aonid, entry_id })) } }, says(name.toLowerCase().replace(' ', '_'), name, `You gain an additional spell slot of your highest rank, which you can use only to cast ${spells}. You can cast either of these spells using that spell slot, even if they aren't in your spell repertoire.`)] });

// Each bloodline's blood magic effect (Player Core 2 pp. 149-152, and the Aesir's, Battlecry!), for Crossblooded Evolution.
const BLOOD_MAGIC = [
  ['Aberrant', 'Eerie Veil', 'An ominous pall spills from your mind. Either one target takes a –1 status penalty to Will saving throws for 1 round or you gain a +2 status bonus to Will saving throws for 1 round.'],
  ['Angelic', 'Divine Aura', 'You project a warming aura that protects you or one target, granting a +1 status bonus to saving throws for 1 round.'],
  ['Demonic', 'Corruption of Sin', 'You mentally broadcast brief glimpses into the darkest desires of the mind. Either a target takes a –1 status penalty to AC for 1 round, or you gain a +2 status bonus to Intimidation checks for 1 round.'],
  ['Diabolic', 'Tongue of Flame', "Your tongue becomes laced with the fires of Hell, and you can either lash out at a foe with it or swallow it to make your lies more palatable. Either a target takes 1 fire damage per spell rank (if the spell already deals initial fire damage, combine this with the spell's initial damage before determining weaknesses and resistances), or you gain a +2 status bonus to Deception checks for 1 round."],
  ['Draconic', 'Scaly Hide', 'Draconic scales grow briefly on you or one target, granting a +1 status bonus to AC for 1 round.'],
  ['Elemental', 'Elemental Fury', "Elemental energy wreathes your form and infuses your magic. Either you gain a +2 status bonus to Intimidation checks for 1 round, or a target takes 1 damage per spell rank; this damage type is listed under your elemental influence. If the spell already deals that type of damage, combine it with the spell's initial damage before determining weaknesses and resistances."],
  ['Fey', 'Cloak of Ribbons', "Colorful fey ribbons dance around you. Either you gain a +2 status bonus to Performance checks for 1 round, or you can become concealed for 1 round. Such obvious concealment can't be used to Hide."],
  ['Hag', 'Retributive Spite', "Malice and acrimony take physical form around you. You deal 4 mental damage per spell rank (basic Will save) to the first creature that deals damage to you before the end of your next turn; if no creature damages you in that time, you consume that spite to gain temporary Hit Points at the beginning of your next turn equal to the spell's rank. These temporary Hit Points last until the beginning of your following turn."],
  ['Imperial', 'Imperious Defense', 'Raw magic emanates from every cell in your body, protecting you. Until the start of your next turn, you gain your choice of either a +1 status bonus to AC or a +1 status bonus to saving throws.'],
  ['Undead', 'Stolen Life', "You can channel the necromantic energy in your blood. Either you gain temporary Hit Points equal to the spell's rank that last until the start of your next turn, or a target takes 1 void damage per spell rank (if the spell already deals initial void damage, combine this with the spell's initial damage before determining weaknesses and resistances)."],
  ['Aesir', 'Call the Storm', 'You bring down a bolt of lightning to damage a foe or energize yourself. Either you gain a +2 status bonus to Reflex saving throws for 1 round, or a target takes 1 electricity damage per spell rank (if the spell already deals initial electricity damage, combine this with the spell’s initial damage before determining weaknesses and resistances).'],
];
const INFLUENCES = { Air: 'slashing', Earth: 'bludgeoning', Fire: 'fire', Metal: 'piercing', Water: 'bludgeoning', Wood: 'bludgeoning' };
const crossed = ([name, own, words]) => {
  const option = (kind, more = []) => ({ id: `${name}${kind ? ` ${kind}` : ''}`.toLowerCase().replace(' ', '_'), name: kind ? `${name} (${kind})` : name,
    when: { node: `sorcerer.own_bloodline.${name.toLowerCase()}`, max: 0, off: "your own bloodline's" }, effects: [...bloodMagic(own, own, words), ...more] });
  return name !== 'Elemental' ? [option()] : Object.entries(INFLUENCES).map(([kind, damage]) => option(kind, [says('blood_magic_damage_crossblooded', 'Blood Magic Damage (Crossblooded Evolution)', `Your elemental blood magic's damage is ${damage}.`)]));
};

export default [
  // Propelling Sorcery
  { entry_id: 'c76e6644-0eed-4549-b6c8-7f54d6b88899', effects: [says('blood_magic_propelling_sorcery', 'Blood Magic (Propelling Sorcery)', 'You channel your magic outward into a rush of movement. Either you Step as a free action or move the target 5 feet in a direction of your choice.')] },
  // Arcane Evolution, as the Bard's Esoteric Polymath: "one spell" is one pick over two choices.
  { entry_id: '2f8f1f80-b6e5-4a81-8eec-280785c883bb', nodes: { [BOOK]: { list: true }, ...TOP.nodes }, effects: TOP.effects,
    choices: [SKILL,
      { id: 'book', level: 1, optional: true, count: null, adds: BOOK, from: { type: 'spell', traits: ['arcane'], not_traits: ['cantrip', 'focus'] }, text: 'Arcane spells you added with the Learn a Spell activity.' },
      { id: 'evolution-signature', level: 1, optional: true, daily: true, pool: 'feat.{app}.daily', signature: true, from: { list: LEARNED, not_traits: ['cantrip'] } },
      today('evolution-spell', { not_traits: ['cantrip', 'focus'], not_on_list: { list: LEARNED, off: "already in your repertoire: choose it as the day's signature spell" }, on_list: { list: BOOK, off: "not a spell you've added with Learn a Spell" } })],
    not_encoded: ['Arcane Evolution: "you temporarily add it to your repertoire at the spell rank of your choice". The sheet uses the spell\'s own rank'] },
  // Divine Evolution, Primal Evolution
  { entry_id: 'c1c32c5b-d01b-4731-a09f-a041542edf7e', ...slot('Divine Evolution', 'your choice of heal or harm', [['heal', 1554, '5ec21688-672b-4547-a1ab-2eb3f366d3f7'], ['harm', 1552, 'ecc373a5-64e8-4da3-88f4-497fe3827835']]) },
  { entry_id: '92244542-5816-46c0-9818-8e18966ad486', ...slot('Primal Evolution', 'summon animal or summon plant or fungus', [['summon animal', 1694, '6a9f7fca-1c0f-497e-bfae-4b6002f17b69'], ['summon plant or fungus', 1705, 'f49b3aa5-b82c-4fa4-849d-2514cf356337']]) },
  // Occult Evolution
  { entry_id: 'b1fc140f-5890-4cec-9350-0dffde78bb57', ...TOP,
    choices: [SKILL, today('evolution-spell', { traits: ['mental', 'occult'], not_traits: ['focus'], access: ['uncommon', 'rare', 'unique'], not_on_list: { list: LEARNED, off: 'already in your repertoire' } })],
    not_encoded: ['Occult Evolution: print gives no rank for the spell you add. The sheet uses its own rank; ask your GM'] },
  // Levels 6 to 10 (fc82.99). Advanced Bloodline and Greater Bloodline, p. 154: the bloodline's own record adds the spell (bloodlineRules in pf2e/records.js).
  { entry_id: 'd885cb04-4d45-4f15-a611-811c57c1eee5', effects: [] },
  { entry_id: '283a711c-7462-4642-ae5d-116baad5d0d6', effects: [] },
  // Diverting Vortex, p. 154.
  { entry_id: 'cb86baed-bb9e-4d7f-a23f-d09088540494', effects: [{ target: 'ac', value: 1, bonus_type: 'status', situation: 'with Diverting Vortex, against ranged weapon attacks and physical ranged unarmed attacks' }] },
  // Energy Ward, p. 154.
  { entry_id: '73dac9d8-9d21-4307-9f51-5176b03d5e6d', not_encoded: ['Energy Ward: "you gain resistance to one type of energy ... equal to 4 + the rank of the spell". Not on the sheet'] },
  // Bloodline Resistance, p. 154.
  { entry_id: '7627a9f1-a795-4a96-80cf-58bfbed1b15b', effects: ['fortitude', 'reflex', 'will'].map((s) => ({ target: `saves.${s}`, value: 1, bonus_type: 'status', against: 'spells and magical effects' })) },
  // Crossblooded Evolution, p. 154. Older bloodlines' have no name, and are the GM's to allow.
  { entry_id: 'c1790eb3-6afe-44c1-91da-59361a4d3f27', nodes: Object.fromEntries(BLOOD_MAGIC.map(([name]) => [`sorcerer.own_bloodline.${name.toLowerCase()}`, { base: 0 }])),
    choices: [{ id: 'bloodline', level: 1, text: 'Choose another bloodline. You know the blood magic effect of that bloodline.', options: BLOOD_MAGIC.flatMap(crossed) }],
    not_encoded: ["Crossblooded Evolution: bloodlines from before the remaster aren't among its choices"] },
  // Explosion of Power, p. 154.
  { entry_id: 'f0a9ac07-f187-4849-8bc0-753ba3ff1da1', effects: [says('blood_magic_explosion_of_power', 'Blood Magic (Explosion of Power)', 'Raw power explodes outward from you. Each creature within a 5-foot emanation takes 1d6 damage per rank of the spell you just cast (basic Reflex save). The type of damage depends on the tradition of your bloodline. If you cast arcane spells, you deal force damage. If you cast divine spells, you deal spirit damage. If you cast occult spells, you deal mental damage. If you cast primal spells, you deal fire damage.')] },
  // Signature Spell Expansion, p. 154: "two additional", so none the class's own picks have.
  { entry_id: '445e4bef-4ab7-4df8-a1f7-9818c4956601', choices: [{ id: 'signature', level: 1, count: 2, distinct: 'sorcerer-signature', signature: true, from: { list: LEARNED, level: { min: 1, max: 3 }, not_traits: ['cantrip'] }, text: 'You gain two additional signature spells, each of which must have a base rank of 3rd or lower.' }] },
];
