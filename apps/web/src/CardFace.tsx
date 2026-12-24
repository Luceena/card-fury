import { isSpecial, type Card, type Color } from "@card-fury/rules";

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
    case "fury":
      return <path d="M22 34 36 34 32 78 16 118 9 118 20 80ZM48 34 62 34 58 78 42 118 35 118 46 80ZM74 34 88 34 84 78 68 118 61 118 72 80Z" />;
    case "mirror":
      return <path fillRule="evenodd" d="M47 34h6v82h-6ZM40 48V102L10 75ZM60 48V102L90 75ZM66 64 78 75 66 86Z" />;
    case "steal":
      return (
        <path fillRule="evenodd" d="M8 58 32 52 50 60 68 52 92 58 86 88 66 96 50 82 34 96 14 88ZM22 68 24 78 34 82 42 74ZM78 68 76 78 66 82 58 74Z" />
      );
    case "duel":
      return <path d="M14 40 24 40 66 92 74 84 80 90 72 98 84 112 78 118 66 104 58 112 52 106 60 98 14 52ZM86 40 76 40 54 67 60 75 86 52ZM46 77 34 92 26 84 20 90 28 98 16 112 22 118 34 104 42 112 48 106 40 98 52 85Z" />;
    case "fog":
      return <path d="M24 44H82L75 55H17ZM36 63H94L87 74H29ZM14 82H72L65 93H7ZM32 101H86L79 112H25Z" />;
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
        {isSpecial(card) && (
          <g transform="translate(4 -1) scale(0.27)">
            <Symbol card={card} />
          </g>
        )}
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
