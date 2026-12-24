import { describe, expect, test } from "vitest";
import { cardById, CLASSIC_RULES, createDeck, createGame, DECK_SIZE } from "../src/index.ts";
import { act, handOf, play, refusal, seeded, table, turnOf } from "./helpers.ts";

const filler = ["yellow 1", "yellow 2", "yellow 3"];

describe("início", () => {
  test("o baralho tem 108 cartas com a composição do plano", () => {
    const deck = createDeck();
    const count = (kind: string) => deck.filter((c) => c.kind === kind).length;
    expect(deck).toHaveLength(DECK_SIZE);
    expect(deck.map((c) => c.id)).toEqual(Array.from({ length: DECK_SIZE }, (_, i) => i + 1));
    expect(deck.every((c) => cardById(c.id)?.id === c.id)).toBe(true);
    expect(["number", "skip", "reverse", "draw2", "wild", "wild4"].map(count)).toEqual([76, 8, 8, 8, 4, 4]);
    expect(deck.filter((c) => c.kind === "number" && c.value === 0)).toHaveLength(4);
  });

  test("a primeira carta da mesa é sempre um número", () => {
    for (let seed = 0; seed < 300; seed++) {
      const game = createGame(["a", "b"], CLASSIC_RULES, seeded(seed));
      expect(game.discardPile.map((c) => c.kind)).toEqual(["number"]);
    }
  });

  test.each([5, 7, 10] as const)("cada um recebe %i cartas", (handSize) => {
    const game = createGame(["a", "b", "c", "d", "e", "f"], { ...CLASSIC_RULES, handSize }, seeded(1));
    expect(game.players.map((p) => p.hand.length)).toEqual(Array(6).fill(handSize));
  });

  test("recusa menos de 2, mais de 6 ou jogador repetido", () => {
    const start = (ids: string[]) => () => createGame(ids, CLASSIC_RULES, seeded(1));
    expect(start(["a"])).toThrow();
    expect(start([..."abcdefg"])).toThrow();
    expect(start(["a", "a"])).toThrow();
  });
});

describe("jogar uma carta", () => {
  test.each([
    ["mesma cor", "red 9", "aceita"],
    ["mesmo número", "blue 5", "aceita"],
    ["cor e número diferentes", "blue 6", "cardDoesNotMatch"],
    ["ação de outra cor", "blue skip", "cardDoesNotMatch"],
    ["ação da mesma cor", "red skip", "aceita"],
  ])("%s", (_name, card, expected) => {
    const game = table({ hands: [[card, ...filler], filler], top: "red 5" });
    expect(refusal(game, play(game, "a", card))).toBe(expected);
  });

  test("ações iguais combinam em cores diferentes", () => {
    const game = table({ hands: [["blue skip", ...filler], filler], top: "red skip" });
    expect(refusal(game, play(game, "a", "blue skip"))).toBe("aceita");
  });

  test("fora da vez, carta alheia e jogador desconhecido são recusados", () => {
    const game = table({ hands: [["red 1", ...filler], ["red 2", "red 3"]], top: "red 5" });
    expect(refusal(game, play(game, "b", "red 2"))).toBe("notYourTurn");
    expect(refusal(game, { ...play(game, "b", "red 2"), playerId: "a" } as any)).toBe("cardNotInHand");
    expect(refusal(game, { type: "draw", playerId: "x" })).toBe("unknownPlayer");
  });

  test("a partida original não muda", () => {
    const game = table({ hands: [["red 1", ...filler], filler], top: "red 5" });
    const before = structuredClone(game);
    act(game, play(game, "a", "red 1"));
    expect(game).toEqual(before);
  });

  test("o curinga exige uma cor, e ela passa a valer", () => {
    let game = table({ hands: [["wild", ...filler], ["blue 1", "red 1"]], top: "red 5" });
    expect(refusal(game, play(game, "a", "wild"))).toBe("colorRequired");
    game = act(game, play(game, "a", "wild", "blue"));
    expect(refusal(game, play(game, "b", "red 1"))).toBe("cardDoesNotMatch");
    expect(refusal(game, play(game, "b", "blue 1"))).toBe("aceita");
  });

  test("quem fica sem cartas vence, mesmo com +4, e nada mais é aceito", () => {
    const start = table({ hands: [["wild4"], filler], top: "red 5" });
    const game = act(start, play(start, "a", "wild4", "blue"));
    expect(game.winnerId).toBe("a");
    expect(handOf(game, "b")).toHaveLength(3);
    expect(refusal(game, { type: "draw", playerId: "b" })).toBe("gameOver");
  });
});

