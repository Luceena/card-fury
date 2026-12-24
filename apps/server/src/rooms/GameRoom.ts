import { MAX_PLAYERS } from "@card-fury/rules";
import { Room, ServerError, type Client } from "colyseus";
import { z } from "zod";
import { randomRoomCode } from "../roomCode.ts";
import { GameState, Player } from "./GameState.ts";

const CODES_KEY = "card-fury:room-codes";

const JoinOptions = z.object({
  nickname: z.string().trim().min(1).max(20),
});

export class GameRoom extends Room<{ state: GameState }> {
  override maxClients = MAX_PLAYERS;
  override state = new GameState();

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
    if (!this.state.hostId) this.state.hostId = client.sessionId;
  }

  override onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
    if (this.state.hostId === client.sessionId) {
      this.state.hostId = [...this.state.players.keys()][0] ?? "";
    }
  }

  override async onDispose() {
    await this.presence.srem(CODES_KEY, this.roomId);
  }

  private async reserveCode(): Promise<string> {
    const used = await this.presence.smembers(CODES_KEY);
    let code = randomRoomCode();
    while (used.includes(code)) code = randomRoomCode();
    await this.presence.sadd(CODES_KEY, code);
    return code;
  }
}
