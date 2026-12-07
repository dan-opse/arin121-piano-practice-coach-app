// Web Audio API metronome and soft block-completion chime

class MetronomeEngine {
  private ctx: AudioContext | null = null;
  private timerId: number | null = null;
  private nextNoteTime = 0;
  private bpm = 60;
  private isPlaying = false;
  private beatIndex = 0;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private scheduleClick(time: number, accent: boolean) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    // Warm woodblock-style percussive click
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 1050 : 780, time);
    osc.frequency.exponentialRampToValueAtTime(accent ? 420 : 320, time + 0.035);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(accent ? 0.32 : 0.2, time + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(time);
    osc.stop(time + 0.05);
  }

  private scheduler = () => {
    if (!this.ctx || !this.isPlaying) return;
    const scheduleAheadTime = 0.12;
    const secondsPerBeat = 60.0 / this.bpm;

    while (this.nextNoteTime < this.ctx.currentTime + scheduleAheadTime) {
      this.scheduleClick(this.nextNoteTime, this.beatIndex % 4 === 0);
      this.nextNoteTime += secondsPerBeat;
      this.beatIndex += 1;
    }
  };

  start(bpm: number) {
    this.stop();
    const clampedBpm = Math.max(20, Math.min(260, Math.round(bpm)));
    this.bpm = clampedBpm;
    const ctx = this.ensureContext();
    this.isPlaying = true;
    this.beatIndex = 0;
    this.nextNoteTime = ctx.currentTime + 0.03;
    this.scheduler();
    this.timerId = window.setInterval(this.scheduler, 25);
  }

  stop() {
    this.isPlaying = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}

export const metronome = new MetronomeEngine();

let chimeCtx: AudioContext | null = null;

export function playCompletionChime() {
  try {
    if (!chimeCtx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      chimeCtx = new AudioCtx();
    }
    if (chimeCtx.state === 'suspended') {
      void chimeCtx.resume();
    }

    const now = chimeCtx.currentTime;
    const notes = [523.25, 659.25]; // Soft C5 -> E5 gentle two-note chime

    notes.forEach((freq, idx) => {
      if (!chimeCtx) return;
      const startTime = now + idx * 0.18;
      const osc = chimeCtx.createOscillator();
      const gain = chimeCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(0.18, startTime + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.75);

      osc.connect(gain);
      gain.connect(chimeCtx.destination);

      osc.start(startTime);
      osc.stop(startTime + 0.8);
    });
  } catch {
    // Ignore audio errors if browser blocks autoplay before interaction
  }
}
