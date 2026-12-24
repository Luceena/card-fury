import { expect, test } from "vitest";
import { applyAction, canPlay, COLORS, createGame, DECK_SIZE, ROOM_RULE_OPTIONS, tableOf } from "../src/index.ts";
import type { Action, Game, Random, RoomRules } from "../src/index.ts";
import { seeded } from "./helpers.ts";

const GAMES_PER_SETUP = 10;
const MAX_ACTIONS = 20_000;

const setups = ROOM_RULE_OPTIONS.stacking.flatMap((stacking) =>
  ROOM_RULE_OPTIONS.draw.flatMap((draw) =>
    ROOM_RULE_OPTIONS.swapHands.flatMap((swapHands) =>
      ROOM_RULE_OPTIONS.handSize.flatMap((handSize) =>
        ROOM_RULE_OPTIONS.lastCardPenalty.map(
          // O tempo por jogada é contado pelo servidor e não muda as regras.
          (lastCardPenalty): RoomRules => ({ stacking, draw, swapHands, handSize, lastCardPenalty, turnSeconds: 0 }),
        ),
      ),
    ),
  ),
);

/** Escolhe uma ação válida, às vezes com aviso, acusação, demora ou saída. */
function choose(game: Game, random: Random): Action {
  const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)]!;
  const player = game.players[game.turn]!;
  const chance = random();

  if (game.lastCard && !game.lastCard.announced && chance < 0.6) {
    const targetId = game.lastCard.playerId;
    if (chance < 0.3) return { type: "announceLastCard", playerId: targetId };
    const accuser = pick(game.players.filter((p) => p.id !== targetId));
    return { type: "accuse", playerId: accuser.id, targetId };
  }
  if (chance > 0.999) return { type: "leave", playerId: pick(game.players).id };
  if (chance > 0.97) return { type: "timeout" };

  const playable = player.hand.filter(
    (card) => canPlay(card, tableOf(game)) && (game.drawnCardId === null || card.id === game.drawnCardId),
  );
  if (playable.length > 0) {
    const targetId = pick(game.players.filter((p) => p !== player)).id;
    return { type: "play", playerId: player.id, cardId: pick(playable).id, color: pick(COLORS), targetId };
  }
  return { type: "draw", playerId: player.id };
}

function check(game: Game) {
  const cards = [...game.drawPile, ...game.discardPile, ...game.players.flatMap((p) => p.hand)];
  if (cards.length !== DECK_SIZE || new Set(cards.map((c) => c.id)).size !== DECK_SIZE) {
    throw new Error("Carta perdida ou duplicada");
  }
  if (!game.players[game.turn]) throw new Error("Vez de ninguém");
  if (!game.rules.stacking && game.pendingDraw > 0) throw new Error("Acumulou com a opção desligada");
}

test(`${setups.length * 5 * GAMES_PER_SETUP} partidas terminam sem perder nem duplicar cartas`, () => {
  let seed = 0;
  let finished = 0;
  for (const rules of setups) {
    for (let players = 2; players <= 6; players++) {
      for (let i = 0; i < GAMES_PER_SETUP; i++) {
        const random = seeded(seed++);
        let game = createGame([..."abcdef"].slice(0, players), rules, random);
        for (let step = 0; game.winnerId === null; step++) {
          if (step > MAX_ACTIONS) throw new Error(`A partida ${seed} não termina: ${JSON.stringify(rules)}`);
          const action = choose(game, random);
          const result = applyAction(game, action, random);
          if (!result.ok) throw new Error(`Partida ${seed}: ${result.reason} em ${JSON.stringify(action)}`);
          game = result.game;
          check(game);
        }
        const winner = game.players.find((p) => p.id === game.winnerId)!;
        if (winner.hand.length > 0 && game.players.length > 1) throw new Error("Vencedor com cartas");
        finished++;
      }
    }
  }
  expect(finished).toBe(setups.length * 5 * GAMES_PER_SETUP);
}, 120_000);
