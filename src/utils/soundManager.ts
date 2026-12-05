export type SoundEventName =
  | 'click'
  | 'select'
  | 'toggle'
  | 'uploadSuccess'
  | 'extractionSuccess'
  | 'saveSuccess'
  | 'publishSuccess'
  | 'generationSuccess'
  | 'error'
  | 'download'
  | 'logout';

const SOUND_ENABLED_KEY = 'doczi_sound_enabled';
const SOUND_VOLUME_KEY = 'doczi_sound_volume';
const REDUCED_MOTION_KEY = 'doczi_reduced_motion';

class DocziSoundManager {
  private enabled = false;
  private volume = 0.35;
  private audioCtx: AudioContext | null = null;
  private lastPlayedAt: Record<string, number> = {};
  private listeners = new Set<() => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const storedEnabled = window.localStorage.getItem(SOUND_ENABLED_KEY);
        // Must be OFF by default until user explicitly enables
        this.enabled = storedEnabled === 'true';

        const storedVol = window.localStorage.getItem(SOUND_VOLUME_KEY);
        if (storedVol !== null) {
          const parsed = parseFloat(storedVol);
          if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 1) {
            this.volume = parsed;
          }
        }
      } catch {
        this.enabled = false;
      }
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(SOUND_ENABLED_KEY, String(next));
      } catch {
        // ignore storage errors
      }
    }
    this.notify();
    if (next) {
      this.play('toggle');
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public setVolume(next: number): void {
    this.volume = Math.max(0, Math.min(1, next));
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(SOUND_VOLUME_KEY, String(this.volume));
      } catch {
        // ignore
      }
    }
    this.notify();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.audioCtx = new AudioCtx();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private playTone(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainMult = 1,
    endFreq?: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);
    }

    const peakGain = Math.max(0.001, this.volume * 0.25 * gainMult);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(peakGain, startTime + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  public play(event: SoundEventName): void {
    if (!this.enabled || this.volume <= 0.01) return;

    const nowMs = Date.now();
    const minGapMs = event === 'click' || event === 'select' || event === 'toggle' ? 55 : 180;
    if (this.lastPlayedAt[event] && nowMs - this.lastPlayedAt[event] < minGapMs) {
      return;
    }
    this.lastPlayedAt[event] = nowMs;

    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      switch (event) {
        case 'click':
          // Soft pop
          this.playTone(ctx, 520, now, 0.055, 'sine', 0.7, 680);
          break;
        case 'toggle':
          // Gentle tick
          this.playTone(ctx, 640, now, 0.045, 'triangle', 0.6, 780);
          break;
        case 'select':
          // Tiny click
          this.playTone(ctx, 590, now, 0.04, 'sine', 0.55, 650);
          break;
        case 'uploadSuccess':
          // Cheerful two-note chime (C5 -> G5)
          this.playTone(ctx, 523.25, now, 0.11, 'sine', 0.85);
          this.playTone(ctx, 783.99, now + 0.09, 0.18, 'sine', 0.95);
          break;
        case 'extractionSuccess':
          // Light magical sparkle arpeggio
          this.playTone(ctx, 587.33, now, 0.08, 'sine', 0.75);
          this.playTone(ctx, 739.99, now + 0.06, 0.08, 'sine', 0.8);
          this.playTone(ctx, 880.0, now + 0.12, 0.1, 'sine', 0.85);
          this.playTone(ctx, 1174.66, now + 0.18, 0.18, 'triangle', 0.9);
          break;
        case 'saveSuccess':
          // Pleasant confirmation pop
          this.playTone(ctx, 480, now, 0.07, 'sine', 0.8, 720);
          break;
        case 'publishSuccess':
          // Short uplifting chime (E5 -> G#5 -> B5)
          this.playTone(ctx, 659.25, now, 0.09, 'sine', 0.8);
          this.playTone(ctx, 830.61, now + 0.08, 0.09, 'sine', 0.85);
          this.playTone(ctx, 987.77, now + 0.16, 0.2, 'sine', 0.95);
          break;
        case 'generationSuccess':
          // Cheerful success melody (C5 -> E5 -> G5 -> C6)
          this.playTone(ctx, 523.25, now, 0.09, 'triangle', 0.85);
          this.playTone(ctx, 659.25, now + 0.08, 0.09, 'triangle', 0.9);
          this.playTone(ctx, 783.99, now + 0.16, 0.1, 'triangle', 0.95);
          this.playTone(ctx, 1046.5, now + 0.25, 0.28, 'sine', 1.0);
          break;
        case 'download':
          // Light upward swoosh
          this.playTone(ctx, 360, now, 0.14, 'sine', 0.75, 840);
          break;
        case 'error':
          // Gentle neutral alert (soft low double tone, never harsh)
          this.playTone(ctx, 330, now, 0.09, 'sine', 0.65);
          this.playTone(ctx, 277.18, now + 0.09, 0.14, 'sine', 0.65);
          break;
        case 'logout':
          // Subtle descending transition
          this.playTone(ctx, 587.33, now, 0.08, 'sine', 0.6);
          this.playTone(ctx, 440, now + 0.07, 0.12, 'sine', 0.55);
          break;
      }
    } catch {
      // Never block application functionality if audio playback fails
    }
  }
}

export const soundManager = new DocziSoundManager();

export function getReducedMotionPreference(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const manual = window.localStorage.getItem(REDUCED_MOTION_KEY);
    if (manual === 'true') return true;
    if (manual === 'false') return false;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  } catch {
    return false;
  }
}

export function setReducedMotionPreference(reduced: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REDUCED_MOTION_KEY, String(reduced));
  } catch {
    // ignore
  }
}
