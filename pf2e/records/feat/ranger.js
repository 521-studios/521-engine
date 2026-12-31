// Ranger feats (fc82.64). Vindicator Dedication, War of Immortals p. 64: with it, the Vindication edge needs no GM's say.
export default [
  { entry_id: '6ad801c4-a1d4-4e48-883b-6725b4708f3f', nodes: { 'ranger.vindicator': { list: true } },
    effects: [{ target: 'ranger.vindicator', op: 'add', entry: { id: 'vindication', name: 'Vindication' } }],
    not_encoded: ['Vindicator Dedication: "You can use Religion to Coerce, Gather Information, Make an Impression, or make a Request as long as you are in a town or city with a church dedicated to your deity." Not on the sheet, nor its +2 circumstance bonus'] },
];
