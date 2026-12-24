import type server from "@card-fury/server/app";
import type { GameRoom as ServerRoom } from "@card-fury/server/room";
import { Client } from "@colyseus/sdk";

// Em desenvolvimento o servidor roda em outra porta. Em produção, tudo sai do mesmo endereço.
const endpoint = import.meta.env.DEV ? `http://${location.hostname}:2567` : location.origin;

const client = new Client<typeof server>(endpoint);

export const createRoom = (nickname: string) => client.create("game", { nickname });
export const joinRoom = (code: string, nickname: string) =>
  client.joinById<ServerRoom>(code, { nickname });

/** O Render grátis desliga o servidor após 15 minutos sem receber nada, mesmo com gente na sala. */
const KEEP_AWAKE_MS = 5 * 60_000;

/** A sala desta aba, guardada para voltar depois de recarregar a página. */
const SEAT_KEY = "card-fury:seat";

export const codeFromUrl = () => location.pathname.match(/^\/sala\/([A-Za-z]+)$/)?.[1]?.toUpperCase() ?? "";

/** Volta para o lugar guardado, se o endereço ainda for o daquela sala. */
export async function resumeRoom(): Promise<GameRoom | null> {
  const token = sessionStorage.getItem(SEAT_KEY);
  // O token começa com o código da sala.
  if (!token || token.split(":")[0] !== codeFromUrl()) return null;
  try {
    return await client.reconnect<ServerRoom>(token);
  } catch (error) {
    console.error(error);
    sessionStorage.removeItem(SEAT_KEY);
    return null;
  }
}

/** Deixa a sala reconectar sozinha enquanto o servidor guarda o lugar (5 minutos). */
export function keepSeat(room: GameRoom) {
  // O token muda a cada conexão.
  const save = () => sessionStorage.setItem(SEAT_KEY, room.reconnectionToken);
  save();
  room.onReconnect(save);
  const awake = setInterval(() => room.ping(() => {}), KEEP_AWAKE_MS);
  room.onLeave(() => {
    clearInterval(awake);
    sessionStorage.removeItem(SEAT_KEY);
  });
  Object.assign(room.reconnection, { minUptime: 0, maxDelay: 3000, maxRetries: 100, maxEnqueuedMessages: 0 });
}

export type GameRoom = Awaited<ReturnType<typeof createRoom>>;

/** O estado da sala como objeto comum, do jeito que `useRoomState` entrega. */
export interface RoomState {
  players: Record<string, { nickname: string; isBot: boolean; connected: boolean; wins: number; cardCount: number; hand?: number[]; drawnCardId?: number }>;
  hostId: string;
  rules: object;
  phase: "lobby" | "playing" | "finished";
  turnId: string;
  secondsLeft: number;
  direction: number;
  topCardId: number;
  color: string;
  pendingDraw: number;
  drawPileCount: number;
  targetId: string;
  duelCardId: number;
  duelTargetCardId: number;
  duelLoserId: string;
  fog: boolean;
  unannouncedId: string;
  winnerId: string;
}
