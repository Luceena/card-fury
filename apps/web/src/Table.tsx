import { canPlay, cardById, COLORS, type Card, type Color, type RoomRules } from "@card-fury/rules";
import { useEffect, useRef, useState } from "react";
import { CardBack, CardFace, ColorShape } from "./CardFace.tsx";
import type { GameRoom, RoomState } from "./connection.ts";
import { cardName, COLOR_NAMES } from "./labels.ts";
import { ReactionBubble, ReactionPicker, useReactions, type ReactionsById } from "./Reactions.tsx";
import { setMuted, useMuted } from "./sound.ts";
import { useRequest } from "./useRequest.ts";

const KIND_ORDER = ["number", "skip", "reverse", "draw2", "wild", "wild4"];
const colorOrder = (card: Card) => ("color" in card ? COLORS.indexOf(card.color) : COLORS.length);

function sortHand(ids: readonly number[]): Card[] {
  return ids
    .map((id) => cardById(id)!)
    .sort((a, b) => colorOrder(a) - colorOrder(b) || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.id - b.id);
}

export function Table({ room, state }: { room: GameRoom; state: RoomState }) {
  const { attempt, refusal, refuse } = useRequest();
  const reactions = useReactions(room);
  const [choosing, setChoosing] = useState<Card | null>(null);

  const me = state.players[room.sessionId]!;
  const top = cardById(state.topCardId)!;
  const color = state.color as Color;
  const myTurn = state.turnId === room.sessionId;
  const drawnId = me.drawnCardId ?? -1;
  const table = { top, color, pendingDraw: state.pendingDraw };
  const hand = sortHand(me.hand ?? []);
  const isPlayable = (card: Card) => myTurn && canPlay(card, table) && (drawnId < 0 || card.id === drawnId);

  // A escolha de cor perde o sentido se a vez passar enquanto ela está aberta.
  const chosenIsPlayable = choosing !== null && isPlayable(choosing);

  function tapCard(card: Card) {
    if (!myTurn) return refuse("Espere a sua vez.");
    if (isPlayable(card) && !("color" in card)) return setChoosing(card);
    void attempt(room.request("play", { cardId: card.id }));
  }

  function chooseColor(next: Color) {
    if (choosing) void attempt(room.request("play", { cardId: choosing.id, color: next }));
    setChoosing(null);
  }

  // Os adversários aparecem a partir de quem joga depois de mim na ordem da mesa.
  const ids = Object.keys(state.players);
  const mine = ids.indexOf(room.sessionId);
  const opponents = [...ids.slice(mine + 1), ...ids.slice(0, mine)];

  return (
    <main className="table" data-color={color}>
      <ul className="opponents" aria-label="Adversários">
        {opponents.map((id) => (
          <Opponent
            key={id}
            nickname={state.players[id]!.nickname}
            cardCount={state.players[id]!.cardCount}
            connected={state.players[id]!.connected}
            hasTurn={state.turnId === id}
            reaction={reactions[id]}
            onAccuse={
              state.unannouncedId === id ? () => attempt(room.request("accuse", { targetId: id })) : undefined
            }
          />
        ))}
      </ul>

      <section className="center" aria-label="Mesa">
        <div className="shard" />
        <button
          className="pile"
          disabled={!myTurn || drawnId >= 0}
          onClick={() => attempt(room.request("draw"))}
          aria-label={state.pendingDraw > 0 ? `Comprar ${state.pendingDraw} cartas` : "Comprar carta"}
        >
          <CardBack />
          <span>{state.pendingDraw > 0 ? `Comprar ${state.pendingDraw}` : "Comprar"}</span>
        </button>
        <div className="discard">
          <div key={top.id} className={top.kind === "number" ? "landing" : "landing impact"} role="img" aria-label={`Na mesa: ${cardName(top)}`}>
            <CardFace card={top} />
          </div>
          <span className="active-color">
            <ColorShape color={color} />
            {COLOR_NAMES[color]}
          </span>
        </div>
        <LeaveButton onLeave={() => room.leave()} />
        <SoundButton />
        <ReactionPicker onReact={(emoji) => attempt(room.request("react", { emoji }))} />
        <Direction clockwise={state.direction === 1} />
      </section>

      <section className="mine" aria-label="Sua mão">
        <ReactionBubble reaction={reactions[room.sessionId]} />
        <p className="status" role="status" data-mine={myTurn}>
          {statusText()}
        </p>
        <TurnClock seconds={state.secondsLeft} limit={(state.rules as RoomRules).turnSeconds || 60} />
        <p className="refusal" role="alert">
          {refusal}
        </p>
        <div className="actions">
          {drawnId >= 0 && (
            <button onClick={() => attempt(room.request("pass"))}>Ficar com a carta</button>
          )}
          {state.unannouncedId === room.sessionId && (
            <button className="primary" onClick={() => attempt(room.request("announceLastCard"))}>
              Última carta!
            </button>
          )}
        </div>
        <ul className="hand">
          {hand.map((card) => (
            <li key={card.id}>
              <button
                className="card"
                data-playable={isPlayable(card)}
                aria-label={cardName(card)}
                aria-disabled={!isPlayable(card)}
                onClick={() => tapCard(card)}
              >
                <CardFace card={card} />
              </button>
            </li>
          ))}
        </ul>
      </section>

      {chosenIsPlayable && <ColorPicker onChoose={chooseColor} onCancel={() => setChoosing(null)} />}
    </main>
  );

  function statusText() {
    if (!myTurn) return `Vez de ${state.players[state.turnId]?.nickname ?? "outro jogador"}`;
    if (state.pendingDraw > 0) return `Sua vez: responda ou compre ${state.pendingDraw}`;
    if (drawnId >= 0) return "Sua vez: jogue a carta comprada ou fique com ela";
    return hand.some(isPlayable) ? "Sua vez" : "Sua vez: compre uma carta";
  }
}

