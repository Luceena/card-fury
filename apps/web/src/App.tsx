import { CloseCode } from "@colyseus/sdk";
import { useState } from "react";
import type { GameRoom } from "./connection.ts";
import { Home } from "./Home.tsx";
import { Lobby } from "./Lobby.tsx";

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

  return (
    <main>
      <h1>Card_fury</h1>
      {room ? <Lobby room={room} /> : <Home notice={notice} onEnter={enter} />}
    </main>
  );
}
