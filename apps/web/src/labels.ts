import type { Card, Color, Refusal, RoomRules, SpecialKind } from "@card-fury/rules";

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
  fury: "Fúria",
  mirror: "Espelho",
  steal: "Roubo",
  duel: "Duelo",
  fog: "Neblina",
};

/** O que cada carta exclusiva faz, para o menu da sala e a ajuda na mesa. */
export const SPECIAL_TEXTS: Record<SpecialKind, string> = {
  fury: "Escolha uma cor e descarte de uma vez todas as suas cartas dessa cor.",
  mirror: "Recebeu um +2 ou +4? Devolva a compra inteira para quem jogou. Fora disso, funciona como um curinga.",
  steal: "Pegue uma carta às cegas da mão de alguém e dê em troca uma sua, à sua escolha.",
  duel: "Você e um adversário revelam uma carta do baralho. Quem tirar a menor compra 3. Cartas sem número valem 10, e no empate ninguém compra.",
  fog: "Por uma rodada, ninguém vê quantas cartas os outros têm, e a última carta não precisa de aviso.",
};

export const specialName = (kind: SpecialKind) => KIND_NAMES[kind];

export function cardName(card: Card): string {
  const name = card.kind === "number" ? String(card.value) : KIND_NAMES[card.kind];
  return "color" in card ? `${name} ${COLOR_NAMES[card.color]}` : name;
}

/** Título de cada opção da sala e o texto de cada valor. */
export const RULE_LABELS: { [K in Exclude<keyof RoomRules, SpecialKind>]: { title: string; value: (v: RoomRules[K]) => string } } = {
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
  mustAnswerDraw: "Essa carta não responde ao ataque. Escolha outra ou compre.",
  onlyDrawnCard: "Agora só dá para jogar a carta que você comprou.",
  colorRequired: "Escolha uma cor.",
  targetRequired: "Escolha com quem trocar de mão.",
  giftRequired: "Escolha qual carta dar em troca.",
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
