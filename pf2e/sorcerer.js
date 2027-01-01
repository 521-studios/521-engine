// The Sorcerer's shared part (fc82.99; Player Core 2 pp. 149-154): what a blood magic effect puts on the sheet, a bloodline's or one a feat gives.
import { SKILL_ATTRIBUTES } from './rules.js';

const slug = (name) => name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '_');
const BLOOD_BONUS = /\+(\d) status bonus to (AC|(?:(?:Fortitude|Reflex|Will) )?(?:saving throws|saves)|skill checks|[A-Z][a-z]+(?= checks|,| or ))/g;
// Its text, and a switch for each bonus it can give you. Two (Imperious Defense) are one or the other, so each has its own.
export function bloodMagic(own, title, words) {
  const effects = [{ target: 'abilities.automatic', op: 'add', entry: { id: `blood_magic_${slug(own)}`, name: `Blood Magic (${title})`, text: words } }];
  const bonuses = [...words.matchAll(BLOOD_BONUS)];
  for (const [, value, to] of bonuses) {
    const save = /^(?:(Fortitude|Reflex|Will) )?sav/.exec(to);
    const targets = to === 'AC' ? ['ac'] : to === 'skill checks' ? ['skills.*'] : save ? (save[1] ? [save[1]] : ['fortitude', 'reflex', 'will']).map((n) => `saves.${n.toLowerCase()}`) : Object.hasOwn(SKILL_ATTRIBUTES, slug(to)) ? [`skills.${slug(to)}`] : [];
    effects.push(...targets.map((target) => ({ target, value: Number(value), bonus_type: 'status', situation: `with ${own}${bonuses.length > 1 ? `, for ${to}` : ''}` })));
  }
  return effects;
}
