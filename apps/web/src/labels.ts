import type { Card, Color, Refusal, RoomRules } from "@card-fury/rules";

export const COLOR_NAMES: Record<Color, string> = {
  red: "vermelho",
  yellow: "amarelo",
  green: "verde",
  blue: "azul",
};

const KIND_NAMES = {
  skip: "Pular",
  reverse: "Inverter",
  draw2: "Mais 2",
  wild: "Curinga",
  wild4: "Curinga mais 4",
};

export function cardName(card: Card): string {
  const name = card.kind === "number" ? String(card.value) : KIND_NAMES[card.kind];
  return "color" in card ? `${name} ${COLOR_NAMES[card.color]}` : name;
}

/** Título de cada opção da sala e o texto de cada valor. */
export const RULE_LABELS: { [K in keyof RoomRules]: { title: string; value: (v: RoomRules[K]) => string } } = {
  stacking: { title: "Acumular +2 e +4", value: (on) => (on ? "Sim" : "Não") },
  draw: { title: "Comprar", value: (v) => (v === "one" ? "Uma carta" : "Até poder jogar") },
  swapHands: { title: "Trocar as mãos com 7 e 0", value: (on) => (on ? "Sim" : "Não") },
  handSize: { title: "Cartas iniciais", value: String },
  turnSeconds: { title: "Tempo por jogada", value: (s) => (s === 0 ? "Sem limite" : `${s} s`) },
  lastCardPenalty: {
    title: "Esquecer de avisar a última carta",
    value: (n) => (n === 0 ? "Nada acontece" : `Compra ${n}`),
  },
};

type RoomRefusal = "notHost" | "gameInProgress" | "gameNotStarted" | "notEnoughPlayers" | "roomFull" | "unknownBot" | "tooManyReactions";

const REFUSALS: Record<Refusal | RoomRefusal, string> = {
  gameOver: "A partida já terminou.",
  unknownPlayer: "Você entra na próxima partida.",
  notYourTurn: "Espere a sua vez.",
  cardNotInHand: "Essa carta não está na sua mão.",
  cardDoesNotMatch: "Essa carta não combina com a cor nem com o símbolo da mesa.",
  mustAnswerDraw: "Responda com +2 ou +4, ou compre as cartas acumuladas.",
  onlyDrawnCard: "Agora só dá para jogar a carta que você comprou.",
  colorRequired: "Escolha uma cor.",
  targetRequired: "Escolha com quem trocar de mão.",
  alreadyDrew: "Você já comprou nesta vez.",
  mustDrawFirst: "Compre uma carta antes de passar.",
  nothingToAnnounce: "Tarde demais para avisar.",
  nothingToAccuse: "Tarde demais para acusar.",
  notHost: "Só quem controla a sala pode fazer isso.",
  gameInProgress: "A partida já começou.",
  gameNotStarted: "A partida ainda não começou.",
  notEnoughPlayers: "São precisos pelo menos 2 jogadores.",
  roomFull: "A sala já está cheia.",
  unknownBot: "Esse bot já saiu da sala.",
  tooManyReactions: "Espere um instante para reagir de novo.",
};

export const cardsText = (count: number) => `${count} ${count === 1 ? "carta" : "cartas"}`;
export const winsText = (wins: number) => `${wins} ${wins === 1 ? "vitória" : "vitórias"}`;

/** Texto para um pedido que o servidor recusou ou que não chegou até ele. */
export function refusalText(error: unknown): string {
  const reason = (error as { reason?: keyof typeof REFUSALS } | null)?.reason;
  return (reason && REFUSALS[reason]) || "Sem resposta do servidor. Tente de novo.";
}
