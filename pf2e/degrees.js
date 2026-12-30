// Degrees of success (Player Core p. 401), the reference for what a save's degree entries mean (fc82.11). Plain JS, for
// a browser or goja; nothing on the graph reads it.
const DEGREES = ['critical_failure', 'failure', 'success', 'critical_success'];

// total vs dc gives the degree; a natural 20 or 1 (die) moves it a step "before anything else", never past either end.
// Then adjustments, a save's held entries { from, to, traits?, against? }, apply once to that degree, never chained: an entry
// matches when the degree is its from and the check has every one of its traits and, if it says against (words for what no trait names, as a
// switch's), the caller passed those words, and the best to wins.
export function degreeOf({ total, dc, die, adjustments = [], traits = [], against = [] }) {
  let d = total >= dc + 10 ? 3 : total >= dc ? 2 : total <= dc - 10 ? 0 : 1;
  if (die === 20) d = Math.min(3, d + 1);
  else if (die === 1) d = Math.max(0, d - 1);
  const rolled = DEGREES[d];
  const to = adjustments.filter((a) => a.from === rolled && (a.traits ?? []).every((t) => traits.includes(t)) && (a.against === undefined || against.includes(a.against))).map((a) => DEGREES.indexOf(a.to));
  const known = to.filter((i) => i >= 0);
  return DEGREES[known.length ? Math.max(...known) : d];
}
