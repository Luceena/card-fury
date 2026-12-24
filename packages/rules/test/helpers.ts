import { applyAction, CLASSIC_RULES, createDeck, createGame, specialsOf } from "../src/index.ts";
import type { Action, Card, Color, Game, Random, RoomRules } from "../src/index.ts";

/** Gerador com semente (mulberry32), para repetir a mesma partida. */
export function seeded(seed: number): Random {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** "red 5", "blue skip", "wild4". */
const nameOf = (card: Card) =>
  card.kind === "number" ? `${card.color} ${card.value}` : "color" in card ? `${card.color} ${card.kind}` : card.kind;

/**
 * Partida montada carta a carta. A vez é do primeiro jogador (`a`, `b`, `c`...).
 * As cartas não citadas formam o baralho, e `next` diz quais saem primeiro.
 */
export function table(setup: {
  hands: string[][];
  top: string;
  next?: string[];
  rules?: Partial<RoomRules>;
}): Game {
  const rules = { ...CLASSIC_RULES, ...setup.rules };
  const deck = createDeck(specialsOf(rules));
  const take = (name: string) => {
    const index = deck.findIndex((card) => nameOf(card) === name);
    if (index < 0) throw new Error(`Não há mais "${name}" no baralho`);
    return deck.splice(index, 1)[0]!;
  };
  const top = take(setup.top);
  const hands = setup.hands.map((names) => names.map(take));
  const next = (setup.next ?? []).map(take);
  const ids = hands.map((_, i) => String.fromCharCode(97 + i));
  return {
    ...createGame(ids, rules, seeded(1)),
    players: ids.map((id, i) => ({ id, hand: hands[i]! })),
    turn: 0,
    drawPile: [...deck, ...next.reverse()],
    discardPile: [top],
    color: "color" in top ? top.color : "red",
  };
}

export const handOf = (game: Game, id: string) => game.players.find((p) => p.id === id)!.hand.map(nameOf);
export const turnOf = (game: Game) => game.players[game.turn]!.id;

export function play(game: Game, playerId: string, name: string, color?: Color, targetId?: string): Action {
  const card = game.players.find((p) => p.id === playerId)!.hand.find((c) => nameOf(c) === name);
  if (!card) throw new Error(`${playerId} não tem "${name}"`);
  return { type: "play", playerId, cardId: card.id, color, targetId };
}

export function act(game: Game, action: Action): Game {
  const result = applyAction(game, action, seeded(2));
  if (!result.ok) throw new Error(`Recusada: ${result.reason}`);
  return result.game;
}

export function refusal(game: Game, action: Action) {
  const result = applyAction(game, action, seeded(2));
  return result.ok ? "aceita" : result.reason;
}
