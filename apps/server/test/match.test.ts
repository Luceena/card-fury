import { canPlay, cardById, CLASSIC_RULES, COLORS, createDeck, type Card, type Color, type Game, type RoomRules } from "@card-fury/rules";
import { boot, type ColyseusTestServer } from "@colyseus/testing";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import server from "../src/app.ts";
import type { GameRoom } from "../src/rooms/GameRoom.ts";

const SPECIALS = { fury: true, mirror: true, steal: true, duel: true, fog: true };

let colyseus: ColyseusTestServer<typeof server>;

beforeAll(async () => {
  colyseus = await boot(server);
});
afterAll(() => colyseus.shutdown());
beforeEach(() => colyseus.cleanup());

async function openRoom(playerCount: number) {
  const host = await colyseus.sdk.create("game", { nickname: "J1" });
  const clients = [host];
  for (let i = 2; i <= playerCount; i++) {
    clients.push(await colyseus.sdk.joinById<GameRoom>(host.roomId, { nickname: `J${i}` }) as typeof host);
  }
  const room = colyseus.getRoomById(host.roomId) as unknown as GameRoom;

  /** Espera todos receberem o estado atual do servidor. */
  const settle = async () => {
    room.broadcastPatch();
    await vi.waitFor(
      () => {
        for (const client of clients.filter((c) => c.connection.isOpen)) {
          expect(publicState(client.state)).toEqual(publicState(room.state));
          const mine = client.state.players.get(client.sessionId)!;
          expect([...mine.hand]).toEqual([...room.state.players.get(client.sessionId)!.hand]);
        }
      },
      { interval: 1 },
    );
  };
  await settle();
  return { host, clients, room, settle };
}

type Client = Awaited<ReturnType<typeof openRoom>>["host"];
type State = Client["state"];

function publicState(state: State) {
  const { players, ...rest } = state.toJSON() as Record<string, any>;
  return {
    ...rest,
    players: Object.entries(players).map(([id, { nickname, cardCount }]: any) => ({ id, nickname, cardCount })),
  };
}

/** Falha se `client` souber algo da mão de outra pessoa. */
function expectNoLeak(client: Client) {
  for (const [id, player] of client.state.players.entries()) {
    if (id === client.sessionId) continue;
    expect(player.hand?.length ?? 0).toBe(0);
    expect(player.drawnCardId ?? -1).toBe(-1);
    if (client.state.fog) expect(player.cardCount).toBe(0);
  }
}

const reasonOf = (request: Promise<unknown>) =>
  request.then(
    () => "aceita",
    (error) => error.reason,
  );

/** Joga só com o que o próprio navegador recebeu, como uma pessoa faria. */
async function takeTurn(client: Client) {
  const { state } = client;
  const me = state.players.get(client.sessionId)!;
  const { stacking } = state.rules;
  const table = { top: cardById(state.topCardId)!, color: state.color as Color, pendingDraw: state.pendingDraw, stacking };
  const options = me.drawnCardId >= 0 ? [me.drawnCardId] : [...me.hand];
  const card = options.map((id) => cardById(id) as Card).find((c) => canPlay(c, table));
  if (card) await client.request("play", {
      cardId: card.id,
      color: COLORS[card.id % 4],
      giftId: [...me.hand].find((id) => id !== card.id),
      targetId: [...state.players.keys()].find((id) => id !== client.sessionId),
    });
  else await client.request("draw");
}

test("só quem controla a sala muda as regras e começa, com pelo menos 2 jogadores", async () => {
  const { host, clients, settle } = await openRoom(2);
  const guest = clients[1]!;
  const rules: RoomRules = { ...CLASSIC_RULES, stacking: true, draw: "untilPlayable", swapHands: true, handSize: 10, turnSeconds: 0, lastCardPenalty: 4 };

  expect(guest.state.rules.toJSON()).toEqual(CLASSIC_RULES);
  expect(await reasonOf(guest.request("setRules", rules))).toBe("notHost");
  expect(await reasonOf(guest.request("start"))).toBe("notHost");
  expect(await reasonOf(host.request("draw"))).toBe("gameNotStarted");

  await host.request("setRules", rules);
  await settle();
  expect(guest.state.rules.toJSON()).toEqual(rules);

  // Mudanças seguidas de opções diferentes valem todas.
  await Promise.all([host.request("setRules", { stacking: false }), host.request("setRules", { lastCardPenalty: 0 })]);
  await settle();
  expect(guest.state.rules.toJSON()).toEqual({ ...rules, stacking: false, lastCardPenalty: 0 });

  await host.request("start");
  await settle();
  expect([...guest.state.players.values()].map((p) => p.cardCount)).toEqual([10, 10]);
  expect(await reasonOf(host.request("setRules", CLASSIC_RULES))).toBe("gameInProgress");
  expect(await reasonOf(host.request("start"))).toBe("gameInProgress");
});

