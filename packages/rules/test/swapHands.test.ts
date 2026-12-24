import { expect, test } from "vitest";
import { act, handOf, play, refusal, table } from "./helpers.ts";

const rules = { swapHands: true };
const hands = [["red 7", "red 0", "red 1"], ["blue 1", "blue 2"], ["green 1", "green 2", "green 3", "green 4"]];

test("o 7 troca a mão com quem o jogador escolher", () => {
  const game = table({ hands, top: "red 9", rules });
  expect(refusal(game, play(game, "a", "red 7"))).toBe("targetRequired");
  expect(refusal(game, play(game, "a", "red 7", undefined, "a"))).toBe("targetRequired");

  const after = act(game, play(game, "a", "red 7", undefined, "c"));
  expect(handOf(after, "a")).toEqual(hands[2]);
  expect(handOf(after, "b")).toEqual(hands[1]);
  expect(handOf(after, "c")).toEqual(["red 0", "red 1"]);
  expect(after.swappedWithId).toBe("c");
});

test("o 0 passa cada mão a quem joga depois, no sentido do jogo", () => {
  const game = table({ hands, top: "red 9", rules });
  const after = act(game, play(game, "a", "red 0"));
  expect([handOf(after, "a"), handOf(after, "b"), handOf(after, "c")]).toEqual([hands[2], ["red 7", "red 1"], hands[1]]);

  const reversed = act({ ...game, direction: -1 }, play(game, "a", "red 0"));
  expect(handOf(reversed, "c")).toEqual(["red 7", "red 1"]);
});

test("com a opção desligada, 7 e 0 são cartas comuns", () => {
  const game = table({ hands, top: "red 9" });
  expect(handOf(act(game, play(game, "a", "red 7")), "a")).toEqual(["red 0", "red 1"]);
  expect(handOf(act(game, play(game, "a", "red 0")), "a")).toEqual(["red 7", "red 1"]);
});

test("quem bate com um 7 ou um 0 vence sem trocar", () => {
  for (const last of ["red 7", "red 0"]) {
    const game = table({ hands: [[last], ["blue 1"]], top: "red 9", rules });
    expect(act(game, play(game, "a", last)).winnerId).toBe("a");
  }
});

test("depois da troca, só quem jogou precisa avisar a última carta", () => {
  const gives = table({ hands: [["red 7", "red 1"], ["blue 1", "blue 2"]], top: "red 9", rules });
  expect(act(gives, play(gives, "a", "red 7", undefined, "b")).lastCard).toBeNull();
  const takes = table({ hands: [["red 7", "red 1", "red 2"], ["blue 1"]], top: "red 9", rules });
  expect(act(takes, play(takes, "a", "red 7", undefined, "b")).lastCard?.playerId).toBe("a");
});
