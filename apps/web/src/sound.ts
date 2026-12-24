import { useSyncExternalStore } from "react";

// Todos os sons são gerados aqui, sem arquivos de áudio.

const MUTED_KEY = "card-fury:muted";
let muted = localStorage.getItem(MUTED_KEY) === "true";
const listeners = new Set<() => void>();

export function setMuted(next: boolean) {
  muted = next;
  localStorage.setItem(MUTED_KEY, String(next));
  listeners.forEach((listener) => listener());
}

export const useMuted = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => muted,
  );

let context: AudioContext | undefined;

/** O navegador só libera o áudio depois de um toque, e o celular o suspende ao trocar de aplicativo. */
function unlock() {
  context ??= new AudioContext();
  if (context.state !== "running") void context.resume();
}
for (const event of ["pointerdown", "click", "keydown"]) addEventListener(event, unlock, { capture: true });

type Sound = (audio: BaseAudioContext, out: AudioNode) => void;

export function playSound(sound: Sound) {
  // Um som agendado com o áudio suspenso tocaria atrasado.
  if (muted || context?.state !== "running") return;
  // Impede que vários sons juntos estourem.
  const out = new DynamicsCompressorNode(context, { threshold: -14, ratio: 8 });
  out.connect(context.destination);
  sound(context, out);
}

export function vibrate(pattern: number | number[]) {
  // O iPhone não oferece vibração a páginas da web.
  if (!muted) navigator.vibrate?.(pattern);
}

interface Tone {
  at?: number;
  from: number;
  to?: number;
  seconds: number;
  volume: number;
  wave?: OscillatorType;
}

function tone(audio: BaseAudioContext, out: AudioNode, { at = 0, from, to = from, seconds, volume, wave = "sine" }: Tone) {
  const start = audio.currentTime + at;
  const oscillator = new OscillatorNode(audio, { type: wave, frequency: from });
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds);
  oscillator.connect(fade(audio, out, start, seconds, volume));
  oscillator.start(start);
  oscillator.stop(start + seconds);
}

/** Chiado que vai ficando abafado: de uma carta na mesa a uma explosão. */
function noise(audio: BaseAudioContext, out: AudioNode, { at = 0, from, to, seconds, volume }: Omit<Tone, "wave"> & { to: number }) {
  const start = audio.currentTime + at;
  const buffer = new AudioBuffer({ length: Math.ceil(seconds * audio.sampleRate), sampleRate: audio.sampleRate });
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const source = new AudioBufferSourceNode(audio, { buffer });
  const filter = new BiquadFilterNode(audio, { type: "lowpass", frequency: from });
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + seconds);
  source.connect(filter).connect(fade(audio, out, start, seconds, volume));
  source.start(start);
}

function fade(audio: BaseAudioContext, out: AudioNode, start: number, seconds: number, volume: number) {
  const gain = new GainNode(audio, { gain: 0 });
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0008, start + seconds);
  gain.connect(out);
  return gain;
}

export const cardSound: Sound = (audio, out) => {
  noise(audio, out, { from: 5000, to: 700, seconds: 0.13, volume: 0.9 });
  tone(audio, out, { from: 190, to: 90, seconds: 0.12, volume: 0.5 });
};

export const swapSound: Sound = (audio, out) => {
  noise(audio, out, { from: 900, to: 6000, seconds: 0.3, volume: 0.6 });
  noise(audio, out, { at: 0.24, from: 6000, to: 700, seconds: 0.35, volume: 0.7 });
};

/** Três rasgos seguidos. */
export const furySound: Sound = (audio, out) => {
  for (const at of [0, 0.11, 0.22]) {
    noise(audio, out, { at, from: 9000, to: 500, seconds: 0.3, volume: 0.6 });
    tone(audio, out, { at, from: 320, to: 60, seconds: 0.3, volume: 0.2, wave: "sawtooth" });
  }
  tone(audio, out, { at: 0.24, from: 110, to: 38, seconds: 0.8, volume: 0.6 });
};

