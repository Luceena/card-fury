/** Reações que alguém pode mandar para a mesa. */
export const REACTIONS = ["😂", "😱", "😡", "🔥", "👏", "🥶"] as const;
export type Reaction = (typeof REACTIONS)[number];
