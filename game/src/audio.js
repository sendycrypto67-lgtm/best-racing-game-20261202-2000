// Ember Ridge Grand Prix: sound, synthesized live with WebAudio — no
// audio files, no network. An engine hum that follows the speed, a skid
// hiss when the tail slides, beeps for the countdown and a small fanfare
// at the finish. Everything is created on the first user gesture, and M
// mutes it all.
export function createAudio() {
  return {
    ctx: null,
    master: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    skidSource: null,
    skidGain: null,
    skidFilter: null,
    muted: false,
    started: false,
  };
}

function ensureContext(audio) {
  if (audio.ctx) return true;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    audio.ctx = new Ctx();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = audio.muted ? 0 : 0.5;
    audio.master.connect(audio.ctx.destination);
    // Engine: two detuned sawtooths through a low-pass filter.
    audio.engineOsc = audio.ctx.createOscillator();
    audio.engineOsc.type = 'sawtooth';
    audio.engineOsc.frequency.value = 55;
    audio.engineOsc2 = audio.ctx.createOscillator();
    audio.engineOsc2.type = 'sawtooth';
    audio.engineOsc2.frequency.value = 82;
    const engineFilter = audio.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    audio.engineGain = audio.ctx.createGain();
    audio.engineGain.gain.value = 0;
    audio.engineOsc.connect(engineFilter);
    audio.engineOsc2.connect(engineFilter);
    engineFilter.connect(audio.engineGain);
    audio.engineGain.connect(audio.master);
    audio.engineOsc.start();
    audio.engineOsc2.start();
    // Skid: looped noise through a band-pass filter.
    const noiseLength = audio.ctx.sampleRate;
    const noiseBuffer = audio.ctx.createBuffer(1, noiseLength, audio.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseLength; i++) data[i] = Math.random() * 2 - 1;
    audio.skidSource = audio.ctx.createBufferSource();
    audio.skidSource.buffer = noiseBuffer;
    audio.skidSource.loop = true;
    audio.skidFilter = audio.ctx.createBiquadFilter();
    audio.skidFilter.type = 'bandpass';
    audio.skidFilter.frequency.value = 1400;
    audio.skidFilter.Q.value = 1.2;
    audio.skidGain = audio.ctx.createGain();
    audio.skidGain.gain.value = 0;
    audio.skidSource.connect(audio.skidFilter);
    audio.skidFilter.connect(audio.skidGain);
    audio.skidGain.connect(audio.master);
    audio.skidSource.start();
    audio.started = true;
    return true;
  } catch {
    return false;
  }
}

// Call from any user gesture: a key press, a click, a tap.
export function unlockAudio(audio) {
  if (ensureContext(audio) && audio.ctx.state === 'suspended') {
    audio.ctx.resume().catch(() => {});
  }
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master) audio.master.gain.value = muted ? 0 : 0.5;
}

// One frame of sound: the engine follows the speed, the skid follows
// the slide. Called only while the race is running.
export function updateAudio(audio, speedRatio, drifting, offTrack) {
  if (!audio.ctx || audio.muted) return;
  const t = audio.ctx.currentTime;
  const rev = 55 + speedRatio * 165;
  audio.engineOsc.frequency.setTargetAtTime(rev, t, 0.06);
  audio.engineOsc2.frequency.setTargetAtTime(rev * 1.494, t, 0.06);
  audio.engineGain.gain.setTargetAtTime(0.05 + speedRatio * 0.075, t, 0.1);
  const skid = drifting ? 0.14 : offTrack && speedRatio > 0.25 ? 0.05 : 0;
  audio.skidGain.gain.setTargetAtTime(skid, t, 0.08);
}

function beep(audio, frequency, when, duration) {
  if (!audio.ctx || audio.muted) return;
  const osc = audio.ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.value = frequency;
  const gain = audio.ctx.createGain();
  gain.gain.setValueAtTime(0.16, when);
  gain.gain.exponentialRampToValueAtTime(0.001, when + duration);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(when);
  osc.stop(when + duration + 0.02);
}

// The countdown: three low beeps and one high GO.
export function playCountdownBeep(audio, step) {
  if (!ensureContext(audio)) return;
  const now = audio.ctx.currentTime;
  beep(audio, step === 'go' ? 880 : 440, now, step === 'go' ? 0.5 : 0.22);
}

// A short rising arpeggio for the finish.
export function playFinishFanfare(audio) {
  if (!ensureContext(audio)) return;
  const now = audio.ctx.currentTime;
  [523, 659, 784, 1047].forEach((freq, i) => {
    beep(audio, freq, now + i * 0.13, 0.3);
  });
}
