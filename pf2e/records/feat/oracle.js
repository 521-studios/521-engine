// Oracle feats, levels 1 to 10 (Player Core 2 pp. 138-141). Each was read in full; those that change nothing on the sheet are in review/no_rules.js, and
// Cantrip Expansion and Bespell Strikes are in feat/wizard.js.
const WITH = 'with Meddling Futures';
const status = (target, value, situation, rest = {}) => ({ target, value, bonus_type: 'status', situation, ...rest });
const SAVES = ['fortitude', 'reflex', 'will'].map((s) => `saves.${s}`);
const at3 = (who) => `${WITH} (${who}), while at least cursebound 3`;
const DAMAGE = { where: { main: true } };
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });

export default [
  // Nudge the Scales: "during your daily preparations" you choose a side; life is how most living creatures already are.
  { entry_id: '19287b70-28c8-407f-9097-d496a07ef6c1', choices: [{ id: 'side', level: 1, daily: true, optional: true, text: 'You can meditate during your daily preparations to place yourself on one side of the scales. Choose life or death.',
    options: [{ id: 'life', name: 'Life' }, { id: 'death', name: 'Death', effects: [{ target: 'abilities.automatic', op: 'add', entry: { id: 'void_healing', name: 'void healing', aonid: 83, game_obj: 'MonsterAbilities', on: 'hitpoints' } }] }] }] },
  // Whispers of Weakness: "your next attack roll (or skill check made as part of an attack action)".
  { entry_id: '15144565-e490-4408-af07-940034122ae6', effects: ['strikes.*.*.attack', 'spellcasting.*.attack', 'spells.innate_attack', 'skills.*'].map((n) => status(n, 2, 'with Whispers of Weakness, on your next attack against that foe this turn')) },
  // Divine Aegis
  { entry_id: '2c377bf8-3b3b-45ec-802a-947a7ab4bf03', effects: [[1, 'non-divine magical effects'], [-1, 'divine effects']].flatMap(([value, what]) => SAVES.map((target) => ({ target, value, bonus_type: 'circumstance', situation: `with Divine Aegis, against ${what}` }))) },
  // Domain Acumen: the domain's initial spell, a revelation spell (domainRules in pf2e/records.js).
  { entry_id: 'd1ac6c1a-ef38-4102-bfb7-9c335bcf12ac',
    choices: [{ id: 'domain', level: 1, distinct: 'domain-acumen', from: { type: 'domain', on_list: { list: 'oracle.domains', only: true, off: "not one of your mystery's domains" } } }] },
  // Meddling Futures. The Wanderer's is for a Stride, Fly, Climb or Burrow, "if you have the relevant speed" (character.js draws only those). The Sage's bonus is to a spell's damage or healing, which has no number here.
  { entry_id: 'c735c74d-0f64-4e30-ada4-96ce962fc7c8', effects: [status('strikes.*.*.attack', 1, `${WITH} (Warrior)`), status('strikes.*.*.damage.*.flat', 2, `${WITH} (Warrior)`, DAMAGE), status('strikes.*.*.damage.*.flat', 6, at3('Warrior'), DAMAGE),
    ...['perception', 'skills.*'].flatMap((n) => [status(n, 1, `${WITH} (Adept)`), status(n, 2, at3('Adept'))]), ...['speed', 'speed.fly', 'speed.climb', 'speed.burrow'].flatMap((n) => [status(n, 10, `${WITH} (Wanderer)`), status(n, 20, at3('Wanderer'))]),
    { target: 'abilities.automatic', op: 'add', entry: { id: 'meddling_futures_sage', name: 'Meddling Futures (Sage)', text: 'You must attempt to Cast a Spell. You gain a status bonus to the spell’s damage or healing equal to the spell’s rank, or equal to the spell’s rank + 3 if you are at least cursebound 3.' } }] },
  // Levels 6 to 10 (fc82.99). Advanced Revelation, p. 140: the mystery's own record adds its advanced spell while this feat is there (mysteryRules in pf2e/records.js).
  { entry_id: '7deedff7-523b-46fb-815e-2d6b62d67bf7', effects: [] },
  // Gifted Power, p. 140: the slot is the mystery's too, since it holds its granted spells.
  { entry_id: '27caa825-25b1-4e1a-b0cb-cb18816ffcbd', effects: [says('gifted_power', 'Gifted Power', "You have an extra spell slot of your highest rank, which you can use only to cast one of your mystery's granted spells, heightened to this rank. If you have the divine access class feature or Mysterious Repertoire feat, you can cast spells that you learned from those abilities using the additional spell slot from Gifted Power.")] },
  // Spiritual Sense, p. 140.
  { entry_id: '8af34bf1-4073-467d-8a5e-6e5e9b1037e8', effects: [says('spiritual_sense', 'Spiritual Sense', "While you're exploring but not Searching, the GM rolls a secret check for you to find haunts that usually require Searching, as well as spirits, creatures on the Ethereal Plane, and beings made entirely of spiritual essence such as celestials, fiends, and monitors. You can also potentially notice ethereal creatures and spirits inside solid objects, provided they are within 30 feet of you. This applies while Searching, while Seeking, and on the automatic secret check you gain while exploring even if you aren't Searching. You can still notice spirits only on a successful check, and you can't see them if they're more than 5 feet inside an object. When you notice a creature with this sense, you also learn its location, making it hidden to you if it had been undetected.")] },
  // Water Walker, p. 141.
  { entry_id: '648cb921-cff9-4294-8b0a-1637a1fe71d8', effects: [says('water_walker', 'Water Walker', "When you are cursebound 1, you can Stride across liquids that don't support your weight, but you must end your movement on a surface that can support you or you fall into the liquid as normal. When you are cursebound 2 or worse, you gain the effects of water walk.")] },
];
