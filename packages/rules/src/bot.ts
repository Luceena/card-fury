import { COLORS, type Card, type Color, type Random } from "./cards.ts";
import { canPlay, needsTarget, type Table } from "./game.ts";
import type { RoomRules } from "./roomRules.ts";

/** Tudo o que um bot sabe: a própria mão e o que qualquer jogador vê na mesa. */
export interface BotView {
  readonly hand: readonly Card[];
  readonly table: Table;
  readonly drawnCardId: number | null;
  readonly rules: RoomRules;
  /** Os adversários na ordem em que vão jogar. */
  readonly opponents: readonly { readonly id: string; readonly cardCount: number }[];
}

export type BotMove = { type: "play"; cardId: number; color?: Color; targetId?: string } | { type: "draw" };

const NEARLY_OUT = 2;

/** Escolhe a jogada de um bot na vez dele. */
export function chooseBotMove(view: BotView, random: Random): BotMove {
  const { hand, table, drawnCardId, rules, opponents } = view;
  const options = hand.filter(
    (card) => canPlay(card, table) && (drawnCardId === null || card.id === drawnCardId),
  );
  if (options.length === 0) return { type: "draw" };

  const inColor = (color: Color) => hand.filter((card) => "color" in card && card.color === color).length;

  const nextCardCount = opponents[0]!.cardCount;
  const fewest = best(opponents, ({ cardCount }) => -cardCount, random);

  /** Quantas cartas a menos o bot teria com a troca do 7 ou a rodada do 0. */
  const swapGain = (card: Card) => {
    if (!rules.swapHands || card.kind !== "number" || hand.length === 1) return 0;
    if (card.value === 7) return hand.length - 1 - fewest.cardCount;
    // As mãos rodam: ele recebe a de quem jogou antes.
    return card.value === 0 ? hand.length - 1 - opponents.at(-1)!.cardCount : 0;
  };

  /** Prefere a cor que mais tem, guarda os curingas e ataca quem está quase vencendo. */
  const worth = (card: Card) => {
    const attacks = card.kind === "skip" || card.kind === "draw2" || card.kind === "wild4";
    const urgency = attacks && nextCardCount <= NEARLY_OUT ? 100 : 0;
    if ("color" in card) return urgency + 10 + inColor(card.color) + 5 * swapGain(card);
    return urgency + (card.kind === "wild" ? 1 : 0);
  };

  const card = best(options, worth, random);
  if (needsTarget(card, rules)) return { type: "play", cardId: card.id, targetId: fewest.id };
  if ("color" in card) return { type: "play", cardId: card.id };
  return { type: "play", cardId: card.id, color: best(COLORS, inColor, random) };
}

/** O item de maior nota; entre empatados, sorteia. */
function best<T>(items: readonly T[], score: (item: T) => number, random: Random): T {
  const highest = Math.max(...items.map(score));
  const tied = items.filter((item) => score(item) === highest);
  return tied[Math.floor(random() * tied.length)]!;
}
