import { schema, t, type SchemaType } from "@colyseus/schema";

/** Dados que todos na sala podem ver. */
export const Player = schema({
  nickname: t.string().default(""),
});
export type Player = SchemaType<typeof Player>;

export const GameState = schema({
  /** Jogadores por sessionId. */
  players: t.map(Player),
  /** sessionId de quem controla a sala. */
  hostId: t.string().default(""),
});
export type GameState = SchemaType<typeof GameState>;