export const stealSound: Sound = (audio, out) => {
  [494, 466, 440].forEach((from, i) => tone(audio, out, { at: i * 0.1, from, seconds: 0.09, volume: 0.25, wave: "triangle" }));
  noise(audio, out, { at: 0.32, from: 1500, to: 7000, seconds: 0.2, volume: 0.6 });
};

/** Tambor, tambor, espadas. */
export const duelSound: Sound = (audio, out) => {
  for (const at of [0, 0.3]) tone(audio, out, { at, from: 130, to: 55, seconds: 0.25, volume: 0.6 });
  for (const from of [1870, 2490, 3310]) tone(audio, out, { at: 0.6, from, seconds: 0.7, volume: 0.1, wave: "triangle" });
  noise(audio, out, { at: 0.6, from: 9000, to: 3000, seconds: 0.12, volume: 0.6 });
};

export const fogSound: Sound = (audio, out) => {
  noise(audio, out, { from: 250, to: 900, seconds: 1.4, volume: 0.6 });
  tone(audio, out, { from: 98, to: 92, seconds: 1.6, volume: 0.3 });
};

export const drawSound: Sound = (audio, out) => noise(audio, out, { from: 4000, to: 1200, seconds: 0.18, volume: 0.7 });

export const turnSound: Sound = (audio, out) => {
  tone(audio, out, { from: 587, seconds: 0.16, volume: 0.3, wave: "triangle" });
  tone(audio, out, { at: 0.12, from: 880, seconds: 0.35, volume: 0.35, wave: "triangle" });
};

export const lastCardSound: Sound = (audio, out) => {
  for (const at of [0, 0.13, 0.26]) tone(audio, out, { at, from: 988, seconds: 0.1, volume: 0.16, wave: "square" });
};

export const caughtSound: Sound = (audio, out) => {
  tone(audio, out, { from: 220, to: 150, seconds: 0.22, volume: 0.2, wave: "sawtooth" });
  tone(audio, out, { at: 0.2, from: 165, to: 70, seconds: 0.45, volume: 0.22, wave: "sawtooth" });
};

export const reactionSound: Sound = (audio, out) => tone(audio, out, { from: 420, to: 840, seconds: 0.09, volume: 0.2 });

export const winSound: Sound = (audio, out) => {
  [523, 659, 784, 1047].forEach((from, i) =>
    tone(audio, out, { at: i * 0.13, from, seconds: i === 3 ? 0.9 : 0.25, volume: 0.3, wave: "triangle" }),
  );
};

export const loseSound: Sound = (audio, out) => {
  [392, 330, 262].forEach((from, i) =>
    tone(audio, out, { at: i * 0.17, from, seconds: i === 2 ? 0.7 : 0.25, volume: 0.25, wave: "triangle" }),
  );
};

/** Pancada das cartas de compra: com mais força, fica mais grave, mais longa e ganha camadas. */
export const attackSound = (power: number): Sound => (audio, out) => {
  noise(audio, out, { from: 2500 + 5000 * power, to: 120, seconds: 0.18 + 1.1 * power, volume: 0.7 });
  tone(audio, out, { from: 170, to: 60 - 28 * power, seconds: 0.25 + 1.1 * power, volume: 0.7 });
  if (power > 0.3) {
    for (const from of [82, 87]) {
      tone(audio, out, { from, to: from / 2, seconds: 0.5 + power, volume: 0.12 + 0.12 * power, wave: "sawtooth" });
    }
  }
  if (power > 0.5) {
    noise(audio, out, { at: 0.26, from: 7000, to: 90, seconds: 0.6 + power, volume: 0.4 * power });
    tone(audio, out, { at: 0.26, from: 120, to: 28, seconds: 0.7 + power, volume: 0.45 * power });
  }
};
