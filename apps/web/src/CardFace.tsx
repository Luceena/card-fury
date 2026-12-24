import type { Card, Color } from "@card-fury/rules";

/** Cada cor tem também uma forma, para quem não distingue as cores. */
const SHAPES: Record<Color, string> = {
  red: "M10 0 20 18H0Z",
  yellow: "M10 0 20 10 10 20 0 10Z",
  green: "M5 1h10l5 9-5 9H5L0 10Z",
  blue: "M13 0 2 11h7L7 20 18 8h-7Z",
};

export function ColorShape({ color, ...position }: { color: Color; x?: number; y?: number; size?: number }) {
  const { x = 0, y = 0, size = 20 } = position;
  return (
    <svg x={x} y={y} width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <path d={SHAPES[color]} fill="currentColor" />
    </svg>
  );
}

/** Marca do canto, a parte que continua visível com as cartas sobrepostas. */
const CORNERS: Partial<Record<Card["kind"], string>> = { draw2: "+2", wild4: "+4" };

const OUTLINE = "M12 0H100V138L88 150H0V12Z";

function Symbol({ card }: { card: Card }) {
  switch (card.kind) {
    case "number":
      return <Glyph text={String(card.value)} size={96} />;
    case "draw2":
      return <Glyph text="+2" size={72} />;
    case "wild4":
      return <Glyph text="+4" size={72} />;
    case "skip":
      return <path d="M14 46h18l22 29-22 29H14l22-29ZM44 46h18l22 29-22 29H44l22-29ZM84 46h8v58h-8Z" />;
    case "reverse":
      return <path d="M14 58 38 36v14h46v16H38v14ZM86 92 62 70v14H16v16h46v14Z" />;
    case "wild":
      return <path d="M50 36 58 64 86 56 66 76 80 104 50 88 20 104 34 76 14 56 42 64Z" />;
  }
}

function Glyph({ text, size }: { text: string; size: number }) {
  return (
    <text x="50" y={75 + size * 0.36} textAnchor="middle" fontSize={size} className="glyph">
      {text}
    </text>
  );
}

export function CardFace({ card }: { card: Card }) {
  const color = "color" in card ? card.color : null;
  return (
    <svg className="card-face" viewBox="0 0 100 150" data-color={color ?? "wild"} aria-hidden="true">
      {color ? (
        <>
          <path d={OUTLINE} className="card-fill" />
          <path d="M100 24 0 112V150H88L100 138Z" className="card-shade" />
        </>
      ) : (
        <>
          <path d={OUTLINE} className="wild-fill" />
          <path d="M12 0H56L40 40 0 52V12Z" fill="var(--red)" />
          <path d="M60 0H100V48L64 36Z" fill="var(--yellow)" />
          <path d="M0 100 34 114 42 150H0Z" fill="var(--green)" />
          <path d="M100 98V138L88 150H56L66 112Z" fill="var(--blue)" />
        </>
      )}
      <g className={color ? "ink" : "bone"}>
        <Symbol card={card} />
        <text x="7" y="36" fontSize="26" className="glyph">
          {CORNERS[card.kind] ?? (card.kind === "number" && card.value)}
        </text>
        {color && <ColorShape color={color} x={8} y={126} size={16} />}
      </g>
    </svg>
  );
}

/** Verso: três rasgos. */
export function CardBack() {
  return (
    <svg className="card-face" viewBox="0 0 100 150" aria-hidden="true">
      <path d={OUTLINE} className="back-fill" />
      <path d="M34 26 40 30 26 118 22 112ZM56 20 63 25 46 130 41 122ZM78 28 84 33 68 120 64 112Z" className="back-claw" />
    </svg>
  );
}
