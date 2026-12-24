import { CLASSIC_RULES } from "@card-fury/rules";
import { schema, t, type SchemaType } from "@colyseus/schema";

// As cartas viajam só pelo id. A tela descobre qual é com `cardById`.

export const Player = schema({
  nickname: t.string().default(""),
  isBot: t.boolean().default(false),
  /** Falso enquanto a conexão está caída e o lugar, guardado. */
  connected: t.boolean().default(true),
  /** Vitórias desde que entrou na sala. */
  wins: t.uint8().default(0),
  /** Quantas cartas tem na mão, ou 0 durante a Neblina. */
  cardCount: t.uint8().default(0),
  /** Só o dono recebe. */
  hand: t.array("uint8").view(),
  /** Carta recém-comprada que ainda pode ser jogada, ou -1. Só o dono recebe. */
  drawnCardId: t.int16().default(-1).view(),
});
export type Player = SchemaType<typeof Player>;

export const Rules = schema({
  stacking: t.boolean().default(CLASSIC_RULES.stacking),
  draw: t.string().default(CLASSIC_RULES.draw),
  swapHands: t.boolean().default(CLASSIC_RULES.swapHands),
  handSize: t.uint8().default(CLASSIC_RULES.handSize),
  turnSeconds: t.uint8().default(CLASSIC_RULES.turnSeconds),
  lastCardPenalty: t.uint8().default(CLASSIC_RULES.lastCardPenalty),
  fury: t.boolean().default(CLASSIC_RULES.fury),
  mirror: t.boolean().default(CLASSIC_RULES.mirror),
  steal: t.boolean().default(CLASSIC_RULES.steal),
  duel: t.boolean().default(CLASSIC_RULES.duel),
  fog: t.boolean().default(CLASSIC_RULES.fog),
});
export type Rules = SchemaType<typeof Rules>;

/** Tudo aqui chega a todos na sala, menos o que está marcado com `.view()`. */
export const GameState = schema({
  /** Jogadores na ordem da mesa: pessoas pelo sessionId, bots por um id próprio. */
  players: t.map(Player),
  /** sessionId de quem controla a sala. Nunca é um bot. */
  hostId: t.string().default(""),
  rules: Rules,
  /** "lobby", "playing" ou "finished". */
  phase: t.string().default("lobby"),

  turnId: t.string().default(""),
  /** Segundos que restam nesta vez, ou 0 quando não há limite. */
  secondsLeft: t.uint8().default(0),
  direction: t.int8().default(1),
  topCardId: t.int16().default(-1),
  color: t.string().default(""),
  pendingDraw: t.uint8().default(0),
  drawPileCount: t.uint8().default(0),
  /** Quem foi escolhido pela carta da mesa: troca do 7, Roubo ou Duelo. */
  targetId: t.string().default(""),
  /** Cartas reveladas no duelo da carta da mesa, ou -1. */
  duelCardId: t.int16().default(-1),
  duelTargetCardId: t.int16().default(-1),
  /** Quem perdeu o duelo, ou vazio no empate. */
  duelLoserId: t.string().default(""),
  fog: t.boolean().default(false),
  /** Quem ficou com uma carta e ainda não avisou. */
  unannouncedId: t.string().default(""),
  winnerId: t.string().default(""),
});
export type GameState = SchemaType<typeof GameState>;
