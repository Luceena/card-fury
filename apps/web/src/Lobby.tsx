import { MAX_PLAYERS } from "@card-fury/rules";
import { useRoomState } from "@colyseus/react";
import { useState } from "react";
import type { GameRoom } from "./connection.ts";

export function Lobby({ room }: { room: GameRoom }) {
  const state = useRoomState(room);
  const [copied, setCopied] = useState(false);
  const players = Object.entries(state?.players ?? {});

  async function copyLink() {
    // A área de transferência só existe em HTTPS ou localhost.
    await navigator.clipboard?.writeText(location.href);
    setCopied(Boolean(navigator.clipboard));
  }

  return (
    <section>
      <p>
        Código da sala: <strong data-testid="code">{room.roomId}</strong>
      </p>
      <p>Convide pelo link: {location.href}</p>
      <button onClick={copyLink}>{copied ? "Link copiado" : "Copiar link"}</button>
      <h2>
        Jogadores ({players.length} de {MAX_PLAYERS})
      </h2>
      <ul>
        {players.map(([id, player]) => (
          <li key={id}>
            {player.nickname}
            {id === room.sessionId && " (você)"}
            {id === state?.hostId && " · controla a sala"}
          </li>
        ))}
      </ul>
      <button onClick={() => room.leave()}>Sair</button>
    </section>
  );
}
