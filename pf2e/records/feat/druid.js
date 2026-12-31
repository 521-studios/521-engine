// Druid feats (Player Core pp. 127-129, fc82.61). The rest come with PR 2.
const form = (entry_id, feat, name, aonid) => ({ entry_id,
  effects: [{ target: 'spells.focus', op: 'add', entry: { id: `druid:${name.replaceAll(' ', '_')}`, name, aonid, class: 'druid', block: 'Druid Order Spells' } }],
  not_encoded: [`${feat}: the forms' own numbers aren't on the sheet`] });

export default [
  // Untamed Form, p. 128, and the Core Rulebook's Wild Shape, p. 134: a second order spell, so a second Focus Point.
  form('06a340a8-5b01-44c8-aea4-7731089c81d1', 'Untamed Form', 'untamed form', 1861),
  form('c1b004f7-8236-4c4d-9770-6ec1fa3a1b52', 'Wild Shape', 'wild shape', 481),
];
