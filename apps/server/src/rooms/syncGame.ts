import type { Game } from "@card-fury/rules";
import type { GameState } from "./GameState.ts";

/** Copia a partida para o estado que o Colyseus envia, mudando só o que for diferente. */
export function syncGame(game: Game, state: GameState) {
  const fog = game.fogTurns > 0;
  for (const { id, hand } of game.players) {
    const player = state.players.get(id);
    if (!player) continue;
    const ids = hand.map((card) => card.id);
    for (let i = player.hand.length - 1; i >= 0; i--) {
      if (!ids.includes(player.hand[i]!)) player.hand.splice(i, 1);
    }
    for (const cardId of ids) {
      if (!player.hand.includes(cardId)) player.hand.push(cardId);
    }
    player.cardCount = fog ? 0 : ids.length;
    player.drawnCardId = game.players[game.turn]!.id === id ? (game.drawnCardId ?? -1) : -1;
  }

  state.phase = game.winnerId === null ? "playing" : "finished";
  state.turnId = game.winnerId === null ? game.players[game.turn]!.id : "";
  state.direction = game.direction;
  state.topCardId = game.discardPile.at(-1)!.id;
  state.color = game.color;
  state.pendingDraw = game.pendingDraw;
  state.drawPileCount = game.drawPile.length;
  state.targetId = game.targetId ?? "";
  state.duelCardId = game.duel?.challengerCard.id ?? -1;
  state.duelTargetCardId = game.duel?.targetCard.id ?? -1;
  state.duelLoserId = game.duel?.loserId ?? "";
  state.fog = fog;
  state.unannouncedId = game.lastCard && !game.lastCard.announced ? game.lastCard.playerId : "";
  state.winnerId = game.winnerId ?? "";
}
