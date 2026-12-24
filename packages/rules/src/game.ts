import { createDeck, shuffle, type Card, type Color, type NumberCard, type Random } from "./cards.ts";
import { MAX_PLAYERS, MIN_PLAYERS } from "./limits.ts";
import type { RoomRules } from "./roomRules.ts";

export interface PlayerHand {
  readonly id: string;
  hand: Card[];
}

export interface Game {
  readonly rules: RoomRules;
  /** Na ordem da mesa. */
  players: PlayerHand[];
  /** Posição, em `players`, de quem é a vez. */
  turn: number;
  direction: 1 | -1;
  /** A última carta é a do topo. */
  drawPile: Card[];
  /** A última carta é a do topo. */
  discardPile: Card[];
  /** Cor que vale agora. Difere da carta do topo quando ela é um curinga. */
  color: Color;
  /** Compra acumulada que espera resposta. Só passa de 0 com `stacking` ligado. */
  pendingDraw: number;
  /** Carta recém-comprada que ainda pode ser jogada nesta vez. */
  drawnCardId: number | null;
  /** Com quem a mão acabou de ser trocada por um 7, até a próxima jogada. */
  swappedWithId: string | null;
  /** Quem ficou com uma carta, até o próximo jogador agir. */
  lastCard: { playerId: string; announced: boolean } | null;
  winnerId: string | null;
}

export type Action =
  | { type: "play"; playerId: string; cardId: number; color?: Color; targetId?: string }
  | { type: "draw"; playerId: string }
  | { type: "pass"; playerId: string }
  | { type: "announceLastCard"; playerId: string }
  | { type: "accuse"; playerId: string; targetId: string }
  /** Enviada pelo servidor, nunca por um jogador. */
  | { type: "timeout" }
  /** Enviada pelo servidor quando alguém sai de vez. */
  | { type: "leave"; playerId: string };

export type Refusal =
  | "gameOver"
  | "unknownPlayer"
  | "notYourTurn"
  | "cardNotInHand"
  | "cardDoesNotMatch"
  | "mustAnswerDraw"
  | "onlyDrawnCard"
  | "colorRequired"
  | "targetRequired"
  | "alreadyDrew"
  | "mustDrawFirst"
  | "nothingToAnnounce"
  | "nothingToAccuse";

export type Result = { ok: true; game: Game } | { ok: false; reason: Refusal };

export function createGame(playerIds: readonly string[], rules: RoomRules, random: Random): Game {
  if (playerIds.length < MIN_PLAYERS || playerIds.length > MAX_PLAYERS) {
    throw new RangeError(`A partida precisa de ${MIN_PLAYERS} a ${MAX_PLAYERS} jogadores`);
  }
  if (new Set(playerIds).size !== playerIds.length) throw new Error("Jogador repetido");

  const drawPile = shuffle(createDeck(), random);
  const players = playerIds.map((id) => ({ id, hand: drawPile.splice(-rules.handSize) }));

  // A primeira carta da mesa é sempre um número.
  const first = drawPile.findLast((card): card is NumberCard => card.kind === "number")!;
  drawPile.splice(drawPile.indexOf(first), 1);

  return {
    rules,
    players,
    turn: Math.floor(random() * players.length),
    direction: 1,
    drawPile,
    discardPile: [first],
    color: first.color,
    pendingDraw: 0,
    drawnCardId: null,
    swappedWithId: null,
    lastCard: null,
    winnerId: null,
  };
}

/** O que é preciso saber da mesa para dizer se uma carta serve. Tudo aqui é público. */
export interface Table {
  readonly top: Card;
  readonly color: Color;
  readonly pendingDraw: number;
}

export function tableOf(game: Game): Table {
  return { top: game.discardPile.at(-1)!, color: game.color, pendingDraw: game.pendingDraw };
}

