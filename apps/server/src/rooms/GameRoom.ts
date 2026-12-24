import { randomInt } from "node:crypto";
import {
  applyAction,
  chooseBotMove,
  COLORS,
  createGame,
  MAX_PLAYERS,
  MIN_PLAYERS,
  REACTIONS,
  ROOM_RULE_OPTIONS,
  tableOf,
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
  swapHands: z.literal(ROOM_RULE_OPTIONS.swapHands),
  handSize: z.literal(ROOM_RULE_OPTIONS.handSize),
  turnSeconds: z.literal(ROOM_RULE_OPTIONS.turnSeconds),
  lastCardPenalty: z.literal(ROOM_RULE_OPTIONS.lastCardPenalty),
  fury: z.boolean(),
  mirror: z.boolean(),
  steal: z.boolean(),
  duel: z.boolean(),
  fog: z.boolean(),
}).partial();
const PlayMessage = z.object({
  cardId: z.int(),
  color: z.enum(COLORS).optional(),
  targetId: z.string().optional(),
  giftId: z.int().optional(),
});
const AccuseMessage = z.object({ targetId: z.string() });
const ReactMessage = z.object({ emoji: z.enum(REACTIONS) });
const RemoveBotMessage = z.object({ botId: z.string() });

type Reply = { reject(reason: string): unknown };

/** Vez de quem caiu, em sala sem limite de tempo. */
const ABSENT_TURN_SECONDS = 60;

/** Intervalo mínimo entre duas reações da mesma pessoa, em milissegundos. */
const REACTION_INTERVAL = 700;

/** Um para cada lugar que pode sobrar, já que toda sala tem ao menos uma pessoa. */
const BOT_NAMES = ["Bot Brasa", "Bot Trovão", "Bot Faísca", "Bot Fumaça", "Bot Vulcão"];

/** Tempos dos bots, em milissegundos. Dão às pessoas a chance de acompanhar e de reagir. */
const BOT_THINKING = { min: 1200, max: 2200 };
const BOT_ANNOUNCE = 2000;
/** Espera maior enquanto alguém ainda pode avisar ou ser acusado. */
const BOT_LAST_CARD_WAIT = 3500;
/** Tempo para todos verem as cartas de um duelo. */
const BOT_DUEL_WAIT = 4000;
const BOT_ANNOUNCE_CHANCE = 0.8;
const BOT_ACCUSE_CHANCE = 0.5;

/** Sorteio imprevisível, ao contrário de `Math.random`. */
const secureRandom = () => randomInt(2 ** 32) / 2 ** 32;

export class GameRoom extends Room<{ state: GameState }> {
  override maxClients = MAX_PLAYERS;
  override state = new GameState();
  /** Por quanto tempo o lugar de quem caiu fica guardado. */
  seatHoldSeconds = 5 * 60;
  /** Duração de cada segundo do relógio. Os testes encurtam. */
  tickMs = 1000;
  /** Multiplica os tempos dos bots. Os testes encurtam. */
  botPace = 1;
  private game: Game | null = null;
  private turnClock: Delayed | null = null;
  private botTimers: Delayed[] = [];
  private lastReactions = new WeakMap<Client, number>();

