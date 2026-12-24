import { MIN_PLAYERS } from "@card-fury/rules";
import type { GameRoom, RoomState } from "./connection.ts";
import { winsText } from "./labels.ts";
import { useRequest } from "./useRequest.ts";

export function Result({ room, state, onChangeRules }: { room: GameRoom; state: RoomState; onChangeRules: () => void }) {
  const { attempt, refusal } = useRequest();
  const isHost = state.hostId === room.sessionId;
  const won = state.winnerId === room.sessionId;
  const winner = state.players[state.winnerId]?.nickname;
  const alone = Object.keys(state.players).length < MIN_PLAYERS;
  const ranking = Object.entries(state.players).sort(([, a], [, b]) => a.cardCount - b.cardCount);
  const scores = Object.entries(state.players).sort(([, a], [, b]) => b.wins - a.wins);

  return (
    <main className="result">
      <h1>{won ? "Você venceu!" : winner ? `${winner} venceu` : "A partida terminou"}</h1>
      <ul className="player-list">
        {ranking.map(([id, player]) => (
          <li key={id}>
            {player.nickname}
            {id === room.sessionId && " (você)"}
            <small>
              {id === state.winnerId
                ? "venceu"
                : `ficou com ${player.cardCount} ${player.cardCount === 1 ? "carta" : "cartas"}`}
            </small>
          </li>
        ))}
      </ul>
      <section className="scoreboard">
        <h2>Placar da noite</h2>
        <ol className="player-list">
          {scores.map(([id, player]) => (
            <li key={id}>
              {player.nickname}
              <strong>{winsText(player.wins)}</strong>
            </li>
          ))}
        </ol>
      </section>
      <footer className="bar">
        {refusal && <p role="alert">{refusal}</p>}
        {isHost ? (
          <button className="primary" disabled={alone} onClick={() => attempt(room.request("start"))}>
            {alone ? "Esperando mais um jogador" : "Jogar de novo"}
          </button>
        ) : (
          <p>Esperando {state.players[state.hostId]?.nickname} começar outra partida.</p>
        )}
        <button className="quiet" onClick={onChangeRules}>
          {isHost ? "Mudar as regras ou convidar" : "Ver a sala"}
        </button>
        <button className="quiet" onClick={() => room.leave()}>
          Sair da sala
        </button>
      </footer>
    </main>
  );
}
