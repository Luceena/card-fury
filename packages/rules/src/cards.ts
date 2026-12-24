export const COLORS = ["red", "yellow", "green", "blue"] as const;
export type Color = (typeof COLORS)[number];

export interface NumberCard {
  readonly id: number;
  readonly kind: "number";
  readonly color: Color;
  readonly value: number;
}

/**
 * `id` é único no baralho: distingue duas cartas iguais. Vai de 1 a 108 e nunca é 0, porque o
 * @colyseus/schema 5.0.53 perde o valor 0 de uma lista quando uma remoção o desloca.
 */
export type Card =
  | NumberCard
  | { readonly id: number; readonly kind: "skip" | "reverse" | "draw2"; readonly color: Color }
  | { readonly id: number; readonly kind: "wild" | "wild4" };

export const DECK_SIZE = 108;

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const color of COLORS) {
    deck.push({ id: deck.length + 1, kind: "number", color, value: 0 });
    for (let copy = 0; copy < 2; copy++) {
      for (let value = 1; value <= 9; value++) {
        deck.push({ id: deck.length + 1, kind: "number", color, value });
      }
      for (const kind of ["skip", "reverse", "draw2"] as const) {
        deck.push({ id: deck.length + 1, kind, color });
      }
    }
  }
  for (let copy = 0; copy < 4; copy++) {
    deck.push({ id: deck.length + 1, kind: "wild" });
    deck.push({ id: deck.length + 1, kind: "wild4" });
  }
  return deck;
}

const DECK = createDeck();

/** Os ids são fixos, então servidor e tela concordam sobre qual carta é cada um. */
export const cardById = (id: number): Card | undefined => DECK[id - 1];

/** Devolve um número em [0, 1), como `Math.random`. */
export type Random = () => number;

export function shuffle<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}
