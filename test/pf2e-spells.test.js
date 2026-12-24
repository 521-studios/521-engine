import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyStep, tagItems } from '../pf2e/apply.js';

// Ranks and spells as pfsrd2 prints them (Grigori's Occult Spontaneous Spells, cut down).
const sp = (name, extra = {}) => ({ name, subtype: 'spell', type: 'stat_block_section', ...extra });
const rank = (level, spells, extra = {}) => ({ level, level_text: `${level}th`, spells, subtype: 'spell_list', type: 'stat_block_section', ...extra });
const caster = () => tagItems({
  name: 'Grigori',
  stat_block: {
    offense: {
      offensive_actions: [
        { name: 'Rapier', attack: { attack_type: 'melee', name: 'rapier' } },
        { name: 'Occult Spontaneous Spells', offensive_action_type: 'spells', spells: { spell_list: [
          rank(4, [sp('glibness', { count: 1 }), sp('suggestion', { count_text: '2 slots' })]),
          rank(2, [sp('invisibility', { count: 1 }), sp('paranoia', { count_text: '3 slots' })]),
          rank(5, [sp('daze')], { cantrips: true }),
          rank(4, [sp('tongues')], { constant: true }),
        ] } },
        { name: 'Sneak Attack' },
      ],
    },
  },
}, 'base');
const go = (doc, kind, params, id = '01SP') => {
  const r = applyStep(doc, { kind, id, on: true, v: 1, params });
  assert.equal(r.status, 'applied', r.reason);
  return r.doc;
};
const entry = (d) => d.stat_block.offense.offensive_actions.find((a) => a.offensive_action_type === 'spells');
const SECTION = (d) => `/stat_block/offense/offensive_actions/@${entry(d).lab_id}/spells/spell_list`;
const show = (d) => entry(d).spells.spell_list.map((r) => `${r.constant ? 'C' : r.cantrips ? 'c' : ''}${r.level}:` + r.spells.map((s) => s.name + (s.count_text ? `[${s.count_text}]` : '')).join(','));

test('a spell joins its rank alphabetically; the slots move to it when it comes last', () => {
  const d = caster();
  const mid = go(d, 'add', { section: SECTION(d), item: rank(4, [sp('hypnotize')]) });
  assert.deepEqual(show(mid)[0], '4:glibness,hypnotize,suggestion[2 slots]');
  const last = go(mid, 'add', { section: SECTION(d), item: rank(4, [sp('warp mind')]) }, '01SQ');
  assert.deepEqual(show(last)[0], '4:glibness,hypnotize,suggestion,warp mind[2 slots]');
  const r4 = entry(last).spells.spell_list[0];
  assert.equal(r4.lab_id, entry(d).spells.spell_list[0].lab_id, 'the merged rank keeps its id');
  assert.match(r4.spells.at(-1).lab_id, /^01SQ\./, "the spell's id names its step");
  const timed = go(d, 'add', { section: SECTION(d), item: rank(4, [sp('warp mind', { count_text: '×2' })]) });
  assert.deepEqual(show(timed)[0], '4:glibness,suggestion[2 slots],warp mind[×2]', 'a spell with its own count_text keeps it');
});

test('a new rank goes in book order: ranks high to low, then cantrips, then constant', () => {
  const d = caster();
  const s = SECTION(d);
  let out = go(d, 'add', { section: s, item: rank(3, [sp('slow')]) }, 'a');
  out = go(out, 'add', { section: s, item: rank(6, [sp('feeblemind')]) }, 'b');
  out = go(out, 'add', { section: s, item: rank(1, [sp('fear')], { constant: true }) }, 'c');
  out = go(out, 'add', { section: s, item: rank(5, [sp('detect magic')], { cantrips: true }) }, 'd');
  assert.deepEqual(show(out), ['6:feeblemind', '4:glibness,suggestion[2 slots]', '3:slow', '2:invisibility,paranoia[3 slots]',
    'c5:daze,detect magic', 'C4:tongues', 'C1:fear']);
  assert.match(entry(out).spells.spell_list[0].spells[0].lab_id, /^b\./);
  const two = applyStep(d, { kind: 'add', id: 'x', on: true, v: 1, params: { section: s, item: rank(3, [sp('slow'), sp('haste')]) } });
  assert.equal(two.status, 'failed');
});

test('removing a spell moves the slots to the new last spell, and the last spell takes its rank with it', () => {
  const d = caster();
  const [r4, r2] = entry(d).spells.spell_list;
  const at = (r, s) => `${SECTION(d)}/@${r.lab_id}/spells/@${s.lab_id}`;
  const off = go(d, 'remove', { target: at(r4, r4.spells[1]) });
  assert.deepEqual(show(off)[0], '4:glibness[2 slots]');
  const first = go(d, 'remove', { target: at(r2, r2.spells[0]) });
  assert.deepEqual(show(first)[1], '2:paranoia[3 slots]');
  const empty = go(off, 'remove', { target: at(r4, r4.spells[0]) });
  assert.deepEqual(show(empty), ['2:invisibility,paranoia[3 slots]', 'c5:daze', 'C4:tongues']);
  let none = d;
  for (const r of entry(d).spells.spell_list) for (const s of r.spells) none = go(none, 'remove', { target: at(r, s) });
  assert.deepEqual(entry(none).spells.spell_list, [], 'the entry stays; the GM removes it separately');
});

test('a new spell entry goes after the last spell entry, or after the last Strike, or first', () => {
  const add = (d) => go(d, 'add', { section: '/stat_block/offense/offensive_actions', item: { name: 'Arcane Innate Spells', offensive_action_type: 'spells', spells: { spell_list: [] } } });
  const names = (d) => d.stat_block.offense.offensive_actions.map((a) => a.name);
  const d = caster();
  assert.deepEqual(names(add(d)), ['Rapier', 'Occult Spontaneous Spells', 'Arcane Innate Spells', 'Sneak Attack']);
  const bare = { ...d, stat_block: { offense: { offensive_actions: d.stat_block.offense.offensive_actions.filter((a) => !a.spells) } } };
  assert.deepEqual(names(add(bare)), ['Rapier', 'Arcane Innate Spells', 'Sneak Attack']);
  const none = { ...d, stat_block: { offense: { offensive_actions: [d.stat_block.offense.offensive_actions[2]] } } };
  assert.deepEqual(names(add(none)), ['Arcane Innate Spells', 'Sneak Attack']);
});
