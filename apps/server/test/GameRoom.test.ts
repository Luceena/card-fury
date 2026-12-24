import { MAX_PLAYERS } from "@card-fury/rules";
import { boot, type ColyseusTestServer } from "@colyseus/testing";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import server from "../src/app.ts";

let colyseus: ColyseusTestServer<typeof server>;

beforeAll(async () => {
  colyseus = await boot(server);
});
afterAll(() => colyseus.shutdown());
beforeEach(() => colyseus.cleanup());

const nicknames = (room: { state: any }) =>
  [...room.state.players.values()].map((p: { nickname: string }) => p.nickname);

test("quem entra pelo código vê e é visto pelos outros", async () => {
  const ana = await colyseus.sdk.create("game", { nickname: "Ana" });
  expect(ana.roomId).toMatch(/^[A-Z]{6}$/);
  const beto = await colyseus.sdk.joinById(ana.roomId, { nickname: "  Beto " });

  await vi.waitFor(() => {
    expect(nicknames(ana)).toEqual(["Ana", "Beto"]);
    expect(nicknames(beto)).toEqual(["Ana", "Beto"]);
  });
});

test("a sala não aparece para quem não tem o código", async () => {
  await colyseus.sdk.create("game", { nickname: "Ana" });
  await expect(colyseus.sdk.join("game", { nickname: "Intruso" })).rejects.toThrow();
});

test("a sala recusa jogador além do limite", async () => {
  const host = await colyseus.sdk.create("game", { nickname: "J1" });
  for (let i = 2; i <= MAX_PLAYERS; i++) {
    await colyseus.sdk.joinById(host.roomId, { nickname: `J${i}` });
  }
  await expect(colyseus.sdk.joinById(host.roomId, { nickname: "Extra" })).rejects.toThrow();
});

test.each([{}, { nickname: "   " }, { nickname: "x".repeat(21) }, { nickname: 7 }])(
  "recusa apelido inválido: %j",
  async (options) => {
    await expect(colyseus.sdk.create("game", options as any)).rejects.toThrow("Apelido inválido");
  },
);

test("quando quem criou sai, o próximo assume a sala", async () => {
  const ana = await colyseus.sdk.create("game", { nickname: "Ana" });
  const beto = await colyseus.sdk.joinById(ana.roomId, { nickname: "Beto" });
  await ana.leave();

  await vi.waitFor(() => {
    expect(nicknames(beto)).toEqual(["Beto"]);
    expect((beto.state as any).hostId).toBe(beto.sessionId);
  });
});
