// choose_deity (w6dve): a Divine Warden of any published deity. The fixture has families 279 and 581 as pfsrd2-data
// publishes them, cut to their changes, each with "Another deity" after print's sample, and twelve deities with their
// domains, cut to what is read. The alignments are ours until the data has them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyTemplateResult } from '../pf2e/templates.js';

const DATA = JSON.parse(readFileSync(new URL('fixtures/choose-deity.json', import.meta.url), 'utf8'));
const LEGACY = DATA.families['279'];
const REMASTERED = DATA.families['581'];
const resolveRecord = (ref) => DATA.records.filter((r) => (ref.entry_id ? r['entry-id'] === ref.entry_id
  : ref.game_id ? r['game-id'] === ref.game_id : r['game-obj'] === ref['game-obj'] && r.aonid === ref.aonid));
const refOf = (r) => ({ entry_id: r['entry-id'], game_id: r['game-id'], version: '1.0', name: r.name });
const deity = (name, edition) => refOf(DATA.records.find((r) => r.deity && r.name.startsWith(name) && r.edition === edition));
const domains = (edition, ...names) => names.map((n) => refOf(DATA.records.find((r) => r.domain && r.name === n && r.edition === edition)));

const golem = (level = 5, over = {}) => ({ name: 'Golem', stat_block: {
  creature_type: { level, rarity: 'Common', creature_types: ['Construct'], traits: [{ name: 'Construct', type: 'trait' }], ...over },
  defense: { ac: { value: 20 }, hitpoints: [{ hp: 50 }], automatic_abilities: [] }, offense: { offensive_actions: [] } } });
const run = (family, answers, { doc = golem(), ...options } = {}) => applyTemplateResult(doc, family, answers, { resolveRecord, ...options });
const L = (record, answers, more = {}) => ({ id: 'c8/e0', option_indices: [1], record, ...(answers ? { answers } : {}), ...more });
const R = (record, answers, more = {}) => ({ id: 'c7/e0', option_indices: [1], record, ...(answers ? { answers } : {}), ...more });
const listing = (r, id) => r.patch_doc.selections.find((s) => s.id === id);
const questions = (r, id) => (listing(r, id).questions ?? []).map((q) => [q.id, q.open === true]);
const action = (r, name) => r.creature.stat_block.offense.offensive_actions.find((a) => a.name === name);
const spells = (r, name) => action(r, name)?.spells.spell_list[0].spells.map((s) => s.name);
const traits = (r) => r.creature.stat_block.creature_type.traits.map((t) => t.name);
const INNATE = 'Divine Warden Innate Spells';
const DOMAIN = 'Divine Warden Domain Spells';
const bad = (re) => (e) => e.code === 'bad_selection' && re.test(e.message);
const fault = (re) => (e) => e.code === undefined && re.test(e.message);

test("print's samples named as any deity give the same warden at every level, Mask of Fate apart", () => {
  const nethys = L(deity('Nethys', 'legacy'), { domains: domains('legacy', 'Destruction', 'Protection'), font: 'harm' });
  const pharasma = R(deity('Pharasma', 'remastered'), { domains: domains('remastered', 'Death', 'Healing') });
  for (let level = -1; level <= 22; level++) {
    for (const over of [{}, { alignment: 'Lawful Evil', traits: [{ name: 'Lawful' }, { name: 'Evil' }] }]) {
      const doc = golem(level, over);
      assert.deepEqual(run(LEGACY, [nethys], { doc }).creature, run(LEGACY, [{ id: 'c8/e0', option_indices: [0] }], { doc }).creature, `Nethys at ${level}`);
      const sample = run(REMASTERED, [{ id: 'c7/e0', option_indices: [0] }], { doc }).creature;
      sample.stat_block.offense.offensive_actions = sample.stat_block.offense.offensive_actions.filter((a) => a.name !== 'Mask of Fate' && a.ability?.name !== 'Mask of Fate');
      assert.deepEqual(run(REMASTERED, [pharasma], { doc }).creature, sample, `Pharasma at ${level}`);
    }
  }
});