/** Diz se jogar esta carta exige escolher com quem trocar de mão. */
export const needsTarget = (card: Card, rules: RoomRules) =>
  rules.swapHands && card.kind === "number" && card.value === 7;

export function canPlay(card: Card, { top, color, pendingDraw }: Table): boolean {
  if (pendingDraw > 0) {
    return card.kind === "wild4" || (card.kind === "draw2" && top.kind === "draw2");
  }
  if (!("color" in card)) return true;
  if (card.color === color) return true;
  if (card.kind === "number") return top.kind === "number" && card.value === top.value;
  return card.kind === top.kind;
}

/** Aplica uma ação sem alterar `game`: devolve a nova partida ou o motivo da recusa. */
export function applyAction(game: Game, action: Action, random: Random): Result {
  const next: Game = {
    ...game,
    players: game.players.map((player) => ({ ...player, hand: [...player.hand] })),
    drawPile: [...game.drawPile],
    discardPile: [...game.discardPile],
  };
  const reason = run(next, action, random);
  return reason ? { ok: false, reason } : { ok: true, game: next };
}

/** Altera `game` no lugar. Quando recusa, quem chamou descarta a cópia. */
function run(game: Game, action: Action, random: Random): Refusal | undefined {
  if (game.winnerId !== null) return "gameOver";
  if (action.type === "timeout") return timeout(game, random);

  const player = game.players.find(({ id }) => id === action.playerId);
  if (!player) return "unknownPlayer";

  switch (action.type) {
    case "leave":
      return leave(game, player, random);
    case "announceLastCard":
      if (game.lastCard?.playerId !== player.id || game.lastCard.announced) return "nothingToAnnounce";
      game.lastCard = { playerId: player.id, announced: true };
      return;
    case "accuse":
      return accuse(game, player, action.targetId, random);
  }

  if (player !== current(game)) return "notYourTurn";
  switch (action.type) {
    case "play":
      return play(game, player, action, random);
    case "draw":
      return draw(game, player, random);
    case "pass":
      if (game.drawnCardId === null) return "mustDrawFirst";
      endTurn(game);
      return;
  }
}

function play(
  game: Game,
  player: PlayerHand,
  { cardId, color, targetId }: Extract<Action, { type: "play" }>,
  random: Random,
): Refusal | undefined {
  const index = player.hand.findIndex(({ id }) => id === cardId);
  const card = player.hand[index];
  if (!card) return "cardNotInHand";
  if (game.drawnCardId !== null && game.drawnCardId !== cardId) return "onlyDrawnCard";
  if (!canPlay(card, tableOf(game))) return game.pendingDraw > 0 ? "mustAnswerDraw" : "cardDoesNotMatch";

  const nextColor = "color" in card ? card.color : color;
  if (!nextColor) return "colorRequired";

  // Quem bate com um 7 vence sem trocar, então não precisa escolher ninguém.
  const swaps = needsTarget(card, game.rules) && player.hand.length > 1;
  const target = game.players.find(({ id }) => id === targetId && id !== player.id);
  if (swaps && !target) return "targetRequired";

  player.hand.splice(index, 1);
  game.discardPile.push(card);
  game.swappedWithId = null;
  game.color = nextColor;

  if (player.hand.length === 0) {
    game.lastCard = null;
    game.drawnCardId = null;
    game.pendingDraw = 0;
    game.winnerId = player.id;
    return;
  }

  if (swaps && target) {
    [player.hand, target.hand] = [target.hand, player.hand];
    game.swappedWithId = target.id;
  } else if (game.rules.swapHands && card.kind === "number" && card.value === 0) {
    rotateHands(game);
  }

  if (card.kind === "reverse") game.direction = game.direction === 1 ? -1 : 1;
  endTurn(game);

  if (card.kind === "skip" || (card.kind === "reverse" && game.players.length === 2)) {
    advance(game);
  } else if (card.kind === "draw2" || card.kind === "wild4") {
    game.pendingDraw += card.kind === "draw2" ? 2 : 4;
    if (!game.rules.stacking) takePending(game, random);
  }

  // Depois de uma troca, só quem jogou precisa avisar. Os outros não tiveram escolha.
  if (player.hand.length === 1 && game.rules.lastCardPenalty > 0) {
    game.lastCard = { playerId: player.id, announced: false };
  }
}

