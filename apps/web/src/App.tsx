import { CloseCode } from "@colyseus/sdk";
import { useRoomState } from "@colyseus/react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { keepSeat, resumeRoom, type GameRoom, type RoomState } from "./connection.ts";
import { Effects } from "./Effects.tsx";
import { Home } from "./Home.tsx";
import { Lobby } from "./Lobby.tsx";
import { Result } from "./Result.tsx";
import { Table } from "./Table.tsx";

// Uma vez por carregamento da página: o token só serve para uma volta.
const resumed = resumeRoom();

function leaveNotice(code: number) {
  if (code === CloseCode.CONSENTED) return "Você saiu da sala.";
  if (code === CloseCode.SERVER_SHUTDOWN) return "O servidor reiniciou e a sala foi encerrada. Crie outra para continuar.";
  return "Não deu para reconectar. A sala foi encerrada ou o seu lugar foi liberado.";
}

export function App() {
  const [room, setRoom] = useState<GameRoom>();
  const [resuming, setResuming] = useState(true);
  const [notice, setNotice] = useState("");

  const enter = useCallback((joined: GameRoom) => {
    history.replaceState(null, "", `/sala/${joined.roomId}`);
    keepSeat(joined);
    joined.onLeave((code) => {
      // Sem a sala, o código no endereço só levaria a um erro.
      if (code !== CloseCode.CONSENTED) history.replaceState(null, "", "/");
      setRoom(undefined);
      setNotice(leaveNotice(code));
    });
    setNotice("");
    setRoom(joined);
  }, []);

  useEffect(() => {
    let ignore = false;
    void resumed.then((joined) => {
      if (ignore) return;
      if (joined) enter(joined);
      setResuming(false);
    });
    return () => {
      ignore = true;
    };
  }, [enter]);

  if (resuming) return null;
  return room ? <Room key={room.sessionId} room={room} /> : <Home notice={notice} onEnter={enter} />;
}

function Room({ room }: { room: GameRoom }) {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const dropped = () => setOffline(true);
    const back = () => setOffline(false);
    room.onDrop(dropped);
    room.onReconnect(back);
    return () => {
      room.onDrop.remove(dropped);
      room.onReconnect.remove(back);
    };
  }, [room]);

  return (
    <>
      {offline && (
        <p className="offline" role="alert">
          Sem conexão. Tentando voltar para a sala…
        </p>
      )}
      <div inert={offline}>
        <Screen room={room} />
      </div>
    </>
  );
}

function Screen({ room }: { room: GameRoom }) {
  const state = useRoomState(room) as RoomState | undefined;
  /** Partida encerrada cujo resultado a pessoa já fechou para ver a sala. */
  const [dismissed, setDismissed] = useState(false);
  if (dismissed && state?.phase === "playing") setDismissed(false);

  // O primeiro estado chega logo depois da conexão.
  if (!state?.players?.[room.sessionId]) return null;
  // Fica por fora das telas para acompanhar a passagem de uma para a outra.
  const withEffects = (screen: ReactNode) => (
    <Effects state={state} myId={room.sessionId}>
      {screen}
    </Effects>
  );
  if (state.phase === "playing" && (state.fog || state.players[room.sessionId]!.cardCount > 0)) {
    return withEffects(<Table room={room} state={state} />);
  }
  // Quem entra depois do fim não participou, então vai direto para a sala.
  const showResult = state.phase === "finished" && !dismissed;
  if (showResult) return withEffects(<Result room={room} state={state} onChangeRules={() => setDismissed(true)} />);
  return withEffects(<Lobby room={room} state={state} />);
}
