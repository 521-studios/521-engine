// How a mature companion goes on (Player Core p. 211, Core Rulebook p. 217, the same numbers), fc82.74: nimble or savage, or what another
// book puts in their place (fc82.83), then the specializations. The records print them as text only, so their numbers are here. What isn't a
// number (Sneak while observed, deny advantage, attacks that count as magical) is the record's own text, in the companion's advancements.
import { WHEN_NODE } from '../../modules.js';
import { OFF_GUARD } from '../../strikes.js';

const rank = (target, value) => ({ target: `rank.${target}`, op: 'rank', value });
const attributes = (by) => Object.entries(by).map(([a, value]) => ({ target: `attributes.${a}`, value }));
const up = (skill) => ({ target: `rank.skills.${skill}`, op: 'increase' });
const main = (value) => ({ target: 'strikes.*.*.damage.0.flat', where: { main: true }, value });
// "either a nimble or savage companion": having both marks the two picks. One of them from two feats counts once.
// needs: read by pf2e/prerequisites.js, which marks a pick that doesn't fit.
const advanced = (entry_id, id, stage, effects, { nodes, companion, ...more } = {}) => ({ entry_id, ...more, stacking: { [`companion_${id}`]: 'highest' },
  nodes: { 'companions.advanced': { base: 0, data: { max: 1 } }, ...nodes }, effects: [{ target: 'companions.advanced', value: 1, bonus_type: `companion_${id}` }],
  companion: { effects: [{ target: 'companion.stage', value: stage, bonus_type: 'companion_stage' }, { target: 'companion.advanced', value: 1 }, ...effects], ...companion } });
const added = (n) => [{ target: 'companion.added_damage', value: n }, main(n)];
const special = (entry_id, effects, more = {}) => ({ entry_id, ...more, companion: { effects, ...more.companion } });
// "Megafauna ... become a savage or indomitable companion", and Book of the Dead p. 37: "A mindless companion can't take specializations
// that would ... grant it benefits to skills other than Acrobatics or Athletics".
const NOT_MEGAFAUNA = { needs: [{ node: 'companions.megafauna', max: 0, text: "a companion that isn't megafauna" }] };
const MINDFUL = { needs: [{ node: 'companions.mindless', max: 0, text: "a companion that isn't mindless" }] };
// Legends p. 121's four, each for one genie's companions.
const touched = (genie) => ({ needs: [{ node: `companions.genie.${genie}`, min: 1, text: `a ${genie}-touched companion` }] });
const speeds = (ids, value) => Object.fromEntries(ids.map((s) => [s, [{ target: s === 'speed' ? s : `speed.${s}`, value, bonus_type: 'status' }]]));

const nimble = (entry_id) => advanced(entry_id, 'nimble', 2, [...added(2), ...attributes({ dex: 2, str: 1, con: 1, wis: 1 }), rank('skills.acrobatics', 2)], NOT_MEGAFAUNA);
const savage = (entry_id) => advanced(entry_id, 'savage', 3, [...added(3), { target: 'companion.grows', value: 1 }, ...attributes({ str: 2, dex: 1, con: 1, wis: 1 }), rank('skills.athletics', 2)]);
// "expert (or master if it was already an expert from its type)": mature made it trained, or expert if its type trains it, so one step up.
const ambusher = (entry_id) => special(entry_id, [up('stealth'), ...attributes({ dex: 1 }), rank('armor.unarmored', 2)], MINDFUL);
// Athletics can't be expert from a type, only from Savage, so Bully makes it expert and no more.
const bully = (entry_id) => special(entry_id, [rank('skills.athletics', 2), up('intimidation'), ...attributes({ str: 1, cha: 3 })], MINDFUL);
const daredevil = (entry_id) => special(entry_id, [rank('skills.acrobatics', 3), ...attributes({ dex: 1 }), rank('armor.unarmored', 2)]);
const racer = (entry_id) => special(entry_id, [rank('saves.fortitude', 4), ...attributes({ con: 1 })], {
  choices: [{ id: 'speed', level: 1, options: ['speed', 'swim', 'fly'], text: 'It gains a +10-foot status bonus to its Speed, swim Speed, or fly Speed (your choice).' }],
  companion: { picks: { speed: speeds(['speed', 'swim', 'fly'], 10) } } });
const tracker = (entry_id) => special(entry_id, [up('survival'), ...attributes({ wis: 1 })], MINDFUL);
const wrecker = (entry_id) => special(entry_id, [rank('skills.athletics', 3), ...attributes({ str: 1 })]);

// Genie-Touched: each genie's resistance and skill, and its 3 damage, "of the same type as the unarmed attack", or fire for an efreeti's: a
// component of its own, which the first specialization doubles.
const GENIES = { djinni: ['acid', 'acrobatics'], efreeti: ['fire', 'acrobatics'], marid: ['fire', 'athletics'], shaitan: ['electricity', 'athletics'] };
const FIRE = '08940807-787f-4c68-bc6e-20b605b4d28c';
const genieDamage = (g) => (g !== 'efreeti' ? added(3) : [{ target: 'strikes.*.*.damage', op: 'append', value: { count: 0, die: 0, flat: 3, type: 'fire' } },
  { target: `strikes.*.*.damage.${FIRE}@{app}.flat`, compute: WHEN_NODE, args: { node: 'companion.specialized', value: 3 } }]);

