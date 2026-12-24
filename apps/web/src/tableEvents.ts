import { cardById, isSpecial, type RoomRules, type SpecialKind } from "@card-fury/rules";
import type { RoomState } from "./connection.ts";

/** O que acabou de acontecer na mesa e merece som ou efeito. */
export type TableEvent =
  | { type: "cardPlayed" }
  | { type: "cardDrawn" }
  /** Um 7 trocou duas mãos, ou um 0 fez todas rodarem (`withId` vazio). */
  | { type: "handsSwapped"; playerId: string; withId: string }
  /** Compra de cartas de + : `taken` diz se alguém já comprou ou se ainda pode responder. */
  | { type: "drawAttack"; total: number; victimId: string; taken: boolean }
  /** Uma carta exclusiva fez efeito. O Espelho que devolve uma compra vira `drawAttack`. */
  | { type: "special"; kind: Exclude<SpecialKind, "mirror">; playerId: string; targetId: string }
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
    const played = now.topCardId !== before.topCardId;
    const card = cardById(now.topCardId)!;
    const { kind } = card;
    const bought = now.drawPileCount !== before.drawPileCount;

    if (played && now.pendingDraw > 0) {
      events.push({ type: "drawAttack", total: now.pendingDraw, victimId: now.turnId, taken: false });
    } else if (played && (kind === "draw2" || kind === "wild4")) {
      const total = kind === "draw2" ? 2 : 4;
      events.push({ type: "drawAttack", total, victimId: playerAfter(before.turnId, now), taken: true });
    } else if (played && isSpecial(card) && kind !== "mirror") {
      const { targetId } = now;
      events.push({ type: "special", kind: kind as Exclude<SpecialKind, "mirror">, playerId: before.turnId, targetId });
    } else if (played && movedHands(now)) {
      events.push({ type: "handsSwapped", playerId: before.turnId, withId: now.targetId });
    } else if (played) {
      events.push({ type: "cardPlayed" });
    } else if (before.pendingDraw > 0 && now.pendingDraw === 0 && now.players[before.turnId]) {
      events.push({ type: "drawAttack", total: before.pendingDraw, victimId: before.turnId, taken: true });
    } else if (bought) {
      const accused = before.unannouncedId;
      const gained = accused && now.players[accused] && now.players[accused].cardCount > before.players[accused]!.cardCount;
      events.push({ type: gained ? "caught" : "cardDrawn" });
    }
    if (now.unannouncedId && now.unannouncedId !== before.unannouncedId) events.push({ type: "lastCard" });
  }
  if (now.turnId === myId && !(wasPlaying && before.turnId === myId)) events.push({ type: "myTurn" });
  return events;
}

function playerAfter(id: string, { players, direction }: RoomState) {
  const ids = Object.keys(players);
  return ids.at((ids.indexOf(id) + direction) % ids.length)!;
}

/** Diz se a carta da mesa acabou de mudar as mãos de dono. */
export function movedHands({ rules, topCardId, targetId }: RoomState) {
  const top = cardById(topCardId);
  return (rules as RoomRules).swapHands && top?.kind === "number" && (top.value === 0 || targetId !== "");
}

/** Força do efeito, de 0 (+2) a 1 (+12 ou mais). Cresce depressa no começo: um +4 já é bem maior que um +2. */
export const attackPower = (total: number) => Math.min(1, Math.max(0, (total - 2) / 10)) ** 0.6;
