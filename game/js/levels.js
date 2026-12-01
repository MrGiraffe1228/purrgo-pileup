/* Purrgo Pileup — levels.js
 * Coordinates: x grows right, `t` is height ABOVE the start (up = positive).
 * Rough reach at normal gravity:
 *   normal bounce   ~120px straight up
 *   full charge     ~410px straight up, ~800px across a flat gap
 *   a landed flip boosts the next bounce (x1.3 / x1.5 / x1.65)
 * Moon gravity (0.55) roughly doubles everything.
 */
(function () {
  'use strict';
  const PP = (window.PP = window.PP || {});

  function makeBuilder() {
    const o = { solids: [], spikes: [], saws: [], fans: [], coins: [], cps: [], goal: null, signs: [] };
    const S = (x, t, w, h, kind, extra) => {
      const s = Object.assign({ x, y: -t, w, h, kind, x0: x, y0: -t, prevX: x, prevY: -t, vx: 0, vy: 0, active: true }, extra || {});
      o.solids.push(s);
      return s;
    };
    const b = {
      out: () => o,
      spawn(x, t) {
        o.cps.push({ x, y: -t, active: true, raise: 1, order: 0, spawn: true });
      },
      isl: (x, t, w, h) => S(x, t, w, h || 40, 'ground'),
      crumble: (x, t, w) => S(x, t, w, 26, 'crumble', { crumble: { state: 'idle', t: 0 }, popT: 0 }),
      ice: (x, t, w, h) => S(x, t, w, h || 34, 'ice'),
      jelly: (x, t, w) => S(x, t, w, 30, 'jelly', { squash: 0 }),
      mov: (x, t, w, dx, dyUp, period, phase, h) => S(x, t, w, h || 30, 'mover', { move: { dx, dy: -dyUp, period, phase: phase || 0 } }),
      fan(x, t, w, zoneH, power) {
        const base = S(x, t + 22, w, 22, 'fan');
        o.fans.push({ x, y: -(t + 22) - zoneH, w, h: zoneH, power: power || 3500, base });
        return base;
      },
      spikes(x, t, w) {
        o.spikes.push({ x, y: -t - 20, w, h: 20, prevX: x, prevY: -t - 20, vx: 0, vy: 0, kind: 'spikes' });
      },
      saw(x, t, r, dx, dyUp, period, phase) {
        o.saws.push({ x0: x, y0: -t, x, y: -t, r: r || 24, dx: dx || 0, dy: -(dyUp || 0), period: period || 3, phase: phase || 0 });
      },
      coin(x, t) {
        o.coins.push({ x, y: -t, taken: false });
      },
      coins(x1, t1, x2, t2, n, arc) {
        for (let i = 0; i < n; i++) {
          const f = n === 1 ? 0.5 : i / (n - 1);
          b.coin(x1 + (x2 - x1) * f, t1 + (t2 - t1) * f + (arc || 0) * 4 * f * (1 - f));
        }
      },
      cp(x, t) {
        o.cps.push({ x, y: -t, active: false, raise: 0, order: o.cps.length });
      },
      goal(x, t) {
        o.goal = { x, y: -t };
      },
      sign(x, t, text) {
        o.signs.push({ x, y: -t, text });
      },
      // a small handwritten note in the level (no sign board)
      note(x, t, text) {
        (o.notes = o.notes || []).push({ x, y: -t, text });
      },
    };
    return b;
  }

  const LEVELS = [
    // ======================= WORLD 1 · SUNNY MEADOW =======================
    {
      name: 'Boing!',
      world: 0,
      build(b) {
        b.spawn(0, 0);
        b.isl(-160, 0, 620);
        b.coins(170, 75, 400, 75, 4);
        b.isl(510, 0, 200);
        b.coin(610, 80);
        b.isl(760, 50, 170);
        b.isl(980, 100, 330);
        b.coins(1010, 170, 1100, 170, 2);
        b.isl(1390, 300, 200, 340);
        b.coin(1345, 280);
        b.coin(1430, 380);
        b.isl(1660, 330, 320);
        b.coin(1750, 400);
        b.goal(1880, 330);
      },
    },
    {
      name: 'Charge It',
      world: 0,
      intro: 'too high? press ↓ to drop a cat, then bounce off it',
      build(b) {
        b.spawn(0, 0);
        b.isl(-160, 0, 320);
        b.isl(240, 180, 180, 220);
        b.coins(330, 250, 330, 300, 2);
        b.isl(520, 360, 160);
        b.coin(600, 430);
        b.isl(780, 520, 170);
        b.cp(865, 520);
        b.coins(950, 600, 1010, 640, 2);
        b.isl(1060, 680, 160);
        // the wall at the end is too tall for a normal charged bounce:
        // bounce off a dropped cat (or land a flip first) to get up there
        b.isl(1280, 820, 240);
        b.cp(1330, 820);
        b.note(1420, 980, 'drop a cat (↓) and bounce off it');
        b.coins(1540, 1000, 1580, 1200, 3);
        b.isl(1600, 1290, 280);
        b.coin(1680, 1360);
        b.goal(1800, 1290);
      },
    },
    {
      name: 'Leap of Pip',
      world: 0,
      build(b) {
        b.spawn(0, 0);
        b.isl(-160, 0, 300);
        b.isl(230, 60, 80, 320);
        b.isl(410, 120, 80, 380);
        b.isl(590, 180, 80, 440);
        b.coin(270, 125);
        b.coin(450, 185);
        b.coin(630, 245);
        b.coins(740, 300, 900, 300, 3, 40);
        b.isl(980, 220, 260);
        b.cp(1100, 220);
        b.isl(1350, 380, 110, 200);
        b.isl(1560, 540, 110);
        b.isl(1170, 700, 150);
        b.isl(1520, 860, 340);
        b.coin(1615, 610);
        b.coin(1245, 770);
        b.coin(1600, 930);
        b.goal(1760, 860);
      },
    },
    // ======================= WORLD 2 · BREEZY HEIGHTS =======================
    {
      name: 'Crumbly Bits',
      world: 1,
      intro: 'cracked blocks fall after you land on them',
      build(b) {
        b.spawn(0, 0);
        b.isl(-160, 0, 300);
        b.crumble(230, 20, 120);
        b.crumble(430, 40, 120);
        b.crumble(630, 60, 120);
        b.coins(290, 90, 690, 130, 3);
        b.isl(830, 80, 220);
        b.cp(940, 80);
        b.crumble(1130, 260, 120);
        b.isl(1330, 420, 140);
        b.crumble(1100, 580, 130);
        b.crumble(1330, 740, 130);
        b.coin(1190, 330);
        b.coin(1400, 490);
        b.coin(1165, 650);
        b.coin(1395, 810);
        b.isl(1560, 880, 280);
        b.goal(1760, 880);
      },
    },
    {
      name: 'Going Up',
      world: 1,
      intro: 'moving platforms',
      build(b) {
        b.spawn(0, 0);
        b.isl(-160, 0, 300);
        b.mov(220, 20, 140, 280, 0, 3.6);
        b.coins(300, 90, 580, 90, 3);
        b.isl(740, 40, 180);
        b.mov(1000, 40, 140, 0, 380, 4.2);
        b.coins(1070, 200, 1070, 380, 3);
        b.isl(1220, 470, 200);
        b.cp(1320, 470);
        b.mov(1500, 470, 130, 240, 220, 4.0);
        b.coin(1620, 640);
        b.isl(1900, 760, 170);
        b.coin(1985, 830);
        b.mov(2150, 760, 130, 0, 330, 4.0);
        b.coins(2215, 900, 2215, 1010, 2);
        b.isl(1860, 1150, 240);
        b.goal(1960, 1150);
      },
    },
    {
      name: 'Fan Club',
      world: 1,
      intro: 'fans push you up',
      build(b) {
        b.spawn(0, 0);
        b.isl(-160, 0, 300);
        b.isl(200, 0, 300);
        b.fan(290, 0, 160, 480);
        b.coins(370, 140, 370, 420, 4);
        b.isl(560, 330, 190);
        b.cp(655, 330);
        b.fan(830, 130, 160, 560);
        b.coins(910, 330, 910, 600, 3);
        b.isl(1070, 540, 520);
        b.cp(1170, 540);
        b.fan(1390, 540, 160, 600);
        b.coins(1470, 720, 1470, 1060, 4);
        b.isl(1650, 1040, 280);
        b.goal(1840, 1040);
      },
    },
    // ======================= WORLD 3 · CANDY CLOUDS =======================
    {
      name: 'Jelly Jump',
      world: 2,
      intro: 'jelly bounces you way higher',
      build(b) {
        b.spawn(0, 0);
        b.isl(-160, 0, 300);
        b.jelly(220, 0, 120);
        b.coins(280, 160, 280, 300, 3);
        b.isl(440, 300, 170);
        b.jelly(700, 170, 110);
        b.coin(755, 330);
        b.isl(900, 480, 180);
        b.cp(990, 480);
        b.jelly(1180, 330, 110);
        b.jelly(1400, 560, 110);
        b.coins(1235, 500, 1455, 720, 3, 60);
        b.isl(1600, 860, 280);
        b.coin(1680, 930);
        b.goal(1800, 860);
      },
    },
    {
      name: "Slip 'n' Pip",
      world: 2,
      intro: 'ice is slippery',
      build(b) {
        b.spawn(0, 0);
        b.isl(-160, 0, 300);
        b.ice(220, 0, 420);
        b.coins(300, 60, 560, 60, 4);
        b.ice(720, 60, 200);
        b.isl(1000, 140, 120);
        b.cp(1060, 140);
        b.ice(1200, 300, 300);
        b.coins(1260, 370, 1440, 370, 3);
        b.ice(1580, 420, 150);
        b.coin(1655, 500);
        b.isl(1830, 600, 240);
        b.goal(2000, 600);
      },
    },
    {
      name: 'Sweet Spikes',
      world: 2,
      intro: 'spikes. your flops cover them',
      build(b) {
        b.spawn(0, 0);
        b.isl(-160, 0, 300);
        b.isl(220, 0, 520);
        b.spikes(360, 0, 200);
        b.coins(390, 130, 530, 130, 3, 30);
        b.isl(820, 130, 140);
        b.isl(960, -140, 190);
        b.spikes(960, -140, 190);
        b.coin(1055, 230);
        b.isl(1150, 200, 160);
        b.cp(1230, 200);
        b.isl(1400, 330, 420);
        b.spikes(1500, 330, 220);
        b.coins(1520, 470, 1700, 470, 3, 40);
        b.isl(1900, 520, 220);
        b.goal(2060, 520);
      },
    },
    // ======================= WORLD 4 · MOON BASE =======================
    {
      name: 'Small Step',
      world: 3,
      intro: 'low gravity',
      build(b) {
        b.spawn(0, 0);
        b.isl(-160, 0, 300);
        b.isl(330, 140, 160);
        b.isl(700, 300, 150);
        b.coins(500, 330, 650, 380, 3, 60);
        b.isl(1100, 560, 180);
        b.cp(1190, 560);
        b.coins(900, 600, 1050, 640, 3, 50);
        b.isl(700, 900, 160);
        b.coins(850, 900, 1000, 900, 2, 80);
        b.isl(1150, 1300, 160);
        b.coin(980, 1200);
        b.isl(1600, 1650, 300);
        b.coins(1360, 1560, 1520, 1680, 3, 60);
        b.goal(1800, 1650);
      },
    },
    {
      name: 'Saw Dance',
      world: 3,
      intro: 'saws',
      build(b) {
        b.spawn(0, 0);
        b.isl(-160, 0, 300);
        b.isl(220, 0, 700);
        b.saw(420, 26, 24, 380, 0, 3.2);
        b.coins(450, 150, 800, 150, 4, 30);
        b.isl(1000, 150, 200);
        b.cp(1100, 150);
        b.isl(1300, 300, 500);
        b.saw(1340, 326, 24, 420, 0, 2.6, Math.PI);
        b.coins(1400, 450, 1700, 450, 3, 40);
        b.isl(1900, 480, 180);
        b.cp(1990, 480);
        b.mov(2170, 480, 140, 0, 400, 3.8);
        b.saw(2160, 700, 22, 160, 0, 2.2);
        b.coins(2240, 620, 2240, 820, 2);
        b.isl(1880, 980, 280);
        b.goal(2020, 980);
      },
    },
    {
      name: "Pip's Peak",
      world: 3,
      intro: 'last one',
      build(b) {
        b.spawn(0, 0);
        b.isl(-160, 0, 300);
        b.crumble(240, 80, 130);
        b.crumble(480, 180, 130);
        b.coins(300, 160, 540, 260, 3, 30);
        b.isl(720, 300, 180);
        b.jelly(1000, 250, 110);
        b.coin(1055, 500);
        b.isl(1200, 700, 200);
        b.cp(1300, 700);
        b.isl(1500, 700, 300);
        b.fan(1560, 700, 120, 520);
        b.spikes(1700, 700, 100);
        b.coins(1620, 850, 1620, 1150, 3);
        b.isl(1330, 1250, 200);
        b.cp(1430, 1250);
        b.mov(1650, 1300, 130, 300, 0, 3.4);
        b.saw(1800, 1330, 24, 0, 220, 2.8);
        b.isl(2120, 1400, 200);
        b.coin(2220, 1470);
        b.ice(2400, 1550, 200);
        b.coins(2600, 1650, 2700, 1750, 2);
        b.isl(2700, 1800, 320);
        b.goal(2900, 1800);
      },
    },
  ];

  PP.makeBuilder = makeBuilder;
  PP.levels = LEVELS;
})();