test('a deity picked and nothing answered: what is known applies, and the questions are open', () => {
  const r = run(LEGACY, [L(deity('Calistria', 'legacy'))], { doc: golem(5, { alignment: 'Neutral' }) });
  assert.equal(r.creature.stat_block.creature_type.alignment, 'Chaotic Neutral');
  assert.deepEqual(spells(r, INNATE), ['divine lance'], 'chaotic is an alignment component');
  assert.equal(action(r, DOMAIN), undefined);
  assert.deepEqual(questions(r, 'c8/e0'), [['font', true], ['domains', true]]);
  const [font, picks] = listing(r, 'c8/e0').questions;
  assert.deepEqual([font.count, font.options.map((o) => o.id).sort()], [1, ['harm', 'heal']]);
  assert.deepEqual([picks.count, picks.options.map((o) => [o.name, o.version])], [2, [['Pain', '1.0'], ['Passion', '1.0'], ['Secrecy', '1.0'], ['Trickery', '1.0']]]);
  assert.ok(picks.options.every((o) => o.entry_id && o.game_id));
  assert.equal(listing(r, 'c8/e0').dropped_answers, undefined);
  assert.deepEqual(r.patch_doc.applied_selections, ['c8/e0']);

  const one = run(LEGACY, [L(deity('Calistria', 'legacy'), { domains: domains('legacy', 'Pain'), font: 'heal' })]);
  assert.equal(spells(one, DOMAIN).length, 1, 'one of two domains');
  assert.deepEqual(questions(one, 'c8/e0'), [['font', false], ['domains', true]]);
});

test("alignment: full words and traits; a neutral deity's cantrip is daze; none leaves the creature's own", () => {
  const evil = () => golem(5, { alignment: 'Neutral Evil', traits: [{ name: 'Neutral' }, { name: 'Evil' }] });
  const good = run(LEGACY, [L(deity('Iomedae', 'legacy'))], { doc: evil() });
  assert.equal(good.creature.stat_block.creature_type.alignment, 'Lawful Good');
  assert.deepEqual(traits(good).filter((t) => ['Lawful', 'Good', 'Neutral', 'Evil', 'Chaotic'].includes(t)), ['Lawful', 'Good']);
  assert.deepEqual(spells(good, INNATE), ['divine lance']);
  assert.deepEqual(spells(run(LEGACY, [L(deity('Nethys', 'legacy'))]), INNATE), ['daze']);
  for (const alignment of ['No Alignment', 'Any']) {
    const as = (ref) => resolveRecord(ref).map((d) => (d.deity ? { ...d, deity: { ...d.deity, alignment } } : d));
    const r = run(LEGACY, [L(deity('Iomedae', 'legacy'))], { doc: evil(), resolveRecord: as });
    assert.equal(r.creature.stat_block.creature_type.alignment, 'Neutral Evil', String(alignment));
    assert.deepEqual(spells(r, INNATE), ['daze'], String(alignment));
  }
});

test('a deity with no alignment field: the cantrip is a question where the page has two', () => {
  const evil = { doc: golem(5, { alignment: 'Neutral Evil' }) };
  const pick = (answers) => run(LEGACY, [L(deity('Iomedae', 'remastered'), answers), { id: 'c7/e0', option_indices: [1] }], evil);
  const r = pick();
  assert.equal(r.creature.stat_block.creature_type.alignment, 'Neutral Evil');
  assert.equal(action(r, INNATE), undefined);
  assert.deepEqual(questions(r, 'c8/e0'), [['cantrip', true], ['domains', true]]);
  assert.deepEqual(listing(r, 'c8/e0').questions[0].options.map((o) => o.id), ['divine lance', 'daze']);
  assert.deepEqual([spells(pick({ cantrip: 'daze' }), INNATE), action(pick({ cantrip: 'daze' }), INNATE).spells.spell_attack], [['daze'], undefined]);
  assert.deepEqual(spells(pick({ cantrip: 'divine lance' }), INNATE), ['divine lance']);
  assert.ok(action(pick({ cantrip: 'divine lance' }), INNATE).spells.spell_attack > 0);
  const known = run(LEGACY, [L(deity('Nethys', 'legacy'), { cantrip: 'divine lance' })]);
  assert.deepEqual([spells(known, INNATE), listing(known, 'c8/e0').dropped_answers], [['daze'], [{ id: 'cantrip', answer: 'divine lance' }]], 'a known alignment answers it');
  assert.ok(!questions(run(REMASTERED, [R(deity('Iomedae', 'remastered'))]), 'c7/e0').some(([id]) => id === 'cantrip'));
});

