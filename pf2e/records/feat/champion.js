// Champion feats, levels 1 to 10 (Player Core 2 pp. 93-97). Each was read in full; those that change only what happens inside a reaction or an
// action are in review/no_rules.js. Prerequisites are checked, never enforced (pf2e/prerequisites.js).
import { BY_STRIKE_RANK } from '../../modules.js';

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
  // Levels 6 to 10 (fc82.99). Loyal Warhorse, p. 95, and Imposing Destrier, p. 97, as the Druid's companion feats (feat/druid.js).
  { entry_id: '0eba0a49-a62f-4d3a-a800-5bcd58c2aced', grants: [{ id: 'mature', level: 1, ref: { id: 'pf2e:companion:mature' } }], companion: { effects: [], says: true } },
  { entry_id: 'fdf9e1fb-edc0-49c0-8e29-602af6e4cad7', companion: { effects: [], says: true },
    choices: [{ id: 'advancement', level: 1, from: { type: 'companion_advancement', kind: 'advanced', access: ['uncommon', 'rare'] }, text: 'The mount you gained with Faithful Steed is now a nimble or savage animal companion.' }] },
  // Smite, p. 96: +3, +4 for a master with the Strike; +4, or +6, if one of you is holy and the other unholy. All status bonuses, so the higher counts.
  { entry_id: '27b23c47-3c7b-4d3b-9c2f-5b4cada32839',
    effects: [['with Smite, against its target', [3, 3, 3, 4, 4]], ['with Smite, you and its target holy and unholy', [4, 4, 4, 6, 6]]]
      .map(([situation, by]) => ({ target: 'strikes.*.*.damage.0.flat', where: { main: true }, compute: BY_STRIKE_RANK, args: { by }, bonus_type: 'status', situation })) },
  // Advanced Deity's Domain, p. 96: the domain's own record adds its advanced spell while this feat is there (domainRules in pf2e/records.js).
  { entry_id: '91d00f58-58ed-44c6-9893-1a01a50dc0e9', effects: [] },
  // Greater Cruelty, Greater Mercy, Greater Security and Heal Mount, pp. 96-97: what a devotion spell does, as Cruelty above.
  { entry_id: '9c1b5d04-9552-4880-bb9a-4fd6f19ec537', effects: [says('greater_cruelty', 'Greater Cruelty', "When you use Cruelty, you can choose to make the target clumsy or stupefied instead, with the same condition value. Make the choice when you Cast the Spell (before you know the result of the target's save).")] },
  { entry_id: 'eb2e8ed1-eee3-42bd-a6b7-aea34428dc14', effects: [says('greater_mercy', 'Greater Mercy', "Add the following options to the list of conditions you can counteract for any type of mercy you can grant. Mercy of the Body drained, slowed; if you're 16th level, add stunned; Mercy of Grace immobilized, restrained, slowed; if you're 12th level, add petrified; if you're 16th level, add stunned; Mercy of the Mind confused, controlled, slowed; if you're 16th level, add doomed and stunned.")] },
  { entry_id: 'b4118331-1cb4-442a-8745-7ae19ec32a87', effects: [says('greater_security', 'Greater Security', 'While the companion shield is in effect, if your shield is raised, the ally with the companion shield gets the same bonus to AC your shield grants, and you can trigger Shield Block if that ally would meet the trigger. This uses your shield\'s statistics and applies damage to your shield.')] },
  { entry_id: 'de59d1a8-fe45-418e-a75a-60b4753bcea6', effects: [says('heal_mount', 'Heal Mount', 'When you cast lay on hands on your mount, instead of the normal amount, the spell restores 10 Hit Points, plus 10 for each heightened rank.')] },
  // Second Blessing, p. 97: one more pick where the first was made (class_feature/champion.js).
  { entry_id: '285c5d95-a495-4201-a7b2-1f7f819a6dc3', nodes: { 'champion.blessings': { base: 0 } }, effects: [{ target: 'champion.blessings', value: 1 }] },
  // Radiant Armament, p. 97.
  { entry_id: '30fc783b-d18d-4998-8a27-e924000dcd36', effects: [says('radiant_armament', 'Radiant Armament', "When you choose the weapon for your blessed armament during your daily preparations, add the astral and brilliant property runes to the list of effects you can choose from. If you're holy, also add the holy rune, and if you're unholy, also add the unholy rune. In addition, you can change the rune you've selected for the day to a different rune from your list as a 10-minute activity that has the concentrate, divine, and exploration traits. Changing the rune doesn't restore abilities that can be used only a limited number of times, such as Holy Healing for the holy rune.")] },
  // Spectral Advance, p. 97.
  { entry_id: '5a71f834-63b5-4279-949d-c07b4d89e788', effects: [{ target: 'spells.focus', op: 'add', entry: { id: 'champion:spectral_advance', name: 'spectral advance', aonid: 2052, class: 'champion', block: 'Champion Devotion Spells' } }] },
];
