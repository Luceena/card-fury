import { randomInt } from "node:crypto";
import {
  applyAction,
  COLORS,
  createGame,
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROOM_RULE_OPTIONS,
  type Action,
  type Game,
  type RoomRules,
} from "@card-fury/rules";
import { StateView } from "@colyseus/schema";
import { Room, ServerError, validate, type Client, type Delayed } from "colyseus";
import { z } from "zod";
import { randomRoomCode } from "../roomCode.ts";
import { GameState, Player } from "./GameState.ts";
import { syncGame } from "./syncGame.ts";

const CODES_KEY = "card-fury:room-codes";

const JoinOptions = z.object({
  nickname: z.string().trim().min(1).max(20),
});

// Cada mensagem traz só as opções que mudaram, para dois toques seguidos não se desfazerem.
const RulesMessage = z.object({
  stacking: z.literal(ROOM_RULE_OPTIONS.stacking),
  draw: z.literal(ROOM_RULE_OPTIONS.draw),
  handSize: z.literal(ROOM_RULE_OPTIONS.handSize),
  turnSeconds: z.literal(ROOM_RULE_OPTIONS.turnSeconds),
  lastCardPenalty: z.literal(ROOM_RULE_OPTIONS.lastCardPenalty),
}).partial();
const PlayMessage = z.object({ cardId: z.int(), color: z.enum(COLORS).optional() });
const AccuseMessage = z.object({ targetId: z.string() });

type Reply = { reject(reason: string): unknown };

/** Vez de quem caiu, em sala sem limite de tempo. */
const ABSENT_TURN_SECONDS = 60;

/** Sorteio imprevisível, ao contrário de `Math.random`. */
const secureRandom = () => randomInt(2 ** 32) / 2 ** 32;

export class GameRoom extends Room<{ state: GameState }> {
  override maxClients = MAX_PLAYERS;
  override state = new GameState();
  /** Por quanto tempo o lugar de quem caiu fica guardado. */
  seatHoldSeconds = 5 * 60;
  /** Duração de cada segundo do relógio. Os testes encurtam. */
  tickMs = 1000;
  private game: Game | null = null;
  private turnClock: Delayed | null = null;

  // Cada mensagem é respondida: aceita, ou recusada com um motivo que a tela traduz.
  // Mensagem fora do formato desconecta quem a enviou.
  override messages = {
    setRules: validate(RulesMessage, (client: Client, rules, ctx: Reply) => {
      const refusal = this.checkHostBetweenGames(client);
      if (refusal) return ctx.reject(refusal);
      Object.assign(this.state.rules, rules);
    }),
    start: (client: Client, _message: unknown, ctx: Reply) => {
      const refusal = this.checkHostBetweenGames(client);
      if (refusal) return ctx.reject(refusal);
      if (this.state.players.size < MIN_PLAYERS) return ctx.reject("notEnoughPlayers");
      const rules = this.state.rules.toJSON() as RoomRules;
      this.game = createGame([...this.state.players.keys()], rules, secureRandom);
      syncGame(this.game, this.state);
      this.restartTurnClock();
      void this.lock();
    },
    play: validate(PlayMessage, (client: Client, message, ctx: Reply) =>
      this.act(ctx, { type: "play", playerId: client.sessionId, ...message }),
    ),
    draw: (client: Client, _message: unknown, ctx: Reply) =>
      this.act(ctx, { type: "draw", playerId: client.sessionId }),
    pass: (client: Client, _message: unknown, ctx: Reply) =>
      this.act(ctx, { type: "pass", playerId: client.sessionId }),
    announceLastCard: (client: Client, _message: unknown, ctx: Reply) =>
      this.act(ctx, { type: "announceLastCard", playerId: client.sessionId }),
    accuse: validate(AccuseMessage, (client: Client, { targetId }, ctx: Reply) =>
      this.act(ctx, { type: "accuse", playerId: client.sessionId, targetId }),
    ),
  };