test("domain spells are in the deity's order, however they are answered", () => {
  const [a, b] = domains('remastered', 'Death', 'Healing');
  const names = (picks) => spells(run(REMASTERED, [R(deity('Pharasma', 'remastered'), { domains: picks })], { doc: golem(12) }), DOMAIN);
  assert.deepEqual(names([b, a]), names([a, b]));
});

test('either edition is allowed', () => {
  const r = run(LEGACY, [L(deity('Gozreh', 'remastered'), { domains: domains('remastered', 'Air', 'Water') })]);
  assert.equal(spells(r, DOMAIN).length, 2);
  assert.ok(action(run(REMASTERED, [R(deity('The Godclaw', 'legacy'), { domains: domains('legacy', 'Zeal', 'Tyranny') })]), DOMAIN), 'a pantheon');
});

test('sanctification: must applies, can asks and may stay empty, none gives none', () => {
  const holy = (r) => traits(r).filter((t) => t === 'Holy' || t === 'Unholy');
  assert.deepEqual(holy(run(REMASTERED, [R(deity('Asmodeus', 'remastered'))])), ['Unholy']);
  assert.deepEqual(holy(run(REMASTERED, [R(deity('Pharasma', 'remastered'))])), []);
  const open = run(REMASTERED, [R(deity('Sarenrae', 'remastered'))]);
  assert.deepEqual([holy(open), questions(open, 'c7/e0')], [[], [['sanctification', false], ['domains', true]]]);
  assert.equal(listing(open, 'c7/e0').questions[0].optional, true);
  assert.deepEqual(holy(run(REMASTERED, [R(deity('Sarenrae', 'remastered'), { sanctification: 'holy' })])), ['Holy']);
});

test("the deity's values win over the page's own selects, whichever is answered first", () => {
  const unholy = { id: 'c4/e0', option_indices: [1] };
  for (const answers of [[unholy, R(deity('Apsu', 'remastered'))], [R(deity('Apsu', 'remastered')), unholy]]) {
    const r = run(REMASTERED, answers);
    assert.ok(traits(r).includes('Holy') && !traits(r).includes('Unholy'));
    assert.equal(listing(r, 'c4/e0').replaced_by, 'c7/e0');
    assert.ok(!r.patch_doc.applied_selections.includes('c4/e0'));
  }
  const r = run(LEGACY, [L(deity('Nethys', 'legacy'), { font: 'heal' }), { id: 'c6/e0', option_indices: [1] }, { id: 'c7/e0', option_indices: [0] }]);
  assert.deepEqual(r.creature.stat_block.defense.automatic_abilities.find((a) => a.name === 'Divine Destruction').damage.map((d) => d.damage_type), ['positive']);
  assert.deepEqual(spells(r, INNATE), ['daze']);
  assert.equal(listing(run(REMASTERED, [unholy, { id: 'c7/e0', option_indices: [0] }]), 'c4/e0').replaced_by, undefined, "print's sample replaces nothing");
});

test('two favored weapons are a question; one is named in Faithful Weapon', () => {
  const text = (answers) => action(run(REMASTERED, [R(deity('Apsu', 'remastered'), answers)]), 'Faithful Weapon').ability.text;
  assert.doesNotMatch(text(), /in this case/);
  assert.match(text({ weapon: 'jaws' }), /favored weapon, in this case jaws\. /);
  assert.match(text({ weapon: 'staff' }), /favored weapon, in this case a staff\. /);
});

test("an answer the deity doesn't offer is left out, asked again and named", () => {
  const [death, healing] = domains('remastered', 'Death', 'Healing');
  const r = run(REMASTERED, [R(deity('Sarenrae', 'remastered'), { domains: [death, healing], sanctification: 'unholy', font: 'harm' })]);
  assert.equal(spells(r, DOMAIN).length, 1);
  assert.deepEqual(listing(r, 'c7/e0').dropped_answers, [{ id: 'domains', answer: death }, { id: 'sanctification', answer: 'unholy' }, { id: 'font', answer: 'harm' }]);
  assert.deepEqual(questions(r, 'c7/e0'), [['sanctification', false], ['domains', true]]);
  const three = domains('remastered', 'Fire', 'Sun', 'Truth');
  assert.deepEqual(listing(run(REMASTERED, [R(deity('Sarenrae', 'remastered'), { domains: three })]), 'c7/e0').dropped_answers, [{ id: 'domains', answer: three[2] }], 'one too many');
  assert.deepEqual(listing(run(REMASTERED, [R(deity('Sarenrae', 'remastered'), { domains: [healing, healing] })]), 'c7/e0').questions[1].open, true, 'the same domain twice is one');
  const settled = run(LEGACY, [L(deity('Iomedae', 'legacy'), { font: 'heal', weapon: 'longsword' })]);
  assert.equal(listing(settled, 'c8/e0').dropped_answers, undefined, 'the one value there is, answered anyway');
  assert.deepEqual(listing(run(LEGACY, [L(deity('Iomedae', 'legacy'), { font: 'harm' })]), 'c8/e0').dropped_answers, [{ id: 'font', answer: 'harm' }]);
});

