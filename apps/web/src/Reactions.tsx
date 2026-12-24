import { REACTIONS, type Reaction } from "@card-fury/rules";
import { useEffect, useState } from "react";
import type { GameRoom } from "./connection.ts";
import { playSound, reactionSound } from "./sound.ts";

export type ReactionsById = Record<string, { emoji: string; key: number }>;

const VISIBLE_MS = 2500;

/** Última reação de cada pessoa, enquanto está na tela. */
export function useReactions(room: GameRoom): ReactionsById {
  const [reactions, setReactions] = useState<ReactionsById>({});
  useEffect(() => {
    let key = 0;
    return room.onMessage("reaction", ({ playerId, emoji }: { playerId: string; emoji: Reaction }) => {
      const mine = ++key;
      playSound(reactionSound);
      setReactions((all) => ({ ...all, [playerId]: { emoji, key: mine } }));
      setTimeout(() => {
        setReactions((all) => {
          if (all[playerId]?.key !== mine) return all;
          const { [playerId]: _gone, ...rest } = all;
          return rest;
        });
      }, VISIBLE_MS);
    });
  }, [room]);
  return reactions;
}

export function ReactionBubble({ reaction }: { reaction?: ReactionsById[string] }) {
  if (!reaction) return null;
  return (
    <span key={reaction.key} className="reaction">
      {reaction.emoji}
    </span>
  );
}

const NAMES: Record<Reaction, string> = {
  "😂": "Rir",
  "😱": "Susto",
  "😡": "Raiva",
  "🔥": "Fogo",
  "👏": "Aplauso",
  "🥶": "Gelei",
};

export function ReactionPicker({ onReact }: { onReact: (emoji: Reaction) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="reactions">
      {open && (
        <div className="reaction-options" role="group" aria-label="Escolha uma reação">
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              aria-label={NAMES[emoji]}
              onClick={() => {
                onReact(emoji);
                setOpen(false);
              }}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Fechar" : "Reagir"}
      </button>
    </div>
  );
}