  override async onCreate() {
    this.roomId = await this.reserveCode();
    // Fora das listas: só entra quem tem o código.
    await this.setPrivate(true);
  }

  override onAuth(_client: Client, options: unknown) {
    const parsed = JoinOptions.safeParse(options);
    if (!parsed.success) throw new ServerError(400, "Apelido inválido");
    return parsed.data;
  }

  override onJoin(client: Client, _options: unknown, auth: z.infer<typeof JoinOptions>) {
    const player = new Player();
    player.nickname = auth.nickname;
    this.state.players.set(client.sessionId, player);
    // Libera a mão só para o dono.
    client.view = new StateView();
    client.view.add(player);
    if (!this.state.hostId) this.state.hostId = client.sessionId;
  }

  override onDrop(client: Client) {
    this.setConnected(client, false);
    // O Colyseus chama onReconnect ou onLeave conforme o resultado. A promessa também
    // é rejeitada quando a sala está fechando, e aí não há nada a fazer.
    this.allowReconnection(client, this.seatHoldSeconds).catch(() => {});
  }

  override onReconnect(client: Client) {
    this.setConnected(client, true);
  }

  override onLeave(client: Client) {
    if (this.state.phase === "playing") this.act(null, { type: "leave", playerId: client.sessionId });
    client.view?.dispose();
    this.state.players.delete(client.sessionId);
    if (this.state.hostId === client.sessionId) {
      this.state.hostId = [...this.state.players.keys()][0] ?? "";
    }
  }

  override async onDispose() {
    await this.presence.srem(CODES_KEY, this.roomId);
  }

  private checkHostBetweenGames(client: Client) {
    if (client.sessionId !== this.state.hostId) return "notHost";
    if (this.state.phase === "playing") return "gameInProgress";
  }

  private act(ctx: Reply | null, action: Action) {
    if (!this.game) return ctx?.reject("gameNotStarted");
    const result = applyAction(this.game, action, secureRandom);
    if (!result.ok) return ctx?.reject(result.reason);
    const previousTurnId = this.state.turnId;
    this.game = result.game;
    syncGame(this.game, this.state);

    // Com 2 jogadores, pular devolve a vez à mesma pessoa, e o tempo recomeça mesmo assim.
    // Quem comprou uma carta que serve continua na mesma vez, com o tempo que restava.
    const endsTurn =
      action.type === "play" ||
      action.type === "pass" ||
      action.type === "timeout" ||
      (action.type === "draw" && this.game.drawnCardId === null);
    if (endsTurn || this.state.turnId !== previousTurnId) this.restartTurnClock();

    // Terminada a partida, a sala volta a aceitar gente para a revanche.
    if (this.game.winnerId !== null) void this.unlock();
  }

  private setConnected(client: Client, connected: boolean) {
    const player = this.state.players.get(client.sessionId);
    if (!player) return;
    player.connected = connected;
    // Sem limite de tempo, o relógio só existe enquanto quem é da vez está ausente.
    if (this.state.turnId === client.sessionId && this.state.rules.turnSeconds === 0) this.restartTurnClock();
  }

  private restartTurnClock() {
    this.turnClock?.clear();
    this.turnClock = null;
    const player = this.state.players.get(this.state.turnId);
    const absentLimit = player && !player.connected ? ABSENT_TURN_SECONDS : 0;
    this.state.secondsLeft = player ? this.state.rules.turnSeconds || absentLimit : 0;
    if (this.state.secondsLeft === 0) return;

    this.turnClock = this.clock.setInterval(() => {
      this.state.secondsLeft--;
      if (this.state.secondsLeft === 0) this.act(null, { type: "timeout" });
    }, this.tickMs);
  }

  private async reserveCode(): Promise<string> {
    const used = await this.presence.smembers(CODES_KEY);
    let code = randomRoomCode();
    while (used.includes(code)) code = randomRoomCode();
    await this.presence.sadd(CODES_KEY, code);
    return code;
  }
}
