/** Victorian Gaslamp Escape — BGM + synthesized Web Audio SFX */

type SfxName =
  | "ui_click"
  | "ui_hover"
  | "parchment"
  | "footstep"
  | "gear"
  | "tumbler"
  | "organ_note"
  | "vial"
  | "safe_open"
  | "escape"
  | "fail"
  | "success";

const BGM_PRIMARY = "/audio/bgm/haunted_mansion_2.wav";
const BGM_FALLBACK_OGG = "/audio/bgm/victorian_gaslamp_ambience.ogg";
const BGM_FALLBACK_MP3 = "/audio/bgm/victorian_gaslamp_ambience.mp3";

const FEMALE_SCREAMS = ["/audio/sfx/wscream_2.wav", "/audio/sfx/female_scream_1.ogg"];
const MALE_SCREAMS = ["/audio/sfx/aargh0.ogg", "/audio/sfx/aargh3.ogg", "/audio/sfx/aargh6.ogg"];

class Soundscape {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private bgm: HTMLAudioElement | null = null;
  private scareAudio: HTMLAudioElement | null = null;
  private muted = false;
  private volume = 0.55;
  private unlocked = false;
  private footAcc = 0;

  private ensureCtx() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    this.ensureCtx();
    this.startBgm();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : this.volume;
    if (this.bgm) this.bgm.muted = m;
    if (this.scareAudio) this.scareAudio.muted = m;
  }

  isMuted() {
    return this.muted;
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && !this.muted) this.master.gain.value = this.volume;
    if (this.bgm && !this.scareAudio) this.bgm.volume = this.volume * 0.7;
    if (this.scareAudio) this.scareAudio.volume = 1;
  }

  /** Sampled scream for jumpscares — ducked BGM, max volume, layered hit. */
  playJumpscare(voice: "female" | "male" = "female") {
    if (this.muted) return;
    this.unlock();
    const pool = voice === "male" ? MALE_SCREAMS : FEMALE_SCREAMS;
    const src = pool[Math.floor(Math.random() * pool.length)]!;
    try {
      if (this.scareAudio) {
        this.scareAudio.pause();
        this.scareAudio = null;
      }
      // Duck ambience so the scream punches through
      if (this.bgm) this.bgm.volume = Math.max(0.04, this.volume * 0.12);

      const primary = new Audio(src);
      primary.volume = 1;
      primary.muted = false;
      this.scareAudio = primary;

      // Second layer slightly delayed + pitch-shifted feel via clone
      const double = new Audio(src);
      double.volume = 0.92;
      double.playbackRate = voice === "male" ? 0.92 : 1.06;

      void primary.play().catch(() => undefined);
      window.setTimeout(() => {
        void double.play().catch(() => undefined);
      }, 28);

      // Sub hit / stinger under the scream
      try {
        const ctx = this.ensureCtx();
        const now = ctx.currentTime;
        this.noiseBurst(ctx, now, 0.18, 0.22, 900);
        this.blip(ctx, now, 55, 0.28, "sawtooth", 0.22);
        this.blip(ctx, now + 0.04, 38, 0.35, "sine", 0.18);
      } catch {
        /* ignore */
      }

      const restore = () => {
        if (this.bgm && !this.muted) this.bgm.volume = this.volume * 0.7;
      };
      primary.addEventListener("ended", restore, { once: true });
      window.setTimeout(restore, 3200);
    } catch {
      /* ignore */
    }
  }

  getVolume() {
    return this.volume;
  }

  startBgm() {
    if (this.bgm) {
      void this.bgm.play().catch(() => this.synthDrone());
      return;
    }
    const audio = new Audio();
    audio.loop = true;
    audio.volume = this.volume * 0.7;
    audio.muted = this.muted;
    const fallbacks = [BGM_FALLBACK_OGG, BGM_FALLBACK_MP3];
    let fallbackIdx = 0;
    audio.addEventListener("error", () => {
      if (fallbackIdx < fallbacks.length) {
        audio.src = fallbacks[fallbackIdx++]!;
        void audio.play().catch(() => {
          if (fallbackIdx >= fallbacks.length) this.synthDrone();
        });
      } else {
        this.synthDrone();
      }
    });
    audio.src = BGM_PRIMARY;
    this.bgm = audio;
    void audio.play().catch(() => {
      audio.src = fallbacks[fallbackIdx++]!;
      void audio.play().catch(() => this.synthDrone());
    });
  }

  /** Fallback dark Victorian organ/drone if BGM file missing */
  private synthDrone() {
    const ctx = this.ensureCtx();
    if (!this.master) return;
    const make = (freq: number, type: OscillatorType, gain: number) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.value = gain;
      o.connect(g);
      g.connect(this.master!);
      o.start();
    };
    make(55, "sine", 0.04);
    make(82.5, "triangle", 0.025);
    make(110, "sine", 0.015);
  }

  play(name: SfxName) {
    if (this.muted) return;
    try {
      const ctx = this.ensureCtx();
      if (!this.master) return;
      const now = ctx.currentTime;
      switch (name) {
        case "ui_click":
          this.blip(ctx, now, 880, 0.04, "square", 0.08);
          break;
        case "ui_hover":
          this.blip(ctx, now, 520, 0.02, "triangle", 0.03);
          break;
        case "parchment":
          this.noiseBurst(ctx, now, 0.12, 0.05);
          break;
        case "footstep":
          this.noiseBurst(ctx, now, 0.05, 0.04, 400);
          break;
        case "gear":
          this.blip(ctx, now, 240, 0.05, "square", 0.07);
          this.blip(ctx, now + 0.04, 180, 0.04, "square", 0.05);
          break;
        case "tumbler":
          this.blip(ctx, now, 160, 0.06, "sawtooth", 0.06);
          break;
        case "organ_note":
          this.blip(ctx, now, 220, 0.25, "sine", 0.1);
          this.blip(ctx, now, 330, 0.25, "sine", 0.06);
          break;
        case "vial":
          this.blip(ctx, now, 1200, 0.08, "sine", 0.06);
          this.blip(ctx, now + 0.05, 1600, 0.06, "sine", 0.04);
          break;
        case "safe_open":
          this.blip(ctx, now, 90, 0.15, "sawtooth", 0.1);
          this.blip(ctx, now + 0.12, 140, 0.2, "triangle", 0.08);
          break;
        case "success":
          this.blip(ctx, now, 523, 0.12, "sine", 0.1);
          this.blip(ctx, now + 0.1, 659, 0.12, "sine", 0.1);
          this.blip(ctx, now + 0.2, 784, 0.2, "sine", 0.12);
          break;
        case "fail":
          this.blip(ctx, now, 180, 0.15, "sawtooth", 0.08);
          break;
        case "escape":
          this.blip(ctx, now, 100, 0.3, "sawtooth", 0.12);
          this.blip(ctx, now + 0.25, 523, 0.2, "sine", 0.1);
          this.blip(ctx, now + 0.4, 784, 0.35, "sine", 0.14);
          break;
      }
    } catch {
      /* ignore audio failures */
    }
  }

  footstep(dt: number, moving: boolean) {
    if (!moving) {
      this.footAcc = 0;
      return;
    }
    this.footAcc += dt;
    if (this.footAcc > 0.32) {
      this.footAcc = 0;
      this.play("footstep");
    }
  }

  private blip(
    ctx: AudioContext,
    when: number,
    freq: number,
    dur: number,
    type: OscillatorType,
    gain: number
  ) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(gain, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + dur);
    o.connect(g);
    g.connect(this.master!);
    o.start(when);
    o.stop(when + dur + 0.02);
  }

  private noiseBurst(ctx: AudioContext, when: number, dur: number, gain: number, cutoff = 1200) {
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master!);
    src.start(when);
  }
}

export const soundscape = new Soundscape();
