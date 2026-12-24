import type server from "@card-fury/server/app";
import type { GameRoom as ServerRoom } from "@card-fury/server/room";
import { Client } from "@colyseus/sdk";

// Em desenvolvimento o servidor roda em outra porta. Em produção, tudo sai do mesmo endereço.
const endpoint = import.meta.env.DEV ? `http://${location.hostname}:2567` : location.origin;

const client = new Client<typeof server>(endpoint);

export const createRoom = (nickname: string) => client.create("game", { nickname });
export const joinRoom = (code: string, nickname: string) =>
  client.joinById<ServerRoom>(code, { nickname });

export type GameRoom = Awaited<ReturnType<typeof createRoom>>;
