import { applyAction, CLASSIC_RULES, createGame, type Card, type Game } from "@card-fury/rules";
import { Decoder, Encoder, StateView } from "@colyseus/schema";
import { expect, test } from "vitest";
import { GameState, Player } from "../src/rooms/GameState.ts";
import { syncGame } from "../src/rooms/syncGame.ts";

/** Muda a mão de `a` várias vezes entre dois envios e confere o que chega à tela. */
test("a mão chega certa mesmo com várias mudanças em um só envio", () => {
  const state = new GameState();
  const player = new Player();
  state.players.set("a", player);
  const encoder = new Encoder(state);
  const view = new StateView();
  view.add(player);
  const received = new GameState();
  const decoder = new Decoder(received);

  const first = { offset: 0 };
  encoder.encodeAll(first);
  decoder.decode(encoder.encodeAllView(view, first.offset, { offset: first.offset }));
  encoder.discardChanges();

  const random = Math.random;
  let game: Game = createGame(["a", "b"], CLASSIC_RULES, random);
  for (let sent = 0; sent < 3000; sent++) {
    for (let change = 0; change < 1 + random() * 5; change++) {
      const [a, b] = game.players as [{ id: string; hand: Card[] }, { id: string; hand: Card[] }];
      if (a.hand.length > 1 && random() < 0.55) {
        const [card] = a.hand.splice(Math.floor(random() * a.hand.length), 1);
        game.drawPile.splice(Math.floor(random() * game.drawPile.length), 0, card!);
      } else {
        const result = applyAction({ ...game, turn: 0, drawnCardId: null }, { type: "timeout" }, random);
        if (!result.ok) throw new Error(result.reason);
        game = result.game;
      }
      expect(b.hand).toHaveLength(7);
      syncGame(game, state);
    }
    const it = { offset: 0 };
    encoder.encode(it);
    decoder.decode(encoder.encodeView(view, it.offset, { offset: it.offset }));
    encoder.discardChanges();
    expect([...received.players.get("a")!.hand]).toEqual([...player.hand]);
  }
});
