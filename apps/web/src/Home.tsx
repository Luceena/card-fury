import { useState, type FormEvent } from "react";
import { cardById } from "@card-fury/rules";
import { CardFace } from "./CardFace.tsx";
import { createRoom, joinRoom, type GameRoom } from "./connection.ts";

const codeFromUrl = () => location.pathname.match(/^\/sala\/([A-Za-z]+)$/)?.[1]?.toUpperCase() ?? "";

/** Cartas da abertura: 9 vermelho, inverter amarelo, +4, pular verde e 7 azul. */
const FAN = [9, 36, 101, 60, 82];

export function Home({ notice, onEnter }: { notice: string; onEnter: (room: GameRoom) => void }) {
  const [nickname, setNickname] = useState("");
  const [code, setCode] = useState(codeFromUrl);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      onEnter(await (code ? joinRoom(code, nickname) : createRoom(nickname)));
    } catch (cause) {
      console.error(cause);
      setError(
        code
          ? "Não foi possível entrar. Confira o código: a sala pode estar cheia ou encerrada."
          : "Não foi possível criar a sala. Tente de novo.",
      );
      setBusy(false);
    }
  }

  return (
    <main className="home">
      <div className="fan" aria-hidden="true">
        {FAN.map((id) => (
          <CardFace key={id} card={cardById(id)!} />
        ))}
      </div>
      <h1>Card_fury</h1>
      <form onSubmit={submit}>
        {notice && <p role="status">{notice}</p>}
        <label>
          Seu apelido
          <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={20} autoComplete="nickname" required />
        </label>
        <label>
          Código da sala
          <input
            className="code"
            value={code}
            onChange={(e) => setCode(e.target.value.trim().toUpperCase())}
            maxLength={6}
            autoComplete="off"
            aria-describedby="code-help"
          />
          <small id="code-help">Deixe vazio para criar uma sala nova.</small>
        </label>
        <button className="primary" disabled={busy || !nickname.trim()}>
          {code ? "Entrar na sala" : "Criar sala"}
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
    </main>
  );
}
