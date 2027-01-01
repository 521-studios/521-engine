// Alchemist feats, levels 1 to 4 (Player Core 2 pp. 63-65), and the older versions of the same name (Core Rulebook pp. 76-78, Advanced Player's Guide p. 107).
// Each was read in full; those that are an action of their own are in review/no_rules.js.
import { FAMILIAR } from '../../rules.js';

const says = (name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id: name.toLowerCase().replaceAll(' ', '_'), name, text } });
const both = (ids, rest) => ids.map((entry_id) => ({ entry_id, ...rest }));
// The rule every additive feat shares (the sidebar on p. 61), once however many you have.
const ADDITIVE = says('Additive', 'You can add special substances to alchemical consumables you create when you use Quick Alchemy to create a consumable (you can’t use additives with quick vials). You can add only one additive to a single alchemical item, and you can add an additive only once per round.');
const additive = (name, text) => ({ effects: [ADDITIVE, says(name, text)] });
const CONSTRUCT = { id: 'construct', level: 1, ref: { id: 'pf2e:familiar-ability:construct' } };
const familiar = (entry_id, ...grants) => ({ entry_id, grants: [{ id: 'familiar', level: 1, ref: FAMILIAR }, ...grants], effects: [{ target: 'familiar.intelligence', value: 1 }] });

export default [
  // Alchemical Familiar. The construct ability is granted, so it needs no tough and takes none of the day's; the older one has none.
  familiar('c37f3537-51f7-4550-9af4-738250952f88', CONSTRUCT),
  familiar('9a86e26c-191f-48bd-8ac2-1192a516d66a'),
  // Blowgun Poisoner
  { entry_id: '89becdc7-071d-46eb-92f2-f3f1afe4fdfe', effects: [says('Blowgun Poisoner', 'Your blowgun Strikes can apply injury poisons even if they deal no damage due to a creature’s resistance. If you critically succeed at a blowgun Strike using a poisoned dart, the target’s initial save against the poison is one degree of success worse than the creature rolls; this is a misfortune effect. In addition, if you make a blowgun Strike while hidden or undetected, you don’t automatically become observed. Instead, immediately attempt a Stealth check against the Perception DC of the target. If you succeed, you don’t become observed, and are hidden (if you were undetected, you still become hidden rather than remaining undetected).')] },
  // Far Lobber
  ...both(['6cd70116-5b50-4b5e-ab5e-c1160710e535', 'f8bfbaf5-a24b-4155-b7c3-ded3e415be03'], { effects: [{ target: 'weapons.far_lobber', value: 1 }] }),
  // Soothing Vials
  { entry_id: 'f75fae02-0768-42d9-8e4c-57a89a996615', effects: [says('Soothing Vials', 'When a living creature affected by a mental effect regains Hit Points from one of your versatile vials, it can immediately attempt a new Will saving throw to end one mental effect of its choice. It gains a +1 item bonus to the saving throw.')] },
  // Clotting Elixirs
  { entry_id: '6b7a9277-11c4-4318-bbb7-e3d01f8b6863', effects: [says('Clotting Elixirs', 'When a living creature drinks an infused elixir with the healing trait that you have created, it can immediately attempt a DC 10 flat check to remove any persistent bleed damage.')] },
  // Pernicious Poison
  { entry_id: '580b5e37-154e-48f3-b834-8f7a643a0969', ...additive('Pernicious Poison', 'You can add a toxic additive to an alchemical poison to make it splash poison on its target. A poison with this additive deals an amount of poison damage equal to the poison’s level if the target succeeds at its initial saving throw against it. A target that critically succeeds at its saving throw against this poison still takes no damage.') },
  // Smoke Bomb.
  { entry_id: '3acab406-f280-4a63-846d-4ad2b3afa2a1', ...additive('Smoke Bomb', 'You can add a tarry additive to an alchemical bomb to make it emit smoke. When thrown, in addition to its normal effects, the bomb creates a cloud of smoke in a 10-foot burst. You choose which corner of the target’s space (or the space in which the bomb lands) the cloud is centered on. Creatures within that area have the concealed condition, and all other creatures are concealed to them. The smoke lasts for 1 minute or until dissipated by a strong wind.') },
  // Efficient Alchemy: "to 6 + your Intelligence modifier", from 4.
  { entry_id: '64b1be84-6c41-4692-a41c-5e88ad9df3ad', effects: [{ target: 'alchemy.items', value: 2 }, says('Efficient Alchemy', 'When you Craft alchemical consumables during downtime, you can produce twice as many alchemical items in a single batch without spending additional preparatory time. For instance, if you are creating elixirs of life, you can craft up to eight elixirs in a single batch using downtime, rather than four. This doesn’t change the amount of alchemical reagents or other ingredients required to craft each item, nor does it change your rate of progress for days past the base downtime spent.')] },
  // Enduring Alchemy
  ...both(['c187f963-4d6d-421d-a46f-f3c6de274b7f', 'e66281be-c351-4f05-8abe-1e350c87b32c'], { effects: [says('Enduring Alchemy', 'When using Quick Alchemy to create an alchemical tool or elixir, that tool or elixir remains potent until the end of your next turn, instead of losing its potency at the start of your next turn.')] }),
  // Healing Bomb. Print gives no critical success.
  { entry_id: 'b2ccb080-9ebf-4308-a45c-e0b9439cd567', ...additive('Healing Bomb', 'You can add a foamy catalyst to an elixir of life to turn it into a topical projectile. You can throw the elixir as though it were an alchemical bomb, with the following results. Success: The target is affected as though it drank the elixir, and each living creature adjacent to it regains HP from the bomb equal to the elixir’s number of damage dice (3 HP for a lesser elixir of life, for example). Failure: The target regains HP equal to the elixir’s number of damage dice. Critical Failure: The healing bomb has no effect.') },
  // Invigorating Elixir
  { entry_id: '7268ac26-9c66-40ad-8c21-a605c280c118', ...additive('Invigorating Elixir', 'You can mix an aromatic salve into an elixir with the healing trait to soothe physical maladies. In addition to its normal effects, the elixir can be imbibed by a creature prevented from doing so (such as a sickened creature). In addition to its other effects, the elixir attempts to counteract an effect imposing one of the following conditions of the imbiber’s choice: clumsy, enfeebled, sickened, or stupefied. Use half your level rounded up for the counteract rank and your class DC – 10 for the counteract modifier. The imbiber is then temporarily immune to the effects of this additive for 10 minutes. The additive can’t counteract curses, diseases, or conditions that are part of the creature’s normal state.') },
  // Tenacious Toxins
  ...both(['5f7aa2e3-f645-4ebc-b7b2-4633fbb4f96b', '463cad97-f9e6-45b5-b4f5-06ea25dd2edc'], { effects: [says('Tenacious Toxins', 'The maximum duration of any poison you create increases by an amount equal to the poison’s stage 1 interval, to a maximum of twice the poison’s maximum duration.')] }),
];
