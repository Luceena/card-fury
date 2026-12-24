import { cardById, DUEL_PENALTY, type Color } from "@card-fury/rules";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { RoomState } from "./connection.ts";
import { CardFace } from "./CardFace.tsx";
import { cardsText, COLOR_NAMES } from "./labels.ts";
import {
  attackSound,
  cardSound,
  caughtSound,
  drawSound,
  duelSound,
  fogSound,
  furySound,
  lastCardSound,
  loseSound,
  playSound,
  stealSound,
  swapSound,
  turnSound,
  vibrate,
  winSound,
} from "./sound.ts";
import { attackPower, tableEvents, type TableEvent } from "./tableEvents.ts";

type Attack = Extract<TableEvent, { type: "drawAttack" }> & { key: number; color: string; text: string };

/** Envolve a mesa com os sons, a vibração e o impacto das cartas de compra. */
export function Effects({ state, myId, children }: { state: RoomState; myId: string; children: ReactNode }) {
  const previous = useRef<RoomState>(undefined);
  const stage = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState("");
  const [special, setSpecial] = useState<{ kind: "fury" | "duel"; key: number; state: RoomState; before: RoomState } | null>(null);
  const attackCount = useRef(0);
  const [attack, setAttack] = useState<Attack | null>(null);

  useEffect(() => {
    const before = previous.current;
    if (before === state) return;
    previous.current = state;
    const events = tableEvents(before, state, myId);
    for (const event of events) {
      react(event);
      if (event.type === "handsSwapped") setNotice(swapText(event, state, myId));
      if (event.type === "special") {
        setNotice(specialText(event, state, myId));
        const duelled = event.kind === "duel" && state.duelCardId > 0;
        if (duelled || event.kind === "fury") {
          setSpecial({ kind: event.kind as "fury" | "duel", key: ++attackCount.current, state, before: before! });
        }
        if (event.kind === "fury") shake(stage.current!, 0.6);
        if (event.targetId === myId) vibrate(200);
      }
      if (event.type !== "drawAttack") continue;
      const text = attackText(event, state, myId);
      setAttack({ ...event, key: ++attackCount.current, color: state.color, text });
      shake(stage.current!, attackPower(event.total));
    }
    // O pedido de vez viria por cima da pancada, então a vibração dela já basta.
    const hit = events.some((event) => event.type === "drawAttack" && event.victimId === myId);
    if (hit) vibrateHit(events);
    else if (events.some((event) => event.type === "myTurn")) vibrate(80);
  }, [state, myId]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 2600);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!special) return;
    const timer = setTimeout(() => setSpecial(null), special.kind === "duel" ? 3400 : 1300);
    return () => clearTimeout(timer);
  }, [special]);

  return (
    <>
      <div ref={stage}>{children}</div>
      {attack && state.phase === "playing" && <Impact key={attack.key} attack={attack} onEnd={() => setAttack(null)} />}
      {special?.kind === "duel" && state.phase === "playing" && <Duel key={special.key} state={special.state} before={special.before} myId={myId} />}
      {special?.kind === "fury" && state.phase === "playing" && (
        <svg key={special.key} className="claws" data-color={special.state.color} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M12 -5 26 -5 20 40 6 105 1 105 10 45Z" />
          <path d="M44 -5 60 -5 54 48 38 105 31 105 43 50Z" />
          <path d="M78 -5 94 -5 88 44 70 105 63 105 77 48Z" />
        </svg>
      )}
      {notice && state.phase === "playing" && special?.kind !== "duel" && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
    </>
  );
}

function react(event: TableEvent) {
  switch (event.type) {
    case "cardPlayed":
      return playSound(cardSound);
    case "cardDrawn":
      return playSound(drawSound);
    case "handsSwapped":
      return playSound(swapSound);
    case "special":
      return playSound({ fury: furySound, steal: stealSound, duel: duelSound, fog: fogSound }[event.kind]);
    case "drawAttack":
      return playSound(attackSound(attackPower(event.total)));
    case "caught":
      return playSound(caughtSound);
    case "lastCard":
      return playSound(lastCardSound);
    case "myTurn":
      return playSound(turnSound);
    case "gameWon":
      return playSound(event.mine ? winSound : loseSound);
  }
}

function vibrateHit(events: TableEvent[]) {
  const attack = events.find((event) => event.type === "drawAttack")!;
  const power = attackPower(attack.total);
  vibrate(power > 0.5 ? [150, 60, 250 + 300 * power] : 120 + 300 * power);
}

