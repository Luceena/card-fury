import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { RoomState } from "./connection.ts";
import {
  attackSound,
  cardSound,
  caughtSound,
  drawSound,
  lastCardSound,
  loseSound,
  playSound,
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
  const [swap, setSwap] = useState("");
  const attackCount = useRef(0);
  const [attack, setAttack] = useState<Attack | null>(null);

  useEffect(() => {
    const before = previous.current;
    if (before === state) return;
    previous.current = state;
    const events = tableEvents(before, state, myId);
    for (const event of events) {
      react(event);
      if (event.type === "handsSwapped") setSwap(swapText(event, state, myId));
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
    if (!swap) return;
    const timer = setTimeout(() => setSwap(""), 2200);
    return () => clearTimeout(timer);
  }, [swap]);

  return (
    <>
      <div ref={stage}>{children}</div>
      {attack && state.phase === "playing" && <Impact key={attack.key} attack={attack} onEnd={() => setAttack(null)} />}
      {swap && state.phase === "playing" && (
        <p className="swap-notice" role="status">
          {swap}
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
