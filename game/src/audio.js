// Synthesised sound: no audio files, no network. A WebAudio engine hum whose
// pitch follows speed, a skid hiss, and little beeps for the lights, laps and
// the flag. Everything starts on the first user gesture.

export function makeAudio() {
  return {
    ctx: null, engineOsc: null, engineGain: null, skidSrc: null, skidGain: null,
    enabled: true,
  };
}

function ensure(a) {
  if (a.ctx) return true;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    a.ctx = new AC();
    // Engine: two detuned saws through a low-pass, gain follows the throttle.
    a.engineOsc = a.ctx.createOscillator();
    a.engineOsc.type = 'sawtooth';
    a.engineOsc.frequency.value = 55;
    const osc2 = a.ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.value = 28;
    a.engineGain = a.ctx.createGain();
    a.engineGain.gain.value = 0;
    const filt = a.ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 900;
    a.engineOsc.connect(filt); osc2.connect(filt);
    filt.connect(a.engineGain); a.engineGain.connect(a.ctx.destination);
    a.engineOsc.start(); osc2.start();
    a.engineOsc2 = osc2;
    // Skid: looped noise through a band-pass.
    const len = a.ctx.sampleRate * 0.5;
    const buf = a.ctx.createBuffer(1, len, a.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    a.skidSrc = a.ctx.createBufferSource();
    a.skidSrc.buffer = buf; a.skidSrc.loop = true;
    const bp = a.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 0.8;
    a.skidGain = a.ctx.createGain();
    a.skidGain.gain.value = 0;
    a.skidSrc.connect(bp); bp.connect(a.skidGain); a.skidGain.connect(a.ctx.destination);
    a.skidSrc.start();
    return true;
  } catch {
    return false;
  }
}

export function unlockAudio(a) {
  if (!ensure(a)) return;
  if (a.ctx.state === 'suspended') a.ctx.resume();
}

export function beep(a, freq, dur, vol, when = 0) {
  if (!a.enabled || !ensure(a)) return;
  const t = a.ctx.currentTime + when;
  const o = a.ctx.createOscillator();
  const g = a.ctx.createGain();
  o.type = 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(a.ctx.destination);
  o.start(t); o.stop(t + dur + 0.05);
}

export function countBeep(a, n) {
  // n = 0,1,2 for the three red lights, 3 for GO.
  if (n < 3) beep(a, 440, 0.16, 0.22);
  else { beep(a, 660, 0.14, 0.25); beep(a, 880, 0.3, 0.22, 0.12); }
}

export function lapBeep(a) { beep(a, 740, 0.12, 0.2); beep(a, 990, 0.2, 0.2, 0.1); }

export function fanfare(a) {
  [523, 659, 784, 1047].forEach((f, i) => beep(a, f, 0.22, 0.22, i * 0.13));
}

// Called every frame while racing: engine pitch + skid level follow the car.
export function updateEngineSound(a, speed, topSpeed, throttle, skid) {
  if (!a.enabled || !a.ctx) return;
  const t = a.ctx.currentTime;
  const ratio = Math.min(1, Math.abs(speed) / topSpeed);
  const freq = 52 + ratio * 165 + throttle * 12;
  a.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
  if (a.engineOsc2) a.engineOsc2.frequency.setTargetAtTime(freq / 2, t, 0.06);
  const vol = 0.028 + ratio * 0.05 + (throttle > 0 ? 0.02 : 0);
  a.engineGain.gain.setTargetAtTime(vol, t, 0.09);
  a.skidGain.gain.setTargetAtTime(skid > 0.35 ? 0.05 + skid * 0.05 : 0, t, 0.05);
}

export function silenceEngine(a) {
  if (!a.ctx) return;
  const t = a.ctx.currentTime;
  a.engineGain.gain.setTargetAtTime(0, t, 0.1);
  a.skidGain.gain.setTargetAtTime(0, t, 0.1);
}
