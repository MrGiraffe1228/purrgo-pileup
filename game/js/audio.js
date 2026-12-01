/* Purrgo Pileup — audio.js
 * All sound is synthesised with WebAudio, so there are no audio files.
 * Aim: springy, soft and a bit silly. Every sound gets a little random pitch
 * so repeats don't sound copy-pasted. No square-wave chiptune beeps.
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
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    master.connect(comp);
    comp.connect(ac.destination);
    sfxBus = ac.createGain();
    sfxBus.gain.value = 0.7;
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
    musBus.gain.setTargetAtTime(st.music ? 0.09 : 0, ac.currentTime, 0.2);
  }

  const rv = (amt) => 1 + (Math.random() - 0.5) * (amt || 0.1);
  const T = (delay) => ac.currentTime + (delay || 0);

  function env(g, t0, att, vol, dur) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }

  // plain tone with an optional pitch glide
  function tone(type, f0, f1, dur, vol, o) {
    if (!ac) return;
    o = o || {};
    const t0 = T(o.delay);
    const n = ac.createOscillator();
    n.type = type;
    n.frequency.setValueAtTime(f0, t0);
    if (f1) n.frequency.exponentialRampToValueAtTime(f1, t0 + dur * (o.bend || 1));
    const g = ac.createGain();
    env(g, t0, o.att || 0.005, vol, dur);
    let out = n;
    if (o.lp) {
      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      n.connect(f);
      out = f;
    }
    out.connect(g);
    g.connect(o.bus || sfxBus);
    n.start(t0);
    n.stop(t0 + dur + 0.05);
  }

  // a spring: pitch drops into a wobble that dies away, like a doorstop spring
  function spring(f0, f1, dur, vol, wobHz, wobDepth, delay) {
    if (!ac) return;
    const t0 = T(delay);
    const n = ac.createOscillator();
    n.type = 'sine';
    n.frequency.setValueAtTime(f0, t0);
    n.frequency.exponentialRampToValueAtTime(f1, t0 + 0.06);
    const lfo = ac.createOscillator();
    lfo.frequency.value = wobHz;
    const lg = ac.createGain();
    lg.gain.setValueAtTime(wobDepth, t0);
    lg.gain.exponentialRampToValueAtTime(0.5, t0 + dur);
    lfo.connect(lg);
    lg.connect(n.frequency);
    const g = ac.createGain();
    env(g, t0, 0.004, vol, dur);
    n.connect(g);
    g.connect(sfxBus);
    n.start(t0);
    lfo.start(t0);
    n.stop(t0 + dur + 0.05);
    lfo.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, type, f0, f1, o) {
    if (!ac) return;
    o = o || {};
    const t0 = T(o.delay);
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t0);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    f.Q.value = o.q || 0.8;
    const g = ac.createGain();
    env(g, t0, o.att || 0.004, vol, dur);
    src.connect(f);
    f.connect(g);
    g.connect(o.bus || sfxBus);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.05);
  }

  // soft kalimba-ish pluck
  function pluck(f, dur, vol, delay, bus) {
    if (!ac) return;
    const t0 = T(delay);
    for (const [mul, v] of [
      [1, 1],
      [2.76, 0.18],
    ]) {
      const n = ac.createOscillator();
      n.type = 'sine';
      n.frequency.value = f * mul;
      const g = ac.createGain();
      env(g, t0, 0.003, vol * v, dur / mul);
      n.connect(g);
      g.connect(bus || sfxBus);
      n.start(t0);
      n.stop(t0 + dur + 0.05);
    }
  }

  // a little synthesised mew. mood: 1 = happy (rises), -1 = sad (falls)
  function mew(mood, vol, delay, len) {
    if (!ac) return;
    const t0 = T(delay);
    const d = len || 0.3;
    const base = 520 * rv(0.12);
    const n = ac.createOscillator();
    n.type = 'sawtooth';
    n.frequency.setValueAtTime(base, t0);
    n.frequency.linearRampToValueAtTime(base * (mood > 0 ? 1.55 : 1.4), t0 + d * 0.3);
    n.frequency.exponentialRampToValueAtTime(base * (mood > 0 ? 1.2 : 0.72), t0 + d);
    const vib = ac.createOscillator();
    vib.frequency.value = 6;
    const vg = ac.createGain();
    vg.gain.value = 9;
    vib.connect(vg);
    vg.connect(n.frequency);
    const f1 = ac.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 3;
    f1.frequency.setValueAtTime(900, t0);
    f1.frequency.linearRampToValueAtTime(1500, t0 + d * 0.35);
    f1.frequency.linearRampToValueAtTime(850, t0 + d);
    const f2 = ac.createBiquadFilter();
    f2.type = 'lowpass';
    f2.frequency.value = 2600;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.04);
    g.gain.setValueAtTime(vol, t0 + d * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    n.connect(f1);
    f1.connect(f2);
    f2.connect(g);
    g.connect(sfxBus);
    n.start(t0);
    vib.start(t0);
    n.stop(t0 + d + 0.05);
    vib.stop(t0 + d + 0.05);
  }

  const sfx = {
    boing(p) {
      p = p || 0;
      const r = rv(0.12);
      tone('sine', 120 * r, 55, 0.09, 0.26);
      spring(300 * r * (1 - 0.18 * p), 200 * r * (1 - 0.15 * p), 0.22 + 0.16 * p, 0.1 + 0.05 * p, 13 * rv(), 30 + 35 * p);
    },
    super(p) {
      sfx.boing(0.7 + 0.3 * (p || 0));
      noise(0.32, 0.07, 'bandpass', 350, 1500, { q: 0.7 });
    },
    catJump() {
      mew(-1, 0.06, 0, 0.26);
      sfx.boing(1);
      noise(0.28, 0.07, 'bandpass', 300, 1300, { q: 0.7 });
    },
    jelly() {
      const r = rv(0.1);
      spring(150 * r, 260 * r, 0.34, 0.16, 9, 60);
      tone('sine', 90 * r, 50, 0.1, 0.2);
    },
    squeak() {
      // bouncing on a flopped cat: a short, grumpy little mrrp
      mew(1, 0.04, 0, 0.13);
    },
    land() {
      noise(0.06, 0.12, 'lowpass', 500, 200);
      tone('sine', 95 * rv(), 50, 0.07, 0.1);
    },
    coin() {
      const r = rv(0.06);
      pluck(1320 * r, 0.35, 0.07);
      pluck(1980 * r, 0.25, 0.035, 0.045);
    },
    bonk() {
      noise(0.05, 0.16, 'bandpass', 1100 * rv(), null, { q: 5 });
      tone('sine', 240 * rv(), 150, 0.07, 0.1);
    },
    wipeout() {
      noise(0.09, 0.2, 'lowpass', 700, 150);
      tone('sine', 140 * rv(), 45, 0.18, 0.22);
      mew(-1, 0.06, 0.08, 0.38);
    },
    flip(n) {
      noise(0.18, 0.05, 'bandpass', 600, 2200, { q: 0.8 });
      const notes = [784, 988, 1175];
      for (let i = 0; i < Math.max(1, n); i++) pluck(notes[i] * rv(0.03), 0.3, 0.06, 0.03 + i * 0.07);
    },
    plop() {
      noise(0.1, 0.15, 'lowpass', 320, 140);
    },
    thud() {
      noise(0.08, 0.13, 'lowpass', 260, 120);
      tone('sine', 70, 45, 0.08, 0.1);
    },
    pop() {
      pluck(880 * rv(0.05), 0.18, 0.05);
    },
    checkpoint() {
      pluck(1046, 0.6, 0.07);
      pluck(1568, 0.5, 0.045, 0.09);
    },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => pluck(f, 0.7, 0.07, i * 0.09));
      mew(1, 0.06, 0.42, 0.34);
    },
    crumble() {
      for (let i = 0; i < 4; i++) noise(0.07, 0.11, 'lowpass', 900 - i * 120, 250, { delay: i * 0.05 });
    },
    click() {
      noise(0.02, 0.07, 'highpass', 3000);
    },
    buy() {
      pluck(1046, 0.4, 0.07);
      pluck(1318, 0.45, 0.06, 0.08);
    },
    nope() {
      tone('sine', 230, 180, 0.13, 0.08);
    },
    whoosh() {
      noise(0.3, 0.08, 'bandpass', 300, 1600, { q: 0.7 });
    },
  };

  // while charging: a low spring-tension hum that tightens as you hold
  function chargeStart() {
    if (!ac || chargeOsc) return;
    chargeOsc = ac.createOscillator();
    chargeOsc.type = 'triangle';
    chargeOsc.frequency.value = 90;
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 600;
    chargeGain = ac.createGain();
    chargeGain.gain.value = 0.0001;
    chargeGain.gain.exponentialRampToValueAtTime(0.04, ac.currentTime + 0.06);
    chargeOsc.connect(f);
    f.connect(chargeGain);
    chargeGain.connect(sfxBus);
    chargeOsc.start();
  }
  function chargeSet(c) {
    if (!chargeOsc) return;
    const shake = c >= 1 ? Math.sin(ac.currentTime * 40) * 8 : 0;
    chargeOsc.frequency.setTargetAtTime(90 + 130 * c + shake, ac.currentTime, 0.03);
  }
  function chargeStop() {
    if (!chargeOsc) return;
    chargeGain.gain.setTargetAtTime(0.0001, ac.currentTime, 0.02);
    chargeOsc.stop(ac.currentTime + 0.1);
    chargeOsc = null;
    chargeGain = null;
  }

  // ---------- gentle music: sparse plucks + soft bass ----------
  const BPM = 92;
  const E = 60 / BPM / 2;
  const _ = null;
  const MEL = [
    12, _, 16, _, 19, _, 16, 14, 12, _, _, _, 9, _, 12, _, 14, _, 16, _, 19, _, 21, 19, 16, _, _, _, 14, _, 12, _,
    16, _, 19, _, 21, _, 19, 16, 14, _, _, _, 12, _, 9, _, 7, _, 9, _, 12, _, 14, 12, 9, _, _, _, 12, _, _, _,
  ];
  const BASS = [0, _, 7, _, 5, _, 7, _, 0, _, 7, _, 9, _, 7, _, 5, _, 9, _, 0, _, 7, _, 5, _, 4, _, 0, _, _, _];
  const ROOTS = [60, 62, 65, 57];
  let step = 0,
    nextT = 0,
    timer = null;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function startMusic() {
    if (timer) return;
    nextT = ac.currentTime + 0.2;
    timer = setInterval(tick, 50);
  }
  function tick() {
    if (!ac) return;
    while (nextT < ac.currentTime + 0.2) {
      const root = ROOTS[st.world] || 60;
      const moon = st.world === 3;
      const delay = Math.max(0, nextT - ac.currentTime);
      const m = MEL[step % MEL.length];
      if (m != null && !(moon && step % 4 === 2)) pluck(mtof(root + m), moon ? 1.4 : 0.8, 0.09, delay, musBus);
      const b = BASS[step % BASS.length];
      if (b != null) tone('sine', mtof(root - 24 + b), null, E * 3, 0.13, { delay, bus: musBus, att: 0.02 });
      step++;
      nextT += moon ? E * 1.25 : E;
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
