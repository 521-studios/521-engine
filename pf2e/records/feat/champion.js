// Champion feats, levels 1 to 4 (Player Core 2 pp. 93-95). Each was read in full; those that change only what happens inside a reaction or an
// action are in review/no_rules.js. Prerequisites are checked, never enforced (pf2e/prerequisites.js).
const SAVES = ['fortitude', 'reflex', 'will'];
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const ILL = 'diseases and poisons';
const degree = (save, from, to, text, rest) => ({ target: `degrees.saves.${save}`, op: 'add', entry: { id: `divine-health-${from}`, from, to, traits: ['disease', 'poison'], text }, ...rest });
const MERCIES = [['body', 'Mercy of the Body', 'blinded, dazzled, deafened, enfeebled, sickened'], ['grace', 'Mercy of Grace', 'clumsy, grabbed, paralyzed'], ['mind', 'Mercy of the Mind', 'fleeing, frightened, stupefied']];

export default [
  // Deity's Domain: the domain's initial spell, a devotion spell (domainRules in pf2e/records.js).
  { entry_id: '7566eb19-4ebc-4327-8ae6-469356e85bdd',
    choices: [{ id: 'domain', level: 1, from: { type: 'domain', on_list: { list: 'deity.domains', only: true, off: "not one of your deity's domains" } } }] },
  // Faithful Steed: a young animal companion.
  { entry_id: '805084a6-fc45-4e86-9c7b-1cb880fc4ea3', grants: [{ id: 'companion', level: 1, ref: { id: 'pf2e:companion' } }],
    not_encoded: ['Faithful Steed: "If you have the holy or unholy trait, your mount gains it as well, as do the mount’s Strikes." Not on the companion\'s sheet',
      'Faithful Steed: "Typically, the steed is an animal companion with the mount ability (such as a horse). The GM might allow another animal companion option". Not checked'] },
  // Divine Grace
  { entry_id: '312bdc5f-035f-4081-b1db-49e750880f78', effects: SAVES.map((s) => ({ target: `saves.${s}`, value: 2, bonus_type: 'circumstance', situation: 'against a spell, with Divine Grace' })) },
  // Divine Health
  { entry_id: '171b8ec6-4794-4b67-8c5f-4bbebdcbea16',
    effects: [...SAVES.flatMap((s) => [{ target: `saves.${s}`, value: 2, bonus_type: 'status', against: ILL },
      degree(s, 'success', 'critical_success', 'If you roll a success on a save against a disease or poison, you get a critical success instead.'),
      degree(s, 'critical_failure', 'failure', 'When you roll a critical failure on a save against a disease or poison, you get a failure instead.', { level: 9 })]),
    says('divine_health', 'Divine Health', "You gain a +2 status bonus to flat checks to recover from persistent poison damage. Allies in your champion's aura gain a +1 status bonus to saves against diseases and poisons and to flat checks to recover from persistent poison damage.")] },
  // Aura of Courage
  { entry_id: '3e0214c9-7222-4d17-b521-c8642dc819ae', effects: [{ target: 'condition_gained.frightened', value: -1 },
    says('aura_of_courage', 'Aura of Courage', "Whenever you become frightened, reduce the condition value by 1 (to a minimum of 0). At the end of your turn, each ally in your champion's aura reduces its frightened value by 1.")] },
  // Aura of Despair
  { entry_id: '6dd4d05c-6d70-4fe9-844c-25801c5add69', effects: [says('aura_of_despair', 'Aura of Despair', "Enemies in your champion's aura take a –1 circumstance penalty to saving throws against fear. In addition, an enemy that ends its turn in your champion's aura can't reduce the value of its frightened condition below 1.")] },
  // Cruelty, Mercy and Security: a second way to cast a devotion spell, whose own record doesn't say it.
  { entry_id: 'df4472b3-6430-4338-99cb-1a9151e4f4a9', effects: [says('cruelty', 'Cruelty', "You can cast touch of the void targeting a living creature using 2 actions instead of 1. If you do, the target is also enfeebled 1 for 1 minute if it fails its save (enfeebled 2 if it critically fails).")] },
  { entry_id: '98e6c7c1-06f8-4fd4-80d4-e3755f468f4f',
    choices: [{ id: 'mercy', level: 1, distinct: 'mercy', options: MERCIES.map(([id, name, conditions]) => ({ id, name, effects: [says(`mercy_${id}`, name, `You can cast lay on hands targeting a living creature using 2 actions instead of 1. If you do, you can attempt to counteract one condition of your choice affecting the target: ${conditions}.`)] })) }] },
  { entry_id: 'd0364f5b-8115-4997-8efe-38f78fa872de', effects: [says('security', 'Security', "You can cast shields of the spirit using 2 actions instead of 1. If you do, you can choose one ally in your champion's aura to gain a spirit shield that accompanies it. For 1 minute, that ally gains the benefits of shields of the spirit, even while the ally isn't in your champion's aura and even if your shield isn't raised. If you create another companion shield, any previous one ends.")] },
];
