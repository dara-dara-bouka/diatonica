export interface ChordPlayOptions {
  tension?: number;
  durationSec?: number;
  strumStepSec?: number;
  gain?: number;
}

export interface ScalePlayOptions {
  noteDurationSec?: number;
  stepSec?: number;
  gain?: number;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export class ChordAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private delayLeft: DelayNode | null = null;
  private delayRight: DelayNode | null = null;
  private feedbackGain: GainNode | null = null;
  private activeVoices: Set<{ stop: () => void }> = new Set();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.28;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1800;
      filter.Q.value = 1.1;

      const delayLeft = ctx.createDelay(1.0);
      const delayRight = ctx.createDelay(1.0);
      delayLeft.delayTime.value = 0.24;
      delayRight.delayTime.value = 0.36;

      const feedbackGain = ctx.createGain();
      feedbackGain.gain.value = 0.22;

      const wetGain = ctx.createGain();
      wetGain.gain.value = 0.26;

      const merger = ctx.createChannelMerger(2);

      filter.connect(masterGain);
      filter.connect(delayLeft);
      filter.connect(delayRight);

      delayLeft.connect(feedbackGain);
      delayRight.connect(feedbackGain);
      feedbackGain.connect(delayLeft);

      delayLeft.connect(merger, 0, 0);
      delayRight.connect(merger, 0, 1);
      merger.connect(wetGain);
      wetGain.connect(masterGain);

      masterGain.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.filter = filter;
      this.delayLeft = delayLeft;
      this.delayRight = delayRight;
      this.feedbackGain = feedbackGain;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    return this.ctx;
  }

  public setTension(tension: number): void {
    const t = clamp01(tension);
    const ctx = this.ensureContext();
    if (!ctx || !this.filter || !this.feedbackGain) return;

    const now = ctx.currentTime;
    const targetCutoff = 950 + t * 3600 + Math.pow(t, 2) * 1800;
    const targetQ = 0.8 + t * 3.4;
    const targetFeedback = 0.16 + t * 0.22;

    this.filter.frequency.cancelScheduledValues(now);
    this.filter.frequency.setTargetAtTime(targetCutoff, now, 0.09);

    this.filter.Q.cancelScheduledValues(now);
    this.filter.Q.setTargetAtTime(targetQ, now, 0.12);

    this.feedbackGain.gain.setTargetAtTime(targetFeedback, now, 0.15);
  }

  public setMasterVolume(volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(clamp01(volume), ctx.currentTime, 0.03);
  }

  public playChord(midiNotes: number[], options: ChordPlayOptions = {}): void {
    if (midiNotes.length === 0) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.filter) return;

    const tension = clamp01(options.tension ?? 0.25);
    const durationSec = options.durationSec ?? 1.4;
    const strumStepSec = options.strumStepSec ?? 0.035;
    const voiceGainScale = clamp01(options.gain ?? 0.85) / Math.sqrt(midiNotes.length);

    this.setTension(tension);

    const now = ctx.currentTime;

    midiNotes.forEach((midi, idx) => {
      const startTime = now + idx * strumStepSec;
      const stopTime = startTime + durationSec + 0.35;
      const freq = midiToFreq(midi);

      const carrier = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const env = ctx.createGain();
      const subGain = ctx.createGain();

      carrier.type = 'triangle';
      carrier.frequency.setValueAtTime(freq, startTime);

      sub.type = 'sine';
      sub.detune.setValueAtTime(tension > 0.65 ? 6 : 2, startTime);
      sub.frequency.setValueAtTime(freq, startTime);

      subGain.gain.value = 0.32;

      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(voiceGainScale * 0.42, startTime + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

      carrier.connect(env);
      sub.connect(subGain);
      subGain.connect(env);
      env.connect(this.filter!);

      carrier.start(startTime);
      sub.start(startTime);
      carrier.stop(stopTime + 0.02);
      sub.stop(stopTime + 0.02);

      const voiceHandle = {
        stop: () => {
          try {
            const t = ctx.currentTime;
            env.gain.cancelScheduledValues(t);
            env.gain.setTargetAtTime(0.0001, t, 0.02);
            carrier.stop(t + 0.08);
            sub.stop(t + 0.08);
          } catch {
            // 停止済みノードは無視
          }
        },
      };

      this.activeVoices.add(voiceHandle);
      carrier.onended = () => {
        this.activeVoices.delete(voiceHandle);
      };
    });
  }

  public playNote(midi: number, durationSec = 0.32, gain = 0.35): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.filter) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(midiToFreq(midi), now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(clamp01(gain) * 0.35, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(env);
    env.connect(this.filter);

    osc.start(now);
    osc.stop(now + durationSec + 0.03);
  }

  public playScale(midiNotes: number[], options: ScalePlayOptions = {}): void {
    const noteDurationSec = options.noteDurationSec ?? 0.24;
    const stepSec = options.stepSec ?? 0.22;
    const gain = options.gain ?? 0.35;

    midiNotes.forEach((midi, idx) => {
      window.setTimeout(() => {
        this.playNote(midi, noteDurationSec, gain);
      }, idx * stepSec * 1000);
    });
  }

  public stopAll(): void {
    for (const voice of this.activeVoices) {
      voice.stop();
    }
    this.activeVoices.clear();
  }

  public dispose(): void {
    this.stopAll();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.filter = null;
      this.delayLeft = null;
      this.delayRight = null;
      this.feedbackGain = null;
    }
  }
}

let sharedEngine: ChordAudioEngine | null = null;

export function getAudioEngine(): ChordAudioEngine {
  if (!sharedEngine) {
    sharedEngine = new ChordAudioEngine();
  }
  return sharedEngine;
}