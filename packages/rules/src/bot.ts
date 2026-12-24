import { COLORS, type Card, type Color, type Random } from "./cards.ts";
import { canPlay, type Table } from "./game.ts";

/** Tudo o que um bot sabe: a própria mão e o que qualquer jogador vê na mesa. */
export interface BotView {
  readonly hand: readonly Card[];
  readonly table: Table;
  readonly drawnCardId: number | null;
  /** Quantas cartas tem quem joga depois dele. */
  readonly nextCardCount: number;
}

export type BotMove = { type: "play"; cardId: number; color?: Color } | { type: "draw" };

const NEARLY_OUT = 2;

/** Escolhe a jogada de um bot na vez dele. */
export function chooseBotMove(view: BotView, random: Random): BotMove {
  const { hand, table, drawnCardId, nextCardCount } = view;
  const options = hand.filter(
    (card) => canPlay(card, table) && (drawnCardId === null || card.id === drawnCardId),
  );
  if (options.length === 0) return { type: "draw" };

  const inColor = (color: Color) => hand.filter((card) => "color" in card && card.color === color).length;

  /** Prefere a cor que mais tem, guarda os curingas e ataca quem está quase vencendo. */
  const worth = (card: Card) => {
    const attacks = card.kind === "skip" || card.kind === "draw2" || card.kind === "wild4";
    const urgency = attacks && nextCardCount <= NEARLY_OUT ? 100 : 0;
    if ("color" in card) return urgency + 10 + inColor(card.color);
    return urgency + (card.kind === "wild" ? 1 : 0);
  };

  const card = best(options, worth, random);
  if ("color" in card) return { type: "play", cardId: card.id };
  return { type: "play", cardId: card.id, color: best(COLORS, inColor, random) };
}

/** O item de maior nota; entre empatados, sorteia. */
function best<T>(items: readonly T[], score: (item: T) => number, random: Random): T {
  const highest = Math.max(...items.map(score));
  const tied = items.filter((item) => score(item) === highest);
  return tied[Math.floor(random() * tied.length)]!;
}
