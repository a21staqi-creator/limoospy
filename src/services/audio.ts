/**
 * Lightweight Web Audio synthesizer for spy-thriller UI and match feedback.
 * Zero external audio assets needed; respects user mute preference.
 */
class SpyAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(next: boolean): void {
    this.enabled = next;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType = 'sine', gainPeak = 0.045, delay = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public click(): void {
    this.playTone(520, 0.07, 'triangle', 0.03);
  }

  public reveal(): void {
    this.playTone(196, 0.25, 'triangle', 0.05, 0);
    this.playTone(293.66, 0.28, 'sine', 0.045, 0.08);
    this.playTone(440, 0.42, 'sine', 0.04, 0.16);
  }

  public vote(): void {
    this.playTone(392, 0.12, 'triangle', 0.04, 0);
    this.playTone(523.25, 0.16, 'sine', 0.035, 0.07);
  }

  public victory(): void {
    this.playTone(330, 0.18, 'triangle', 0.05, 0);
    this.playTone(440, 0.2, 'triangle', 0.05, 0.1);
    this.playTone(554.37, 0.24, 'sine', 0.05, 0.2);
    this.playTone(659.25, 0.48, 'sine', 0.055, 0.3);
  }

  public defeat(): void {
    this.playTone(261.63, 0.22, 'sawtooth', 0.028, 0);
    this.playTone(220, 0.28, 'triangle', 0.04, 0.14);
    this.playTone(164.81, 0.45, 'sine', 0.045, 0.28);
  }

  public radarPing(): void {
    this.playTone(880, 0.18, 'sine', 0.025, 0);
  }
}

export const spyAudio = new SpyAudioEngine();
