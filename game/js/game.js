/* Purrgo Pileup — game.js
 * Pogo physics, camera, rendering, input and the main loop.
 *
 * Controls: left/right spin Pip freely (full 360). The pogo bounces along
 * the stick, so where you point is where you go. Hold jump to charge a big
 * bounce. Land a full flip and your next bounce is boosted.
 */
(function () {
  'use strict';
  const PP = window.PP;
  const A = PP.art,
    AU = PP.audio;
  const FONT = "'Grandstander', 'Trebuchet MS', sans-serif";
  const INK = A.INK,
    PAPER = A.PAPER;
  const QS = new URLSearchParams(location.search);
  const DEV = QS.has('dev');

  // ---------------- save ----------------
  const SAVE_KEY = 'purrgopileup.v2';
  const DEFAULTS = { coins: 0, unlocked: 1, trails: ['none'], trail: 'none', ads: {}, muted: false, music: true, cleared: {}, best: {}, stars: {}, beatGame: false };
  const save = {
    d: JSON.parse(JSON.stringify(DEFAULTS)),
    load() {
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (raw) Object.assign(this.d, JSON.parse(raw));
      } catch (e) {}
    },
    write() {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.d));
      } catch (e) {}
    },
  };
  PP.save = save;

  // ---------------- tuning ----------------
  const C = {
    G: 1900, // gravity (snappier than before, so jumps don't feel floaty)
    BASE: 760, // normal bounce speed (~150px high)
    SUPER: 1300, // fully charged bounce (~445px high)
    JELLY: 1300,
    JELLY_SUPER: 1600,
    FLOP_BOOST: 1.35, // landing on a flopped cat is a trampoline
    CAT_JUMP: 1500, // ↓ kicks your cat off and launches you along the stick (~590px)
    FLIP_MUL: [1, 1.3, 1.5, 1.65], // next-bounce boost for 0/1/2/3 flips
    POWER_CAP: 1700,
    L0: 60, // body centre to pogo tip
    COMP: 12, // spring squish (px)
    R: 14, // body hitbox radius (a bit smaller than it's drawn, so grazes don't count)
    ROT_MAX: 5.8, // top spin speed in the air (rad/s)
    ROT_RAMP: 6, // how fast spin speeds up while you hold a key
    ROT_STOP: 18, // how fast it stops when you let go
    ROT_GROUND: 2.4, // spin speed while the pogo is planted
    TUMBLE: 1.0, // past this angle with no key held, Pip eases back toward upright...
    RIGHTING: 2.2, // ...at this speed (rad/s). Holding a key always overrides it
    PLANT_DOT: 0.12, // stick must point at least this much away from a surface to plant on it
    CHARGE_T: 0.65,
    AUTO_T: 0.06,
    RESPAWN: 0.35,
    CRUMBLE_T: 0.75,
    MAX_FLOPS: 14,
    LIVES: 9, // cats per level
    STEP: 1 / 240, // physics steps (small enough that fast bounces can't skip through thin platforms)
  };

  // ---------------- canvas ----------------
  const cv = document.getElementById('game');
  const ctx = cv.getContext('2d');
  let W = 0,
    H = 0,
    DPR = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------------- state ----------------
  const G = {
    mode: 'solo',
    idx: 0,
    L: null,
    players: [],
    cams: [],
    flops: [],
    parts: [],
    texts: [],
    time: 0,
    rt: 0,
    paused: false,
    hitstop: 0,
    state: 'play',
    flopCount: 0,
    coinCount: 0,
    bannerT: 0,
    winner: -1,
    touchMode: false,
  };

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const wrapAng = (a) => {
    a = a % (Math.PI * 2);
    if (a > Math.PI) a -= Math.PI * 2;
    if (a < -Math.PI) a += Math.PI * 2;
    return a;
  };

  // ---------------- input ----------------
  const keys = {};
  const touch = { l: false, r: false, j: false, f: false };
  let mouseDown = false;
  const MAPS = {
    solo: { l: ['KeyA', 'ArrowLeft'], r: ['KeyD', 'ArrowRight'], j: ['Space', 'KeyW', 'ArrowUp', 'KeyZ'], f: ['KeyS', 'ArrowDown', 'KeyX'] },
    p1: { l: ['KeyA'], r: ['KeyD'], j: ['KeyW', 'Space'], f: ['KeyS'] },
    p2: { l: ['ArrowLeft'], r: ['ArrowRight'], j: ['ArrowUp', 'Enter', 'ShiftRight', 'Numpad0'], f: ['ArrowDown'] },
  };
  const BLOCK = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

  function firstInput() {
    AU.init();
    if (G.L && G.state === 'play' && !G.paused && !(PP.ui && PP.ui.isOpen())) PP.poki.gameplayStart();
  }
  window.addEventListener('keydown', (e) => {
    if (BLOCK.includes(e.code)) e.preventDefault();
    if (PP.ui && PP.ui.isOpen()) return;
    keys[e.code] = true;
    firstInput();
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyP') pause();
    if (e.code === 'KeyR' && G.state === 'play' && !G.paused) restart();
    if (DEV && e.code === 'BracketRight') startLevel(Math.min(PP.levels.length - 1, G.idx + 1), G.mode);
    if (DEV && e.code === 'BracketLeft') startLevel(Math.max(0, G.idx - 1), G.mode);
  });
  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });
  window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
    touch.l = touch.r = touch.j = touch.f = false;
    mouseDown = false;
  });
  cv.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      mouseDown = true;
      firstInput();
    }
  });
  window.addEventListener('mouseup', () => (mouseDown = false));
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });

  function bindTouchButton(id, key) {
    const el = document.getElementById(id);
    if (!el) return;
    const on = (e) => {
      e.preventDefault();
      touch[key] = true;
      el.classList.add('down');
      firstInput();
    };
    const off = (e) => {
      e.preventDefault();
      touch[key] = false;
      el.classList.remove('down');
    };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
  }
  bindTouchButton('tL', 'l');
  bindTouchButton('tR', 'r');
  bindTouchButton('tJ', 'j');
  bindTouchButton('tF', 'f');
  function setTouchMode(v) {
    if (G.touchMode === v) return;
    G.touchMode = v;
    document.body.classList.toggle('touch', v);
  }
  window.addEventListener('touchstart', () => setTouchMode(true), { passive: true });
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) setTouchMode(true);

  function readInput(p) {
    if (G.bot) {
      const r = G.bot(p, G);
      p.input.tilt = r.tilt || 0;
      p.input.jump = !!r.jump;
      p.input.flop = !!r.flop;
      if (!r.jump) p.needRelease = false;
      return;
    }
    const m = MAPS[p.map];
    const k = (a) => a.some((c) => keys[c]);
    let l = k(m.l),
      r = k(m.r),
      j = k(m.j),
      f = k(m.f);
    if (p.map === 'solo') {
      l = l || touch.l;
      r = r || touch.r;
      j = j || touch.j || mouseDown;
      f = f || touch.f;
    }
    p.input.tilt = (r ? 1 : 0) - (l ? 1 : 0);
    p.input.jump = j;
    p.input.flop = f;
    if (!j) p.needRelease = false;
  }

  // ---------------- particles / texts ----------------
  function part(o) {
    if (G.parts.length > 400) G.parts.shift();
    o.max = o.life;
    o.rot = o.rot || 0;
    o.vr = o.vr || 0;
    o.g = o.g || 0;
    G.parts.push(o);
  }
  function puff(x, y, n, col) {
    for (let i = 0; i < n; i++) part({ type: 'puff', x: x + rand(-7, 7), y: y + rand(-3, 3), vx: rand(-80, 80), vy: rand(-50, -10), life: rand(0.22, 0.4), size: rand(3, 6), color: col || PAPER });
  }
  function confetti(x, y, n) {
    for (let i = 0; i < n; i++)
      part({ type: 'confetti', x, y, vx: rand(-320, 320), vy: rand(-620, -220), g: 900, life: rand(0.9, 1.5), size: rand(6, 9), color: A.PALETTE[i % A.PALETTE.length], rot: rand(0, 6), vr: rand(-10, 10) });
  }
  function text(x, y, str, col, size) {
    G.texts.push({ x, y, str, col: col || INK, size: size || 18, life: 1, max: 1 });
  }

  // ---------------- level ----------------
  function makePlayer(i, skin, trail, map) {
    return {
      i,
      map,
      skin,
      trail,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      ang: 0,
      angVel: 0,
      launchAng: 0,
      boost: 0,
      state: 'air',
      on: null,
      face: 'top',
      offs: 0,
      comp: 0,
      charge: 0,
      charging: false,
      plantT: 0,
      slide: 0,
      sx: 1,
      sy: 1,
      cp: null,
      deadT: 0,
      input: { tilt: 0, jump: false, flop: false },
      flopHeld: true,
      needRelease: true,
      flops: 0,
      trailT: 0,
      hist: [],
      bonkT: 0,
      wonT: 0,
      seed: Math.random() * 10,
    };
  }

  function startLevel(idx, mode) {
    mode = mode || 'solo';
    G.mode = mode;
    G.idx = idx;
    const def = PP.levels[idx];
    const b = PP.makeBuilder();
    def.build(b);
    const L = b.out();
    L.def = def;
    L.theme = A.THEMES[def.world];
    L.gravity = L.theme.gravity || 1;
    let minX = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (const s of L.solids) {
      const mdx = s.move ? s.move.dx : 0,
        mdy = s.move ? s.move.dy : 0;
      minX = Math.min(minX, s.x + Math.min(0, mdx));
      maxX = Math.max(maxX, s.x + s.w + Math.max(0, mdx));
      maxY = Math.max(maxY, s.y + s.h + Math.max(0, mdy));
    }
    L.minX = minX - 200;
    L.maxX = maxX + 200;
    L.killY = maxY + 520;
    G.L = L;
    G.flops = [];
    G.parts = [];
    G.texts = [];
    G.time = 0;
    G.state = 'play';
    G.flopCount = 0;
    G.coinCount = 0;
    G.bannerT = 0;
    G.winner = -1;
    G.hitstop = 0;
    G.paused = false;
    G.lives = mode === 'solo' ? C.LIVES : Infinity;
    G.livesMax = C.LIVES;
    AU.setWorld(def.world);
    AU.chargeStop();
    if (mode === 'solo') G.players = [makePlayer(0, 'pip', save.d.trail, 'solo')];
    else G.players = [makePlayer(0, 'pip', save.d.trail, 'p1'), makePlayer(1, 'p2', 'none', 'p2')];
    for (const p of G.players) {
      p.cp = L.cps[0];
      respawn(p, true);
    }
    G.cams = G.players.map((p) => ({ x: p.x, y: p.y - 60, shake: 0, snap: 0 }));
    if (PP.ui) PP.ui.onLevelStart();
  }

  function respawn(p, first) {
    const cp = p.cp;
    const off = G.mode === 'versus' ? (p.i === 0 ? -18 : 18) : 0;
    p.x = cp.x + off;
    p.y = cp.y - C.L0 - 26;
    p.vx = p.vy = 0;
    p.ang = 0;
    p.angVel = 0;
    p.launchAng = 0;
    p.boost = 0;
    p.state = 'air';
    p.on = null;
    p.comp = 0;
    p.charge = 0;
    p.charging = false;
    p.needRelease = true;
    p.flopHeld = true;
    p.hist.length = 0;
    p.sx = 0.7;
    p.sy = 1.3;
    if (!first) {
      puff(p.x, p.y, 6);
      AU.sfx.pop();
      const cam = G.cams[p.i];
      if (cam) cam.snap = 0.35;
    }
  }

  // ---------------- geometry ----------------
  function tipPos(p) {
    const L = C.L0 - p.comp * C.COMP;
    return [p.x - Math.sin(p.ang) * L, p.y + Math.cos(p.ang) * L];
  }
  // a face of a solid: tip position + outward normal
  function faceTip(s, face, offs) {
    switch (face) {
      case 'top':
        return [s.x + offs, s.y, 0, -1];
      case 'bottom':
        return [s.x + offs, s.y + s.h, 0, 1];
      case 'left':
        return [s.x, s.y + offs, -1, 0];
      default:
        return [s.x + s.w, s.y + offs, 1, 0];
    }
  }
  const EDGE = 12; // how far past a corner the pogo tip can still stand
  const faceLen = (s, face) => (face === 'top' || face === 'bottom' ? s.w : s.h);
  function placeOnTip(p) {
    const [tx, ty] = faceTip(p.on, p.face, p.offs);
    const L = C.L0 - p.comp * C.COMP;
    p.x = tx + Math.sin(p.ang) * L;
    p.y = ty - Math.cos(p.ang) * L;
  }
  function circleRect(cx, cy, r, x, y, w, h) {
    const nx = clamp(cx, x, x + w),
      ny = clamp(cy, y, y + h);
    const dx = cx - nx,
      dy = cy - ny;
    return dx * dx + dy * dy < r * r;
  }
  // first solid (level or flop) the body overlaps -> {s, nx, ny, pen}
  function bodyHit(p, skip) {
    const test = (s) => {
      if (s === skip) return null;
      const cx = clamp(p.x, s.x, s.x + s.w),
        cy = clamp(p.y, s.y, s.y + s.h);
      const dx = p.x - cx,
        dy = p.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= C.R * C.R) return null;
      if (d2 < 1e-6) {
        const pl = p.x - s.x,
          pr = s.x + s.w - p.x,
          pt = p.y - s.y,
          pb = s.y + s.h - p.y;
        const m = Math.min(pl, pr, pt, pb);
        if (m === pt) return { s, nx: 0, ny: -1, pen: pt + C.R };
        if (m === pb) return { s, nx: 0, ny: 1, pen: pb + C.R };
        if (m === pl) return { s, nx: -1, ny: 0, pen: pl + C.R };
        return { s, nx: 1, ny: 0, pen: pr + C.R };
      }
      const d = Math.sqrt(d2);
      return { s, nx: dx / d, ny: dy / d, pen: C.R - d };
    };
    for (const s of G.L.solids) {
      if (!s.active) continue;
      const h = test(s);
      if (h) return h;
    }
    for (const f of G.flops) {
      if (!flopSolid(f)) continue;
      const h = test(f);
      if (h) return h;
    }
    return null;
  }

  // a cat you just kicked off is see-through for a moment so it doesn't snag you
  const flopSolid = (f) => !f.removed && !(f.ghostT > 0);

  function solidAt(x, y) {
    for (const s of G.L.solids) if (s.active && x > s.x && x < s.x + s.w && y > s.y && y < s.y + s.h) return s;
    for (const f of G.flops) if (flopSolid(f) && x > f.x && x < f.x + f.w && y > f.y && y < f.y + f.h) return f;
    return null;
  }

  function shaftCollide(p) {
    const L = C.L0 - p.comp * C.COMP;
    for (const u of [0.3, 0.55, 0.75, 0.9, 0.55, 0.9]) {
      const sx = p.x - Math.sin(p.ang) * L * u,
        sy = p.y + Math.cos(p.ang) * L * u;
      const s = solidAt(sx, sy);
      if (!s) continue;
      const dl = sx - s.x,
        dr = s.x + s.w - sx,
        dtp = sy - s.y,
        db = s.y + s.h - sy;
      const m = Math.min(dl, dr, dtp, db);
      const nx = m === dl ? -1 : m === dr ? 1 : 0,
        ny = nx ? 0 : m === dtp ? -1 : 1;
      p.x += nx * (m + 0.5);
      p.y += ny * (m + 0.5);
      const vn = (p.vx - (s.vx || 0)) * nx + (p.vy - (s.vy || 0)) * ny;
      if (vn < 0) {
        p.vx -= 1.3 * vn * nx;
        p.vy -= 1.3 * vn * ny;
      }
    }
  }

  function hazard(p) {
    const [tx, ty] = tipPos(p);
    for (const sp of G.L.spikes) {
      if (tx > sp.x + 2 && tx < sp.x + sp.w - 2 && ty > sp.y + 5 && ty < sp.y + sp.h + 2) return true;
      if (circleRect(p.x, p.y, C.R - 3, sp.x + 3, sp.y + 6, sp.w - 6, sp.h - 6)) return true;
    }
    for (const sw of G.L.saws) {
      const r = sw.r - 3;
      const dtx = tx - sw.x,
        dty = ty - sw.y,
        dbx = p.x - sw.x,
        dby = p.y - sw.y;
      if (dtx * dtx + dty * dty < r * r) return true;
      if (dbx * dbx + dby * dby < (r + C.R - 4) * (r + C.R - 4)) return true;
    }
    return false;
  }

  // ---------------- world update ----------------
  function updateSolids(dt) {
    for (const s of G.L.solids) {
      s.prevX = s.x;
      s.prevY = s.y;
      if (s.move) {
        const m = s.move;
        const f = 0.5 - 0.5 * Math.cos((G.time / m.period) * Math.PI * 2 + m.phase);
        s.x = s.x0 + m.dx * f;
        s.y = s.y0 + m.dy * f;
      }
      s.vx = (s.x - s.prevX) / dt;
      s.vy = (s.y - s.prevY) / dt;
      if (s.crumble) {
        const c = s.crumble;
        if (s.popT > 0) s.popT = Math.max(0, s.popT - dt);
        if (c.state === 'shake') {
          c.t += dt;
          if (c.t >= C.CRUMBLE_T) {
            c.state = 'gone';
            c.t = 0;
            s.active = false;
            AU.sfx.crumble();
            for (let i = 0; i < 6; i++)
              part({ type: 'chunk', x: s.x + rand(0, s.w), y: s.y + rand(0, s.h), vx: rand(-80, 80), vy: rand(-120, 40), g: 1400, life: 0.9, size: rand(7, 12), rot: rand(0, 6), vr: rand(-6, 6) });
          }
        } else if (c.state === 'gone') {
          c.t += dt;
          if (c.t >= 2.8 && !G.players.some((p) => circleRect(p.x, p.y, 40, s.x, s.y, s.w, s.h))) {
            c.state = 'idle';
            c.t = 0;
            s.active = true;
            s.popT = 0.4;
          }
        }
      }
    }
    for (const sw of G.L.saws) {
      const f = 0.5 - 0.5 * Math.cos((G.time / sw.period) * Math.PI * 2 + sw.phase);
      sw.x = sw.x0 + sw.dx * f;
      sw.y = sw.y0 + sw.dy * f;
    }
  }
  const inZone = (x, y, fz) => x > fz.x && x < fz.x + fz.w && y > fz.y && y < fz.y + fz.h;

  // ---------------- player ----------------
  function updatePlayer(p, dt) {
    if (p.state === 'dead') {
      p.deadT += dt;
      if (p.deadT >= C.RESPAWN && G.state === 'play') respawn(p);
      return;
    }
    if (p.state === 'won' || G.state !== 'play') return;
    if (p.bonkT > 0) p.bonkT -= dt;
    // ↓ = cat jump
    if (p.input.flop && !p.flopHeld) {
      p.flopHeld = true;
      return catJump(p);
    }
    if (!p.input.flop) p.flopHeld = false;
    if (p.state === 'planted') plantStep(p, dt);
    else airStep(p, dt);
  }

  function airStep(p, dt) {
    const inp = p.input;
    p.vy += C.G * G.L.gravity * dt;
    for (const fz of G.L.fans) {
      if (inZone(p.x, p.y, fz)) {
        p.vy -= fz.power * dt;
        if (p.vy < -820) p.vy = -820;
      }
    }
    if (p.vy > 1500) p.vy = 1500;
    p.vx *= 1 - 0.15 * dt;
    // spin: ramps up while a key is held, stops quickly when released.
    // Tumbling past TUMBLE with no key held eases you back toward upright.
    let target = inp.tilt * C.ROT_MAX,
      resp = C.ROT_RAMP;
    if (!inp.tilt) {
      resp = C.ROT_STOP;
      const a = wrapAng(p.ang);
      if (Math.abs(a) > C.TUMBLE) target = -Math.sign(a) * C.RIGHTING;
    }
    p.angVel += (target - p.angVel) * Math.min(1, dt * resp);
    p.ang += p.angVel * dt;

    const [ptx, pty] = tipPos(p);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (hazard(p)) return wipeout(p);

    // pogo tip vs every face it can touch
    let [tx, ty] = tipPos(p);
    const ax = Math.sin(p.ang),
      ay = -Math.cos(p.ang);
    const tipTest = (s) => {
      if (!(tx > s.x && tx < s.x + s.w && ty > s.y && ty < s.y + s.h)) return false;
      let face;
      if (pty <= s.prevY + 1) face = 'top';
      else if (pty >= s.prevY + s.h - 1) face = 'bottom';
      else if (ptx <= s.prevX + 1) face = 'left';
      else if (ptx >= s.prevX + s.w - 1) face = 'right';
      else {
        const dTop = ty - s.y,
          dBot = s.y + s.h - ty,
          dL = tx - s.x,
          dR = s.x + s.w - tx;
        const m = Math.min(dTop, dBot, dL, dR);
        face = m === dTop ? 'top' : m === dBot ? 'bottom' : m === dL ? 'left' : 'right';
      }
      const [, , nx, ny] = faceTip(s, face, 0);
      const dot = ax * nx + ay * ny;
      const rvn = (p.vx - (s.vx || 0)) * nx + (p.vy - (s.vy || 0)) * ny;
      if (dot > C.PLANT_DOT && rvn < 60) {
        plant(p, s, face, face === 'top' || face === 'bottom' ? tx - s.x : ty - s.y);
        return true;
      }
      // glancing hit: push the tip back out and kill most of the speed into the surface
      if (face === 'top') p.y -= ty - s.y + 0.5;
      else if (face === 'bottom') p.y += s.y + s.h - ty + 0.5;
      else if (face === 'left') p.x -= tx - s.x + 0.5;
      else p.x += s.x + s.w - tx + 0.5;
      if (rvn < 0) {
        p.vx -= 1.3 * rvn * nx;
        p.vy -= 1.3 * rvn * ny;
      }
      [tx, ty] = tipPos(p);
      return false;
    };
    for (const s of G.L.solids) if (s.active && tipTest(s)) return;
    for (const f of G.flops) if (flopSolid(f) && tipTest(f)) return;

    // forgiveness: tip just missed the corner of a ledge while coming down mostly upright
    if (p.vy > 0 && Math.cos(p.ang) > 0.5) {
      const edgeTest = (s) => {
        if (!(pty <= s.prevY + 2 && ty > s.y && ty < s.y + 26)) return false;
        if (!((tx <= s.x && tx > s.x - EDGE) || (tx >= s.x + s.w && tx < s.x + s.w + EDGE))) return false;
        plant(p, s, 'top', tx - s.x);
        return true;
      };
      for (const s of G.L.solids) if (s.active && edgeTest(s)) return;
      for (const f of G.flops) if (flopSolid(f) && edgeTest(f)) return;
    }

    // the shaft collides too, so the stick can't slide through ledge corners
    shaftCollide(p);

    // body vs solids
    for (let iter = 0; iter < 2; iter++) {
      const h = bodyHit(p);
      if (!h) break;
      if (h.ny < -0.5) {
        // came down on your head... unless you're upright and the tip only just missed the ledge
        const s = h.s;
        const [ttx, tty] = tipPos(p);
        const off = ttx < s.x ? s.x - ttx : ttx > s.x + s.w ? ttx - s.x - s.w : 0;
        // plant where the tip actually is (up to EDGE past the corner), so there's no visible snap
        if (Math.cos(p.ang) > 0.5 && off < EDGE && tty > s.y - 6 && tty - s.y < 40 && p.vy >= (s.vy || 0) - 40) return plant(p, s, 'top', ttx - s.x);
        return wipeout(p);
      }
      p.x += h.nx * h.pen;
      p.y += h.ny * h.pen;
      const vn = (p.vx - (h.s.vx || 0)) * h.nx + (p.vy - (h.s.vy || 0)) * h.ny;
      if (vn < 0) {
        p.vx -= 1.45 * vn * h.nx;
        p.vy -= 1.45 * vn * h.ny;
        if (vn < -140) {
          p.angVel += h.nx * clamp(-vn / 90, 0, 6);
          if (p.bonkT <= 0) {
            AU.sfx.bonk();
            p.bonkT = 0.3;
            G.cams[p.i].shake = Math.max(G.cams[p.i].shake, 2.5);
          }
        }
      }
    }
    pickups(p);
    if (p.y > G.L.killY) wipeout(p, true);
  }

  const FLIP_WORDS = ['', 'flip', 'double flip', 'triple flip'];
  function plant(p, s, face, offs) {
    const flips = Math.floor((Math.abs(p.ang - p.launchAng) + 0.75) / (Math.PI * 2));
    const [, , nx, ny] = faceTip(s, face, 0);
    const impact = -((p.vx - (s.vx || 0)) * nx + (p.vy - (s.vy || 0)) * ny);
    p.ang = wrapAng(p.ang);
    p.state = 'planted';
    p.on = s;
    p.face = face;
    p.offs = clamp(offs, -EDGE, faceLen(s, face) + EDGE);
    p.plantT = 0;
    p.charge = 0;
    p.charging = false;
    p.comp = 0;
    p.angVel *= 0.2;
    p.slide = face === 'top' && s.kind === 'ice' ? p.vx * 0.9 : 0;
    p.sx = 1.1 + Math.min(0.1, impact / 7000);
    p.sy = 0.88 - Math.min(0.1, impact / 7000);
    if (flips > 0) {
      p.boost = Math.min(3, flips);
      text(p.x, p.y - 40, FLIP_WORDS[p.boost], A.COL.orange, 18 + p.boost * 3);
      AU.sfx.flip(p.boost);
    } else p.boost = 0;
    if (s.isFlop) {
      s.squash = 1;
      AU.sfx.squeak();
    } else if (s.kind === 'jelly') s.squash = 1;
    else if (impact > 500) AU.sfx.land();
    if (s.crumble && s.crumble.state === 'idle') s.crumble.state = 'shake';
    placeOnTip(p);
    if (impact > 700) {
      const [tx, ty] = tipPos(p);
      puff(tx, ty, 3);
    }
  }

  function unplant(p, vx, vy) {
    const [tx, ty] = tipPos(p);
    p.state = 'air';
    p.on = null;
    p.vx = vx;
    p.vy = vy;
    p.charging = false;
    p.charge = 0;
    p.comp = 0;
    p.launchAng = p.ang;
    p.x = tx + Math.sin(p.ang) * C.L0;
    p.y = ty - Math.cos(p.ang) * C.L0;
  }

  function plantStep(p, dt) {
    const s = p.on;
    if (!s || !s.active || s.removed) return unplant(p, s ? s.vx || 0 : 0, s ? s.vy || 0 : 0);
    if (p.face === 'top' && s.kind === 'ice') {
      p.offs += p.slide * dt;
      p.slide *= Math.pow(0.7, dt);
    }
    if (p.offs < -EDGE - 2 || p.offs > faceLen(s, p.face) + EDGE + 2) return unplant(p, (s.vx || 0) + p.slide, s.vy || 0);
    p.plantT += dt;
    const inp = p.input;
    const holding = inp.jump && !p.needRelease;
    // pivot around the tip
    const prevAng = p.ang;
    p.ang += inp.tilt * C.ROT_GROUND * dt;
    const [, , nx, ny] = faceTip(s, p.face, 0);
    if (Math.sin(p.ang) * nx - Math.cos(p.ang) * ny < 0.08) return unplant(p, s.vx || 0, s.vy || 0); // leaned too far: topple
    if (holding) {
      if (!p.charging) {
        p.charging = true;
        p.charge = 0;
      }
      p.charge = Math.min(1, p.charge + dt / C.CHARGE_T);
    } else if (p.charging) return launch(p, true);
    else if (p.plantT >= C.AUTO_T) return launch(p, false);
    const tc = p.charging ? 0.35 + 0.65 * p.charge : Math.min(1, p.plantT / C.AUTO_T) * 0.7;
    p.comp += (tc - p.comp) * Math.min(1, dt * 25);
    placeOnTip(p);
    let h = bodyHit(p, s);
    if (h) {
      p.ang = prevAng;
      placeOnTip(p);
      h = bodyHit(p, s);
      if (h && p.face === 'top' && Math.abs(h.nx) > 0.3) {
        p.offs += h.nx * h.pen;
        placeOnTip(p);
      }
    }
    if (hazard(p)) return wipeout(p);
    pickups(p);
  }

  function launchPower(p, s, charged) {
    const c = charged ? Math.pow(p.charge, 0.85) : 0;
    let power = s.kind === 'jelly' ? lerp(C.JELLY, C.JELLY_SUPER, c) : lerp(C.BASE, C.SUPER, c);
    if (s.isFlop) power *= C.FLOP_BOOST;
    return Math.min(C.POWER_CAP, power * C.FLIP_MUL[p.boost || 0]);
  }

  function launch(p, charged) {
    const s = p.on;
    const power = launchPower(p, s, charged);
    const ax = Math.sin(p.ang),
      ay = -Math.cos(p.ang);
    let vx = ax * power + (s.vx || 0) * 0.8;
    const vy = ay * power + Math.min(0, s.vy || 0);
    if (p.face === 'top' && s.kind === 'ice') vx = clamp(vx + p.slide * 0.5, -700, 700);
    const [tx, ty] = tipPos(p);
    p.state = 'air';
    p.on = null;
    p.vx = vx;
    p.vy = vy;
    p.comp = 0;
    p.slide = 0;
    p.x = tx + ax * C.L0;
    p.y = ty + ay * C.L0;
    p.launchAng = p.ang;
    p.sx = 0.86;
    p.sy = 1.2;
    const boosted = p.boost > 0;
    if (s.kind === 'jelly') {
      s.squash = 1;
      AU.sfx.jelly();
    } else if (s.isFlop) {
      s.squash = 1;
      AU.sfx.boing(0.2);
    } else if (charged || boosted) AU.sfx.super(charged ? p.charge : 0.6);
    else AU.sfx.boing(0);
    if ((charged && p.charge > 0.4) || boosted) {
      for (let i = 0; i < 6; i++) part({ type: 'ring', x: tx, y: ty, vx: 0, vy: 0, life: 0.3, size: 10 + i * 2, color: boosted ? A.COL.orange : INK });
      puff(tx, ty, 4);
    }
    p.charging = false;
    p.charge = 0;
    p.boost = 0;
    if (s.crumble && s.crumble.state === 'idle') s.crumble.state = 'shake';
  }

  function pickups(p) {
    const L = G.L;
    const [tx, ty] = tipPos(p);
    for (const c of L.coins) {
      if (c.taken) continue;
      const dx = p.x - c.x,
        dy = p.y - c.y,
        ex = tx - c.x,
        ey = ty - c.y;
      if (dx * dx + dy * dy < 30 * 30 || ex * ex + ey * ey < 18 * 18) {
        c.taken = true;
        save.d.coins++;
        G.coinCount++;
        save.write();
        AU.sfx.coin();
        for (let i = 0; i < 5; i++) part({ type: 'spark', x: c.x, y: c.y, vx: rand(-140, 140), vy: rand(-140, 140), life: 0.35, size: rand(4, 6), color: A.COL.mustard, rot: rand(0, 3), vr: 5 });
      }
    }
    for (const cp of L.cps) {
      if (cp.order <= p.cp.order) continue;
      if (Math.abs(p.x - cp.x) < 46 && p.y < cp.y + 4 && p.y > cp.y - 150) {
        p.cp = cp;
        if (!cp.active) {
          cp.active = true;
          AU.sfx.checkpoint();
          puff(cp.x + 10, cp.y - 50, 5);
        }
      }
    }
    const g = L.goal;
    if (g && Math.abs(p.x - g.x) < 30 && p.y < g.y && p.y > g.y - 130) win(p);
  }

  function wipeout(p, fell, onPurpose) {
    if (p.state === 'dead' || p.state === 'won') return;
    const [tx, ty] = tipPos(p);
    p.state = 'dead';
    p.deadT = 0;
    p.on = null;
    p.charging = false;
    p.boost = 0;
    p.flops++;
    G.flopCount++;
    const cam = G.cams[p.i];
    if (onPurpose) {
      AU.sfx.plop();
      if (cam) cam.shake = 2;
    } else {
      AU.sfx.wipeout();
      G.hitstop = 0.05;
      if (cam) cam.shake = 7;
    }
    if (!fell) {
      spawnFlop(p, onPurpose);
      part({ type: 'stick', x: tx, y: ty - 10, vx: rand(-200, 200), vy: -480, g: 1500, life: 1, rot: p.ang, vr: rand(-12, 12), fade: false });
      puff(p.x, p.y, 6);
    }
    if (G.mode === 'solo') {
      G.lives--;
      if (G.lives <= 0) {
        G.state = 'out';
        AU.chargeStop();
        PP.poki.gameplayStop();
        setTimeout(() => PP.ui.outOfCats(), 700);
      }
    }
  }

  // Cat jump: your cat kicks off the pogo and you launch off it along the stick,
  // in the air or on the ground. Costs one of your 9 cats, and the cat you kicked
  // off stays in the level as a trampoline.
  function catJump(p) {
    if (G.mode === 'solo' && G.lives <= 1) {
      AU.sfx.nope();
      text(p.x, p.y - 50, 'last cat', null, 16);
      return;
    }
    const ax = Math.sin(p.ang),
      ay = -Math.cos(p.ang);
    const [tx, ty] = tipPos(p);
    const f = spawnFlop(p, true);
    f.x = tx - f.w / 2;
    f.y = ty - f.h / 2;
    f.prevX = f.x;
    f.prevY = f.y;
    f.vx = -ax * 320 + p.vx * 0.2;
    f.vy = -ay * 320;
    f.ghostT = 0.3;
    const power = Math.min(C.POWER_CAP, C.CAT_JUMP * C.FLIP_MUL[p.boost || 0]);
    p.state = 'air';
    p.on = null;
    p.comp = 0;
    p.charging = false;
    p.charge = 0;
    p.boost = 0;
    p.x = tx + ax * C.L0;
    p.y = ty + ay * C.L0;
    p.vx = ax * power + p.vx * 0.15;
    p.vy = ay * power;
    p.angVel *= 0.3;
    p.launchAng = p.ang;
    p.sx = 0.8;
    p.sy = 1.26;
    p.flops++;
    G.flopCount++;
    if (G.mode === 'solo') G.lives--;
    AU.sfx.catJump();
    puff(tx, ty, 7);
    for (let i = 0; i < 5; i++) part({ type: 'ring', x: tx, y: ty, vx: 0, vy: 0, life: 0.3, size: 10 + i * 3, color: A.COL.orange });
    const cam = G.cams[p.i];
    if (cam) cam.shake = Math.max(cam.shake, 3);
  }

  function spawnFlop(p, onPurpose) {
    const f = {
      isFlop: true,
      kind: 'flop',
      active: true,
      removed: false,
      w: 34,
      h: 30,
      x: p.x - 17,
      y: p.y - 15,
      prevX: 0,
      prevY: 0,
      vx: onPurpose ? p.vx * 0.85 : p.vx * 0.45 + rand(-80, 80),
      vy: onPurpose ? p.vy * 0.7 - 80 : Math.min(p.vy * 0.3, 0) - 360,
      rot: p.ang,
      spin: (Math.random() < 0.5 ? -1 : 1) * (onPurpose ? rand(3, 5) : rand(7, 12)),
      skin: p.skin,
      on: null,
      asleep: false,
      restT: 0,
      squash: 0,
      t: 0,
      seed: Math.random() * 10,
    };
    f.prevX = f.x;
    f.prevY = f.y;
    G.flops.push(f);
    const alive = G.flops.filter((q) => !q.removed);
    if (alive.length > C.MAX_FLOPS) {
      alive[0].removed = true;
      puff(alive[0].x + 17, alive[0].y + 15, 6);
    }
    return f;
  }

  function updateFlop(f, dt) {
    f.t += dt;
    if (f.ghostT > 0) f.ghostT -= dt;
    if (f.squash > 0) f.squash = Math.max(0, f.squash - dt * 4);
    if (f.asleep) {
      const s = f.on;
      if (!s || s.active === false || s.removed || f.x + f.w < s.x + 3 || f.x > s.x + s.w - 3) {
        f.asleep = false;
        f.on = null;
      } else {
        const dx = s.x - s.prevX;
        f.x += dx;
        f.y = s.y - f.h;
        f.vx = dx / dt;
        f.vy = s.vy || 0;
        return;
      }
    }
    f.vy += C.G * G.L.gravity * dt;
    let inFan = false;
    for (const fz of G.L.fans) {
      if (inZone(f.x + f.w / 2, f.y + f.h / 2, fz)) {
        f.vy -= fz.power * 0.9 * dt;
        inFan = true;
      }
    }
    f.vy = clamp(f.vy, -650, 1500);
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.on = null;
    const resolve = (s) => {
      if (s === f || s.active === false || s.removed) return;
      if (f.x + f.w <= s.x || f.x >= s.x + s.w || f.y + f.h <= s.y || f.y >= s.y + s.h) return;
      const penX = Math.min(f.x + f.w - s.x, s.x + s.w - f.x);
      const penY = Math.min(f.y + f.h - s.y, s.y + s.h - f.y);
      if (penY <= penX) {
        if (f.y + f.h * 0.5 < s.y + s.h * 0.5) {
          f.y = s.y - f.h;
          const svy = s.vy || 0,
            rel = f.vy - svy;
          if (rel > 0) {
            if (rel > 320) {
              f.vy = svy - rel * 0.3;
              f.squash = 1;
              if (rel > 600) AU.sfx.thud();
            } else f.vy = svy;
          }
          f.on = s;
        } else {
          f.y = s.y + s.h;
          if (f.vy < 0) f.vy = 0;
        }
      } else if (f.x + f.w * 0.5 < s.x + s.w * 0.5) {
        f.x = s.x - f.w;
        if (f.vx > 0) f.vx *= -0.3;
      } else {
        f.x = s.x + s.w;
        if (f.vx < 0) f.vx *= -0.3;
      }
    };
    for (const s of G.L.solids) resolve(s);
    for (const sp of G.L.spikes) resolve(sp);
    for (const g of G.flops) resolve(g);
    if (f.on) {
      const fr = f.on.kind === 'ice' ? 0.4 : 10;
      f.vx += ((f.on.vx || 0) - f.vx) * Math.min(1, dt * fr);
      const r = wrapAng(f.rot);
      const target = r >= 0 ? Math.PI / 2 : -Math.PI / 2;
      f.rot = r + (target - r) * Math.min(1, dt * 12);
      f.spin *= 0.8;
      if (Math.abs(f.vx - (f.on.vx || 0)) < 8 && Math.abs(f.vy - (f.on.vy || 0)) < 40 && !inFan) {
        f.restT += dt;
        if (f.restT > 0.3) f.asleep = true;
      } else f.restT = 0;
    } else {
      f.rot += f.spin * dt;
      f.restT = 0;
    }
    if (f.y > G.L.killY) f.removed = true;
  }

  function win(p) {
    if (G.state !== 'play') return;
    p.state = 'won';
    p.wonT = 0;
    G.state = 'complete';
    G.winner = p.i;
    AU.chargeStop();
    AU.sfx.win();
    const g = G.L.goal;
    confetti(g.x, g.y - 60, 34);
    for (const q of G.players) if (q !== p && q.state !== 'dead') q.state = 'frozen';
    PP.poki.gameplayStop();
    if (G.mode === 'solo') {
      const first = !save.d.cleared[G.idx];
      save.d.cleared[G.idx] = true;
      let bonus = first ? 5 : 1;
      const time = G.time;
      const prev = save.d.best[G.idx];
      const newBest = prev == null || time < prev;
      if (newBest) save.d.best[G.idx] = time;
      save.d.unlocked = Math.max(save.d.unlocked, Math.min(PP.levels.length, G.idx + 2));
      let beat = false;
      if (G.idx === PP.levels.length - 1 && !save.d.beatGame) {
        save.d.beatGame = true;
        beat = true;
        bonus += 50;
      }
      save.d.coins += bonus;
      const lives = Math.min(G.lives, C.LIVES);
      const stars = lives >= 7 ? 3 : lives >= 4 ? 2 : 1;
      save.d.stars = save.d.stars || {};
      save.d.stars[G.idx] = Math.max(save.d.stars[G.idx] || 0, stars);
      save.write();
      setTimeout(() => PP.ui.complete({ idx: G.idx, time, best: save.d.best[G.idx], newBest: newBest && prev != null, flops: G.flopCount, lives, stars, fish: G.coinCount + bonus, beat }), 1100);
    } else setTimeout(() => PP.ui.versusWin(p.i), 1100);
  }

  // ---------------- step ----------------
  function step(dt) {
    if (G.state === 'play') G.time += dt;
    updateSolids(dt);
    for (const f of G.flops) {
      f.prevX = f.x;
      f.prevY = f.y;
    }
    for (const p of G.players) {
      readInput(p);
      updatePlayer(p, dt);
    }
    for (const f of G.flops) if (!f.removed) updateFlop(f, dt);
    if (G.flops.some((f) => f.removed)) G.flops = G.flops.filter((f) => !f.removed);
  }

  function emitTrail(p, dt) {
    if (p.state === 'air' || p.state === 'planted') {
      p.hist.push({ x: p.x, y: p.y });
      if (p.hist.length > 14) p.hist.shift();
    } else p.hist.length = 0;
    if (p.state !== 'air' || p.trail === 'none' || p.trail === 'rainbow') return;
    if (Math.abs(p.vx) + Math.abs(p.vy) < 260) return;
    p.trailT -= dt;
    if (p.trailT > 0) return;
    p.trailT = 0.035;
    const x = p.x + rand(-7, 7),
      y = p.y + rand(-7, 7);
    if (p.trail === 'sparkle') part({ type: 'spark', x, y, vx: 0, vy: 0, life: 0.45, size: rand(3, 6), color: Math.random() < 0.5 ? PAPER : A.COL.mustard, rot: rand(0, 3), vr: 4 });
    else if (p.trail === 'hearts') part({ type: 'heart', x, y, vx: rand(-20, 20), vy: -40, life: 0.55, size: rand(4, 6) });
    else if (p.trail === 'fire') part({ type: 'fire', x, y: y + 8, vx: rand(-30, 30), vy: -60, life: 0.35, size: rand(5, 8) });
    else if (p.trail === 'fish' && Math.random() < 0.5)
      part({ type: 'fish', x, y, vx: -p.vx * 0.15, vy: rand(-40, 40), life: 0.55, size: rand(6, 8), color: [A.COL.mustard, A.COL.teal, A.COL.pink][(Math.random() * 3) | 0] });
  }

  function frameUpdate(dt) {
    G.bannerT += dt;
    for (const pt of G.parts) {
      pt.life -= dt;
      pt.vy += pt.g * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vr * dt;
    }
    G.parts = G.parts.filter((pt) => pt.life > 0);
    for (const t of G.texts) {
      t.life -= dt;
      t.y -= 34 * dt;
    }
    G.texts = G.texts.filter((t) => t.life > 0);
    for (const s of G.L.solids) if (s.squash) s.squash = Math.max(0, s.squash - dt * 3);
    for (const cp of G.L.cps) if (cp.active && cp.raise < 1) cp.raise = Math.min(1, cp.raise + dt * 3);
    let charging = 0;
    G.players.forEach((p, i) => {
      if (p.charging) {
        charging = Math.max(charging, p.charge);
        p.sx = 1 + 0.12 * p.charge;
        p.sy = 1 - 0.14 * p.charge;
      } else {
        p.sx += (1 - p.sx) * Math.min(1, dt * 12);
        p.sy += (1 - p.sy) * Math.min(1, dt * 12);
      }
      if (p.state === 'won') {
        // hop into the box
        p.wonT += dt;
        const g = G.L.goal;
        const k = Math.min(1, p.wonT * 4);
        p.x += (g.x - p.x) * Math.min(1, dt * 10);
        p.y = lerp(p.y, g.y - A.BOX_H - 8 - Math.abs(Math.sin(p.wonT * 5)) * 4 * (1 - k * 0.5), Math.min(1, dt * 10));
        p.ang += (0 - wrapAng(p.ang)) * Math.min(1, dt * 10);
        p.comp = 0;
      }
      emitTrail(p, dt);
      updateCam(G.cams[i], p, dt, i);
    });
    if (charging > 0) {
      AU.chargeStart();
      AU.chargeSet(charging);
    } else AU.chargeStop();
    if (G.mode === 'solo' && PP.ui) PP.ui.setSkip(G.state === 'play' && G.flopCount >= 8);
  }

  function viewScale(vw, vh) {
    return G.mode === 'versus' ? Math.min(vw / 420, vh / 660) : Math.min(vw / 540, vh / 620);
  }
  function viewRect(i) {
    return G.mode === 'versus' ? [i * (W / 2), 0, W / 2, H] : [0, 0, W, H];
  }

  function updateCam(cam, p, dt, i) {
    if (!cam) return;
    cam.shake *= Math.pow(0.002, dt);
    if (cam.shake < 0.2) cam.shake = 0;
    if (p.state === 'dead') return;
    const tx = p.x + clamp(p.vx * 0.15, -120, 120);
    const ty = p.y - 50 + clamp(p.vy * 0.1, -90, 140);
    let k = 5;
    if (cam.snap > 0) {
      cam.snap -= dt;
      k = 16;
    }
    cam.x += (tx - cam.x) * Math.min(1, dt * k);
    cam.y += (ty - cam.y) * Math.min(1, dt * k * 1.25);
    const [, , vw, vh] = viewRect(i);
    const half = vw / 2 / viewScale(vw, vh);
    const L = G.L;
    if (L.maxX - L.minX > half * 2) cam.x = clamp(cam.x, L.minX + half, L.maxX - half);
    else cam.x = (L.minX + L.maxX) / 2;
  }

  // ---------------- render ----------------
  function drawTrailRibbon(p) {
    if (p.trail !== 'rainbow' || p.hist.length < 3) return;
    const cols = A.PALETTE;
    ctx.lineCap = 'round';
    ctx.lineWidth = 3.2;
    const n = p.hist.length;
    for (let k = 0; k < cols.length; k++) {
      const off = (k - (cols.length - 1) / 2) * 3;
      for (let i = 1; i < n; i++) {
        const a = p.hist[i - 1],
          b = p.hist[i];
        ctx.globalAlpha = (i / n) * 0.8;
        ctx.strokeStyle = cols[k];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y + off);
        ctx.lineTo(b.x, b.y + off);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function playerFace(p) {
    if (p.state === 'won') return { eyes: 'happy', mouth: 'open' };
    if (p.state === 'frozen') return { eyes: 'wide', mouth: 'wobble' };
    if (p.bonkT > 0) return { eyes: 'squint', mouth: 'wobble' };
    if (p.state === 'planted' && p.charging) return p.charge > 0.55 ? { eyes: 'squint', mouth: 'grit' } : { eyes: 'open', mouth: 'o' };
    const up = Math.cos(p.ang);
    if (up < 0) return { eyes: 'wide', mouth: 'o' };
    if (p.boost > 0 || p.vy < -750) return { eyes: 'happy', mouth: 'open' };
    if (p.vy > 700) return { eyes: 'wide', mouth: 'o' };
    return { eyes: 'open', mouth: 'smile' };
  }

  function drawPlayer(p) {
    if (p.state === 'dead') return;
    if (p.state === 'planted' && p.charging && p.on) {
      // aim preview
      const power = launchPower(p, p.on, true);
      const vx = Math.sin(p.ang) * power,
        vy = -Math.cos(p.ang) * power;
      const g = C.G * G.L.gravity;
      ctx.fillStyle = G.L.theme.night ? 'rgba(246,238,223,.5)' : 'rgba(38,48,74,.35)';
      for (let i = 1; i <= 10; i++) {
        const t = i * 0.07;
        A.ell(ctx, p.x + vx * t, p.y + vy * t + 0.5 * g * t * t, 2.4 - i * 0.12, 2.4 - i * 0.12);
        ctx.fill();
      }
    }
    const face = playerFace(p);
    A.drawPip(ctx, {
      x: p.x,
      y: p.y,
      ang: p.ang,
      skin: p.skin,
      t: G.rt + p.seed,
      seed: p.seed,
      comp: p.comp * C.COMP,
      len: C.L0,
      sx: p.sx,
      sy: p.sy,
      eyes: face.eyes,
      mouth: face.mouth,
      noStick: p.state === 'won',
      look: clamp(p.vx / 450, -1, 1),
      lookY: clamp(p.vy / 700, -1, 1),
      sway: -p.vx * 0.0005,
    });
    if (p.state === 'planted' && p.charging) {
      ctx.lineCap = 'round';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(38,48,74,.18)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 27, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = A.COL.orange;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 27, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.charge);
      ctx.stroke();
    }
    if (p.boost > 0 && p.state !== 'won') {
      ctx.strokeStyle = A.COL.orange;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(G.rt * 14);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 24 + p.boost * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (G.mode === 'versus') {
      haloText('p' + (p.i + 1), p.x, p.y - 42, 13, p.i === 0 ? A.COL.orange : '#6F7A92', 'center');
    }
  }

  function haloText(str, x, y, size, col, align, night) {
    ctx.font = '700 ' + Math.round(size) + 'px ' + FONT;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, size * 0.28);
    ctx.strokeStyle = night ? 'rgba(38,48,74,.9)' : 'rgba(246,238,223,.92)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = col || (night ? PAPER : INK);
    ctx.fillText(str, x, y);
  }

  function drawTexts() {
    for (const t of G.texts) {
      ctx.globalAlpha = Math.min(1, t.life / 0.3);
      haloText(t.str, t.x, t.y, t.size, t.col, 'center');
    }
    ctx.globalAlpha = 1;
  }

  function renderView(vx, vy, vw, vh, cam) {
    const sc = viewScale(vw, vh);
    const L = G.L,
      th = L.theme;
    ctx.save();
    ctx.beginPath();
    ctx.rect(vx, vy, vw, vh);
    ctx.clip();
    A.drawBackground(ctx, vx, vy, vw, vh, th, cam.x, cam.y, sc, G.rt);
    const shx = (Math.random() - 0.5) * 2 * cam.shake,
      shy = (Math.random() - 0.5) * 2 * cam.shake;
    ctx.save();
    ctx.translate(vx + vw / 2 + shx, vy + vh / 2 + shy);
    ctx.scale(sc, sc);
    ctx.translate(-cam.x, -cam.y);
    const hw = vw / 2 / sc + 90,
      hh = vh / 2 / sc + 140;
    const lx = cam.x - hw,
      rx = cam.x + hw,
      ty = cam.y - hh,
      by = cam.y + hh;
    const vis = (x, y, w, h) => x < rx && x + w > lx && y < by && y + h > ty;
    const t = G.time;
    for (const fz of L.fans) if (vis(fz.x, fz.y, fz.w, fz.h)) A.drawFanWind(ctx, fz, t, th.night);
    for (const cp of L.cps) if (!cp.spawn && vis(cp.x - 10, cp.y - 80, 50, 80)) A.drawCheckpoint(ctx, cp, t);
    for (const n of L.notes || []) if (vis(n.x - 160, n.y - 20, 320, 40)) haloText(G.touchMode ? n.text.replace('(↓)', '(cat button)') : n.text, n.x, n.y, 15, null, 'center', th.night);
    const goalVis = L.goal && vis(L.goal.x - 50, L.goal.y - 70, 100, 80);
    if (goalVis) A.drawGoalBack(ctx, L.goal, t);
    for (const s of L.solids) {
      if (!s.active || !vis(s.x - 10, s.y - 10, s.w + 20, s.h + 40)) continue;
      if (s.kind === 'ground' || s.kind === 'mover') A.drawGround(ctx, s, th);
      else if (s.kind === 'crumble') A.drawCrumble(ctx, s, t);
      else if (s.kind === 'ice') A.drawIce(ctx, s);
      else if (s.kind === 'jelly') A.drawJelly(ctx, s, t);
      else if (s.kind === 'fan') A.drawFanBase(ctx, s, t);
    }
    for (const sp of L.spikes) if (vis(sp.x, sp.y, sp.w, sp.h)) A.drawSpikes(ctx, sp);
    for (const sw of L.saws) if (vis(sw.x - sw.r, sw.y - sw.r, sw.r * 2, sw.r * 2)) A.drawSaw(ctx, sw, t);
    for (const c of L.coins) if (!c.taken && vis(c.x - 12, c.y - 12, 24, 24)) A.drawFish(ctx, c.x, c.y, G.rt, 1);
    for (const f of G.flops) if (vis(f.x - 20, f.y - 30, f.w + 40, f.h + 40)) A.drawFlop(ctx, f, G.rt);
    for (const p of G.players) drawTrailRibbon(p);
    for (const p of G.players) drawPlayer(p);
    if (goalVis) A.drawGoalFront(ctx, L.goal, t);
    for (const pt of G.parts) if (vis(pt.x - 30, pt.y - 30, 60, 60)) A.drawParticle(ctx, pt);
    drawTexts();
    ctx.restore();
    A.drawGrain(ctx, vx, vy, vw, vh);
    ctx.restore();
  }

  // ---------------- HUD ----------------
  function uiScale() {
    return clamp(Math.min(W, H) / 640, 0.75, 1.25);
  }
  function levelLabel(i) {
    return PP.levels[i].world + 1 + '-' + ((i % 3) + 1);
  }
  function fmtTime(t) {
    const m = Math.floor(t / 60),
      s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }
  PP.fmtTime = fmtTime;

  function hudStats(x0, y0, s, flops, night, showLevel) {
    let y = y0;
    if (showLevel) {
      haloText(levelLabel(G.idx), x0, y + 10 * s, 24 * s, null, 'left', night);
      y += 34 * s;
    }
    let x = x0;
    A.drawFish(ctx, x + 10 * s, y, 0, 0.9 * s);
    x += 26 * s;
    const ct = String(save.d.coins);
    haloText(ct, x, y + 1, 17 * s, null, 'left', night);
    ctx.font = '700 ' + Math.round(17 * s) + 'px ' + FONT;
    x += ctx.measureText(ct).width + 18 * s;
    if (!showLevel) {
      // versus: plain flop count
      A.drawPip(ctx, { x: x + 9 * s, y: y + 2 * s, ang: Math.PI / 2, skin: 'pip', noStick: true, eyes: 'x', mouth: 'tongue', scale: 0.42 * s, t: 0 });
      haloText(String(flops), x + 22 * s, y + 1, 17 * s, null, 'left', night);
      return;
    }
    haloText(fmtTime(G.time), x, y + 1, 17 * s, null, 'left', night);
    // cats left: one head per life, used ones greyed out
    const ly = y + 30 * s;
    const total = Math.max(G.livesMax, G.lives);
    for (let i = 0; i < total; i++) {
      const alive = i < G.lives;
      ctx.globalAlpha = alive ? 1 : 0.3;
      A.drawPip(ctx, { x: x0 + 9 * s + i * 21 * s, y: ly + 3 * s, skin: 'pip', noStick: true, eyes: alive ? 'open' : 'x', mouth: alive ? 'smile' : 'tongue', noBlink: true, scale: 0.42 * s, t: 0 });
    }
    ctx.globalAlpha = 1;
  }

  function hudSolo() {
    const s = uiScale();
    const night = !!G.L.theme.night;
    hudStats(16, 16, s, G.flopCount, night, true);
    if (DEV) haloText('dev  [ ]', 16, H - 16, 13, null, 'left', night);
    const p = G.players[0];
    // logo on the very first level
    if (G.idx === 0 && G.time < 5 && p && G.state === 'play') {
      ctx.globalAlpha = Math.min(1, G.bannerT * 3) * Math.min(1, (5 - G.time) / 0.6);
      const size = Math.min(W * 0.1, H * 0.12, 84);
      A.drawLogo(ctx, W / 2, H * 0.17, size, FONT);
      ctx.globalAlpha = 1;
    } else if (G.bannerT < 4 && G.state === 'play' && PP.levels[G.idx].intro) {
      ctx.globalAlpha = Math.min(1, G.bannerT * 4) * Math.min(1, (4 - G.bannerT) / 0.6);
      haloText(PP.levels[G.idx].intro, W / 2, 30 * s, 19 * s, null, 'center', night);
      ctx.globalAlpha = 1;
    }
    // controls hint on the first level
    if (G.state === 'play' && G.idx === 0) {
      const y = G.touchMode ? H - 150 * s : H - 44 * s;
      const l1 = G.touchMode ? 'arrows spin you. you bounce the way you point' : '← → (or A D) spin you. you bounce the way you point';
      const l2 = G.touchMode ? 'hold the orange button for a big bounce. land a flip for a boost' : 'hold space for a big bounce. land a flip for a boost';
      const l3 = G.touchMode ? 'cat button = cat jump: kick a cat off and launch off it' : '↓ = cat jump: kick a cat off and launch off it (costs a cat)';
      haloText(l1, W / 2, y - 22 * s, 16 * s, null, 'center', night);
      haloText(l2, W / 2, y + 1 * s, 14 * s, '#5D6680', 'center', night);
      haloText(l3, W / 2, y + 21 * s, 14 * s, '#5D6680', 'center', night);
    }
  }

  function hudVersus() {
    const s = uiScale() * 0.85;
    const night = !!G.L.theme.night;
    hudStats(14, 14, s, G.players[0].flops, night, false);
    hudStats(W / 2 + 14, 14, s, G.players[1].flops, night, false);
    haloText('p1: A D + W', W / 4, H - 20 * s, 15 * s, A.COL.orange, 'center', night);
    haloText('p2: ← → + ↑', (W * 3) / 4, H - 20 * s, 15 * s, '#6F7A92', 'center', night);
    const L = G.L;
    const y0 = L.cps[0].y,
      y1 = L.goal.y;
    const top = H * 0.2,
      bot = H * 0.8;
    ctx.strokeStyle = night ? PAPER : INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2, top);
    ctx.lineTo(W / 2, bot);
    ctx.stroke();
    G.players.forEach((p) => {
      const prog = clamp((y0 - p.y) / (y0 - y1 + 1e-6), 0, 1);
      A.drawPip(ctx, { x: W / 2 + (p.i ? 10 : -10), y: bot - (bot - top) * prog, skin: p.skin, noStick: true, scale: 0.5, t: G.rt, eyes: p.state === 'dead' ? 'x' : 'open' });
    });
    if (G.bannerT < 2.5 && G.state === 'play') {
      ctx.globalAlpha = Math.min(1, (2.5 - G.bannerT) / 0.4);
      haloText('first one into the box wins', W / 2, H * 0.1, 24 * s, null, 'center', night);
      ctx.globalAlpha = 1;
    }
  }

  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (!G.L) {
      ctx.fillStyle = A.THEMES[0].sky;
      ctx.fillRect(0, 0, W, H);
      return;
    }
    if (G.mode === 'versus') {
      renderView(0, 0, W / 2, H, G.cams[0]);
      renderView(W / 2, 0, W / 2, H, G.cams[1]);
      ctx.fillStyle = INK;
      ctx.fillRect(W / 2 - 1.5, 0, 3, H);
      hudVersus();
    } else {
      renderView(0, 0, W, H, G.cams[0]);
      hudSolo();
    }
  }

  // ---------------- loop ----------------
  let last = performance.now(),
    acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;
    G.rt += dt;
    if (G.L && !G.paused) {
      if (G.hitstop > 0) G.hitstop -= dt;
      else {
        acc += dt;
        let n = 0;
        while (acc >= C.STEP && n < 8) {
          step(C.STEP);
          acc -= C.STEP;
          n++;
        }
        if (n >= 8) acc = 0;
      }
      frameUpdate(dt);
    }
    render();
  }

  // ---------------- public API ----------------
  function pause() {
    if (G.paused || !G.L) return;
    if (G.state === 'out') return PP.ui.outOfCats();
    G.paused = true;
    AU.chargeStop();
    PP.poki.gameplayStop();
    if (PP.ui) PP.ui.pause();
  }
  function resume() {
    G.paused = false;
    for (const p of G.players) p.needRelease = true;
    last = performance.now();
  }
  function restart() {
    PP.poki.commercialBreak().then(() => startLevel(G.idx, G.mode));
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && G.state === 'play' && !G.paused) pause();
  });

  PP.game = {
    C,
    G,
    save,
    FONT,
    DEV,
    boot() {
      save.load();
      AU.setMuted(save.d.muted);
      AU.setMusic(save.d.music);
      let start = Math.min(save.d.unlocked - 1, PP.levels.length - 1);
      if (DEV) start = clamp((+QS.get('level') || 1) - 1, 0, PP.levels.length - 1);
      startLevel(Math.max(0, start), 'solo');
      requestAnimationFrame(frame);
    },
    startLevel,
    play(idx, mode) {
      return PP.poki.commercialBreak().then(() => startLevel(idx, mode || 'solo'));
    },
    next() {
      const n = G.idx + 1;
      if (n >= PP.levels.length) return false;
      PP.poki.commercialBreak().then(() => startLevel(n, G.mode));
      return true;
    },
    skipLevel() {
      save.d.unlocked = Math.max(save.d.unlocked, Math.min(PP.levels.length, G.idx + 2));
      save.write();
      startLevel(Math.min(G.idx + 1, PP.levels.length - 1), 'solo');
    },
    restart,
    pause,
    resume,
    // continue after running out of cats (rewarded ad)
    addLives(n) {
      G.lives = Math.max(0, G.lives) + n;
      G.state = 'play';
      G.paused = false;
      for (const p of G.players) if (p.state === 'dead') respawn(p);
      last = performance.now();
    },
    setTrail(id) {
      save.d.trail = id;
      save.write();
      if (G.players[0]) G.players[0].trail = id;
    },
    get touchMode() {
      return G.touchMode;
    },
    // test hook: run the simulation synchronously with a scripted bot(p, G) -> {tilt, jump}
    _sim(seconds, bot, stopWhen) {
      const n = Math.round(seconds / C.STEP);
      G.bot = bot;
      let i = 0;
      for (; i < n; i++) {
        step(C.STEP);
        frameUpdate(C.STEP);
        if (stopWhen && stopWhen(G)) break;
      }
      G.bot = null;
      return i * C.STEP;
    },
    _render: render,
  };
})();
