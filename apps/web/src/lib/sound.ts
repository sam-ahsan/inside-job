// Small synthesized sound effects (Web Audio, so no audio files). Off by default.
//
// Every card sounds the same, whoever plays it and whatever was led: a different sound for a
// card that breaks suit would give the Insider away.
export type Cue = 'card' | 'wager' | 'success' | 'failure' | 'reveal' | 'turn' | 'win' | 'lose';

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'square', gain = 0.05) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + start;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

const tune = (notes: number[], gap: number, dur: number, type?: OscillatorType, gain?: number) => notes.forEach((f, i) => tone(f, i * gap, dur, type, gain));

export function playCue(cue: Cue) {
  switch (cue) {
    case 'card':
      return tone(180, 0, 0.07, 'triangle', 0.18);
    case 'wager':
      return tune([740, 1110], 0.06, 0.09, 'triangle', 0.1);
    case 'success':
      return tune([392, 523, 659], 0.08, 0.16);
    case 'failure':
      return tune([233, 175], 0.14, 0.24);
    case 'reveal':
      return tune([330, 311, 330, 494], 0.1, 0.18);
    case 'turn':
      return tune([587, 784], 0.1, 0.14, 'sine', 0.12);
    case 'win':
      return tune([392, 494, 587, 784], 0.1, 0.24);
    case 'lose':
      return tune([330, 294, 262, 196], 0.14, 0.26);
  }
}

/** Browsers allow audio only after a tap, so call this from an event handler. */
export function unlockAudio() {
  audio();
}
