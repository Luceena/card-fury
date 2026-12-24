import { CloseCode } from "@colyseus/sdk";
import { useRoomState } from "@colyseus/react";
import { useState } from "react";
import type { GameRoom, RoomState } from "./connection.ts";
import { Home } from "./Home.tsx";
import { Lobby } from "./Lobby.tsx";
import { Result } from "./Result.tsx";
import { Table } from "./Table.tsx";

export function App() {
  const [room, setRoom] = useState<GameRoom>();
  const [notice, setNotice] = useState("");

  function enter(joined: GameRoom) {
    history.replaceState(null, "", `/sala/${joined.roomId}`);
    joined.onLeave((code) => {
      setRoom(undefined);
      setNotice(code === CloseCode.CONSENTED ? "Você saiu da sala." : "A conexão com a sala foi encerrada.");
    });
    setNotice("");
    setRoom(joined);
  }

  return room ? <Room key={room.sessionId} room={room} /> : <Home notice={notice} onEnter={enter} />;
}

function Room({ room }: { room: GameRoom }) {
  const state = useRoomState(room) as RoomState | undefined;
  /** Partida encerrada cujo resultado a pessoa já fechou para ver a sala. */
  const [dismissed, setDismissed] = useState(false);
  if (dismissed && state?.phase === "playing") setDismissed(false);

  // O primeiro estado chega logo depois da conexão.
  if (!state?.players?.[room.sessionId]) return null;
  if (state.phase === "playing" && state.players[room.sessionId]!.cardCount > 0) {
    return <Table room={room} state={state} />;
  }
  // Quem entra depois do fim não participou, então vai direto para a sala.
  const showResult = state.phase === "finished" && !dismissed;
  if (showResult) return <Result room={room} state={state} onChangeRules={() => setDismissed(true)} />;
  return <Lobby room={room} state={state} />;
}