function draw(game: Game, player: PlayerHand, random: Random): Refusal | undefined {
  if (game.drawnCardId !== null) return "alreadyDrew";
  if (game.pendingDraw > 0) {
    game.lastCard = null;
    takePending(game, random);
    return;
  }

  let card: Card | undefined;
  do {
    card = give(game, player, 1, random);
  } while (card && game.rules.draw === "untilPlayable" && !canPlay(card, tableOf(game)));

  if (card && canPlay(card, tableOf(game))) {
    game.lastCard = null;
    game.drawnCardId = card.id;
  } else {
    endTurn(game);
  }
}

function timeout(game: Game, random: Random): undefined {
  if (game.pendingDraw > 0) {
    game.lastCard = null;
    takePending(game, random);
    return;
  }
  if (game.drawnCardId === null) give(game, current(game), 1, random);
  endTurn(game);
}

function accuse(game: Game, accuser: PlayerHand, targetId: string, random: Random): Refusal | undefined {
  const target = game.players.find(({ id }) => id === targetId);
  if (!target || target === accuser) return "nothingToAccuse";
  if (game.lastCard?.playerId !== targetId || game.lastCard.announced) return "nothingToAccuse";
  give(game, target, game.rules.lastCardPenalty, random);
  game.lastCard = null;
}

function leave(game: Game, player: PlayerHand, random: Random): undefined {
  const index = game.players.indexOf(player);
  const wasTheirTurn = index === game.turn;

  game.players.splice(index, 1);
  game.drawPile = shuffle([...game.drawPile, ...player.hand], random);
  if (game.lastCard?.playerId === player.id) game.lastCard = null;

  // Quem vem depois do que saiu ocupa a posição dele, exceto no sentido inverso.
  if (index < game.turn || (wasTheirTurn && game.direction === -1)) game.turn--;
  game.turn = wrap(game.turn, game.players.length);
  // Uma compra acumulada continua na mesa e passa ao próximo.
  if (wasTheirTurn) game.drawnCardId = null;

  if (game.players.length === 1) {
    game.pendingDraw = 0;
    game.drawnCardId = null;
    game.lastCard = null;
    game.winnerId = game.players[0]!.id;
  }
}

/** Cada um passa a mão a quem joga depois. */
function rotateHands(game: Game) {
  const hands = game.players.map(({ hand }) => hand);
  game.players.forEach((player, i) => {
    player.hand = hands[wrap(i - game.direction, hands.length)]!;
  });
}

const wrap = (index: number, length: number) => (index + length) % length;

const current = (game: Game) => game.players[game.turn]!;

function advance(game: Game) {
  game.turn = wrap(game.turn + game.direction, game.players.length);
}

function endTurn(game: Game) {
  game.drawnCardId = null;
  game.lastCard = null;
  advance(game);
}

/** Quem é da vez compra o acumulado e perde a vez. */
function takePending(game: Game, random: Random) {
  give(game, current(game), game.pendingDraw, random);
  game.pendingDraw = 0;
  advance(game);
}

/** Entrega até `count` cartas e devolve a última. Entrega menos se todas estiverem nas mãos. */
function give(game: Game, player: PlayerHand, count: number, random: Random): Card | undefined {
  let last: Card | undefined;
  for (let i = 0; i < count; i++) {
    if (game.drawPile.length === 0) {
      const top = game.discardPile.pop()!;
      game.drawPile = shuffle(game.discardPile, random);
      game.discardPile = [top];
    }
    last = game.drawPile.pop();
    if (!last) return undefined;
    player.hand.push(last);
  }
  return last;
}
