/* Purrgo Pileup — art.js
 * Everything is drawn in code: flat colours, thin ink lines, slightly
 * wobbly edges and a paper grain on top. No image files.
 */
(function () {
  'use strict';
  const PP = (window.PP = window.PP || {});

  const INK = '#26304A';
  const PAPER = '#F6EEDF';
  const COL = {
    ink: INK,
    paper: PAPER,
    orange: '#EE8A3C',
    orangeD: '#C9642A',
    cream: '#FBE7C8',
    pink: '#EFA3B4',
    teal: '#4BA8A0',
    mustard: '#E9B949',
    red: '#DA4B3F',
    box: '#D9A86A',
    boxD: '#B5834B',
  };
  const PALETTE = [COL.orange, COL.teal, COL.mustard, COL.pink, COL.red];

  // ---------- helpers ----------
  function rr(c, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function ell(c, x, y, rx, ry, rot) {
    c.beginPath();
    c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot || 0, 0, Math.PI * 2);
  }
  function line(c, x1, y1, x2, y2) {
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
  }
  function hash(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  }
  function mod(a, b) {
    return ((a % b) + b) % b;
  }
  function spark(c, x, y, r, rot) {
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const rr2 = i % 2 ? r * 0.28 : r;
      const a = rot + (i * Math.PI) / 4;
      c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2);
    }
    c.closePath();
  }
  function heart(c, x, y, s) {
    c.beginPath();
    c.moveTo(x, y + s * 0.35);
    c.bezierCurveTo(x - s, y - s * 0.3, x - s * 0.45, y - s, x, y - s * 0.45);
    c.bezierCurveTo(x + s * 0.45, y - s, x + s, y - s * 0.3, x, y + s * 0.35);
    c.closePath();
  }

  // Rounded rect with slightly uneven, hand-cut edges. Stable per seed.
  function wobPath(c, x, y, w, h, r, seed, amp) {
    amp = amp == null ? 1.2 : amp;
    r = Math.min(r, w / 2, h / 2);
    const pts = [];
    let k = 0;
    const edge = (x1, y1, x2, y2, nx, ny) => {
      const len = Math.hypot(x2 - x1, y2 - y1);
      const n = Math.max(1, Math.round(len / 20));
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const j = (hash(seed + k++ * 1.37) - 0.5) * 2 * amp;
        pts.push(x1 + (x2 - x1) * u + nx * j, y1 + (y2 - y1) * u + ny * j);
      }
    };
    const corner = (cx, cy, a0) => {
      for (let i = 0; i < 3; i++) {
        const a = a0 + (i / 3) * (Math.PI / 2);
        pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
    };
    edge(x + r, y, x + w - r, y, 0, -1);
    corner(x + w - r, y + r, -Math.PI / 2);
    edge(x + w, y + r, x + w, y + h - r, 1, 0);
    corner(x + w - r, y + h - r, 0);
    edge(x + w - r, y + h, x + r, y + h, 0, 1);
    corner(x + r, y + h - r, Math.PI / 2);
    edge(x, y + h - r, x, y + r, -1, 0);
    corner(x + r, y + r, Math.PI);
    c.beginPath();
    c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
  }

  // paper grain, one pattern per canvas context
  const grainCache = new WeakMap();
  function drawGrain(c, x, y, w, h) {
    let pat = grainCache.get(c);
    if (!pat) {
      const g = document.createElement('canvas');
      g.width = g.height = 160;
      const gx = g.getContext('2d');
      const id = gx.createImageData(160, 160);
      for (let i = 0; i < id.data.length; i += 4) {
        const dark = Math.random() < 0.55;
        id.data[i] = id.data[i + 1] = id.data[i + 2] = dark ? 38 : 255;
        id.data[i + 3] = Math.random() * (dark ? 20 : 26);
      }
      gx.putImageData(id, 0, 0);
      pat = c.createPattern(g, 'repeat');
      grainCache.set(c, pat);
    }
    c.save();
    c.fillStyle = pat;
    c.fillRect(x, y, w, h);
    c.restore();
  }

  // ---------- Pip ----------
  // 'p2' is only for player 2 in the local race, so the two cats can be told apart.
  const SKINS = [
    { id: 'pip', body: '#EE8A3C', dark: '#C9642A', cream: '#FBE7C8' },
    { id: 'p2', body: '#98A2B6', dark: '#6F7A92', cream: '#EEF0F5' },
  ];
  const skinById = (id) => SKINS.find((s) => s.id === id) || SKINS[0];
  const TRAILS = [
    { id: 'none', name: 'none', cost: 0 },
    { id: 'sparkle', name: 'sparkles', cost: 20 },
    { id: 'hearts', name: 'hearts', cost: 35 },
    { id: 'fish', name: 'fish', cost: 50 },
    { id: 'fire', name: 'fire', cost: 70 },
    { id: 'rainbow', name: 'stripes', ad: 2 },
  ];

  function drawCat(c, sk, o, t) {
    const lw = 2.2;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    // tail
    const w = Math.sin(t * 3.5) * 2.5 + (o.sway || 0) * 16;
    c.beginPath();
    c.moveTo(10, 9);
    c.bezierCurveTo(23, 11, 28 + w * 0.3, 0, 22 + w, -11);
    c.strokeStyle = INK;
    c.lineWidth = 7.4;
    c.stroke();
    c.strokeStyle = sk.body;
    c.lineWidth = 3.6;
    c.stroke();
    // ears
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * 15.5, -5);
      c.quadraticCurveTo(s * 16, -18, s * 12.5, -24.5);
      c.quadraticCurveTo(s * 7, -19, s * 3.5, -15);
      c.closePath();
      c.fillStyle = sk.body;
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = lw;
      c.stroke();
      c.beginPath();
      c.moveTo(s * 13, -10);
      c.quadraticCurveTo(s * 13.4, -17, s * 12, -20.5);
      c.quadraticCurveTo(s * 8.6, -17, s * 6.5, -15);
      c.closePath();
      c.fillStyle = COL.pink;
      c.fill();
    }
    // body
    ell(c, 0, 0, 16.5, 16.5);
    c.fillStyle = sk.body;
    c.fill();
    c.save();
    ell(c, 0, 0, 16.5, 16.5);
    c.clip();
    c.fillStyle = sk.cream;
    ell(c, 0, 13, 9, 7);
    c.fill();
    c.strokeStyle = sk.dark;
    c.lineWidth = 2;
    line(c, 0, -16.5, 0, -12.5);
    line(c, -4.6, -15.6, -3.9, -12.3);
    line(c, 4.6, -15.6, 3.9, -12.3);
    c.restore();
    ell(c, 0, 0, 16.5, 16.5);
    c.strokeStyle = INK;
    c.lineWidth = lw;
    c.stroke();
    drawFace(c, sk, o, t);
  }

  function drawFace(c, sk, o, t) {
    let eyes = o.eyes || 'open';
    const mouth = o.mouth || 'smile';
    if (eyes === 'open' && !o.noBlink && mod(t * 0.8 + (o.seed || 0), 3.6) < 0.12) eyes = 'blink';
    const lx = (o.look || 0) * 1.6,
      ly = (o.lookY || 0) * 1.2;
    c.strokeStyle = INK;
    c.fillStyle = INK;
    c.lineCap = 'round';
    c.lineWidth = 1.8;
    for (const s of [-1, 1]) {
      const x = s * 5.8 + lx,
        y = -2.5 + ly;
      if (eyes === 'open') {
        ell(c, x, y, 2.1, 2.9);
        c.fill();
      } else if (eyes === 'wide') {
        ell(c, x, y, 3.3, 3.6);
        c.fillStyle = PAPER;
        c.fill();
        c.lineWidth = 1.4;
        c.stroke();
        c.fillStyle = INK;
        ell(c, x, y + 0.4, 1.3, 1.5);
        c.fill();
        c.lineWidth = 1.8;
      } else if (eyes === 'blink') {
        line(c, x - 2.2, y + 0.4, x + 2.2, y + 0.4);
      } else if (eyes === 'happy') {
        c.beginPath();
        c.moveTo(x - 2.6, y + 1.2);
        c.quadraticCurveTo(x, y - 3, x + 2.6, y + 1.2);
        c.stroke();
      } else if (eyes === 'squint') {
        c.beginPath();
        c.moveTo(x + s * 2.4, y - 2.3);
        c.lineTo(x - s * 1.8, y);
        c.lineTo(x + s * 2.4, y + 2.3);
        c.stroke();
      } else if (eyes === 'x') {
        line(c, x - 2.2, y - 2.2, x + 2.2, y + 2.2);
        line(c, x + 2.2, y - 2.2, x - 2.2, y + 2.2);
      }
    }
    // nose
    c.beginPath();
    c.moveTo(-1.6 + lx * 0.6, 2.4);
    c.lineTo(1.6 + lx * 0.6, 2.4);
    c.lineTo(lx * 0.6, 4);
    c.closePath();
    c.fillStyle = COL.pink;
    c.fill();
    // mouth
    const mx = lx * 0.6;
    c.lineWidth = 1.4;
    c.fillStyle = INK;
    const w = () => {
      c.beginPath();
      c.moveTo(mx - 2.8, 5);
      c.quadraticCurveTo(mx - 1.4, 6.8, mx, 5);
      c.quadraticCurveTo(mx + 1.4, 6.8, mx + 2.8, 5);
      c.stroke();
    };
    if (mouth === 'smile') w();
    else if (mouth === 'open') {
      ell(c, mx, 6.4, 2.2, 1.9);
      c.fill();
    } else if (mouth === 'o') {
      ell(c, mx, 6.3, 1.2, 1.6);
      c.fill();
    } else if (mouth === 'grit') line(c, mx - 2.6, 6, mx + 2.6, 6);
    else if (mouth === 'tongue') {
      w();
      ell(c, mx + 0.8, 7.4, 1.3, 1.8);
      c.fillStyle = COL.pink;
      c.fill();
    } else if (mouth === 'wobble') {
      c.beginPath();
      c.moveTo(mx - 3, 6);
      c.quadraticCurveTo(mx - 1.5, 4.6, mx, 6);
      c.quadraticCurveTo(mx + 1.5, 7.4, mx + 3, 6);
      c.stroke();
    }
    // whiskers
    c.globalAlpha *= 0.55;
    c.lineWidth = 1;
    for (const s of [-1, 1]) {
      line(c, s * 8, 3.6, s * 15.5, 2.6);
      line(c, s * 8, 5.6, s * 15, 6.8);
    }
    c.globalAlpha /= 0.55;
  }

  /**
   * Pip on the pogo stick. Body centre at (x, y); the pogo tip is 40px below
   * the body centre (minus comp) along the stick, rotated by ang.
   */
  function drawPip(c, o) {
    const sk = typeof o.skin === 'string' ? skinById(o.skin) : o.skin || SKINS[0];
    const t = o.t || 0;
    c.save();
    c.translate(o.x, o.y);
    if (o.ang) c.rotate(o.ang);
    const S = o.scale || 1;
    if (S !== 1) c.scale(S, S);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const comp = o.comp || 0;
    const tipY = (o.len || 60) - comp;
    if (!o.noStick) {
      // long shaft from the handlebar down past the foot pegs, spring near the bottom
      const sb = Math.max(26, tipY - 22);
      c.strokeStyle = INK;
      c.lineWidth = 4.4;
      line(c, 0, -4, 0, sb);
      c.strokeStyle = COL.red;
      c.lineWidth = 2;
      line(c, 0, -4, 0, sb);
      const y0 = sb + 1,
        y1 = tipY - 6;
      c.beginPath();
      c.moveTo(0, y0);
      for (let i = 1; i <= 8; i++) c.lineTo(i % 2 ? 3.8 : -3.8, y0 + ((y1 - y0) * i) / 8);
      c.lineTo(0, y1);
      c.strokeStyle = INK;
      c.lineWidth = 1.8;
      c.stroke();
      rr(c, -3.6, y1 - 1, 7.2, tipY - y1 + 1, 3);
      c.fillStyle = INK;
      c.fill();
      c.lineWidth = 3.4;
      line(c, -11, 22.5, 11, 22.5);
      // back paws on the pegs
      c.fillStyle = sk.cream;
      c.lineWidth = 1.8;
      for (const s of [-1, 1]) {
        ell(c, s * 7, 19.6, 4.4, 3.1);
        c.fill();
        c.stroke();
      }
      // handlebar sits behind the body
      c.lineWidth = 3.4;
      line(c, -21 * (o.sx || 1), 10, 21 * (o.sx || 1), 10);
    }
    c.save();
    c.translate(0, 17);
    c.scale(o.sx || 1, o.sy || 1);
    c.translate(0, -17);
    drawCat(c, sk, o, t);
    c.restore();
    if (!o.noStick) {
      c.fillStyle = sk.cream;
      c.strokeStyle = INK;
      c.lineWidth = 1.8;
      for (const s of [-1, 1]) {
        ell(c, s * 19 * (o.sx || 1), 10, 4.1, 3.9);
        c.fill();
        c.stroke();
      }
    }
    c.restore();
  }

  // a wiped-out Pip lying on its side
  function drawFlop(c, f, t) {
    drawPip(c, {
      x: f.x + f.w / 2,
      y: f.y + f.h / 2 + 1,
      ang: f.rot,
      skin: f.skin,
      noStick: true,
      eyes: 'x',
      mouth: 'tongue',
      t: t + (f.seed || 0),
      sx: 1 + (f.squash || 0) * 0.25,
      sy: 1 - (f.squash || 0) * 0.22,
      scale: 0.9,
    });
  }

  // the pogo stick on its own (flies off on a wipeout)
  function drawStick(c, x, y, rot) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.lineCap = 'round';
    c.strokeStyle = INK;
    c.lineWidth = 4.4;
    line(c, 0, -34, 0, 16);
    line(c, -14, -28, 14, -28);
    line(c, -10, 0, 10, 0);
    c.strokeStyle = COL.red;
    c.lineWidth = 2;
    line(c, 0, -34, 0, 16);
    c.strokeStyle = INK;
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(0, 17);
    for (let i = 1; i <= 8; i++) c.lineTo(i % 2 ? 3.8 : -3.8, 17 + i * 1.6);
    c.stroke();
    rr(c, -3.6, 30, 7.2, 7, 3);
    c.fillStyle = INK;
    c.fill();
    c.restore();
  }

  // ---------- worlds ----------
  const THEMES = [
    { name: 'meadow', sky: '#C4E4DA', far: '#ABD5C9', near: '#95C9BA', cloud: '#E3F2EC', top: '#7DB46A', body: '#E9CDA3', dark: '#D4B184', music: 0 },
    { name: 'breeze', sky: '#D6DCF0', far: '#C3C9E8', near: '#AFB6DF', cloud: '#EDEFF8', top: '#93BE78', body: '#CBBDE5', dark: '#B3A2D7', music: 1 },
    { name: 'candy', sky: '#F5DADF', far: '#EFC7CF', near: '#E8B2C0', cloud: '#FBEEF0', top: '#FFF6EF', body: '#E6B57D', dark: '#CF9A5F', music: 2 },
    { name: 'moon', sky: '#2A3050', far: '#343B60', near: '#404873', cloud: 'rgba(255,255,255,.05)', top: '#D7DAEA', body: '#9DA3C1', dark: '#8389A8', night: true, gravity: 0.55, music: 3 },
  ];

  function seedOf(s) {
    return (s.x0 || s.x) * 0.31 + (s.y0 || s.y) * 0.17;
  }

  function drawGround(c, s, th) {
    const seed = seedOf(s);
    const r = Math.min(7, s.h / 2);
    wobPath(c, s.x, s.y, s.w, s.h, r, seed);
    c.fillStyle = s.kind === 'mover' ? COL.teal : th.body;
    c.fill();
    c.save();
    wobPath(c, s.x, s.y, s.w, s.h, r, seed);
    c.clip();
    if (s.kind !== 'mover') {
      c.fillStyle = th.top;
      c.beginPath();
      c.moveTo(s.x - 2, s.y - 2);
      c.lineTo(s.x + s.w + 2, s.y - 2);
      c.lineTo(s.x + s.w + 2, s.y + 8);
      for (let x = s.x + s.w; x >= s.x - 12; x -= 12) c.lineTo(x, s.y + 8 + (hash(seed + x * 0.1) - 0.5) * 3);
      c.closePath();
      c.fill();
    }
    c.fillStyle = s.kind === 'mover' ? '#3B8C85' : th.dark;
    c.fillRect(s.x, s.y + s.h - Math.min(6, s.h * 0.25), s.w, 10);
    if (s.h > 26) {
      c.strokeStyle = 'rgba(38,48,74,.2)';
      c.lineWidth = 1.4;
      const n = Math.floor(s.w / 55);
      for (let i = 0; i < n; i++) {
        const x = s.x + 14 + hash(seed + i * 3.1) * (s.w - 28);
        const y = s.y + 18 + hash(seed + i * 7.7) * Math.max(0, s.h - 28);
        line(c, x, y, x + 5, y - 4);
        line(c, x + 4, y + 1, x + 9, y - 3);
      }
    }
    c.restore();
    wobPath(c, s.x, s.y, s.w, s.h, r, seed);
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.stroke();
    if (s.kind === 'mover') {
      const m = s.move;
      const cx = s.x + s.w / 2,
        cy = s.y + s.h / 2 + 1;
      c.strokeStyle = PAPER;
      c.lineWidth = 2;
      if (Math.abs(m.dx) > Math.abs(m.dy)) {
        line(c, cx - 12, cy, cx - 6, cy - 4);
        line(c, cx - 12, cy, cx - 6, cy + 4);
        line(c, cx + 12, cy, cx + 6, cy - 4);
        line(c, cx + 12, cy, cx + 6, cy + 4);
      } else {
        line(c, cx, cy - 7, cx - 4, cy - 2);
        line(c, cx, cy - 7, cx + 4, cy - 2);
        line(c, cx, cy + 7, cx - 4, cy + 2);
        line(c, cx, cy + 7, cx + 4, cy + 2);
      }
    }
  }

  function drawCrumble(c, s, t) {
    const cr = s.crumble;
    const ox = cr.state === 'shake' ? Math.sin(t * 90) * 1.8 * (0.4 + cr.t) : 0;
    const pop = s.popT > 0 ? 1 + Math.sin(s.popT * 12) * s.popT * 0.2 : 1;
    const seed = seedOf(s);
    c.save();
    c.translate(s.x + s.w / 2 + ox, s.y + s.h / 2);
    c.scale(pop, pop);
    c.translate(-(s.x + s.w / 2), -(s.y + s.h / 2));
    wobPath(c, s.x, s.y, s.w, s.h, 6, seed);
    c.fillStyle = '#E8C98F';
    c.fill();
    c.fillStyle = 'rgba(38,48,74,.28)';
    for (let i = 0; i < Math.floor(s.w / 22); i++) {
      ell(c, s.x + 11 + i * 22, s.y + s.h / 2, 1.8, 1.8);
      c.fill();
    }
    c.strokeStyle = INK;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(s.x + s.w * 0.34, s.y + 1);
    c.lineTo(s.x + s.w * 0.4, s.y + s.h * 0.5);
    c.lineTo(s.x + s.w * 0.33, s.y + s.h - 2);
    c.stroke();
    wobPath(c, s.x, s.y, s.w, s.h, 6, seed);
    c.setLineDash([6, 4]);
    c.lineWidth = 2;
    c.stroke();
    c.setLineDash([]);
    c.restore();
  }

  function drawIce(c, s) {
    const seed = seedOf(s);
    wobPath(c, s.x, s.y, s.w, s.h, 6, seed);
    c.fillStyle = '#CDE9F0';
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = '#F4FBFD';
    c.fillRect(s.x, s.y, s.w, 7);
    c.strokeStyle = 'rgba(255,255,255,.9)';
    c.lineWidth = 3;
    for (let i = 0; i < s.w / 60; i++) {
      const x = s.x + 20 + i * 60;
      line(c, x, s.y + s.h - 5, x + 12, s.y + 11);
    }
    c.restore();
    wobPath(c, s.x, s.y, s.w, s.h, 6, seed);
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.stroke();
  }

  function drawJelly(c, s, t) {
    const sq = s.squash || 0;
    const wob = Math.sin(t * 30) * sq;
    c.save();
    c.translate(s.x + s.w / 2, s.y + s.h);
    c.scale(1 + sq * 0.2 + wob * 0.05, 1 - sq * 0.35 - wob * 0.07);
    c.translate(-s.w / 2, -s.h);
    wobPath(c, 0, 0, s.w, s.h, 11, seedOf(s));
    c.fillStyle = COL.pink;
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = '#F6C6D0';
    c.fillRect(0, 0, s.w, 8);
    c.restore();
    wobPath(c, 0, 0, s.w, s.h, 11, seedOf(s));
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.stroke();
    c.restore();
  }

  function drawFanBase(c, s, t) {
    rr(c, s.x, s.y, s.w, s.h, 5);
    c.fillStyle = '#8E96AE';
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.stroke();
    c.lineWidth = 1.4;
    for (let i = 1; i < 6; i++) line(c, s.x + (s.w * i) / 6, s.y + 5, s.x + (s.w * i) / 6, s.y + s.h - 4);
    const cx = s.x + s.w / 2;
    c.fillStyle = PAPER;
    for (let k = 0; k < 3; k++) {
      const bx = Math.cos(t * 22 + k * 2.094) * s.w * 0.34;
      ell(c, cx + bx / 2, s.y - 2, Math.abs(bx) / 2 + 2.5, 2.6);
      c.fill();
      c.lineWidth = 1.4;
      c.stroke();
    }
  }

  function drawFanWind(c, fz, t, night) {
    const n = Math.max(3, Math.round(fz.w / 28));
    c.strokeStyle = night ? 'rgba(255,255,255,.22)' : 'rgba(38,48,74,.16)';
    c.lineWidth = 1.6;
    c.lineCap = 'round';
    for (let i = 0; i < n * 2; i++) {
      const lane = fz.x + ((i % n) + 0.5) * (fz.w / n);
      const prog = mod(t * 0.9 + hash(i * 1.3), 1);
      const yy = fz.y + fz.h - prog * fz.h;
      c.beginPath();
      c.moveTo(lane + Math.sin(yy * 0.05) * 3, yy);
      c.quadraticCurveTo(lane + 4, yy - 10, lane + Math.sin((yy - 20) * 0.05) * 3, yy - 20);
      c.stroke();
    }
  }

  function drawSpikes(c, sp) {
    const n = Math.max(1, Math.round(sp.w / 16));
    const tw = sp.w / n;
    c.fillStyle = INK;
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const x0 = sp.x + i * tw;
      c.moveTo(x0 + 1, sp.y + sp.h);
      c.lineTo(x0 + tw / 2, sp.y + 2);
      c.lineTo(x0 + tw - 1, sp.y + sp.h);
    }
    c.fill();
  }

  function drawSaw(c, sw, t) {
    c.save();
    c.translate(sw.x, sw.y);
    c.rotate(t * 8);
    c.beginPath();
    const n = 12;
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 ? sw.r - 6 : sw.r;
      const a = (i * Math.PI) / n;
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.fillStyle = '#B7BDCD';
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 1.8;
    c.stroke();
    ell(c, 0, 0, sw.r * 0.32, sw.r * 0.32);
    c.fillStyle = INK;
    c.fill();
    c.restore();
  }

  // the collectible: a little fish
  function drawFish(c, x, y, t, scale, col) {
    const s = scale || 1;
    c.save();
    c.translate(x, y + (t ? Math.sin(t * 3 + x * 0.05) * 2 : 0));
    c.scale(s, s);
    c.rotate(t ? Math.sin(t * 2 + x) * 0.12 : 0);
    c.beginPath();
    c.moveTo(-9, 0);
    c.quadraticCurveTo(-2, -7.5, 6, -1.5);
    c.lineTo(11, -6);
    c.lineTo(11, 6);
    c.lineTo(6, 1.5);
    c.quadraticCurveTo(-2, 7.5, -9, 0);
    c.closePath();
    c.fillStyle = col || COL.mustard;
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 1.6;
    c.lineJoin = 'round';
    c.stroke();
    ell(c, -4.5, -1, 1.2, 1.2);
    c.fillStyle = INK;
    c.fill();
    c.restore();
  }

  function drawCheckpoint(c, cp, t) {
    const x = cp.x,
      y = cp.y;
    c.lineCap = 'round';
    c.strokeStyle = INK;
    c.lineWidth = 2.6;
    line(c, x, y, x, y - 62);
    const fy = y - 26 - (cp.raise || 0) * 34;
    const wv = Math.sin(t * 5) * (cp.active ? 2 : 0.6);
    c.beginPath();
    c.moveTo(x + 1, fy - 12);
    c.quadraticCurveTo(x + 13, fy - 9 + wv, x + 24, fy - 6 + wv);
    c.quadraticCurveTo(x + 13, fy - 3 - wv, x + 1, fy);
    c.closePath();
    c.fillStyle = cp.active ? COL.orange : '#D8D0C0';
    c.fill();
    c.lineWidth = 1.8;
    c.stroke();
  }

  // the goal is a cardboard box. Drawn in two passes so Pip can sit inside it.
  const BOX_W = 58,
    BOX_H = 38;
  function drawGoalBack(c, g, t) {
    const x = g.x - BOX_W / 2,
      y = g.y - BOX_H;
    c.lineJoin = 'round';
    // back flap
    c.beginPath();
    c.moveTo(x + 6, y);
    c.lineTo(x + BOX_W - 6, y);
    c.lineTo(x + BOX_W - 10, y - 13);
    c.lineTo(x + 10, y - 13);
    c.closePath();
    c.fillStyle = COL.boxD;
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.stroke();
    // inside
    c.fillStyle = '#7E5A35';
    c.fillRect(x + 2, y - 2, BOX_W - 4, 8);
    void t;
  }
  function drawGoalFront(c, g, t) {
    const x = g.x - BOX_W / 2,
      y = g.y - BOX_H;
    const flap = Math.sin(t * 2) * 0.04;
    c.lineJoin = 'round';
    wobPath(c, x, y, BOX_W, BOX_H, 3, g.x * 0.1, 0.8);
    c.fillStyle = COL.box;
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,.35)';
    c.fillRect(x + BOX_W / 2 - 5, y + 1, 10, BOX_H - 2);
    // side flaps
    for (const s of [-1, 1]) {
      c.save();
      c.translate(s < 0 ? x : x + BOX_W, y);
      c.rotate(s * (0.55 + flap));
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(s * 20, -3);
      c.lineTo(s * 18, -12);
      c.lineTo(0, -10);
      c.closePath();
      c.fillStyle = COL.box;
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 2;
      c.stroke();
      c.restore();
    }
  }

  function drawBackground(c, vx, vy, vw, vh, th, camX, camY, sc, t) {
    c.fillStyle = th.sky;
    c.fillRect(vx, vy, vw, vh);
    if (th.night) {
      c.fillStyle = 'rgba(246,238,223,.8)';
      for (let i = 0; i < 70; i++) {
        const sx = vx + mod(hash(i) * 2000 - camX * 0.03 * sc, vw + 40) - 20;
        const sy = vy + mod(hash(i + 50) * 1400 - camY * 0.03 * sc, vh + 40) - 20;
        const r = hash(i + 3) > 0.85 ? 1.6 : 1;
        ell(c, sx, sy, r, r);
        c.fill();
      }
      const px = vx + vw * 0.8 - camX * 0.01 * sc,
        py = vy + vh * 0.24 - camY * 0.015 * sc;
      const pr = Math.min(vw, vh) * 0.09;
      ell(c, px, py, pr, pr);
      c.fillStyle = '#E9B949';
      c.fill();
      ell(c, px - pr * 0.3, py - pr * 0.1, pr * 0.18, pr * 0.18);
      c.fillStyle = 'rgba(38,48,74,.15)';
      c.fill();
      ell(c, px + pr * 0.35, py + pr * 0.3, pr * 0.12, pr * 0.12);
      c.fill();
    }
    // flat clouds
    for (let i = 0; i < 7; i++) {
      const f = 0.06 + hash(i * 2.2) * 0.1;
      const spanX = vw + 400,
        spanY = vh + 300;
      const cx = vx + mod(hash(i * 7.1) * 3000 - camX * f * sc + t * 5 * (1 + (i % 3)), spanX) - 200;
      const cy = vy + mod(hash(i * 3.3) * 2000 - camY * f * sc, spanY) - 150;
      const cw = (90 + hash(i * 5) * 110) * Math.min(1.4, sc),
        ch = cw * 0.28;
      c.fillStyle = th.cloud;
      rr(c, cx, cy, cw, ch, ch / 2);
      c.fill();
      rr(c, cx + cw * 0.2, cy - ch * 0.45, cw * 0.45, ch, ch / 2);
      c.fill();
    }
    // two layers of hills that sink as you climb
    const base = vy + vh * 0.8 - camY * 0.06 * sc;
    if (base < vy + vh + 60) {
      [th.far, th.near].forEach((col, L) => {
        const off = camX * (0.04 + L * 0.05) * sc;
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(vx, vy + vh + 10);
        for (let x = 0; x <= vw + 24; x += 24) {
          const wx = x + off;
          c.lineTo(vx + x, base + L * 38 + Math.sin(wx * 0.005 + L * 2) * 26 + Math.sin(wx * 0.013 + L) * 10);
        }
        c.lineTo(vx + vw + 24, vy + vh + 10);
        c.closePath();
        c.fill();
      });
    }
  }

  // ---------- particles ----------
  function drawParticle(c, p) {
    const a = Math.max(0, Math.min(1, p.life / p.max));
    c.globalAlpha = p.fade === false ? 1 : a;
    switch (p.type) {
      case 'puff':
        ell(c, p.x, p.y, p.size * (1.4 - a * 0.4), p.size * (1.4 - a * 0.4));
        c.fillStyle = p.color || PAPER;
        c.fill();
        break;
      case 'dot':
        ell(c, p.x, p.y, p.size * a + 0.5, p.size * a + 0.5);
        c.fillStyle = p.color || INK;
        c.fill();
        break;
      case 'spark':
        spark(c, p.x, p.y, p.size, p.rot);
        c.fillStyle = p.color || PAPER;
        c.fill();
        break;
      case 'confetti':
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot);
        c.scale(1, Math.cos(p.rot * 2));
        c.fillStyle = p.color;
        c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        c.restore();
        break;
      case 'heart':
        heart(c, p.x, p.y, p.size);
        c.fillStyle = p.color || COL.pink;
        c.fill();
        break;
      case 'fire': {
        const r = p.size * (0.4 + a * 0.6);
        ell(c, p.x, p.y, r, r);
        c.fillStyle = a > 0.55 ? COL.mustard : a > 0.25 ? COL.orange : COL.red;
        c.fill();
        break;
      }
      case 'fish':
        drawFish(c, p.x, p.y, 0, p.size / 10, p.color);
        break;
      case 'stick':
        drawStick(c, p.x, p.y, p.rot);
        break;
      case 'chunk':
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot);
        rr(c, -p.size / 2, -p.size / 2, p.size, p.size * 0.8, 2);
        c.fillStyle = p.color || '#E8C98F';
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 1.4;
        c.stroke();
        c.restore();
        break;
      case 'ring':
        ell(c, p.x, p.y, p.size * (1.6 - a), p.size * (1.6 - a));
        c.strokeStyle = p.color || INK;
        c.lineWidth = 1.6 * a + 0.4;
        c.stroke();
        break;
    }
    c.globalAlpha = 1;
  }

  // ---------- logo ----------
  function drawLogo(c, cx, cy, size, fontFamily) {
    const words = [
      { text: 'purrgo', fill: COL.orange, s: 1 },
      { text: 'pileup', fill: COL.teal, s: 0.78 },
    ];
    c.save();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    words.forEach((wd, li) => {
      const ls = size * wd.s;
      c.font = '800 ' + ls + 'px ' + fontFamily;
      const chars = [...wd.text];
      const widths = chars.map((ch) => c.measureText(ch).width * 0.94);
      let x = cx - widths.reduce((a, b) => a + b, 0) / 2;
      const y = cy + (li === 0 ? -size * 0.36 : size * 0.5);
      chars.forEach((ch, i) => {
        const w = widths[i];
        const rot = (hash(li * 10 + i * 3.3) - 0.5) * 0.14;
        const dy = (hash(li * 7 + i * 1.9) - 0.5) * ls * 0.06;
        c.save();
        c.translate(x + w / 2, y + dy);
        c.rotate(rot);
        if (li === 0 && i === chars.length - 1) {
          // the o gets cat ears
          for (const s of [-1, 1]) {
            c.beginPath();
            c.moveTo(s * ls * 0.02, -ls * 0.2);
            c.lineTo(s * ls * 0.2, -ls * 0.52);
            c.lineTo(s * ls * 0.31, -ls * 0.1);
            c.closePath();
            c.strokeStyle = INK;
            c.lineWidth = ls * 0.09;
            c.stroke();
            c.fillStyle = wd.fill;
            c.fill();
            c.beginPath();
            c.moveTo(s * ls * 0.11, -ls * 0.22);
            c.lineTo(s * ls * 0.2, -ls * 0.4);
            c.lineTo(s * ls * 0.25, -ls * 0.17);
            c.closePath();
            c.fillStyle = COL.pink;
            c.fill();
          }
        }
        // slightly off-register print shadow
        c.fillStyle = COL.pink;
        c.fillText(ch, ls * 0.045, ls * 0.05);
        c.strokeStyle = INK;
        c.lineWidth = ls * 0.09;
        c.strokeText(ch, 0, 0);
        c.fillStyle = wd.fill;
        c.fillText(ch, 0, 0);
        c.restore();
        x += w;
      });
    });
    c.restore();
  }

  PP.art = {
    INK,
    PAPER,
    COL,
    PALETTE,
    SKINS,
    TRAILS,
    THEMES,
    skinById,
    rr,
    ell,
    hash,
    wobPath,
    drawGrain,
    drawPip,
    drawFlop,
    drawStick,
    drawGround,
    drawCrumble,
    drawIce,
    drawJelly,
    drawFanBase,
    drawFanWind,
    drawSpikes,
    drawSaw,
    drawFish,
    drawCheckpoint,
    drawGoalBack,
    drawGoalFront,
    BOX_W,
    BOX_H,
    drawBackground,
    drawParticle,
    drawLogo,
  };
})();