  // Cada mensagem é respondida: aceita, ou recusada com um motivo que a tela traduz.
  // Mensagem fora do formato desconecta quem a enviou.
  override messages = {
    setRules: validate(RulesMessage, (client: Client, rules, ctx: Reply) => {
      const refusal = this.checkHostBetweenGames(client);
      if (refusal) return ctx.reject(refusal);
      Object.assign(this.state.rules, rules);
    }),
    addBot: (client: Client, _message: unknown, ctx: Reply) => {
      const refusal = this.checkHostBetweenGames(client);
      if (refusal) return ctx.reject(refusal);
      // Conta também quem está entrando agora e quem caiu, mas tem o lugar guardado.
      if (this.hasReachedMaxClients()) return ctx.reject("roomFull");
      const index = BOT_NAMES.findIndex((_, i) => !this.state.players.has(`bot-${i + 1}`));
      const bot = new Player();
      bot.nickname = BOT_NAMES[index]!;
      bot.isBot = true;
      this.state.players.set(`bot-${index + 1}`, bot);
      this.updateSeats();
    },
    removeBot: validate(RemoveBotMessage, (client: Client, { botId }, ctx: Reply) => {
      const refusal = this.checkHostBetweenGames(client);
      if (refusal) return ctx.reject(refusal);
      if (!this.isBot(botId)) return ctx.reject("unknownBot");
      this.state.players.delete(botId);
      this.updateSeats();
    }),
    start: (client: Client, _message: unknown, ctx: Reply) => {
      const refusal = this.checkHostBetweenGames(client);
      if (refusal) return ctx.reject(refusal);
      if (this.state.players.size < MIN_PLAYERS) return ctx.reject("notEnoughPlayers");
      const rules = this.state.rules.toJSON() as RoomRules;
      this.game = createGame([...this.state.players.keys()], rules, secureRandom);
      syncGame(this.game, this.state);
      this.restartTurnClock();
      this.scheduleBots();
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
    react: validate(ReactMessage, (client: Client, { emoji }, ctx: Reply) => {
      const now = Date.now();
      if (now - (this.lastReactions.get(client) ?? 0) < REACTION_INTERVAL) return ctx.reject("tooManyReactions");
      this.lastReactions.set(client, now);
      this.broadcast("reaction", { playerId: client.sessionId, emoji });
    }),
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
      const next = [...this.state.players].find(([, player]) => !player.isBot);
      this.state.hostId = next?.[0] ?? "";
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
    this.scheduleBots();

    const { winnerId } = this.game;
    if (winnerId === null) return;
    // Sobrar sozinho na mesa encerra a partida, mas não conta no placar.
    if (action.type === "play") this.state.players.get(winnerId)!.wins++;
    // Terminada a partida, a sala volta a aceitar gente para a revanche.
    void this.unlock();
  }

  private isBot(playerId: string) {
    return this.state.players.get(playerId)?.isBot ?? false;
  }

  /** Cada bot ocupa um lugar que deixa de estar aberto a pessoas. */
  private updateSeats() {
    const bots = [...this.state.players.values()].filter((player) => player.isBot).length;
    this.maxClients = MAX_PLAYERS - bots;
  }

  /** Marca o que os bots farão a seguir. Cada ação na mesa desfaz o que estava marcado. */
  private scheduleBots() {
    for (const timer of this.botTimers) timer.clear();
    this.botTimers = [];
    const after = (ms: number, run: () => void) => {
      this.botTimers.push(this.clock.setTimeout(run, ms * this.botPace));
    };

    const { turnId, unannouncedId } = this.state;
    if (this.isBot(unannouncedId) && secureRandom() < BOT_ANNOUNCE_CHANCE) {
      after(BOT_ANNOUNCE, () => this.act(null, { type: "announceLastCard", playerId: unannouncedId }));
    }
    if (this.isBot(turnId)) {
      const thinking = BOT_THINKING.min + secureRandom() * (BOT_THINKING.max - BOT_THINKING.min);
      const wait = this.game?.duel ? BOT_DUEL_WAIT : unannouncedId ? BOT_LAST_CARD_WAIT : thinking;
      after(wait, () => this.playBotTurn());
    }
  }

  private playBotTurn() {
    const game = this.game!;
    const playerId = this.state.turnId;
    const targetId = this.state.unannouncedId;
    // Com 2 à mesa, quem pula o outro com a penúltima carta continua na vez: o alvo seria ele mesmo.
    // Depois de acusar, a vez continua sendo do bot, e a jogada é marcada de novo.
    if (targetId && targetId !== playerId && secureRandom() < BOT_ACCUSE_CHANCE) {
      return this.act(null, { type: "accuse", playerId, targetId });
    }

    const opponents = game.players.slice(1).map((_, i) => {
      const { id, hand } = game.players.at((game.turn + (i + 1) * game.direction) % game.players.length)!;
      return { id, cardCount: game.fogTurns > 0 ? null : hand.length };
    });
    const view = {
      hand: game.players[game.turn]!.hand,
      table: tableOf(game),
      drawnCardId: game.drawnCardId,
      rules: game.rules,
      opponents,
    };
    this.act(null, { playerId, ...chooseBotMove(view, secureRandom) });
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