describe("cartas de ação", () => {
  const three = (card: string) => table({ hands: [[card, ...filler], ["blue 1", "blue 2"], ["blue 3", "blue 4"]], top: "red 5" });

  test("pular passa a vez do próximo", () => {
    const game = three("red skip");
    expect(turnOf(act(game, play(game, "a", "red skip")))).toBe("c");
  });

  test("inverter muda o sentido", () => {
    let game = three("red reverse");
    game = act(game, play(game, "a", "red reverse"));
    expect(turnOf(game)).toBe("c");
    expect(turnOf(act(game, { type: "timeout" }))).toBe("b");
  });

  test("com 2 jogadores, inverter funciona como pular", () => {
    const game = table({ hands: [["red reverse", ...filler], filler], top: "red 5" });
    expect(turnOf(act(game, play(game, "a", "red reverse")))).toBe("a");
  });

  test.each([["red draw2", 2], ["wild4", 4]] as const)("sem acumular, %s faz o próximo comprar %i e perder a vez", (card, count) => {
    let game = three(card);
    game = act(game, play(game, "a", card, "green"));
    expect(handOf(game, "b")).toHaveLength(2 + count);
    expect(turnOf(game)).toBe("c");
    expect(game.pendingDraw).toBe(0);
  });
});

describe("acumular ligado", () => {
  const rules = { stacking: true };

  test("+2 aceita +2 de outra cor e +4, e a soma cai em quem não responde", () => {
    let game = table({
      hands: [["red draw2", ...filler], ["blue draw2", "blue 1", "blue 2"], ["wild4", "blue 3", "blue 4"]],
      top: "red 5",
      rules,
    });
    game = act(game, play(game, "a", "red draw2"));
    expect(refusal(game, play(game, "b", "blue 1"))).toBe("mustAnswerDraw");
    game = act(game, play(game, "b", "blue draw2"));
    game = act(game, play(game, "c", "wild4", "green"));
    expect(game.pendingDraw).toBe(8);
    game = act(game, { type: "draw", playerId: "a" });
    expect(handOf(game, "a")).toHaveLength(3 + 8);
    expect(game.pendingDraw).toBe(0);
    expect(turnOf(game)).toBe("b");
  });

  test("+4 não aceita +2, nem da cor escolhida", () => {
    let game = table({ hands: [["wild4", ...filler], ["blue draw2", "wild", "wild4"]], top: "red 5", rules });
    game = act(game, play(game, "a", "wild4", "blue"));
    expect(refusal(game, play(game, "b", "blue draw2"))).toBe("mustAnswerDraw");
    expect(refusal(game, play(game, "b", "wild", "red"))).toBe("mustAnswerDraw");
    expect(refusal(game, play(game, "b", "wild4", "red"))).toBe("aceita");
  });

  test("tempo esgotado compra o acumulado", () => {
    let game = table({ hands: [["red draw2", ...filler], ["blue 1", "blue 2"]], top: "red 5", rules });
    game = act(act(game, play(game, "a", "red draw2")), { type: "timeout" });
    expect(handOf(game, "b")).toHaveLength(4);
    expect(turnOf(game)).toBe("a");
  });
});

describe("comprar", () => {
  test("carta que não serve encerra a vez", () => {
    const game = act(table({ hands: [filler, filler], top: "red 5", next: ["blue 1"] }), { type: "draw", playerId: "a" });
    expect(handOf(game, "a")).toContain("blue 1");
    expect(turnOf(game)).toBe("b");
  });

  test("carta que serve pode ser jogada ou guardada, e só ela", () => {
    let game = table({ hands: [["red 1", ...filler], filler], top: "red 5", next: ["red 9"] });
    expect(refusal(game, { type: "pass", playerId: "a" })).toBe("mustDrawFirst");
    game = act(game, { type: "draw", playerId: "a" });
    expect(turnOf(game)).toBe("a");
    expect(refusal(game, { type: "draw", playerId: "a" })).toBe("alreadyDrew");
    expect(refusal(game, play(game, "a", "red 1"))).toBe("onlyDrawnCard");
    expect(turnOf(act(game, play(game, "a", "red 9")))).toBe("b");
    expect(turnOf(act(game, { type: "pass", playerId: "a" }))).toBe("b");
  });

  test("comprar até poder jogar para na primeira que serve", () => {
    const game = act(
      table({ hands: [filler, filler], top: "red 5", next: ["blue 1", "green 2", "red 9", "red 8"], rules: { draw: "untilPlayable" } }),
      { type: "draw", playerId: "a" },
    );
    expect(handOf(game, "a")).toEqual([...filler, "blue 1", "green 2", "red 9"]);
    expect(turnOf(game)).toBe("a");
  });

  test("tempo esgotado compra só uma e passa a vez, mesmo comprando até poder jogar", () => {
    const start = table({ hands: [filler, filler], top: "red 5", next: ["blue 1", "red 9"], rules: { draw: "untilPlayable" } });
    const game = act(start, { type: "timeout" });
    expect(handOf(game, "a")).toHaveLength(4);
    expect(turnOf(game)).toBe("b");
  });

  test("tempo esgotado depois de comprar não compra de novo", () => {
    let game = table({ hands: [filler, filler], top: "red 5", next: ["red 9"] });
    game = act(act(game, { type: "draw", playerId: "a" }), { type: "timeout" });
    expect(handOf(game, "a")).toHaveLength(4);
    expect(turnOf(game)).toBe("b");
  });

  test("baralho vazio reaproveita o descarte, menos a carta do topo", () => {
    const base = table({ hands: [filler, filler], top: "red 5" });
    const game = act(
      { ...base, drawPile: [], discardPile: [...base.drawPile, ...base.discardPile] },
      { type: "timeout" },
    );
    expect(game.discardPile).toEqual(base.discardPile);
    expect(game.drawPile).toHaveLength(base.drawPile.length - 1);
  });

  test("sem nenhuma carta para comprar, a vez passa", () => {
    const base = table({ hands: [filler, filler], top: "red 5" });
    const game = act({ ...base, drawPile: [] }, { type: "draw", playerId: "a" });
    expect(turnOf(game)).toBe("b");
  });
});

