import { randomInt } from "node:crypto";

// Sem I e O, que se confundem com 1 e 0 quando alguém dita o código.
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

export const ROOM_CODE_LENGTH = 6;

export function randomRoomCode(): string {
  return Array.from({ length: ROOM_CODE_LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join("");
}