test("sozinho não dá para começar", async () => {
  const { host } = await openRoom(1);
  expect(await reasonOf(host.request("start"))).toBe("notEnoughPlayers");
});

test("ninguém entra com a partida em andamento", async () => {
  const { host } = await openRoom(2);
  await host.request("start");
  await expect(colyseus.sdk.joinById(host.roomId, { nickname: "Atrasado" })).rejects.toThrow("locked");
});

test("jogadas inválidas são recusadas e não mudam a partida", async () => {
  const { host, clients, room, settle } = await openRoom(2);
  await host.request("start");
  await settle();
  const before = JSON.stringify(room.state.toJSON());
  const active = clients.find((c) => c.sessionId === host.state.turnId)!;
  const waiting = clients.find((c) => c !== active)!;
  const theirs = waiting.state.players.get(waiting.sessionId)!.hand[0]!;

  expect(await reasonOf(waiting.request("draw"))).toBe("notYourTurn");
  expect(await reasonOf(active.request("play", { cardId: theirs, color: "red" }))).toBe("cardNotInHand");
  expect(await reasonOf(active.request("pass"))).toBe("mustDrawFirst");
  expect(await reasonOf(active.request("accuse", { targetId: waiting.sessionId }))).toBe("nothingToAccuse");
  expect(JSON.stringify(room.state.toJSON())).toBe(before);
});

test("mensagem fora do formato não muda as regras", async () => {
  const { host, room } = await openRoom(1);
  await reasonOf(host.request("setRules", { ...CLASSIC_RULES, handSize: 99 } as any));
  expect(room.state.rules.toJSON()).toEqual(CLASSIC_RULES);
});

test("quem sai durante a partida deixa a mesa, e quem sobra sozinho vence", async () => {
  const { host, clients, settle } = await openRoom(3);
  await host.request("start");
  await settle();
  await host.leave();
  await vi.waitFor(() => expect(clients[1]!.state.players.size).toBe(2));
  expect(clients[1]!.state.phase).toBe("playing");
  expect(clients[1]!.state.hostId).toBe(clients[1]!.sessionId);
  await clients[1]!.leave();
  await vi.waitFor(() => expect(clients[2]!.state.winnerId).toBe(clients[2]!.sessionId));
});

test.each([
  ["regras clássicas", CLASSIC_RULES],
  ["tudo ligado", { ...SPECIALS, stacking: true, draw: "untilPlayable", swapHands: true, handSize: 5, turnSeconds: 0, lastCardPenalty: 4 }],
] as [string, RoomRules][])(
  "6 jogadores terminam a partida sem ver cartas alheias e pedem revanche: %s",
  async (_name, rules) => {
    const { host, clients, settle } = await openRoom(6);
    await host.request("setRules", rules);
    await host.request("start");
    await settle();

    for (let turns = 0; host.state.phase === "playing"; turns++) {
      expect(turns).toBeLessThan(5000);
      await takeTurn(clients.find((c) => c.sessionId === host.state.turnId)!);
      await settle();
      clients.forEach(expectNoLeak);
    }
    expect(host.state.phase).toBe("finished");
    expect(host.state.players.get(host.state.winnerId)!.cardCount).toBe(0);

    await host.request("start");
    await settle();
    clients.forEach(expectNoLeak);
    expect(clients.map((c) => c.state.players.get(c.sessionId)!.hand.length)).toEqual(Array(6).fill(rules.handSize));
  },
  60_000,
);