export default [
  // Player Core, then Core Rulebook.
  nimble('c5341848-1480-4039-90a9-87d3f6f70555'), nimble('fb32a520-7306-4d74-b172-0d58ec731dc2'),
  savage('99ad114e-7ce4-4d67-9842-b6572376c7c2'), savage('88d0f933-5920-474b-80bb-e4701cf766a2'),
  ambusher('72158991-f1c6-4632-ba63-742228128be7'), ambusher('8acd4337-1af3-4ced-81a6-775601b000b4'),
  bully('eadfed0e-7200-4f98-ba3e-cf4108e3b7d5'), bully('b426e3e4-55e9-4422-b01c-d5e7b38fd43d'),
  daredevil('b5b8d707-70b6-42ad-8742-2380588facb0'), daredevil('a702691d-85a1-4170-8cc3-3eb18344ce9e'),
  racer('905ba05d-910a-421e-88ba-5921997f6340'), racer('bbe73a6e-ce83-4572-a571-3ec4325b8db2'),
  tracker('bf5a26a8-a981-46ca-aaec-177fafa468c1'), tracker('19dc96fb-6457-4e3b-b84f-ce76bb3204e4'),
  wrecker('5856ba3f-dd5e-49c9-a903-665039fe7267'), wrecker('d9968189-cee0-4709-aea9-918a6aea5649'),
  // Dark Archive's Unseen: "an extra 1d4 precision damage against flat-footed targets".
  advanced('a66b83cf-4bf1-44ab-995f-99e03421a157', 'unseen', 4, [...added(3), ...attributes({ wis: 2, str: 1, dex: 1, con: 1 }), rank('skills.stealth', 2),
    { target: 'strikes.*.*.damage', op: 'append', value: { count: 1, die: 4, type: 'precision' }, against: OFF_GUARD }]),
  // Legends' Genie-Touched.
  advanced(FIRE, 'genie_touched', 5, attributes({ wis: 2, str: 1, dex: 1, con: 1 }), {
    nodes: Object.fromEntries(Object.keys(GENIES).map((g) => [`companions.genie.${g}`, { base: 0 }])),
    choices: [{ id: 'genie', level: 1, text: 'Select the type of genie whose power infuses your companion.', options: Object.keys(GENIES).map((g) => ({ id: g, name: g[0].toUpperCase() + g.slice(1), effects: [{ target: `companions.genie.${g}`, value: 1 }] })) }],
    companion: { picks: { genie: Object.fromEntries(Object.entries(GENIES).map(([g, [type, skill]]) => [g, [...genieDamage(g), { target: `resistances.${type}`, value: 5, bonus_type: 'resistance' }, rank(`skills.${skill}`, 2)]])) } } }),
  // World Guide p. 117's Indomitable.
  advanced('b2e3d689-ddf0-4e29-a8ba-7fd6cf7d2d4b', 'indomitable', 6, [...added(3), { target: 'companion.grows', value: 1 }, ...attributes({ con: 2, str: 1, dex: 1, wis: 1 }), rank('skills.athletics', 2), rank('armor.barding', 2)],
    { needs: [{ node: 'companions.megafauna', min: 1, text: 'a megafauna companion' }] }),
  // Secrets of Magic's Shade: "expert, or master if it's nimble".
  special('7a9653ee-6c3f-49c1-bb3a-780fff9f73ba', [rank('armor.unarmored', 2), { target: 'senses', op: 'add', entry: { id: 'darkvision', name: 'darkvision' } }], {
    companion: { beside: { nimble: [rank('armor.unarmored', 3)] },
      resistances: [{ type: 'stat_block_section', subtype: 'resistance', name: 'all damage', value: 5, modifiers: [{ type: 'stat_block_section', subtype: 'modifier', name: 'except force' }] }] } }),
  // Deep Diver: "a swim Speed of 30 feet or a +10-foot status bonus to its existing swim Speed".
  special('1b3b0330-fb78-4f50-97b5-4d3ac31bea74', [{ target: 'speed.swim', compute: WHEN_NODE, args: { node: 'companion.no_swim', value: 30 }, bonus_type: 'speed' },
    { target: 'speed.swim', compute: WHEN_NODE, args: { node: 'companion.swims', value: 10 }, bonus_type: 'status' }, ...attributes({ con: 1 }), rank('skills.athletics', 3), rank('armor.barding', 2)], touched('marid')),
  special('4910bb73-f95e-4253-9f59-f82d63d33ea5', [...attributes({ str: 1 }), rank('armor.barding', 2),
    ...[['fortitude', 'Shoved'], ['reflex', 'Tripped']].map(([s, by]) => ({ target: `saves.${s}`, value: 2, bonus_type: 'status', situation: `to prevent being ${by}` }))], touched('shaitan')),
  special('42390469-ee9b-4dfc-a28b-4b782e03e581', [{ target: 'resistances.fire', from: 'level', bonus_type: 'resistance' }, ...attributes({ dex: 1 }), rank('saves.reflex', 4), rank('armor.unarmored', 2)], touched('efreeti')),
  special('b4ebbda5-1a2b-4025-8a6b-e16bb8017cc4', [rank('skills.acrobatics', 3), ...attributes({ dex: 1 }), rank('saves.reflex', 4), rank('armor.unarmored', 2)], { ...touched('djinni'),
    choices: [{ id: 'speed', level: 1, options: ['speed', 'fly'], text: 'It gains a +20-foot status bonus to its Speed or fly Speed (your choice if it has both).' }], companion: { picks: { speed: speeds(['speed', 'fly'], 20) } } }),
];
