// Carom — Web Audio synthesized blips. No audio files. Fails silently if unavailable.
export class CaromAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private _muted = false;

  get muted() {
    return this._muted;
  }
  setMuted(m: boolean) {
    this._muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }
  toggleMute() {
    this.setMuted(!this._muted);
    return this._muted;
  }

  resume() {
    this.ensure();
    if (this.ctx && this.ctx.state === "suspended") void this.ctx.resume();
  }

  private ensure() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this._muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  private blip(freq: number, dur: number, type: OscillatorType, gain: number) {
    this.ensure();
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  paddle() {
    this.blip(520, 0.07, "square", 0.5);
    this.blip(780, 0.05, "square", 0.25);
  }
  wall() {
    this.blip(300, 0.05, "triangle", 0.4);
  }
  obstacle() {
    this.blip(360, 0.06, "triangle", 0.35);
    this.blip(540, 0.04, "triangle", 0.2);
  }
  point() {
    this.blip(220, 0.18, "sawtooth", 0.4);
    setTimeout(() => this.blip(160, 0.22, "sawtooth", 0.35), 60);
  }
}
