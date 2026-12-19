// Synthesised sound: a puttering engine, wind rush, ring chimes and the
// occasional thump. No audio files, everything is oscillators and noise,
// and every call is safe before the browser allows sound to start.
export function createAudio() {
  let ctx = null, master = null, engine = null, engineGain = null;
  let windGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return true; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);

      // Engine: a low sawtooth through a muffling filter.
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 62;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 420;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engine.connect(filter).connect(engineGain).connect(master);
      engine.start();

      // Wind: looped filtered noise, louder with airspeed.
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer; noise.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass'; band.frequency.value = 700; band.Q.value = 0.6;
      windGain = ctx.createGain(); windGain.gain.value = 0;
      noise.connect(band).connect(windGain).connect(master);
      noise.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function tone(freq, at, dur, gain, type = 'sine') {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(0, ctx.currentTime + at);
    g.gain.linearRampToValueAtTime(gain, ctx.currentTime + at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + dur);
    osc.connect(g).connect(master);
    osc.start(ctx.currentTime + at);
    osc.stop(ctx.currentTime + at + dur + 0.05);
  }

  return {
    get muted() { return muted; },
    // Call from a user gesture (Enter / click) so the browser allows it.
    start() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    // Per-frame engine and wind levels from the flight state.
    update(plane, flying) {
      if (!ctx || !engine) return;
      const t = ctx.currentTime;
      const rpm = flying ? 0.35 + plane.throttle * 0.85 : 0;
      engine.frequency.setTargetAtTime(48 + rpm * 74, t, 0.08);
      engineGain.gain.setTargetAtTime(flying && plane.fuel > 0 ? 0.05 + plane.throttle * 0.075 : 0, t, 0.1);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.16, plane.speedKt / 900) : 0, t, 0.15);
    },
    chime(kind) {
      if (!ensure()) return;
      if (kind === 'perfect') { tone(880, 0, 0.35, 0.16); tone(1318, 0.09, 0.45, 0.16); tone(1760, 0.18, 0.55, 0.12); }
      else if (kind === 'parcel') { tone(1046, 0, 0.3, 0.14, 'triangle'); tone(1568, 0.08, 0.4, 0.12, 'triangle'); }
      else { tone(740, 0, 0.3, 0.14); tone(1108, 0.09, 0.4, 0.12); }
    },
    thud(hard) {
      if (!ensure()) return;
      tone(hard ? 58 : 82, 0, 0.5, 0.3, 'sine');
      tone(41, 0.02, 0.7, 0.22, 'triangle');
    },
    stallHorn(on) {
      if (on && ensure()) tone(392, 0, 0.18, 0.05, 'square');
    },
  };
}