/** Fecha a conexão sem avisar, como uma queda de internet. */
const drop = (client: Client) => client.leave(false);

test("o tempo esgotado compra uma carta e passa a vez", async () => {
  const { host, room, settle } = await openRoom(2);
  room.tickMs = 1;
  await host.request("setRules", { turnSeconds: 15 });
  await host.request("start");
  const first = room.state.turnId;
  expect(room.state.secondsLeft).toBe(15);
  await vi.waitFor(() => expect(room.state.turnId).not.toBe(first), { timeout: 5000, interval: 1 });
  expect(room.state.players.get(first)!.cardCount).toBe(8);
  room.tickMs = 1000;
  await settle();
});

test("sem limite de tempo, o relógio só anda enquanto quem é da vez está fora", async () => {
  const { host, clients, room } = await openRoom(3);
  await host.request("setRules", { turnSeconds: 0 });
  await host.request("start");
  expect(room.state.secondsLeft).toBe(0);

  const active = clients.find((c) => c.sessionId === room.state.turnId)!;
  const token = active.reconnectionToken;
  active.reconnection.enabled = false;
  void drop(active);
  await vi.waitFor(() => expect(room.state.secondsLeft).toBe(60));
  await colyseus.sdk.reconnect(token);
  await vi.waitFor(() => expect(room.state.secondsLeft).toBe(0));
  expect(room.state.turnId).toBe(active.sessionId);
});

test("quem cai aparece como ausente e volta com a mesma mão", async () => {
  const { host, clients, room, settle } = await openRoom(3);
  await host.request("start");
  await settle();
  const beto = clients[1]!;
  const hand = [...beto.state.players.get(beto.sessionId)!.hand];
  const token = beto.reconnectionToken;
  beto.reconnection.enabled = false;
  void drop(beto);
  await vi.waitFor(() => expect(host.state.players.get(beto.sessionId)!.connected).toBe(false));

  // Uma página recarregada perde o objeto da sala e volta só com o token.
  const back = (await colyseus.sdk.reconnect<GameRoom>(token)) as unknown as Client;
  expect(back.sessionId).toBe(beto.sessionId);
  await vi.waitFor(() => {
    expect([...back.state.players.get(back.sessionId)!.hand]).toEqual(hand);
    expect(host.state.players.get(beto.sessionId)!.connected).toBe(true);
  });
  expectNoLeak(back);
  expect(room.state.players.size).toBe(3);

  // A mão continua chegando depois da volta.
  while (room.state.turnId !== back.sessionId) {
    await takeTurn(clients.find((c) => c.sessionId === room.state.turnId) ?? back);
    room.broadcastPatch();
    await vi.waitFor(() => expect(publicState(host.state)).toEqual(publicState(room.state)), { interval: 1 });
  }
  await vi.waitFor(() => expect(back.state.turnId).toBe(back.sessionId));
  await takeTurn(back);
  await vi.waitFor(() =>
    expect([...back.state.players.get(back.sessionId)!.hand]).toEqual([
      ...room.state.players.get(back.sessionId)!.hand,
    ]),
  );
});

test("quem não volta a tempo perde o lugar, e a sala muda de mão", async () => {
  const { host, clients, room } = await openRoom(3);
  room.seatHoldSeconds = 0.05;
  await host.request("start");
  host.reconnection.enabled = false;
  void drop(host);
  await vi.waitFor(() => expect(room.state.players.size).toBe(2));
  expect(room.state.hostId).toBe(clients[1]!.sessionId);
  expect(room.state.phase).toBe("playing");
});

