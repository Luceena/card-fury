export const COLORS = ["red", "yellow", "green", "blue"] as const;
export type Color = (typeof COLORS)[number];

export interface NumberCard {
  readonly id: number;
  readonly kind: "number";
  readonly color: Color;
  readonly value: number;
}

/** Cartas exclusivas do Card_fury. Cada sala escolhe quais entram no baralho. */
export const SPECIAL_KINDS = ["fury", "mirror", "steal", "duel", "fog"] as const;
export type SpecialKind = (typeof SPECIAL_KINDS)[number];

/**
 * `id` é único no baralho: distingue duas cartas iguais. Começa em 1 e nunca é 0, porque o
 * @colyseus/schema 5.0.53 perde o valor 0 de uma lista quando uma remoção o desloca.
 */
export type Card =
  | NumberCard
  | { readonly id: number; readonly kind: "skip" | "reverse" | "draw2" | "steal" | "duel" | "fog"; readonly color: Color }
  | { readonly id: number; readonly kind: "wild" | "wild4" | "fury" | "mirror" };

/** Tamanho do baralho sem cartas exclusivas. */
export const DECK_SIZE = 108;

function createFullDeck(): Card[] {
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
  for (const kind of SPECIAL_KINDS) {
    for (const color of COLORS) {
      const id = deck.length + 1;
      deck.push(kind === "fury" || kind === "mirror" ? { id, kind } : { id, kind, color });
    }
  }
  return deck;
}

const DECK = createFullDeck();

export const isSpecial = (card: Card) => (SPECIAL_KINDS as readonly string[]).includes(card.kind);

/** O baralho clássico mais 4 cartas de cada tipo exclusivo pedido. */
export const createDeck = (specials: readonly SpecialKind[] = []): Card[] =>
  DECK.filter((card) => !isSpecial(card) || (specials as readonly string[]).includes(card.kind));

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
