import { SPECIAL_KINDS } from "./cards.ts";

/** Valores que cada opção da sala aceita. */
export const ROOM_RULE_OPTIONS = {
  /** Permite responder a um +2 ou +4 com outro, somando a compra. */
  stacking: [false, true],
  /** Quanto se compra na própria vez. */
  draw: ["one", "untilPlayable"],
  /** 7 troca a mão com quem o jogador escolher; 0 faz as mãos rodarem no sentido do jogo. */
  swapHands: [false, true],
  handSize: [5, 7, 10],
  /** 0 significa sem limite. */
  turnSeconds: [0, 15, 30, 60],
  /** Cartas compradas por quem esquece de avisar a última carta. 0 desliga o aviso. */
  lastCardPenalty: [0, 2, 4],
  /** Cartas exclusivas que entram no baralho. */
  fury: [false, true],
  mirror: [false, true],
  steal: [false, true],
  duel: [false, true],
  fog: [false, true],
} as const;

export type RoomRules = {
  readonly [K in keyof typeof ROOM_RULE_OPTIONS]: (typeof ROOM_RULE_OPTIONS)[K][number];
};

export const CLASSIC_RULES: RoomRules = {
  stacking: false,
  draw: "one",
  swapHands: false,
  handSize: 7,
  turnSeconds: 30,
  lastCardPenalty: 2,
  fury: false,
  mirror: false,
  steal: false,
  duel: false,
  fog: false,
};

export const specialsOf = (rules: RoomRules) => SPECIAL_KINDS.filter((kind) => rules[kind]);
