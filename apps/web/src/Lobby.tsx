import { MAX_PLAYERS, MIN_PLAYERS, type RoomRules } from "@card-fury/rules";
import { useState } from "react";
import type { GameRoom, RoomState } from "./connection.ts";
import { winsText } from "./labels.ts";
import { SpecialsMenu } from "./Specials.tsx";
import { RulesEditor, RulesSummary } from "./Rules.tsx";
import { useRequest } from "./useRequest.ts";

export function Lobby({ room, state }: { room: GameRoom; state: RoomState }) {
  const { attempt, refusal } = useRequest();
  const players = Object.entries(state.players);
  const isHost = state.hostId === room.sessionId;
  const hostName = state.players[state.hostId]?.nickname;
  const rules = state.rules as RoomRules;
  const missing = MIN_PLAYERS - players.length;

  return (
    <main className="lobby">
      <Invite code={room.roomId} />
      <section>
        <h2>
          Jogadores ({players.length} de {MAX_PLAYERS})
        </h2>
        <ul className="player-list">
          {players.map(([id, player]) => (
            <li key={id}>
              {player.nickname}
              {id === room.sessionId && " (você)"}
              {!player.connected ? <small>sem conexão</small> : id === state.hostId && <small>controla a sala</small>}
              {player.wins > 0 && <small>{winsText(player.wins)}</small>}
              {isHost && player.isBot && (
                <button
                  className="quiet"
                  aria-label={`Remover ${player.nickname}`}
                  onClick={() => attempt(room.request("removeBot", { botId: id }))}
                >
                  Remover
                </button>
              )}
            </li>
          ))}
        </ul>
        {isHost && players.length < MAX_PLAYERS && (
          <button className="add-bot" onClick={() => attempt(room.request("addBot"))}>
            Adicionar bot
          </button>
        )}
      </section>
      <section>
        <h2>Regras desta sala</h2>
        {isHost ? (
          <RulesEditor rules={rules} onChange={(changes) => attempt(room.request("setRules", changes))} />
        ) : (
          <RulesSummary rules={rules} />
        )}
      </section>
      <section>
        <h2>Cartas exclusivas</h2>
        <SpecialsMenu
          rules={rules}
          onChange={isHost ? (changes) => attempt(room.request("setRules", changes)) : undefined}
        />
      </section>
      <footer className="bar">
        {refusal && <p role="alert">{refusal}</p>}
        {isHost ? (
          <button className="primary" disabled={missing > 0} onClick={() => attempt(room.request("start"))}>
            {missing > 0 ? "Esperando mais um jogador" : "Começar partida"}
          </button>
        ) : (
          <p>Esperando {hostName} começar a partida.</p>
        )}
        <button className="quiet" onClick={() => room.leave()}>
          Sair da sala
        </button>
      </footer>
    </main>
  );
}

function Invite({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const link = location.href;

  async function share() {
    // Compartilhar e copiar só existem em HTTPS ou localhost; o link fica visível de qualquer forma.
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) return await navigator.share({ url: link });
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="invite">
      <h1>
        Sala <span data-testid="code">{code}</span>
      </h1>
      <p>{link}</p>
      <button onClick={share}>{copied ? "Link copiado" : "Convidar com o link"}</button>
    </section>
  );
}
