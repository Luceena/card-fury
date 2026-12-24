import { createDeck, SPECIAL_KINDS } from "@card-fury/rules";
import { expect, test } from "vitest";
import type { RoomState } from "../src/connection.ts";
import { attackPower, tableEvents } from "../src/tableEvents.ts";

const deck = createDeck(SPECIAL_KINDS);
const idOf = (kind: string) => deck.find((card) => card.kind === kind)!.id;

function state(changes: Partial<RoomState>, counts = { me: 5, ana: 5 }): RoomState {
  const players = Object.fromEntries(
    Object.entries(counts).map(([id, cardCount]) => [id, { nickname: id, isBot: false, connected: true, wins: 0, cardCount }]),
  );
  return {
    players,
    hostId: "me",
    rules: {},
    phase: "playing",
    turnId: "ana",
    secondsLeft: 0,
    direction: 1,
    topCardId: idOf("number"),
    color: "red",
    pendingDraw: 0,
    drawPileCount: 50,
    targetId: "",
    duelCardId: -1,
    duelTargetCardId: -1,
    duelLoserId: "",
    fog: false,
    unannouncedId: "",
    winnerId: "",
    ...changes,
  };
}

const between = (before: RoomState, now: RoomState) => tableEvents(before, now, "me");

test("um +4 sem acúmulo atinge quem comprou", () => {
  const now = state({ topCardId: idOf("wild4"), turnId: "me" }, { me: 4, ana: 9 });
  expect(between(state({ turnId: "me" }), now)).toEqual([
    { type: "drawAttack", total: 4, victimId: "ana", taken: true },
  ]);
});

test("com acúmulo, o efeito usa o total e repete quando alguém compra tudo", () => {
  const two = state({ topCardId: idOf("draw2"), pendingDraw: 2, turnId: "ana" });
  const six = state({ topCardId: idOf("wild4"), pendingDraw: 6, turnId: "me" }, { me: 5, ana: 4 });
  expect(between(two, six)).toEqual([
    { type: "drawAttack", total: 6, victimId: "me", taken: false },
    { type: "myTurn" },
  ]);
  const taken = state({ topCardId: idOf("wild4"), turnId: "ana" }, { me: 11, ana: 4 });
  expect(between(six, taken)).toEqual([{ type: "drawAttack", total: 6, victimId: "me", taken: true }]);
});

test("a troca de mãos não é confundida com compra", () => {
  const seven = deck.find((card) => card.kind === "number" && card.value === 7)!.id;
  const rules = { swapHands: true };
  const now = state({ rules, topCardId: seven, targetId: "me", turnId: "me" }, { me: 2, ana: 6 });
  expect(between(state({ rules }, { me: 6, ana: 3 }), now)).toEqual([
    { type: "handsSwapped", playerId: "ana", withId: "me" },
    { type: "myTurn" },
  ]);
});

test("comprar da pilha e ser acusado são coisas diferentes", () => {
  expect(between(state({}), state({ drawPileCount: 49 }, { me: 5, ana: 6 }))).toEqual([{ type: "cardDrawn" }]);
  expect(between(state({ unannouncedId: "ana" }, { me: 5, ana: 1 }), state({ drawPileCount: 48 }, { me: 5, ana: 3 }))).toEqual([
    { type: "caught" },
  ]);
});

test("o Espelho que devolve a compra atinge quem atacou", () => {
  const attacked = state({ topCardId: idOf("draw2"), pendingDraw: 2, turnId: "me" });
  const mirrored = state({ topCardId: idOf("mirror"), pendingDraw: 2, turnId: "ana" });
  expect(between(attacked, mirrored)).toEqual([{ type: "drawAttack", total: 2, victimId: "ana", taken: false }]);
  const calm = state({ topCardId: idOf("mirror"), turnId: "ana" });
  expect(between(state({ turnId: "me" }), calm)).toEqual([{ type: "cardPlayed" }]);
});

test("a Neblina que esconde e devolve as contagens não parece uma compra", () => {
  const fog = state({ topCardId: idOf("fog"), fog: true }, { me: 0, ana: 0 });
  expect(between(state({ turnId: "ana" }), fog)).toEqual([
    { type: "special", kind: "fog", playerId: "ana", targetId: "" },
  ]);
  expect(between(fog, state({ topCardId: idOf("fog") }))).toEqual([]);
});

test("o relógio andando não é um acontecimento", () => {
  expect(between(state({ turnId: "me", secondsLeft: 9 }), state({ turnId: "me", secondsLeft: 8 }))).toEqual([]);
});

test("avisa a vez também quando a partida começa por mim", () => {
  expect(between(state({ phase: "lobby" }), state({ turnId: "me" }))).toEqual([{ type: "myTurn" }]);
  expect(tableEvents(undefined, state({ turnId: "me" }), "me")).toEqual([{ type: "myTurn" }]);
});

test("a vitória encerra os outros avisos", () => {
  expect(between(state({}), state({ phase: "finished", winnerId: "ana", turnId: "" }))).toEqual([
    { type: "gameWon", mine: false },
  ]);
});

test("a força cresce com o total e para em +12", () => {
  const powers = [2, 4, 6, 8, 10, 12].map(attackPower);
  expect(powers).toEqual([...powers].sort((a, b) => a - b));
  expect([powers[0], powers.at(-1), attackPower(30)]).toEqual([0, 1, 1]);
});
