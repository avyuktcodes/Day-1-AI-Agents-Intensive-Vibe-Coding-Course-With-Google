export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private enabled: boolean = false;

  init() {
    if (!this.ctx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        this.ctx = new AudioContextClass();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.3; // Default volume
        this.masterGain.connect(this.ctx.destination);
        this.enabled = true;
      }
    }
  }

  isInitialized() {
    return this.ctx !== null;
  }

  private playTone(freq: number, type: OscillatorType, duration: number, slideConfig?: { endFreq: number; slideTime: number }) {
    if (!this.enabled || !this.ctx || !this.masterGain) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.connect(gain);
    gain.connect(this.masterGain);

    const now = this.ctx.currentTime;
    
    osc.frequency.setValueAtTime(freq, now);
    if (slideConfig) {
      osc.frequency.exponentialRampToValueAtTime(slideConfig.endFreq, now + slideConfig.slideTime);
    }

    gain.gain.setValueAtTime(1, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + duration);

    osc.start(now);
    osc.stop(now + duration);
  }

  playShoot() {
    this.playTone(400, 'square', 0.1, { endFreq: 200, slideTime: 0.1 });
  }

  playHit() {
    this.playTone(150, 'sawtooth', 0.1, { endFreq: 50, slideTime: 0.1 });
  }

  playShatter() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    
    // Noise pseudo-shatter
    const dur = 0.2;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'sawtooth';
    osc.connect(gain);
    gain.connect(this.masterGain);
    
    const now = this.ctx.currentTime;
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.linearRampToValueAtTime(100, now + dur);
    
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + dur);
    
    osc.start(now);
    osc.stop(now + dur);
  }

  playLevelUp() {
    this.playTone(440, 'sine', 0.2);
    setTimeout(() => this.playTone(554.37, 'sine', 0.2), 150);
    setTimeout(() => this.playTone(659.25, 'sine', 0.4), 300);
  }

  playNova() {
    this.playTone(100, 'sawtooth', 1.0, { endFreq: 800, slideTime: 0.5 });
  }

  playOverdrive() {
    this.playTone(600, 'sine', 0.5, { endFreq: 1200, slideTime: 0.5 });
  }
}

export const audio = new AudioEngine();