test("quem controla a sala completa os lugares com bots e pode tirá-los", async () => {
  const { host, clients, room, settle } = await openRoom(2);
  const guest = clients[1]!;
  expect(await reasonOf(guest.request("addBot"))).toBe("notHost");
  for (let i = 0; i < 4; i++) await host.request("addBot");
  await settle();
  const bots = [...guest.state.players.entries()].filter(([, player]) => player.isBot);
  expect(new Set(bots.map(([, bot]) => bot.nickname)).size).toBe(4);

  // Com 6 à mesa, não entra mais ninguém.
  expect(await reasonOf(host.request("addBot"))).toBe("roomFull");
  await expect(colyseus.sdk.joinById(host.roomId, { nickname: "Extra" })).rejects.toThrow();

  const botId = bots[1]![0];
  expect(await reasonOf(guest.request("removeBot", { botId }))).toBe("notHost");
  expect(await reasonOf(host.request("removeBot", { botId: guest.sessionId }))).toBe("unknownBot");
  await host.request("removeBot", { botId });
  expect(room.state.players.size).toBe(5);

  // O lugar do bot volta a servir para uma pessoa.
  await colyseus.sdk.joinById(host.roomId, { nickname: "Carla" });
  expect(room.state.players.size).toBe(6);
  expect(await reasonOf(host.request("addBot"))).toBe("roomFull");

  await host.request("start");
  expect(await reasonOf(host.request("removeBot", { botId: "bot-1" }))).toBe("gameInProgress");
});

test("um bot nunca assume o controle da sala", async () => {
  const { host, room } = await openRoom(1);
  await host.request("addBot");
  const beto = await colyseus.sdk.joinById(host.roomId, { nickname: "Beto" });
  await host.leave();
  await vi.waitFor(() => expect(room.state.hostId).toBe(beto.sessionId));
});

test("uma pessoa joga com bots até o fim, sem ver as cartas deles, e pede revanche", async () => {
  const { host, room } = await openRoom(1);
  room.botPace = 0;
  room.patchRate = 2;
  for (let i = 0; i < 3; i++) await host.request("addBot");
  await host.request("setRules", { ...SPECIALS, handSize: 5, stacking: true, swapHands: true });

  for (let match = 0; match < 2; match++) {
    await host.request("start");
    const played = new Set<string>();
    await vi.waitFor(
      async () => {
        played.add(room.state.turnId);
        expectNoLeak(host);
        // O navegador pode estar um instante atrás do servidor; nesse caso, tenta de novo.
        if (host.state.turnId === host.sessionId) await takeTurn(host);
        expect(room.state.phase).toBe("finished");
      },
      { timeout: 25_000, interval: 1 },
    );
    expect(played.size).toBeGreaterThan(2);
    expect(room.state.players.get(room.state.winnerId)!.cardCount).toBe(0);
    const wins = [...room.state.players.values()].reduce((sum, player) => sum + player.wins, 0);
    expect(wins).toBe(match + 1);
  }
}, 60_000);

test("todos veem a reação de quem reagiu, uma de cada vez", async () => {
  const { host, clients } = await openRoom(2);
  const seen = Promise.all(clients.map((c) => new Promise((resolve) => c.onMessage("reaction", resolve))));
  await host.request("react", { emoji: "🔥" });
  expect(await seen).toEqual([1, 2].map(() => ({ playerId: host.sessionId, emoji: "🔥" })));
  expect(await reasonOf(host.request("react", { emoji: "🔥" }))).toBe("tooManyReactions");
});

test("um bot que fica com uma carta e continua na vez não trava a partida", async () => {
  const { host, room } = await openRoom(1);
  room.botPace = 0;
  room.patchRate = 2;
  await host.request("addBot");
  await host.request("start");

  // A trava dependia de sorteio, por isso a situação se repete.
  for (let i = 0; i < 60; i++) {
    const deck = createDeck();
    const take = (kind: Card["kind"]) =>
      deck.splice(deck.findIndex((card) => card.kind === kind && "color" in card && card.color === "red"), 1)[0]!;
    const inside = room as unknown as { game: Game; scheduleBots(): void };
    const botHand = [take("skip"), take("number")];
    inside.game = {
      ...inside.game,
      players: [
        { id: host.sessionId, hand: deck.splice(0, 2) },
        { id: "bot-1", hand: botHand },
      ],
      turn: 1,
      direction: 1,
      discardPile: [take("number")],
      drawPile: deck,
      color: "red",
      pendingDraw: 0,
      drawnCardId: null,
      lastCard: null,
      winnerId: null,
    };
    room.state.turnId = "bot-1";
    room.state.unannouncedId = "";
    room.state.winnerId = "";
    inside.scheduleBots();
    await vi.waitFor(() => expect(room.state.winnerId).toBe("bot-1"), { interval: 1 });
  }
});