/** Pede um segundo toque, porque sair no meio da partida não tem volta. */
function LeaveButton({ onLeave }: { onLeave: () => void }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), 4000);
    return () => clearTimeout(timer);
  }, [asking]);
  return (
    <button className="leave" onClick={() => (asking ? onLeave() : setAsking(true))}>
      {asking ? "Sair mesmo?" : "Sair"}
    </button>
  );
}

function SoundButton() {
  const muted = useMuted();
  return (
    <button className="sound" aria-pressed={!muted} onClick={() => setMuted(!muted)}>
      {muted ? "Sem som" : "Com som"}
    </button>
  );
}

function TurnClock({ seconds, limit }: { seconds: number; limit: number }) {
  if (seconds === 0) return null;
  return (
    <div className="clock" data-urgent={seconds <= 5} role="timer" aria-label={`${seconds} segundos restantes`}>
      <span className="clock-bar">
        <span style={{ scale: `${seconds / limit} 1` }} />
      </span>
      <strong>{seconds}</strong>
    </div>
  );
}

function Opponent(props: { nickname: string; cardCount: number; connected: boolean; hasTurn: boolean; reaction?: ReactionsById[string]; onAccuse?: () => void }) {
  const { nickname, cardCount, connected, hasTurn, reaction, onAccuse } = props;
  const gained = useGain(cardCount);
  return (
    <li className="opponent" aria-current={hasTurn || undefined}>
      <ReactionBubble reaction={reaction} />
      <span className="name">{nickname}</span>
      <span className="count">
        <strong>{cardCount}</strong> {cardCount === 1 ? "carta" : "cartas"}
        {!connected && <em>sem conexão</em>}
        {gained && (
          <span key={gained.key} className="gain" aria-hidden="true">
            +{gained.amount}
          </span>
        )}
      </span>
      {onAccuse && (
        <button className="primary" onClick={onAccuse}>
          Não avisou!
        </button>
      )}
    </li>
  );
}

/** Quantas cartas a pessoa acabou de receber, para mostrar o efeito de um +2 ou +4. */
function useGain(count: number) {
  const previous = useRef(count);
  const [gain, setGain] = useState<{ key: number; amount: number } | null>(null);
  useEffect(() => {
    const amount = count - previous.current;
    previous.current = count;
    if (amount > 0) setGain((last) => ({ key: (last?.key ?? 0) + 1, amount }));
  }, [count]);
  return gain;
}

function Direction({ clockwise }: { clockwise: boolean }) {
  return (
    <svg className="direction" viewBox="0 0 60 20" data-reversed={!clockwise} role="img" aria-label={clockwise ? "Sentido normal" : "Sentido invertido"}>
      <path d="M0 0h12l10 10-10 10H0l10-10ZM19 0h12l10 10-10 10H19l10-10ZM38 0h12l10 10-10 10H38l10-10Z" fill="currentColor" />
    </svg>
  );
}

function ColorPicker({ onChoose, onCancel }: { onChoose: (color: Color) => void; onCancel: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} className="picker" onClose={onCancel} aria-labelledby="picker-title">
      <h2 id="picker-title">Escolha a cor</h2>
      <div className="picker-colors">
        {COLORS.map((color) => (
          <button key={color} data-color={color} onClick={() => onChoose(color)}>
            <ColorShape color={color} size={32} />
            {COLOR_NAMES[color]}
          </button>
        ))}
      </div>
      <button className="quiet" onClick={onCancel}>
        Jogar outra carta
      </button>
    </dialog>
  );
}