test("fields of the host's own on the choice's record are ignored", () => {
  const ref = deity('Gozreh', 'remastered');
  assert.deepEqual(run(LEGACY, [L({ ...ref, edition: 'remastered' })]).creature, run(LEGACY, [L(ref)]).creature);
});

test('missing names the parts the deity has nothing for, of those the page takes, and never one with a question', () => {
  const missing = (family, record, over, answers) => {
    const as = (ref) => resolveRecord(ref).map((d) => (d.deity ? { ...d, deity: over(d.deity) } : d));
    return listing(run(family, [(family === LEGACY ? L : R)(record, answers)], { resolveRecord: as }), family === LEGACY ? 'c8/e0' : 'c7/e0').missing;
  };
  const same = (d) => d;
  const iomedae = deity('Iomedae', 'legacy');
  const pharasma = deity('Pharasma', 'remastered');
  assert.equal(missing(LEGACY, iomedae, same), undefined);
  assert.equal(missing(REMASTERED, deity('Apsu', 'remastered'), same), undefined, 'open questions');
  assert.equal(missing(REMASTERED, deity('Sarenrae', 'remastered'), same), undefined, 'an optional question');
  assert.deepEqual(missing(REMASTERED, pharasma, same), ['sanctification']);
  for (const alignment of ['No Alignment', 'Any', undefined]) assert.deepEqual(missing(LEGACY, iomedae, (d) => ({ ...d, alignment })), ['alignment'], String(alignment));
  const bare = (d) => ({ ...d, devotee_benefits: {} });
  assert.deepEqual(missing(LEGACY, iomedae, bare), ['font', 'domains', 'weapon']);
  assert.deepEqual(missing(REMASTERED, pharasma, bare, { weapon: 'dagger' }), ['sanctification', 'domains', 'weapon'], 'an answer to nothing changes nothing');
});

test("a deity that can't be used is a bad selection; a wrong link is a fault in our data", () => {
  const nobody = { entry_id: 'nope', name: 'Nobody' };
  assert.throws(() => run(REMASTERED, [R(nobody)]), bad(/selection "c7\/e0": .*"Nobody" not found/));
  for (const record of [undefined, {}, { 'game-obj': 'Deities', aonid: 290 }]) assert.throws(() => run(REMASTERED, [R(record)]), bad(/no deity is named/));
  assert.throws(() => run(REMASTERED, [R(deity('Atheism', 'remastered'))]), bad(/Atheism gives nothing/));
  assert.throws(() => run(REMASTERED, [R(domains('remastered', 'Death')[0])]), bad(/is not a deity/));
  assert.throws(() => run(REMASTERED, [R(deity('Pharasma', 'remastered'))], { resolveRecord: undefined }), bad(/no record resolver/));
  const pick = [R(deity('Pharasma', 'remastered'))];
  const links = (change) => (ref) => (ref['game-obj'] ? change(resolveRecord(ref)) : resolveRecord(ref));
  assert.throws(() => run(REMASTERED, pick, { resolveRecord: links((d) => [...d, { ...d[0], 'entry-id': 'other' }]) }), fault(/matches 2 entries/));
  assert.throws(() => run(REMASTERED, pick, { resolveRecord: links(() => undefined) }), fault(/is not a domain in our data/));
  run(REMASTERED, pick, { resolveRecord: links((d) => [...d, ...d]) }); // one entry in two books
  const down = new Error('S3 timed out');
  assert.throws(() => run(REMASTERED, pick, { resolveRecord: () => { throw down; } }), (e) => e === down);
  const odd = JSON.parse(JSON.stringify(REMASTERED));
  odd.monster_family.changes[7].effects[0].selection.options[1].choose_deity.parts.shield = {};
  assert.throws(() => run(odd, pick), fault(/has no part shield/));
});
