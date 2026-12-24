import { expect, test } from "vitest";
import { applyAction, chooseBotMove, CLASSIC_RULES, createGame, tableOf } from "../src/index.ts";
import type { Action, Game, RoomRules } from "../src/index.ts";
import { act, play, seeded, table } from "./helpers.ts";

const opponentsOf = (game: Game) =>
  game.players
    .slice(1)
    .map((_, i) => game.players.at((game.turn + (i + 1) * game.direction) % game.players.length)!)
    .map(({ id, hand }) => ({ id, cardCount: hand.length }));

function botAction(game: Game, random = seeded(3)): Action {
  const player = game.players[game.turn]!;
  const view = {
    hand: player.hand,
    table: tableOf(game),
    drawnCardId: game.drawnCardId,
    rules: game.rules,
    opponents: opponentsOf(game),
  };
  return { playerId: player.id, ...chooseBotMove(view, random) };
}

const calm = ["red 1", "red 2", "red 3"];

test("prefere a cor que mais tem e guarda o curinga", () => {
  const game = table({ hands: [["wild", "green 5", "blue 5", "blue 7"], calm], top: "red 5" });
  expect(botAction(game)).toEqual(play(game, "a", "blue 5"));
});

test("joga o curinga quando nada mais serve e escolhe a cor que mais tem", () => {
  const game = table({ hands: [["wild", "green 5", "blue 6", "blue 7"], calm], top: "red 9" });
  expect(botAction(game)).toEqual(play(game, "a", "wild", "blue"));
});

test("ataca quando o próximo está quase vencendo", () => {
  const hand = ["red 1", "red 2", "red draw2"];
  const danger = table({ hands: [hand, ["blue 1", "blue 2"]], top: "red 9" });
  expect(botAction(danger)).toEqual(play(danger, "a", "red draw2"));
});

test("compra quando nada serve", () => {
  const game = table({ hands: [["green 5"], calm], top: "red 9" });
  expect(botAction(game)).toEqual({ type: "draw", playerId: "a" });
});

test("depois de comprar, só joga a carta comprada", () => {
  const start = table({ hands: [["green 5", "green 6"], calm], top: "red 9", next: ["red 7"] });
  const game = act(start, { type: "draw", playerId: "a" });
  expect(botAction(game)).toEqual(play(game, "a", "red 7"));
});

test("responde a uma compra acumulada", () => {
  const start = table({
    hands: [["red draw2", "red 1"], ["red 3", "blue draw2", "red 4"]],
    top: "red 9",
    rules: { stacking: true },
  });
  const game = act(start, play(start, "a", "red draw2"));
  expect(botAction(game)).toEqual(play(game, "b", "blue draw2"));
});

test("com a troca ligada, usa o 7 para ficar com a menor mão e o guarda quando perderia", () => {
  const rules = { swapHands: true };
  const many = ["red 7", "blue 1", "blue 2", "blue 3", "red 1"];
  const winning = table({ hands: [many, calm, ["green 1"]], top: "red 9", rules });
  expect(botAction(winning)).toEqual(play(winning, "a", "red 7", undefined, "c"));
  const losing = table({ hands: [["red 7", "red 1"], calm, calm.map((c) => c.replace("red", "green"))], top: "red 9", rules });
  expect(botAction(losing)).toEqual(play(losing, "a", "red 1"));
});

test("solta a Fúria quando descarta muitas cartas", () => {
  const hand = ["fury", "blue 1", "blue 2", "blue 3", "red 1"];
  const game = table({ hands: [hand, calm], top: "red 9", rules: { fury: true } });
  expect(botAction(game)).toEqual(play(game, "a", "fury", "blue"));
});

test("devolve com o Espelho o ataque que recebeu", () => {
  const start = table({ hands: [["red draw2", "red 1"], ["mirror", "red 3", "red 4"]], top: "red 9", rules: { mirror: true } });
  const game = act(start, play(start, "a", "red draw2"));
  expect(botAction(game)).toEqual(play(game, "b", "mirror", "red"));
});

test("partidas só de bots terminam sem jogada recusada", () => {
  for (let seed = 0; seed < 300; seed++) {
    const random = seeded(seed);
    const rules: RoomRules = {
      ...CLASSIC_RULES,
      ...(seed % 3 > 0 && { fury: true, mirror: true, steal: true, duel: true, fog: true }),
      stacking: seed % 2 === 0,
      draw: seed % 3 === 0 ? "untilPlayable" : "one",
      swapHands: seed % 4 < 2,
      handSize: 7,
      turnSeconds: 0,
      lastCardPenalty: 2,
    };
    let game = createGame([..."abcdef"].slice(0, 2 + (seed % 5)), rules, random);
    for (let step = 0; game.winnerId === null; step++) {
      expect(step).toBeLessThan(5000);
      const result = applyAction(game, botAction(game, random), random);
      if (!result.ok) throw new Error(`Partida ${seed}: ${result.reason}`);
      game = result.game;
    }
  }
});
