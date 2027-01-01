// The Champion's causes (Player Core 2 pp. 91-93) whose reaction adds spirit damage to your later Strikes against that creature. The rest of every
// cause is read from print (causeRules in pf2e/records.js).
const strikes = (entry_id, reaction, flat) => ({ entry_id, effects: [
  { target: 'strikes.*.*.damage', op: 'append', id: 'cause', value: { count: 0, die: 0, flat, type: 'spirit' }, situation: `against the creature that triggered your ${reaction}, until the end of your next turn` },
  ...[9, 16].map((level) => ({ target: `strikes.*.*.damage.${entry_id}@{app}#cause.flat`, value: flat, level }))] });

export default [
  strikes('bf40c8c5-4694-4233-8bb5-962b58cbe24f', 'Selfish Shield', 1), // Desecration: 1, 2 at 9th, 3 at 16th
  strikes('57bcea73-8b5d-43bd-8429-512bbd9bf86d', 'Destructive Vengeance', 2), // Iniquity: 2, 4 at 9th, 6 at 16th
  strikes('a9956bf6-c501-455b-ab30-14ded052fd8a', 'Iron Command', 1), // Obedience: 1, 2 at 9th, 3 at 16th
];
