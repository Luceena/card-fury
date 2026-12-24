import { cardById, type RoomRules } from "@card-fury/rules";
import type { RoomState } from "./connection.ts";

/** O que acabou de acontecer na mesa e merece som ou efeito. */
export type TableEvent =
  | { type: "cardPlayed" }
  | { type: "cardDrawn" }
  /** Um 7 trocou duas mãos, ou um 0 fez todas rodarem (`withId` vazio). */
  | { type: "handsSwapped"; playerId: string; withId: string }
  /** Compra de cartas de + : `taken` diz se alguém já comprou ou se ainda pode responder. */
  | { type: "drawAttack"; total: number; victimId: string; taken: boolean }
  /** Alguém esqueceu de avisar a última carta e foi acusado. */
  | { type: "caught" }
  | { type: "lastCard" }
  | { type: "myTurn" }
  | { type: "gameWon"; mine: boolean };

/** Descobre os acontecimentos comparando o estado anterior com o novo. */
export function tableEvents(before: RoomState | undefined, now: RoomState, myId: string): TableEvent[] {
  const wasPlaying = before?.phase === "playing";
  if (now.phase === "finished" && wasPlaying) return [{ type: "gameWon", mine: now.winnerId === myId }];
  if (now.phase !== "playing") return [];

  const events: TableEvent[] = [];
  if (wasPlaying) {
    const gained = (id: string) => (now.players[id]?.cardCount ?? 0) - (before.players[id]?.cardCount ?? 0);
    const buyer = Object.keys(now.players).find((id) => gained(id) > 0);
    const played = now.topCardId !== before.topCardId;
    const kind = cardById(now.topCardId)?.kind;

    if (played && (kind === "draw2" || kind === "wild4")) {
      const victimId = now.pendingDraw > 0 ? now.turnId : buyer;
      const total = now.pendingDraw || (kind === "draw2" ? 2 : 4);
      if (victimId) events.push({ type: "drawAttack", total, victimId, taken: now.pendingDraw === 0 });
    } else if (played && movedHands(now)) {
      events.push({ type: "handsSwapped", playerId: before.turnId, withId: now.swappedWithId });
    } else if (played) {
      events.push({ type: "cardPlayed" });
    } else if (before.pendingDraw > 0 && now.pendingDraw === 0 && buyer) {
      events.push({ type: "drawAttack", total: before.pendingDraw, victimId: buyer, taken: true });
    } else if (buyer) {
      events.push({ type: buyer === before.unannouncedId ? "caught" : "cardDrawn" });
    }
    if (now.unannouncedId && now.unannouncedId !== before.unannouncedId) events.push({ type: "lastCard" });
  }
  if (now.turnId === myId && !(wasPlaying && before.turnId === myId)) events.push({ type: "myTurn" });
  return events;
}

/** Diz se a carta da mesa acabou de mudar as mãos de dono. */
export function movedHands({ rules, topCardId, swappedWithId }: RoomState) {
  const top = cardById(topCardId);
  return (rules as RoomRules).swapHands && top?.kind === "number" && (top.value === 0 || swappedWithId !== "");
}

/** Força do efeito, de 0 (+2) a 1 (+12 ou mais). Cresce depressa no começo: um +4 já é bem maior que um +2. */
export const attackPower = (total: number) => Math.min(1, Math.max(0, (total - 2) / 10)) ** 0.6;