describe("última carta", () => {
  const start = (lastCardPenalty: 0 | 2 | 4 = 2) => {
    const game = table({
      hands: [["red 1", "blue 1"], ["red 2", "blue 2", "blue 3"], filler],
      top: "red 5",
      rules: { lastCardPenalty },
    });
    return act(game, play(game, "a", "red 1"));
  };
  const accuse = { type: "accuse", playerId: "c", targetId: "a" } as const;

  test.each([2, 4] as const)("quem não avisa e é acusado compra %i, uma vez só", (penalty) => {
    const game = act(start(penalty), accuse);
    expect(handOf(game, "a")).toHaveLength(1 + penalty);
    expect(turnOf(game)).toBe("b");
    expect(refusal(game, accuse)).toBe("nothingToAccuse");
  });

  test("quem avisa a tempo não pode ser acusado", () => {
    const game = act(start(), { type: "announceLastCard", playerId: "a" });
    expect(refusal(game, accuse)).toBe("nothingToAccuse");
  });

  test("a acusação vale só até o próximo jogador agir", () => {
    const game = start();
    expect(refusal(act(game, play(game, "b", "red 2")), accuse)).toBe("nothingToAccuse");
    expect(refusal(act(game, { type: "draw", playerId: "b" }), accuse)).toBe("nothingToAccuse");
  });

  test("ninguém acusa a si mesmo nem quem tem mais cartas", () => {
    expect(refusal(start(), { ...accuse, playerId: "a" })).toBe("nothingToAccuse");
    expect(refusal(start(), { ...accuse, targetId: "b" })).toBe("nothingToAccuse");
  });

  test("sem penalidade, não há aviso nem acusação", () => {
    expect(refusal(start(0), accuse)).toBe("nothingToAccuse");
    expect(refusal(start(0), { type: "announceLastCard", playerId: "a" })).toBe("nothingToAnnounce");
  });
});

describe("sair da partida", () => {
  const start = () => table({ hands: [["red reverse", ...filler], ["blue 1"], ["blue 2"], ["blue 3"]], top: "red 5" });

  test("as cartas voltam para o baralho e a vez segue para o próximo", () => {
    const before = start();
    const game = act(before, { type: "leave", playerId: "a" });
    expect(game.drawPile).toHaveLength(before.drawPile.length + 4);
    expect(turnOf(game)).toBe("b");
  });

  test("no sentido inverso, a vez também segue para o próximo", () => {
    let game = start();
    game = act(game, play(game, "a", "red reverse"));
    expect(turnOf(game)).toBe("d");
    expect(turnOf(act(game, { type: "leave", playerId: "d" }))).toBe("c");
  });

  test("a saída de outro jogador não muda a vez", () => {
    const game = act(start(), { type: "timeout" });
    for (const playerId of ["a", "c", "d"]) {
      expect(turnOf(act(game, { type: "leave", playerId }))).toBe("b");
    }
  });

  test("quem sobra sozinho vence", () => {
    const game = act(table({ hands: [filler, filler], top: "red 5" }), { type: "leave", playerId: "a" });
    expect(game.winnerId).toBe("b");
  });
});
