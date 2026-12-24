import { useState, type FormEvent } from "react";
import { createRoom, joinRoom, type GameRoom } from "./connection.ts";

const codeFromUrl = () => location.pathname.match(/^\/sala\/([A-Za-z]+)$/)?.[1]?.toUpperCase() ?? "";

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
    <form onSubmit={submit}>
      {notice && <p role="status">{notice}</p>}
      <label>
        Seu apelido
        <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={20} required />
      </label>
      <label>
        Código da sala
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.trim().toUpperCase())}
          placeholder="Vazio para criar uma nova"
          maxLength={6}
        />
      </label>
      <button disabled={busy || !nickname.trim()}>{code ? "Entrar na sala" : "Criar sala"}</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
