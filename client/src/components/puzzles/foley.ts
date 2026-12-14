const NOTE_FREQ: Record<string, number> = {
  C: 261.63,
  D: 293.66,
  E: 329.63,
  F: 349.23,
  G: 392.0,
  A: 440.0,
  B: 493.88,
};

let sharedCtx: AudioContext | null = null;

function audioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedCtx) sharedCtx = new Ctx();
  if (sharedCtx.state === "suspended") void sharedCtx.resume();
  return sharedCtx;
}

function tone(
  frequency: number,
  duration: number,
  type: OscillatorType = "sine",
  gainPeak = 0.12,
  attack = 0.008,
) {
  const ctx = audioCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, t0);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function toneSweep(
  fStart: number,
  fEnd: number,
  duration: number,
  type: OscillatorType = "triangle",
  gainPeak = 0.1,
) {
  const ctx = audioCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(fStart, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(fEnd, 1), t0 + duration);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

export function playClick() {
  tone(880, 0.04, "square", 0.06);
}

export function playTick() {
  tone(1200, 0.025, "triangle", 0.05);
}

export function playClunk() {
  tone(110, 0.12, "sawtooth", 0.14, 0.002);
}

export function playSuccessChime() {
  const ctx = audioCtx();
  if (!ctx) return;
  const notes = [523.25, 659.25, 783.99];
  notes.forEach((f, i) => {
    window.setTimeout(() => tone(f, 0.35, "sine", 0.1), i * 90);
  });
}

export function playNote(note: string) {
  const f = NOTE_FREQ[note.toUpperCase()];
  if (f) tone(f, 0.45, "sine", 0.14);
}

/** Brass tile sliding in a grooved frame */
export function playSlide() {
  toneSweep(520, 280, 0.07, "triangle", 0.09);
  window.setTimeout(() => tone(360, 0.03, "square", 0.04), 45);
}

/** Rotary pipe joint snapping to the next quarter turn */
export function playPipeRotate() {
  tone(320, 0.035, "square", 0.07, 0.003);
  window.setTimeout(() => tone(180, 0.05, "sawtooth", 0.08, 0.002), 28);
}

/** Interlocking gear teeth */
export function playGearMesh() {
  tone(95, 0.06, "sawtooth", 0.1, 0.002);
  window.setTimeout(() => tone(140, 0.04, "triangle", 0.07), 22);
  window.setTimeout(() => tone(88, 0.035, "sawtooth", 0.06, 0.002), 48);
}

/** Knife switch throw */
export function playSwitchToggle() {
  tone(640, 0.022, "square", 0.065, 0.002);
  window.setTimeout(() => tone(120, 0.07, "sawtooth", 0.11, 0.003), 18);
}

/** Liquid transfer between vessels */
export function playPour() {
  const ctx = audioCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  for (let i = 0; i < 4; i++) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    const f = 220 + i * 35;
    osc.frequency.setValueAtTime(f, t0 + i * 0.04);
    gain.gain.setValueAtTime(0.0001, t0 + i * 0.04);
    gain.gain.exponentialRampToValueAtTime(0.06, t0 + i * 0.04 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.04 + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0 + i * 0.04);
    osc.stop(t0 + i * 0.04 + 0.12);
  }
}

/** Pipe organ / chime key — brighter attack than playNote */
export function playOrganKey(note: string) {
  const f = NOTE_FREQ[note.toUpperCase()];
  if (!f) return;
  tone(f * 2, 0.12, "sine", 0.05, 0.004);
  tone(f, 0.5, "triangle", 0.15, 0.01);
}

/** Failed lock or wrong combination */
export function playWrongBuzz() {
  tone(92, 0.22, "sawtooth", 0.13, 0.002);
  window.setTimeout(() => tone(72, 0.18, "square", 0.08, 0.002), 60);
}