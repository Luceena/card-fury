import { createDeck, SPECIAL_KINDS, specialsOf, type RoomRules, type SpecialKind } from "@card-fury/rules";
import { useEffect, useRef, useState } from "react";
import { CardFace } from "./CardFace.tsx";
import { SPECIAL_TEXTS, specialName } from "./labels.ts";

/** Uma carta de cada tipo, para ilustrar o menu com cores variadas. */
const SAMPLES = Object.fromEntries(
  SPECIAL_KINDS.map((kind, i) => [kind, createDeck([kind]).slice(-4)[i % 4]!]),
) as Record<SpecialKind, ReturnType<typeof createDeck>[number]>;

/** Explica as cartas exclusivas e, com `onChange`, deixa ligar cada uma. */
export function SpecialsMenu({ rules, onChange }: { rules: RoomRules; onChange?: (changes: Partial<RoomRules>) => void }) {
  return (
    <ul className="specials">
      {SPECIAL_KINDS.map((kind) => (
        <li key={kind}>
          <label data-on={rules[kind]}>
            <CardFace card={SAMPLES[kind]} />
            <span className="special-text">
              <strong>{specialName(kind)}</strong>
              <span id={`special-${kind}`}>{SPECIAL_TEXTS[kind]}</span>
            </span>
            {onChange ? (
              <input
                type="checkbox"
                role="switch"
                aria-label={specialName(kind)}
                aria-describedby={`special-${kind}`}
                checked={rules[kind]}
                onChange={(event) => onChange({ [kind]: event.target.checked })}
              />
            ) : (
              <small>{rules[kind] ? "No jogo" : "Fora"}</small>
            )}
          </label>
        </li>
      ))}
    </ul>
  );
}

/** Consulta, durante a partida, do que fazem as cartas exclusivas desta sala. */
export function SpecialsHelp({ rules }: { rules: RoomRules }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  const kinds = specialsOf(rules);
  if (kinds.length === 0) return null;
  return (
    <>
      <button className="help" onClick={() => setOpen(true)}>
        Cartas
      </button>
      {open && (
        <dialog ref={dialog} className="picker" onClose={() => setOpen(false)} aria-labelledby="help-title">
          <h2 id="help-title">Cartas exclusivas</h2>
          <ul className="specials">
            {kinds.map((kind) => (
              <li key={kind}>
                <CardFace card={SAMPLES[kind]} />
                <span className="special-text">
                  <strong>{specialName(kind)}</strong>
                  <span>{SPECIAL_TEXTS[kind]}</span>
                </span>
              </li>
            ))}
          </ul>
          <button onClick={() => dialog.current?.close()}>Voltar ao jogo</button>
        </dialog>
      )}
    </>
  );
}