function attackText({ victimId, total, taken }: Extract<TableEvent, { type: "drawAttack" }>, state: RoomState, myId: string) {
  const mine = victimId === myId;
  const name = state.players[victimId]?.nickname ?? "";
  if (taken) return mine ? `Você comprou ${total}` : `${name} comprou ${total}`;
  return mine ? "Responda ou compre" : `${name} responde ou compra`;
}

function swapText({ playerId, withId }: Extract<TableEvent, { type: "handsSwapped" }>, state: RoomState, myId: string) {
  if (!withId) return "As mãos rodaram";
  const name = (id: string) => state.players[id]?.nickname ?? "";
  if (playerId === myId) return `Você trocou de mão com ${name(withId)}`;
  return `${name(playerId)} trocou de mão com ${withId === myId ? "você" : name(withId)}`;
}

function specialText({ kind, playerId, targetId }: Extract<TableEvent, { type: "special" }>, state: RoomState, myId: string) {
  const mine = playerId === myId;
  const who = mine ? "Você" : (state.players[playerId]?.nickname ?? "");
  const target = state.players[targetId]?.nickname ?? "";
  switch (kind) {
    case "fury":
      return `${who} descartou tudo que tinha em ${COLOR_NAMES[state.color as Color]}`;
    case "steal":
      return targetId === myId ? `${who} roubou uma carta sua` : `${who} roubou uma carta de ${target}`;
    case "duel":
      return `${who} duelou com ${targetId === myId ? "você" : target}`;
    case "fog":
      return "Neblina: ninguém vê o tamanho das mãos";
  }
}

/** As duas cartas reveladas, lado a lado, e o resultado. */
function Duel({ state, before, myId }: { state: RoomState; before: RoomState; myId: string }) {
  const sides = [
    { id: before.turnId, card: cardById(state.duelCardId)! },
    { id: state.targetId, card: cardById(state.duelTargetCardId)! },
  ];
  const nameOf = (id: string) => (id === myId ? "Você" : (state.players[id]?.nickname ?? ""));
  return (
    <div className="duel" role="status">
      {sides.map(({ id, card }) => (
        <figure key={id} data-lost={state.duelLoserId === id}>
          <figcaption>{nameOf(id)}</figcaption>
          <CardFace card={card} />
        </figure>
      ))}
      <p>{state.duelLoserId ? `${nameOf(state.duelLoserId)} compra ${cardsText(DUEL_PENALTY)}` : "Empate: ninguém compra"}</p>
    </div>
  );
}

const prefersStillness = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function shake(element: HTMLElement, power: number) {
  if (prefersStillness()) return;
  const steps = 6 + Math.round(12 * power);
  const reach = 4 + 22 * power;
  const keyframes = Array.from({ length: steps + 1 }, (_, i) => {
    const left = 1 - i / steps;
    const side = i % 2 ? -1 : 1;
    return { transform: `translate(${side * reach * left}px, ${-side * reach * left * 0.6}px) rotate(${side * power * left * 1.5}deg)` };
  });
  element.animate([{ transform: "none" }, ...keyframes], { duration: 260 + 750 * power, delay: 90 });
}

/** "+N" batendo na mesa. Tamanho, estilhaços e duração crescem com a força. */
function Impact({ attack: { total, color, text }, onEnd }: { attack: Attack; onEnd: () => void }) {
  const power = attackPower(total);
  const duration = 1000 + 1100 * power;
  useEffect(() => {
    const timer = setTimeout(onEnd, duration);
    return () => clearTimeout(timer);
    // `onEnd` muda a cada desenho, e o tempo não pode recomeçar.
  }, [duration]);

  const [shards] = useState(() => makeShards(8 + Math.round(34 * power)));
  return (
    <div
      className="attack"
      data-color={color}
      data-heavy={power > 0.3}
      data-brutal={power > 0.5}
      style={{ "--power": power, "--duration": `${duration}ms` } as CSSProperties}
      aria-hidden="true"
    >
      <div className="attack-wash" />
      <div className="attack-burst" />
      {shards.map((style, i) => (
        <i key={i} style={style} />
      ))}
      <strong>+{total}</strong>
      <span>{text}</span>
    </div>
  );
}

function makeShards(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const angle = ((i + Math.random() * 0.8) / count) * 360;
    return {
      "--angle": `${angle}deg`,
      "--reach": 0.55 + Math.random() * 0.45,
      "--spin": `${Math.random() * 540 - 270}deg`,
      "--size": 0.5 + Math.random(),
    } as CSSProperties;
  });
}
