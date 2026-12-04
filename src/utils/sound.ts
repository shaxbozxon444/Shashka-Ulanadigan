class SoundFX {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(val: boolean) {
    this.enabled = val;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainLevel = 0.12,
    delay = 0
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const startTime = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(gainLevel, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  public playMove() {
    this.playTone(220, 0.08, 'triangle', 0.14);
    this.playTone(140, 0.06, 'sine', 0.1, 0.02);
  }

  public playCapture() {
    this.playTone(310, 0.09, 'triangle', 0.16);
    this.playTone(180, 0.11, 'square', 0.07, 0.04);
  }

  public playPromote() {
    this.playTone(523.25, 0.12, 'triangle', 0.14, 0);
    this.playTone(659.25, 0.14, 'triangle', 0.14, 0.08);
    this.playTone(783.99, 0.22, 'sine', 0.15, 0.16);
  }

  public playVictory() {
    this.playTone(523.25, 0.15, 'triangle', 0.14, 0);
    this.playTone(659.25, 0.15, 'triangle', 0.14, 0.12);
    this.playTone(783.99, 0.15, 'triangle', 0.14, 0.24);
    this.playTone(1046.5, 0.35, 'sine', 0.16, 0.36);
  }

  public playDefeat() {
    this.playTone(349.23, 0.18, 'sine', 0.12, 0);
    this.playTone(293.66, 0.22, 'sine', 0.12, 0.16);
    this.playTone(220.0, 0.32, 'triangle', 0.12, 0.34);
  }

  public playChat() {
    this.playTone(660, 0.07, 'sine', 0.07, 0);
  }
}

export const soundFX = new SoundFX();
