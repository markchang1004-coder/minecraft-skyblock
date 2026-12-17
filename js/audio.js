// Procedural Minecraft-inspired Web Audio sound synthesizer (zero external audio files)
window.MC = window.MC || {};

MC.Audio = (function() {
  let ctx = null;
  let enabled = true;
  let noiseBuf = null;

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    if (!noiseBuf && ctx) {
      const len = ctx.sampleRate * 0.5;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return ctx;
  }

  function playNoise({ duration = 0.09, freq = 800, q = 1.2, type = "bandpass", gain = 0.14, pitchRand = 0.15 }) {
    const c = ensureContext();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;

    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * pitchRand;

    const filter = c.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq * (1 + (Math.random() * 2 - 1) * 0.12), now);
    filter.Q.value = q;

    const g = c.createGain();
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(c.destination);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  function playTone({ freq = 240, endFreq = 160, duration = 0.08, wave = "triangle", gain = 0.12 }) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;

    const osc = c.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);

    const g = c.createGain();
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  function playBlock(material = "dirt", action = "break") {
    const mult = action === "step" ? 0.45 : (action === "hit" ? 0.55 : 1.0);
    switch (material) {
      case "grass":
      case "leaves":
        playNoise({ duration: 0.09, freq: 1400, q: 0.9, gain: 0.13 * mult });
        playNoise({ duration: 0.06, freq: 420, q: 1.5, gain: 0.11 * mult });
        break;
      case "dirt":
        playNoise({ duration: 0.09, freq: 520, q: 1.2, gain: 0.16 * mult });
        playTone({ freq: 145, endFreq: 85, duration: 0.06, gain: 0.09 * mult });
        break;
      case "wood":
        playTone({ freq: action === "place" ? 210 : 185, endFreq: 115, duration: 0.075, wave: "triangle", gain: 0.16 * mult });
        playNoise({ duration: 0.05, freq: 950, q: 2.0, gain: 0.09 * mult });
        break;
      case "stone":
        playNoise({ duration: 0.07, freq: 1850, q: 2.2, gain: 0.14 * mult });
        playTone({ freq: 320, endFreq: 160, duration: 0.05, wave: "square", gain: 0.05 * mult });
        break;
      case "glass":
        playTone({ freq: 2100 + Math.random() * 600, endFreq: 1300, duration: 0.09, wave: "sine", gain: 0.1 * mult });
        playNoise({ duration: 0.11, freq: 4200, q: 1.4, type: "highpass", gain: 0.12 * mult });
        break;
      case "water":
        playNoise({ duration: 0.16, freq: 720, q: 0.8, gain: 0.14 * mult });
        playTone({ freq: 380, endFreq: 210, duration: 0.12, wave: "sine", gain: 0.06 * mult });
        break;
      default:
        playNoise({ duration: 0.08, freq: 650, gain: 0.13 * mult });
    }
  }

  function playFizz() {
    playNoise({ duration: 0.28, freq: 3200, q: 0.9, type: "highpass", gain: 0.14 });
    playNoise({ duration: 0.22, freq: 1200, q: 1.2, gain: 0.09 });
  }

  function playClick() {
    playTone({ freq: 640, endFreq: 480, duration: 0.035, wave: "square", gain: 0.05 });
  }

  function playPop() {
    playTone({ freq: 480, endFreq: 860, duration: 0.06, wave: "sine", gain: 0.08 });
  }

  function playChest(open) {
    playTone({ freq: open ? 180 : 240, endFreq: open ? 260 : 150, duration: 0.12, wave: "triangle", gain: 0.1 });
    playNoise({ duration: 0.08, freq: 700, q: 1.5, gain: 0.07 });
  }

  return {
    get enabled() { return enabled; },
    setEnabled(v) { enabled = !!v; },
    playBlock,
    playFizz,
    playClick,
    playPop,
    playChest
  };
})();
