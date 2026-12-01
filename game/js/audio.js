/* Purrgo Pileup — audio.js
 * All sound is synthesised with WebAudio: zero audio files, zero download cost.
 */
(function () {
  'use strict';
  const PP = (window.PP = window.PP || {});

  let ac = null,
    master,
    sfxBus,
    musBus,
    noiseBuf;
  const st = { muted: false, music: true, duck: false, world: 0 };
  let chargeOsc = null,
    chargeGain = null;

  function init() {
    if (ac) {
      if (ac.state === 'suspended') ac.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain();
    master.connect(ac.destination);
    sfxBus = ac.createGain();
    sfxBus.gain.value = 0.5;
    sfxBus.connect(master);
    musBus = ac.createGain();
    musBus.gain.value = 0;
    musBus.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    apply();
    startMusic();
  }

  function apply() {
    if (!ac) return;
    const on = !st.muted && !st.duck;
    master.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.02);
    musBus.gain.setTargetAtTime(st.music ? 0.12 : 0, ac.currentTime, 0.15);
  }

  function osc(type, f0, f1, dur, vol, o) {
    if (!ac) return null;
    o = o || {};
    const t0 = ac.currentTime + (o.delay || 0);
    const n = ac.createOscillator();
    n.type = type;
    n.frequency.setValueAtTime(f0, t0);
    if (f1) n.frequency.exponentialRampToValueAtTime(f1, t0 + dur * (o.bend || 1));
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (o.att || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    if (o.vib) {
      const l = ac.createOscillator();
      l.frequency.value = o.vib;
      const lg = ac.createGain();
      lg.gain.value = o.vibDepth || 20;
      l.connect(lg);
      lg.connect(n.frequency);
      l.start(t0);
      l.stop(t0 + dur + 0.05);
    }
    if (o.lp) {
      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      n.connect(f);
      f.connect(g);
    } else n.connect(g);
    g.connect(o.bus || sfxBus);
    n.start(t0);
    n.stop(t0 + dur + 0.05);
    return n;
  }

  function noise(dur, vol, f0, f1, o) {
    if (!ac) return;
    o = o || {};
    const t0 = ac.currentTime + (o.delay || 0);
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(f0, t0);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    f.Q.value = o.q || 1;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(o.bus || sfxBus);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.05);
  }

  const sfx = {
    boing(p) {
      p = p || 0;
      osc('triangle', 210 + 90 * p, 480 + 380 * p, 0.17 + 0.12 * p, 0.32, { vib: 26, vibDepth: 35 + 40 * p });
      osc('sine', 150, 70, 0.07, 0.25);
    },
    super(p) {
      sfx.boing(0.6 + p * 0.4);
      noise(0.35, 0.18, 500, 2600, { q: 0.8 });
    },
    jelly() {
      osc('sine', 180, 620, 0.3, 0.32, { vib: 16, vibDepth: 70 });
      osc('triangle', 360, 900, 0.18, 0.12, { delay: 0.04 });
    },
    squeak() {
      osc('sine', 950, 1500, 0.07, 0.22, { vib: 40, vibDepth: 60 });
      osc('sine', 1500, 1000, 0.09, 0.2, { delay: 0.06, vib: 40, vibDepth: 60 });
    },
    flip(n) {
      [659, 880, 1175].slice(0, Math.max(1, n)).forEach((f, i) => osc('triangle', f, f * 1.5, 0.14, 0.13, { delay: i * 0.06 }));
    },
    land() {
      osc('sine', 170, 70, 0.07, 0.18);
    },
    coin() {
      osc('square', 1046, null, 0.07, 0.09, { lp: 3800 });
      osc('square', 1568, null, 0.18, 0.09, { delay: 0.06, lp: 3800 });
    },
    bonk() {
      osc('triangle', 280, 110, 0.09, 0.28);
      noise(0.06, 0.12, 900, 300);
    },
    wipeout() {
      osc('square', 320, 80, 0.13, 0.2, { lp: 1400 });
      noise(0.12, 0.18, 700, 200);
      osc('sawtooth', 392, 175, 0.65, 0.09, { delay: 0.1, lp: 1000, vib: 7, vibDepth: 16 });
    },
    plop() {
      osc('sine', 520, 180, 0.14, 0.22);
      noise(0.08, 0.1, 600, 250, { type: 'lowpass' });
    },
    thud() {
      osc('sine', 120, 55, 0.1, 0.18);
    },
    pop() {
      osc('sine', 300, 950, 0.09, 0.18);
    },
    checkpoint() {
      [523, 659, 784].forEach((f, i) => osc('square', f, null, 0.12, 0.08, { delay: i * 0.07, lp: 3000 }));
      osc('triangle', 1046, null, 0.35, 0.1, { delay: 0.21 });
    },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => osc('square', f, null, 0.16, 0.09, { delay: i * 0.1, lp: 3200 }));
      [523, 659, 784].forEach((f) => osc('triangle', f, null, 0.8, 0.07, { delay: 0.42 }));
      noise(0.5, 0.06, 6000, 9000, { delay: 0.4, type: 'highpass' });
    },
    crumble() {
      noise(0.3, 0.2, 900, 200, { type: 'lowpass' });
    },
    click() {
      osc('triangle', 660, 990, 0.06, 0.16);
    },
    buy() {
      [784, 988, 1175, 1568].forEach((f, i) => osc('square', f, null, 0.12, 0.07, { delay: i * 0.06, lp: 3500 }));
    },
    nope() {
      osc('square', 220, 160, 0.16, 0.08, { lp: 1200 });
    },
    whoosh() {
      noise(0.3, 0.12, 300, 1800, { q: 0.7 });
    },
  };

  function chargeStart() {
    if (!ac || chargeOsc) return;
    chargeOsc = ac.createOscillator();
    chargeOsc.type = 'triangle';
    chargeOsc.frequency.value = 180;
    chargeGain = ac.createGain();
    chargeGain.gain.value = 0.0001;
    chargeGain.gain.exponentialRampToValueAtTime(0.06, ac.currentTime + 0.05);
    chargeOsc.connect(chargeGain);
    chargeGain.connect(sfxBus);
    chargeOsc.start();
  }
  function chargeSet(c) {
    if (!chargeOsc) return;
    const wob = c >= 1 ? Math.sin(ac.currentTime * 60) * 25 : 0;
    chargeOsc.frequency.setTargetAtTime(180 + 520 * c + wob, ac.currentTime, 0.02);
  }
  function chargeStop() {
    if (!chargeOsc) return;
    const o = chargeOsc,
      g = chargeGain;
    g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.02);
    o.stop(ac.currentTime + 0.1);
    chargeOsc = null;
    chargeGain = null;
  }

  // ---------- tiny bouncy music loop ----------
  const BPM = 126;
  const E = 60 / BPM / 2; // eighth note
  const _ = null;
  const MEL = [
    12, 16, 19, 16, 21, 19, 16, _, 14, 17, 21, 17, 19, _, 14, _, 12, 16, 19, 24, 23, 21, 19, 16, 14, _, 11, 14, 12, _, _, _,
    19, _, 17, 16, 14, _, 12, _, 16, 17, 19, 21, 19, 17, 16, 14, 12, _, 16, _, 19, 21, 24, _, 23, 21, 19, 17, 19, _, _, _,
  ];
  const BASS = [0, 7, 0, 7, 2, 9, 2, 9, 0, 7, 9, 7, 7, 7, 0, _, 5, 12, 5, 12, 0, 7, 0, 7, 9, 4, 9, 4, 7, 7, 7, 7];
  const ROOTS = [60, 62, 65, 57];
  let step = 0,
    nextT = 0,
    timer = null;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function startMusic() {
    if (timer) return;
    nextT = ac.currentTime + 0.1;
    timer = setInterval(tick, 40);
  }
  function tick() {
    if (!ac) return;
    while (nextT < ac.currentTime + 0.15) {
      const root = ROOTS[st.world] || 60;
      const moon = st.world === 3;
      const m = MEL[step % MEL.length];
      const delay = Math.max(0, nextT - ac.currentTime);
      if (m != null) osc(moon ? 'sine' : 'square', mtof(root + m), null, E * (moon ? 1.6 : 0.85), moon ? 0.12 : 0.07, { delay, bus: musBus, lp: 2200 });
      if (step % 2 === 0) {
        const b = BASS[(step / 2) % BASS.length];
        if (b != null) osc('triangle', mtof(root - 24 + b), null, E * 1.7, 0.16, { delay, bus: musBus });
      } else if (!moon) noise(0.04, 0.035, 8000, null, { delay, bus: musBus, type: 'highpass' });
      step++;
      nextT += E;
    }
  }

  PP.audio = {
    init,
    sfx,
    chargeStart,
    chargeSet,
    chargeStop,
    setMuted(v) {
      st.muted = v;
      apply();
    },
    setMusic(v) {
      st.music = v;
      apply();
    },
    duck(v) {
      st.duck = v;
      apply();
    },
    setWorld(w) {
      st.world = w;
    },
    get muted() {
      return st.muted;
    },
    get music() {
      return st.music;
    },
  };
})();
