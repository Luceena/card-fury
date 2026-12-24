import { describe, expect, test } from "vitest";
import { createDeck, DECK_SIZE, SPECIAL_KINDS } from "../src/index.ts";
import { act, handOf, play, refusal, table, turnOf } from "./helpers.ts";

const idOf = (hands: ReturnType<typeof table>, player: string, name: string) => {
  const action = play(hands, player, name);
  return action.type === "play" ? action.cardId : -1;
};

test("cada carta exclusiva acrescenta 4 cartas, e as ids não dependem das escolhidas", () => {
  expect(createDeck()).toHaveLength(DECK_SIZE);
  const all = createDeck(SPECIAL_KINDS);
  expect(all).toHaveLength(DECK_SIZE + 20);
  for (const kind of SPECIAL_KINDS) {
    expect(createDeck([kind]).slice(DECK_SIZE)).toEqual(all.filter((card) => card.kind === kind));
  }
});

describe("Fúria", () => {
  const rules = { fury: true };

  test("descarta todas as cartas da cor escolhida, que passa a valer", () => {
    const game = table({ hands: [["fury", "blue 1", "blue skip", "red 1", "wild"], ["red 2"]], top: "red 9", rules });
    expect(refusal(game, play(game, "a", "fury"))).toBe("colorRequired");
    const after = act(game, play(game, "a", "fury", "blue"));
    expect(handOf(after, "a")).toEqual(["red 1", "wild"]);
    expect(after.color).toBe("blue");
    expect(after.discardPile.at(-1)!.kind).toBe("fury");
    expect(turnOf(after)).toBe("b");
  });

  test("vence quem fica sem cartas", () => {
    const game = table({ hands: [["fury", "blue 1", "blue 2"], ["red 2"]], top: "red 9", rules });
    expect(act(game, play(game, "a", "fury", "blue")).winnerId).toBe("a");
  });

  test("não responde a uma compra", () => {
    const start = table({ hands: [["red draw2", "red 1"], ["fury", "red 2"]], top: "red 9", rules: { ...rules, stacking: true } });
    const game = act(start, play(start, "a", "red draw2"));
    expect(refusal(game, play(game, "b", "fury", "red"))).toBe("mustAnswerDraw");
  });
});

describe("Espelho", () => {
  const hands = [["blue 1", "blue 2"], ["red draw2", "red 1", "red 2"], ["mirror", "red draw2", "red 4"]];
  const attacked = (rules: object) => {
    const start = { ...table({ hands, top: "red 9", rules: { mirror: true, ...rules } }), turn: 1 };
    return act(start, play(start, "b", "red draw2"));
  };

  test("sem acúmulo, quem é atingido escolhe entre devolver e comprar", () => {
    const game = attacked({});
    expect(turnOf(game)).toBe("c");
    expect(game.pendingDraw).toBe(2);
    expect(refusal(game, play(game, "c", "red draw2"))).toBe("mustAnswerDraw");
    expect(handOf(act(game, { type: "draw", playerId: "c" }), "c")).toHaveLength(5);
  });

  test("devolve a compra para quem atacou, e o jogo segue de lá", () => {
    const mirrored = act(attacked({}), play(attacked({}), "c", "mirror", "blue"));
    expect(turnOf(mirrored)).toBe("b");
    expect(mirrored.pendingDraw).toBe(2);
    const after = act(mirrored, { type: "draw", playerId: "b" });
    expect(handOf(after, "b")).toHaveLength(4);
    expect(turnOf(after)).toBe("c");
    expect(after.color).toBe("blue");
  });

  test("se quem atacou saiu, a compra segue para o próximo", () => {
    const left = act(attacked({}), { type: "leave", playerId: "b" });
    const after = act(left, play(left, "c", "mirror", "blue"));
    expect(turnOf(after)).toBe("a");
    expect(after.pendingDraw).toBe(2);
  });

  test("sem ataque, é um curinga comum", () => {
    const game = table({ hands: [["mirror", "red 1"], ["red 2"]], top: "blue 9", rules: { mirror: true } });
    const after = act(game, play(game, "a", "mirror", "green"));
    expect([after.color, turnOf(after), after.pendingDraw]).toEqual(["green", "b", 0]);
  });
});

test("Roubo troca uma carta minha por uma sorteada de quem eu escolher", () => {
  const game = table({ hands: [["red steal", "red 1", "green 1"], ["blue 1", "blue 2"], ["red 3"]], top: "red 9", rules: { steal: true } });
  const giftId = idOf(game, "a", "green 1");
  const steal = play(game, "a", "red steal", undefined, "b");
  expect(refusal(game, play(game, "a", "red steal"))).toBe("targetRequired");
  expect(refusal(game, steal)).toBe("giftRequired");
  expect(refusal(game, { ...steal, giftId: idOf(game, "a", "red steal") } as typeof steal)).toBe("giftRequired");

  const after = act(game, { ...steal, giftId } as typeof steal);
  expect(handOf(after, "a")).toEqual(["red 1", expect.stringMatching(/^blue [12]$/)]);
  expect(handOf(after, "b")).toEqual([expect.stringMatching(/^blue [12]$/), "green 1"]);
  expect(after.targetId).toBe("b");
});

describe("Duelo", () => {
  const duel = (next: string[]) => {
    const game = table({ hands: [["red duel", "red 1", "red 2"], ["blue 1"], ["red 3"]], top: "red 9", next, rules: { duel: true } });
    return act(game, play(game, "a", "red duel", undefined, "b"));
  };

  test("quem revela a menor compra 3", () => {
    const lost = duel(["green 2", "green 5"]);
    expect([handOf(lost, "a").length, handOf(lost, "b").length, lost.duel?.loserId]).toEqual([5, 1, "a"]);
    // Uma carta especial vale 10.
    const won = duel(["green skip", "green 9"]);
    expect([handOf(won, "a").length, handOf(won, "b").length, won.duel?.loserId]).toEqual([2, 4, "b"]);
    expect(won.discardPile.at(-1)!.kind).toBe("duel");
  });

  test("no empate ninguém compra", () => {
    const tie = duel(["green 5", "blue 5"]);
    expect([handOf(tie, "a").length, handOf(tie, "b").length, tie.duel?.loserId]).toEqual([2, 1, null]);
  });
});

test("Neblina dura até a vez voltar a quem a jogou e dispensa o aviso da última carta", () => {
  const hands = [["red fog", "red 1"], ["red 2", "red 3"], ["red 4", "red 5", "red 6"]];
  let game = table({ hands, top: "red 9", rules: { fog: true } });
  game = act(game, play(game, "a", "red fog"));
  expect([game.fogTurns, game.lastCard]).toEqual([3, null]);
  game = act(game, play(game, "b", "red 2"));
  expect(game.lastCard).toBeNull();
  game = act(game, play(game, "c", "red 4"));
  expect(game.fogTurns).toBe(1);
  // A vez volta a `a` com a neblina ainda na mesa; ela some quando `a` joga.
  expect(turnOf(game)).toBe("a");
});
